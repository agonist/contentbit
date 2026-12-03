import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { connect } from 'node:net'
import { dirname, join } from 'node:path'
import { afterEach, assert, expect, test } from 'vitest'

import { startStudio, type StudioServer } from './index'
import { scanDocument, scanProject } from './scan'
import { scanPage, scanSite, type StudioPage, type StudioSite } from './site'
import type { StudioDocument, StudioOptions, StudioProject } from './types'
import { tempDir } from '../../../../test/temp-dir.js'

const runningServers: StudioServer[] = []

afterEach(async () => {
  await Promise.all(runningServers.splice(0).map((server) => server.close()))
})

const page = (title: string, path: string, main: string) =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://bakery.example${path}"></head><body><header><a href="/">Home</a><a href="/about/">About</a><a href="/contact/">Contact</a></header><main>${main}</main></body></html>`

const markdown = (title: string, type: string, body: string, extra = '') =>
  `---\ntitle: ${title}\ndescription: ${title}.\ntype: ${type}\n${extra}---\n\n${body}`

const bakery = {
  'package.json': JSON.stringify({ devDependencies: { astro: '^5.0.0' } }),
  'content/blog/sourdough.md': markdown(
    'Sourdough',
    'recipe',
    '# Sourdough\n\nFlour and water.\n\n## Starter\n\nFeed it daily. Then [rye](/blog/rye/#rye) and [a lost loaf](/blog/lost/).\n',
    'keywords:\n  primary: sourdough bread\n',
  ),
  'content/blog/rye.md': markdown(
    'Rye',
    'note',
    '# Rye\n\nRye flour, like [sourdough](/blog/sourdough/).\n',
  ),
  // Spelt's title and description are rye's: a duplicate the built pages report.
  'content/blog/spelt.md': markdown('Rye', 'note', '# Spelt\n\nSpelt flour.\n'),
  'dist/index.html': page(
    'Bakery',
    '/',
    '<h1>Bakery</h1><p>Start with <a href="/blog/sourdough/">our sourdough</a>.</p>',
  ),
  'dist/blog/sourdough/index.html': page(
    'Sourdough',
    '/blog/sourdough/',
    '<h1 id="sourdough">Sourdough</h1><p>Flour and water.</p><h2 id="starter">Starter</h2><p>Feed it daily. Then <a href="/blog/rye/#rye">rye</a> and <a href="/blog/lost/">a lost loaf</a>.</p>',
  ),
  'dist/blog/rye/index.html': page(
    'Rye',
    '/blog/rye/',
    '<h1 id="rye">Rye</h1><p>Rye flour, like <a href="/blog/sourdough/">sourdough</a>.</p>',
  ),
  'dist/blog/spelt/index.html': page('Rye', '/blog/spelt/', '<h1>Spelt</h1><p>Spelt flour.</p>'),
  'dist/about/index.html': page('About', '/about/', '<h1>About</h1><p>Only the header.</p>'),
}

const seoConfig = {
  pageTypes: {
    recipe: { requiredSections: [{ id: 'method', headings: ['Method'] }] },
    note: {},
  },
}

function options(cwd: string, extra: Partial<StudioOptions> = {}): StudioOptions {
  return {
    globs: ['content/**/*.md'],
    cwd,
    linkOptions: { routes: { [join(cwd, 'content/blog')]: '/blog/{path}/' } },
    loadSeo: () => Promise.resolve({ config: seoConfig }),
    ...extra,
  }
}

