import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { afterEach, assert, expect, test, vi } from 'vitest'

import type * as Studio from '@contentbit/studio'
import type { StudioServer } from '@contentbit/studio'

import { run } from '../run'
import { fakeIo } from '../run.test'
import { tempDir } from '../../../../test/temp-dir.js'

const servers = vi.hoisted((): StudioServer[] => [])

// The real Studio, except that `closed` settles at once, so `run` returns while it serves.
vi.mock('@contentbit/studio', async (importOriginal) => {
  const actual = await importOriginal<typeof Studio>()
  return {
    ...actual,
    startStudio: async (options: Parameters<typeof actual.startStudio>[0]) => {
      const server = await actual.startStudio(options)
      servers.push(server)
      return { ...server, closed: Promise.resolve() }
    },
  }
})

vi.mock('import-meta-resolve', () => ({
  resolve: () => {
    throw Object.assign(new Error("Cannot find package '@contentbit/studio'"), {
      code: 'ERR_MODULE_NOT_FOUND',
    })
  },
}))

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()))
})

const built = (title: string, path: string, main: string) =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://bakery.example${path}"></head><body><main><h1>${title}</h1>${main}</main></body></html>`

const recipe = (slug: string, type: string) =>
  `---\nslug: ${slug}\ntitle: ${slug}\ndescription: ${slug}.\ntype: ${type}\n---\n\n# ${slug}\n\nFlour and water.\n`

const bakery = {
  'package.json': '{}',
  'contentbit.config.mjs':
    "export default { content: 'content/*.md', seo: './seo.mjs', links: { routes: { content: '/{slug}/' } } }",
  'seo.mjs': 'export default { pageTypes: { recipe: {}, note: {} } }',
  'content/bread.md': recipe('bread', 'recipe'),
  'content/rye.md': recipe('rye', 'note'),
  'dist/index.html': built(
    'Bakery',
    '/',
    '<a href="/bread/">Bread</a> and <a href="/rye/">rye</a>.',
  ),
  'dist/bread/index.html': built('bread', '/bread/', '<p>Flour and water.</p>'),
  'dist/rye/index.html': built('rye', '/rye/', '<p>Flour and water.</p>'),
}

async function project(files: Record<string, string>): Promise<string> {
  const root = await realpath(await tempDir('cb-studio-site-'))
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), content, 'utf8')
  }
  return root
}

async function inProject(root: string, args: string[]) {
  const io = fakeIo()
  const previous = process.cwd()
  process.chdir(root)
  try {
    return { code: await run(args, io), out: io.out.join('\n'), err: io.err.join('\n') }
  } finally {
    process.chdir(previous)
  }
}

interface Finding {
  code: string
  source: string
  severity: string
}

interface Findings {
  findings: Finding[]
}

interface Report {
  summary: unknown
  findings: Array<Finding & { origin: { kind: string; file?: string } }>
  content: { findings: Array<Finding & { file: string }> }
}

interface SiteResponse {
  summary: unknown
  agentGuidanceFindings: Array<Finding & { file: string }>
  configFindings: Finding[]
}

interface ProjectResponse {
  summary: unknown
  agentGuidanceFindings: Array<Finding & { file: string }>
  files: Array<{ relativePath: string; findings: unknown }>
}

interface DocumentResponse extends Findings {
  file: { status: string }
}

const codes = ({ findings }: Findings) => findings.map(({ code }) => code)

const atSource = ({ origin }: Report['findings'][number]) => origin.kind === 'source'

const counts = (findings: Finding[]) => {
  const count = (severity: string) => findings.filter((finding) => finding.severity === severity)
  return {
    errors: count('error').length,
    warnings: count('warning').length,
    suggestions: count('info').length,
  }
}

async function studio(root: string) {
  const started = await inProject(root, ['studio', '--no-open', '--port', '0'])
  expect(started).toMatchObject({ code: 0, err: '' })
  const server = servers.at(-1)
  assert(server, 'contentbit studio started no server')
  const { url } = server
  const get = async <Response>(path: string) =>
    (await (await fetch(new URL(path, url))).json()) as Response
  return {
    get,
    summary: async () => (await get<SiteResponse>('/api/site')).summary,
    pageFindings: async (path: string) =>
      codes(
        (await get<{ context: Findings }>(`/api/page?path=${encodeURIComponent(path)}`)).context,
      ),
  }
}

async function checkJson(root: string): Promise<Report> {
  return JSON.parse((await inProject(root, ['check', '--json'])).out)
}

test("Studio's site summary counts what check counts, a stale Claude Code skill included", async () => {
  const root = await project({
    ...bakery,
    '.claude/skills/contentbit-author/SKILL.md': '---\nname: contentbit-author\nversion: 0\n---\n',
  })

  const report = await checkJson(root)
  const served = await studio(root)

  expect(codes(report.content)).toContain('CB_SKILL_DRIFT')
  expect(await served.summary()).toEqual(report.summary)
}, 30_000)

