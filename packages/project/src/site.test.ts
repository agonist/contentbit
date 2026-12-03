import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import type { CheckIgnoreEntry } from '@contentbit/core'

import { displayPath, loadSite, siteCheck } from './site.js'
import { tempDir } from '../../../test/temp-dir.js'

test('displayPath gives a path from the project root, not the current folder, and keeps a path outside the root whole', () => {
  const root = join(process.cwd(), 'site')

  expect(displayPath(join(root, 'dist/index.html'), root)).toBe(join('dist', 'index.html'))
  expect(displayPath(join(root, '..build/index.html'), root)).toBe(join('..build', 'index.html'))
  expect(displayPath(join(root, '../index.html'), root)).toBe(join(root, '../index.html'))
  expect(displayPath(root, root)).toBe('.')
})

const page = (title: string, path: string, description?: string) =>
  `<!doctype html><html lang="en"><head><title>${title}</title>${
    description ? `<meta name="description" content="${description}">` : ''
  }<link rel="canonical" href="https://bakery.example${path}"></head><body><main><h1>${title}</h1><a href="/">Home</a><a href="/bread/">Bread</a><a href="/legal/">Legal</a></main></body></html>`

const bakery = {
  'content/bread.md': '---\nslug: bread\ntitle: Bread\n---\n\n# Bread\n',
  'content/rye.md': '---\nslug: rye\ntitle: Rye\n---\n\n# Rye\n',
  'dist/index.html': page('Bakery', '/', 'Bread from the oven.'),
  'dist/bread/index.html': page('Bread', '/bread/'),
  'dist/legal/index.html': page('Legal', '/legal/'),
}

async function project(files: Record<string, string>): Promise<string> {
  const root = await realpath(await tempDir('cb-project-site-'))
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), content, 'utf8')
  }
  return root
}

async function check(root: string, ignore: CheckIgnoreEntry[], globs = ['content/*.md']) {
  const loaded = await loadSite({
    cmd: 'check',
    root,
    globs,
    linkOptions: { routes: { [join(root, 'content')]: '/{slug}/' } },
    loadSeo: () => Promise.resolve({}),
    site: { buildPath: 'dist' },
    check: { file: join(root, 'contentbit.config.mjs'), severity: {}, ignore },
  })
  return siteCheck(loaded)
}

const pageFindings = ({ findings }: { findings: Array<{ code: string; origin: object }> }) =>
  findings.map(({ code, origin }) => [code, origin])

test('an ignore entry by page ignores a finding with no target on that page only, and one by target never ignores it', async () => {
  const root = await project(bakery)
  const descriptionMissing = (report: Parameters<typeof pageFindings>[0]) =>
    pageFindings(report).filter(([code]) => code === 'CB_PAGE_DESCRIPTION_MISSING')
  const onBread = {
    kind: 'source',
    file: join(root, 'content/bread.md'),
    line: 1,
    page: '/bread/',
  }

  const before = await check(root, [])
  expect(descriptionMissing(before)).toEqual([
    ['CB_PAGE_DESCRIPTION_MISSING', onBread],
    ['CB_PAGE_DESCRIPTION_MISSING', { kind: 'page', page: '/legal/' }],
  ])
  expect(before.summary.ignored).toBe(0)

  const after = await check(root, [{ code: 'CB_PAGE_DESCRIPTION_MISSING', pages: '/legal' }])
  expect(descriptionMissing(after)).toEqual([['CB_PAGE_DESCRIPTION_MISSING', onBread]])
  expect(after.summary.ignored).toBe(1)
  expect(after.configFindings).toBeUndefined()

  const byTarget = await check(root, [{ code: 'CB_PAGE_DESCRIPTION_MISSING', targets: '**' }])
  expect(descriptionMissing(byTarget)).toEqual(descriptionMissing(before))
  expect(byTarget.summary.ignored).toBe(0)
  expect(byTarget.configFindings).toMatchObject([{ code: 'CB_CONFIG_IGNORE_UNUSED' }])
})

test('an ignore entry by file ignores the finding that a source document has no built page', async () => {
  const root = await project(bakery)

  const before = await check(root, [])
  expect(pageFindings(before)).toContainEqual([
    'CB_SITE_SOURCE_NOT_BUILT',
    { kind: 'source', file: join(root, 'content/rye.md'), line: 1, page: '/rye/' },
  ])

  const after = await check(root, [{ code: 'CB_SITE_SOURCE_NOT_BUILT', files: 'content/rye.md' }])
  expect(pageFindings(after).map(([code]) => code)).not.toContain('CB_SITE_SOURCE_NOT_BUILT')
  expect(after.summary.ignored).toBe(1)
  expect(after.configFindings).toBeUndefined()
})

test('an unused ignore entry for a Markdown finding code is reported when there is Markdown, and not judged without it', async () => {
  const root = await project(bakery)
  const ignore = [{ code: 'CB_HEADING_LEVEL_SKIPPED', files: 'content/gone.md' }]

  const withMarkdown = await check(root, ignore)
  expect(withMarkdown.configFindings).toEqual([
    expect.objectContaining({
      code: 'CB_CONFIG_IGNORE_UNUSED',
      severity: 'warning',
      file: join(root, 'contentbit.config.mjs'),
    }),
  ])

  const withoutMarkdown = await check(root, ignore, [])
  expect(withoutMarkdown.content).toBeUndefined()
  expect(withoutMarkdown.configFindings).toBeUndefined()
})