test('scanSite lists every built page with its source, findings and the template findings', async () => {
  const dir = await fixture(bakery)

  const site = await scanSite(options(dir))
  if (site.kind !== 'built') throw new Error(`expected a build, got ${site.kind}`)

  expect(site.markdownFiles).toBe(3)
  expect(site.context.build).toBe(join(dir, 'dist'))
  expect(site.context.origin).toEqual({ url: 'https://bakery.example', source: 'canonicals' })
  expect(site.context.pages.map(({ path, source }) => [path, source])).toEqual([
    ['/', undefined],
    ['/about/', undefined],
    ['/blog/rye/', join(dir, 'content/blog/rye.md')],
    ['/blog/sourdough/', join(dir, 'content/blog/sourdough.md')],
    ['/blog/spelt/', join(dir, 'content/blog/spelt.md')],
  ])
  expect(site.context.unlinked).toEqual(['/about/', '/blog/spelt/'])

  // The header's Contact link is missing on every page: one template finding, not five.
  expect(site.context.templateFindings).toHaveLength(1)
  expect(site.context.templateFindings[0]).toMatchObject({
    code: 'CB_LINK_PAGE_MISSING',
    origin: {
      kind: 'template',
      pages: ['/', '/about/', '/blog/rye/', '/blog/sourdough/', '/blog/spelt/'],
    },
  })
  // /about/ has only the template finding. Sourdough adds its lost loaf link and the Method
  // section its Markdown lacks. Spelt adds a duplicate title and a duplicate description.
  expect(site.findingCountsByPage['/about/']).toEqual({ errors: 1, warnings: 0 })
  expect(site.findingCountsByPage['/blog/sourdough/']).toEqual({ errors: 2, warnings: 1 })
  expect(site.findingCountsByPage['/blog/spelt/']).toEqual({ errors: 1, warnings: 2 })
  expect(site.summary).toEqual({ pages: 5, errors: 2, warnings: 5, ignored: 0 })
  expect(site.staleSources).toEqual([])
})

test('scanSite counts findings only on built pages and lists the ones on no built page', async () => {
  const dir = await fixture({
    ...bakery,
    'content/blog/rolls.md': markdown('Rolls', 'note', '# Rolls\n\nSoft rolls.\n'),
    'dist/sitemap.xml':
      '<urlset><url><loc>https://bakery.example/</loc></url><url><loc>https://bakery.example/gone/</loc></url></urlset>',
  })

  const site = await scanSite(options(dir))
  if (site.kind !== 'built') throw new Error(`expected a build, got ${site.kind}`)

  const built = new Set<string>(site.context.pages.map(({ path }) => path))
  expect(Object.keys(site.findingCountsByPage).filter((path) => !built.has(path))).toEqual([])
  expect(
    site.unbuiltFindings.map(({ code, origin }) => [
      code,
      origin.kind === 'template' ? origin.pages : origin.page,
    ]),
  ).toEqual([
    ['CB_SITE_SOURCE_NOT_BUILT', '/blog/rolls/'],
    ['CB_SITE_SITEMAP_URL_NOT_BUILT', '/gone/'],
  ])
})

test('scanPage gives a page context: served facts, outline, links with placement, findings and contract', async () => {
  const dir = await fixture(bakery)

  const found = await scanPage(options(dir), '/blog/sourdough/')
  assert(found)
  const { context } = found

  expect(found.root).toBe(dir)
  expect(context.url).toBe('https://bakery.example/blog/sourdough/')
  expect(context.source).toEqual({
    file: join(dir, 'content/blog/sourdough.md'),
    route: '/blog/sourdough/',
  })
  expect(context.served).toMatchObject({ title: 'Sourdough', canonical: context.url, lang: 'en' })
  expect(context.declared).toMatchObject({
    type: 'recipe',
    keywords: { primary: 'sourdough bread' },
  })
  expect(context.outline.map(({ level, text, words }) => [level, text, words])).toEqual([
    [1, 'Sourdough', 4],
    [2, 'Starter', 10],
  ])
  expect(context.linksIn).toEqual([
    { from: '/', text: 'our sourdough', placement: 'content' },
    { from: '/blog/rye/', text: 'sourdough', placement: 'content' },
  ])
  expect(context.linksOut.map(({ text, placement, target }) => [text, placement, target])).toEqual([
    ['Home', 'layout', { kind: 'page', page: '/' }],
    ['About', 'layout', { kind: 'page', page: '/about/' }],
    ['Contact', 'layout', { kind: 'missing', path: '/contact/' }],
    ['rye', 'content', { kind: 'page', page: '/blog/rye/', anchor: 'rye' }],
    ['a lost loaf', 'content', { kind: 'missing', path: '/blog/lost/' }],
  ])
  expect(context.findings.map(({ code, origin }) => [code, origin.kind])).toEqual([
    ['CB_LINK_PAGE_MISSING', 'template'],
    ['CB_LINK_PAGE_MISSING', 'source'],
  ])
  expect(context.findings[1].origin).toMatchObject({
    file: join(dir, 'content/blog/sourdough.md'),
    line: 15,
  })
  expect(context.contentFindings.map(({ code }) => code)).toEqual(['CB_SEO_SECTION_MISSING'])
  expect(context.contract?.acceptanceChecks).toContain('Document includes section: Method.')
})