test('Studio lists the stale Claude Code skill finding in both views that count it', async () => {
  const root = await project({
    ...bakery,
    '.claude/skills/contentbit-author/SKILL.md': '---\nname: contentbit-author\nversion: 0\n---\n',
  })

  const report = await checkJson(root)
  const served = await studio(root)
  const drift = report.content.findings.filter(({ source }) => source === 'agents')
  const documents = await served.get<ProjectResponse>('/api/project')

  const fromRoot = (findings: Array<{ file: string }>) =>
    findings.map((finding) => ({ ...finding, file: relative(root, finding.file) }))

  expect(drift.map(({ code }) => code)).toEqual(['CB_SKILL_DRIFT'])
  expect(fromRoot((await served.get<SiteResponse>('/api/site')).agentGuidanceFindings)).toEqual(
    drift,
  )
  expect(fromRoot(documents.agentGuidanceFindings)).toEqual(drift)
  expect(documents.summary).toMatchObject(
    counts([...report.content.findings, ...report.findings.filter(atSource)]),
  )
}, 30_000)

test('A document in Studio counts and lists the findings check puts at its file, from its built page and its Markdown', async () => {
  const root = await project({
    ...bakery,
    'seo.mjs':
      "export default { pageTypes: { recipe: { requiredSections: ['Method'] }, note: {} } }",
    'content/bread.md':
      '---\nslug: bread\ntitle: bread\ndescription: bread.\ntype: recipe\n---\n\n# bread\n\nFlour and [water](/water/).\n',
    'dist/bread/index.html': built(
      'bread',
      '/bread/',
      '<p>Flour and <a href="/water/">water</a>.</p><script type="application/ld+json">{oops}</script>',
    ),
  })

  const report = await checkJson(root)
  const served = await studio(root)
  const documents = await served.get<ProjectResponse>('/api/project')
  const atFile = (file: string) => [
    ...report.findings.filter((finding) => atSource(finding) && finding.origin.file === file),
    ...report.content.findings.filter((finding) => finding.file === file),
  ]

  expect(codes({ findings: atFile('content/bread.md') })).toEqual([
    'CB_LINK_PAGE_MISSING',
    'CB_SEO_SECTION_MISSING',
  ])
  expect(codes(report)).toContain('CB_PAGE_STRUCTURED_DATA_INVALID')
  for (const file of documents.files) {
    expect(file.findings).toEqual(counts(atFile(file.relativePath)))
  }
  expect(documents.summary).toMatchObject(
    counts([...report.content.findings, ...report.findings.filter(atSource)]),
  )
  const bread = await served.get<DocumentResponse>('/api/document?path=content/bread.md')
  expect(bread.file.status).toBe('error')
  expect(codes(bread)).toEqual(['CB_LINK_PAGE_MISSING', 'CB_SEO_SECTION_MISSING'])
  expect(bread.findings[0]).toMatchObject({
    source: 'page',
    relativePath: 'content/bread.md',
    line: 10,
  })
}, 30_000)

test('Studio ignores what the check settings ignore and lists an unused ignore entry, as check does', async () => {
  const root = await project({
    ...bakery,
    'contentbit.config.mjs': `export default {
      content: 'content/*.md',
      seo: './seo.mjs',
      links: { routes: { content: '/{slug}/' } },
      check: { ignore: [
        { code: 'CB_PAGE_IMAGE_ALT_MISSING', pages: '/bread/' },
        { code: 'CB_LINK_PAGE_MISSING', targets: '/shop/' },
      ] },
    }`,
    'dist/bread/index.html': built('bread', '/bread/', '<p>Flour and water.</p><img src="/a.png">'),
    'dist/rye/index.html': built('rye', '/rye/', '<p>Flour and water.</p><img src="/b.png">'),
  })

  const report = await checkJson(root)
  const served = await studio(root)
  const site = await served.get<SiteResponse>('/api/site')

  expect(report.summary).toMatchObject({ warnings: 2, ignored: 1 })
  expect(await served.summary()).toEqual(report.summary)
  expect(await served.pageFindings('/bread/')).toEqual([])
  expect(await served.pageFindings('/rye/')).toEqual(['CB_PAGE_IMAGE_ALT_MISSING'])
  expect(site.configFindings.map(({ code }) => code)).toEqual(['CB_CONFIG_IGNORE_UNUSED'])
}, 30_000)

test('Studio reads an edited SEO config on the next request, as check does', async () => {
  const root = await project(bakery)
  const served = await studio(root)

  expect(await served.pageFindings('/bread/')).not.toContain('CB_PAGE_LINK_REQUIRED')

  await writeFile(
    join(root, 'seo.mjs'),
    "export default { pageTypes: { recipe: { requiredLinksTo: ['rye'] }, note: {} } }",
  )
  const report = await checkJson(root)

  expect(codes(report)).toContain('CB_PAGE_LINK_REQUIRED')
  expect(await served.pageFindings('/bread/')).toContain('CB_PAGE_LINK_REQUIRED')
  expect(await served.summary()).toEqual(report.summary)
}, 30_000)