test('scanPage finds nothing for a path the build does not have', async () => {
  const dir = await fixture(bakery)

  await expect(scanPage(options(dir), '/blog/lost/')).resolves.toBeNull()
})

test('the Markdown views leave out the findings a built page owns, and link to that page', async () => {
  const dir = await fixture(bakery)
  const markdownOnly = await fixture(withoutBuild(bakery))
  const codes = async (cwd: string) =>
    (await scanProject(options(cwd))).findings.map(({ code }) => code)

  // Without a build the Markdown check reports the shared title; with one, the built pages do.
  expect(await codes(markdownOnly)).toContain('CB_TITLE_DUPLICATE')
  expect(await codes(dir)).not.toContain('CB_TITLE_DUPLICATE')
  const document = await scanDocument(options(dir), 'content/blog/sourdough.md')
  expect(document?.pages).toEqual(['/blog/sourdough/'])
  expect((await scanDocument(options(markdownOnly), 'content/blog/sourdough.md'))?.pages).toEqual(
    [],
  )
})

test('a document links to every built page of its file, as context finds them all', async () => {
  const dir = await fixture({
    ...bakery,
    'dist/blog/rye.html': page('Rye', '/blog/rye', '<h1>Rye</h1><p>Rye flour.</p>'),
  })

  expect((await scanDocument(options(dir), 'content/blog/rye.md'))?.pages).toEqual([
    '/blog/rye',
    '/blog/rye/',
  ])
})

test('scanSite without a build says where it looked and how to build', async () => {
  const dir = await fixture(withoutBuild(bakery))

  expect(await scanSite(options(dir))).toEqual({
    kind: 'unbuilt',
    root: dir,
    markdownFiles: 3,
    searched: ['dist', 'dist/client', 'out', 'build', '_site', 'public'].map((folder) =>
      join(dir, folder),
    ),
    buildCommand: 'astro build',
  })
})

test('a build with no Markdown gets every built-page view and an empty Markdown view', async () => {
  const dir = await fixture(withoutMarkdown(bakery))
  const studio = options(dir, { globs: [] })

  const site = await scanSite(studio)
  if (site.kind !== 'built') throw new Error(`expected a build, got ${site.kind}`)
  expect(site.markdownFiles).toBe(0)
  expect(site.context.pages.map(({ path }) => path)).toHaveLength(5)
  expect(site.context.pages.every(({ source }) => source === undefined)).toBe(true)
  expect((await scanPage(studio, '/blog/rye/'))?.context.linksIn).toEqual([
    { from: '/blog/sourdough/', text: 'rye', anchor: 'rye', placement: 'content' },
  ])
  expect((await scanProject(studio)).summary.files).toBe(0)
})

test('scanSite reads the build folder passed instead of the detected one', async () => {
  const dir = await fixture({
    ...withoutBuild(bakery),
    'site/index.html': page('Elsewhere', '/', '<h1>Elsewhere</h1>'),
  })

  const site = await scanSite(options(dir, { build: join(dir, 'site') }))
  expect(site.kind === 'built' && site.context.pages.map(({ path }) => path)).toEqual(['/'])
})

test('scanSite reads a relative site.buildPath against cwd, not the folder Studio runs from', async () => {
  const dir = await fixture({
    ...withoutBuild(bakery),
    'web/index.html': page('Elsewhere', '/', '<h1>Elsewhere</h1>'),
  })

  const site = await scanSite(options(dir, { site: { buildPath: 'web' } }))
  expect(site.kind === 'built' && site.context.build).toBe(join(dir, 'web'))
})

test('scanSite takes the origin of an http or https URL and refuses anything else', async () => {
  const dir = await fixture(bakery)

  const site = await scanSite(options(dir, { origin: 'https://www.bakery.example/blog/' }))
  expect(site.kind === 'built' && site.context.origin).toEqual({
    url: 'https://www.bakery.example',
    source: 'flag',
  })
  await expect(scanSite(options(dir, { origin: 'bakery.example' }))).rejects.toThrow(
    'studio: origin must be an absolute http or https URL, not "bakery.example".',
  )
})

test('startStudio serves the site and page context endpoints from the build folder passed, relative to cwd', async () => {
  const dir = await fixture(
    Object.fromEntries(
      Object.entries(bakery).map(([path, text]) => [path.replace(/^dist\//, 'web/'), text]),
    ),
  )
  const server = await startStudio({
    ...options(dir),
    build: 'web',
    origin: 'https://www.bakery.example',
    port: 0,
    open: false,
  })
  runningServers.push(server)
  const get = (path: string) => fetch(new URL(path, server.url))

  const site = await get('/api/site')
  const context = await get('/api/page?path=%2Fblog%2Fsourdough%2F')
  const missing = await get('/api/page?path=%2Fblog%2Flost%2F')
  const noPath = await get('/api/page')

  expect(site.status).toBe(200)
  expect(await site.json()).toMatchObject({
    kind: 'built',
    context: {
      build: join(dir, 'web'),
      origin: { url: 'https://www.bakery.example', source: 'flag' },
      pages: { length: 5 },
    },
  })
  expect(context.status).toBe(200)
  expect(await context.json()).toMatchObject({ context: { page: '/blog/sourdough/' } })
  expect(missing.status).toBe(404)
  expect(await missing.json()).toEqual({ error: 'The build has no page /blog/lost/.' })
  expect(noPath.status).toBe(400)
})

test('every path in a Studio API response is from the project root, and a document opens by it', async () => {
  const dir = await fixture(bakery)
  const server = await startStudio({ ...options(dir), port: 0, open: false })
  runningServers.push(server)
  const get = async (path: string) => {
    const response = await fetch(new URL(path, server.url))
    expect(response.status, path).toBe(200)
    return response.text()
  }
  const query = (route: string, path: string) => `${route}?path=${encodeURIComponent(path)}`

  const project = await get('/api/project')
  const site = await get('/api/site')
  const built = JSON.parse(site) as Extract<StudioSite, { kind: 'built' }>
  const pages = await Promise.all(
    built.context.pages.map(({ path }) => get(query('/api/page', path))),
  )
  const files = (JSON.parse(project) as StudioProject).files.map(({ path }) => path)
  const documents = await Promise.all(files.map((file) => get(query('/api/document', file))))
  const sourdough = JSON.parse(await get(query('/api/page', '/blog/sourdough/'))) as StudioPage
  const rye = JSON.parse(await get(query('/api/document', 'content/blog/rye.md'))) as StudioDocument

  expect(sourdough.context.source?.file).toBe('content/blog/sourdough.md')
  await get(query('/api/document', sourdough.context.source?.file ?? ''))
  expect(rye.seoBrief?.target.path).toBe('content/blog/rye.md')
  expect(rye.seoBrief?.relatedPages.map(({ path }) => path)).toEqual(['content/blog/spelt.md'])
  for (const body of [project, site, ...pages, ...documents]) expect(body).not.toContain(dir)
})

test('a request whose URL Studio cannot parse gets an error, and Studio keeps serving', async () => {
  const dir = await fixture(bakery)
  const server = await startStudio({ ...options(dir), port: 0, open: false })
  runningServers.push(server)

  const malformed = await statusLine(server.url, '//[')
  const site = await fetch(new URL('/api/site', server.url))

  expect(malformed).toBe('HTTP/1.1 500 Internal Server Error')
  expect(site.status).toBe(200)
})

function statusLine(url: string, path: string): Promise<string> {
  const { hostname, host, port } = new URL(url)
  return new Promise((resolve, reject) => {
    let response = ''
    const socket = connect(Number(port), hostname, () =>
      socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`),
    )
    socket.setEncoding('utf8')
    socket.on('data', (chunk: string) => (response += chunk))
    socket.on('error', reject)
    socket.on('close', () => resolve(response.split('\r\n')[0]))
  })
}

function withoutBuild(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith('dist/')))
}

function withoutMarkdown(files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith('content/')))
}

async function fixture(files: Record<string, string>): Promise<string> {
  const dir = await realpath(await tempDir('cb-studio-site-'))
  for (const [path, content] of Object.entries(files)) {
    const fullPath = join(dir, path)
    await mkdir(dirname(fullPath), { recursive: true })
    await writeFile(fullPath, content, 'utf8')
  }
  return dir
}
