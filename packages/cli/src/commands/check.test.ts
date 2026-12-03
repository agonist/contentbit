import { mkdir, realpath, rm, utimes, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'

import { run } from '../run.js'
import { fakeIo } from '../run.test.js'
import { tempDir } from '../../../../test/temp-dir.js'

const fixture = (name: string) =>
  fileURLToPath(new URL(`../../../built-site/fixtures/${name}`, import.meta.url))

async function project(files: Record<string, string> = {}): Promise<string> {
  const root = await realpath(await tempDir('cb-check-'))
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), content, 'utf8')
  }
  return root
}

function check(cwd: string, args: string[] = []) {
  return cli(cwd, ['check', ...args])
}

async function cli(cwd: string, args: string[]) {
  const io = fakeIo()
  const previous = process.cwd()
  process.chdir(cwd)
  try {
    const code = await run(args, io)
    return { code, out: io.out.join('\n'), err: io.err.join('\n') }
  } finally {
    process.chdir(previous)
  }
}

const page = (canonical?: string, body = '<h1>Page</h1>') =>
  `<!doctype html><html><head><title>Page</title><meta name="description" content="A page.">${
    canonical ? `<link rel="canonical" href="${canonical}">` : ''
  }</head><body>${body}</body></html>`

const unknownBlock = ':::nope\nText\n:::\n'
const unmatchedClose = 'Prose.\n\n:::\n'

const coreUrl = pathToFileURL(
  fileURLToPath(new URL('../../../core/dist/index.js', import.meta.url)),
).href

async function waitFor(condition: () => boolean, timeoutMs = 5_000): Promise<void> {
  const started = Date.now()
  while (!condition()) {
    if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for a check rerun.')
    await sleep(25)
  }
}

async function watchUntil(
  cwd: string,
  change: () => Promise<void>,
  rerun: (report: string) => boolean,
): Promise<{ code: number; reports: string[] }> {
  const io = fakeIo()
  const reports = () => io.out.filter((line) => line.startsWith('contentbit check'))
  const previous = process.cwd()
  process.chdir(cwd)
  try {
    const watching = run(['check', '--watch'], io)
    try {
      await waitFor(() => io.out.some((line) => line.includes('Press Ctrl+C to stop.')))
      await change()
      await waitFor(() => reports().slice(1).some(rerun))
    } finally {
      process.emit('SIGINT')
    }
    return { code: await watching, reports: reports() }
  } finally {
    process.chdir(previous)
  }
}

test("--json prints one site check with every built page's path and file and its findings, and nothing else", async () => {
  const root = await project()
  const { code, out, err } = await check(root, [fixture('astro-like'), '--json'])

  expect(code).toBe(1)
  expect(err).toBe('')
  const result = JSON.parse(out)
  expect(result).toMatchObject({
    schemaVersion: 'contentbit.site-check.v1',
    input: { kind: 'folder', path: relative(root, fixture('astro-like')) },
    origin: { url: 'https://harbor.example', source: 'canonicals' },
    summary: { pages: 3, errors: 2, warnings: 1 },
  })
  expect(result.findings).toEqual([
    {
      code: 'CB_LINK_ANCHOR_MISSING',
      severity: 'error',
      message: 'The link #what-doesnt-work points to an id that this page does not have.',
      hint: expect.any(String),
      target: '#what-doesnt-work',
      element: 'nav a.toc-link',
      origin: { kind: 'page', page: '/blog/first-post/' },
    },
    {
      code: 'CB_PAGE_IMAGE_ALT_MISSING',
      severity: 'warning',
      message: 'The image /_astro/build-times.B7cq2Lp1.webp has no alt attribute.',
      hint: expect.any(String),
      target: '/_astro/build-times.B7cq2Lp1.webp',
      element: 'main img.figure-image',
      origin: { kind: 'page', page: '/blog/first-post/' },
    },
    {
      code: 'CB_LINK_PAGE_MISSING',
      severity: 'error',
      message: 'The link /fr/ points to no built page, redirect or host route.',
      hint: expect.any(String),
      target: '/fr/',
      element: 'nav a.brand',
      origin: { kind: 'page', page: '/fr/blog/first-post/' },
    },
  ])
  expect(result.pages).toEqual([
    { path: '/', file: 'index.html' },
    { path: '/blog/first-post/', file: 'blog/first-post/index.html' },
    { path: '/fr/blog/first-post/', file: 'fr/blog/first-post/index.html' },
  ])
  expect(result.content).toBeUndefined()
})

test('check, context, adopt and validate print every path in the project or its build relative to the project root, in messages and from a subfolder too', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', seo: './seo.mjs', links: { routes: { content: '/{path}' } } }`,
    'seo.mjs': `export default { pageTypes: { post: { requiredSections: ['Summary'] } }, pageDefaults: [{ pathPrefix: 'content/', type: 'post' }] }`,
    'content/bread.md': '---\ntitle: Bread\n---\n\n# Bread\n\nFlour and water.\n',
    'content/buns.md':
      '---\ntitle: Buns\nslug: buns\nkey: rolls\n---\n\n# Buns\n\nFlour and milk.\n',
    'content/rolls.md': '---\ntitle: Bread\nslug: rolls\nkey: rolls\n---\n\n# Rolls\n\nFlour.\n',
    'content/fr/pain.md': '---\nlocale: fr\n---\n\nFarine.\n',
  })
  const elsewhere = await project({
    'dist/index.html': page('https://example.com/'),
    'dist/bread/index.html': page('https://example.com/bread/', '<h1>Bread</h1>'),
  })
  const build = join(elsewhere, 'dist')
  const subfolder = join(root, 'content/fr')

  const checked = (await check(root, [build, '--json'])).out
  const site = (await cli(root, ['context', '--build', build, '--json'])).out
  const bread = (await cli(root, ['context', '/bread/', '--build', build])).out
  const markdown = (await check(root, ['--json'])).out
  const report = (await check(root)).out
  const adopted = (await cli(root, ['adopt', '--json'])).out
  const validated = (await cli(root, ['validate'])).err
  const buildAtRoot = (await check(build, ['.'])).out
  const nested = [
    await check(subfolder),
    await cli(subfolder, ['context', '--build', build]),
    await cli(subfolder, ['context', '/bread/', '--build', build]),
    await cli(subfolder, ['adopt']),
    await cli(subfolder, ['validate']),
  ]

  expect(JSON.parse(checked).input).toEqual({ kind: 'folder', path: relative(root, build) })
  expect(JSON.parse(checked).content.findings).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        code: 'CB_SEO_SECTION_MISSING',
        file: 'content/bread.md',
        pageId: 'content/bread.md',
      }),
      expect.objectContaining({
        code: 'CB_SEO_PAGE_ID_DUPLICATE',
        file: 'content/rolls.md',
        message: 'SEO page id "rolls" is also used by content/buns.md',
      }),
    ]),
  )
  expect(JSON.parse(markdown).content.findings).toContainEqual(
    expect.objectContaining({
      code: 'CB_TITLE_DUPLICATE',
      file: 'content/rolls.md',
      message: 'title "Bread" also appears in content/bread.md',
    }),
  )
  expect(validated).toContain('key "rolls" also used by content/buns.md')
  expect(JSON.parse(site).build).toBe(relative(root, build))
  expect(bread).toContain('Related pages: content/fr/pain.md:fr, Buns, Bread.')
  expect(buildAtRoot).toMatch(/Build\s+\., 2 pages/)
  for (const out of [checked, site, bread, markdown, report, adopted, validated, buildAtRoot]) {
    expect(out).not.toContain(root)
    expect(out).not.toContain(elsewhere)
  }

  const [nestedReport, nestedSite, nestedPage, nestedAdopted, nestedValidated] = nested
  expect(nestedReport.out).toContain('at content/bread.md')
  expect(nestedSite.out).toContain('| /bread/ | Page | content/bread.md |')
  expect(nestedPage.out).toContain('- Source: content/bread.md, route /bread/')
  expect(nestedAdopted.out).toContain('content/rolls.md')
  expect(nestedValidated.err).toContain('content/rolls.md:1:1')
  for (const { out, err } of nested) {
    expect(err).toContain(
      `paths are relative to the project root, ${join('..', '..')}, not to the current folder.`,
    )
    expect(`${out}\n${err}`).not.toContain(root)
  }
})

test('the report names the build, its page count and where the origin came from', async () => {
  const { code, out } = await check(await project(), [fixture('next-like')])

  expect(code).toBe(1)
  expect(out).toContain(`${fixture('next-like')}, 2 pages`)
  expect(out).toMatch(/Origin\s+https:\/\/ledger\.example \(inferred from canonicals\)/)
  expect(out).toMatch(/Errors\s+2/)
  expect(out).toMatch(/Warnings\s+1/)
  expect(out).not.toContain('Markdown')
})

test('the report groups built-page findings by code, errors first, with five examples each', async () => {
  const links = Array.from({ length: 7 }, (_, n) => `<a href="/gone-${n}/">Gone</a>`).join('')
  const root = await project({
    'dist/index.html': `<title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><h1>Home</h1><main>${links}</main>`,
    'dist/a/index.html': `<title>A</title><meta name="description" content="A."><h1>A</h1><footer><a href="/gone-0/">Gone</a></footer>`,
  })

  const { code, out } = await check(root)
  expect(code).toBe(1)
  const report = out.slice(out.indexOf('Built-page findings'), out.indexOf('  Errors'))
  expect(report).toBe(
    [
      'Built-page findings',
      '  error CB_LINK_PAGE_MISSING  8 findings on 2 pages',
      '     hint Fix the link or add a redirect. If the host app serves the path, add it to links.hostRoutes.',
      '     /  The link /gone-0/ points to no built page, redirect or host route.',
      '     /  The link /gone-1/ points to no built page, redirect or host route.',
      '     /  The link /gone-2/ points to no built page, redirect or host route.',
      '     /  The link /gone-3/ points to no built page, redirect or host route.',
      '     /  The link /gone-4/ points to no built page, redirect or host route.',
      '     and 3 more, listed by contentbit check --json',
      '  warning CB_PAGE_CANONICAL_MISSING  1 finding on 1 page',
      '     hint Add a <link rel="canonical"> with the URL of the page itself.',
      '     /a/  The page has no canonical URL.',
      '',
      '',
    ].join('\n'),
  )
  expect(out).toMatch(/Errors\s+8/)
  expect(out).toMatch(/Warnings\s+1/)
})

test('a template finding prints on one line: its element, page count and three example pages', async () => {
  const toc = (n: number) =>
    `<nav><a class="toc-link level-2 active" href="#gone-${n}">Gone</a></nav>`
  const pages = ['', 'a/', 'b/', 'c/', 'd/']
  const root = await project(
    Object.fromEntries(
      pages.map((path, n) => [
        `dist/${path}index.html`,
        `<title>Page ${n}</title><meta name="description" content="Page ${n}."><h1>Page</h1>${toc(n)}`,
      ]),
    ),
  )

  const { code, out } = await check(root)
  expect(code).toBe(1)
  const report = out.slice(out.indexOf('Built-page findings'), out.indexOf('  Errors'))
  expect(report).toBe(
    [
      'Built-page findings',
      '  error CB_LINK_ANCHOR_MISSING  nav a.toc-link.level-2… on 5 pages: / (#gone-0), /a/ (#gone-1), /b/ (#gone-2) and 2 more',
      '  warning CB_PAGE_CANONICAL_MISSING  link[rel=canonical] on 5 pages: /, /a/, /b/ and 2 more',
      '',
      '',
    ].join('\n'),
  )
  expect(out).toMatch(/Errors\s+1/)
  expect(out).toMatch(/Warnings\s+1/)

  const { findings } = JSON.parse((await check(root, ['--json'])).out)
  expect(findings[0]).toMatchObject({
    code: 'CB_LINK_ANCHOR_MISSING',
    element: 'nav a.toc-link.level-2.active',
    origin: { kind: 'template', pages: ['/', '/a/', '/b/', '/c/', '/d/'] },
  })
  expect(findings[0].occurrences).toHaveLength(5)
})

test('with links.routes, a finding that a Markdown source writes points at its file and line', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}' } } }`,
    'content/blog/post.md': '---\nslug: post\ntitle: Post\n---\n\nRead [the guide](/guide/).\n',
    'dist/index.html':
      '<title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><h1>Home</h1>',
    'dist/blog/post/index.html':
      '<title>Post</title><meta name="description" content="A post."><link rel="canonical" href="https://example.com/blog/post/"><h1>Post</h1><main><a href="/guide/">the guide</a></main>',
  })
  const file = 'content/blog/post.md'

  const result = JSON.parse((await check(root, ['--json'])).out)
  expect(
    result.pages.map(({ path, source }: { path: string; source?: string }) => [path, source]),
  ).toEqual([
    ['/', undefined],
    ['/blog/post/', file],
  ])
  expect(result.findings).toEqual([
    {
      code: 'CB_LINK_PAGE_MISSING',
      severity: 'error',
      message: 'The link /guide/ points to no built page, redirect or host route.',
      hint: expect.any(String),
      target: '/guide/',
      element: 'main a',
      origin: { kind: 'source', file, line: 6, column: 18, page: '/blog/post/' },
    },
  ])

  const { out } = await check(root)
  expect(out).toContain(
    '     content/blog/post.md:6:18  The link /guide/ points to no built page, redirect or host route.',
  )
})

test('a layout link is one template finding, and the same link in each document points at its line, once', async () => {
  const pages = ['a', 'b', 'c']
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md', links: { routes: { content: '/{path}/' } } }`,
    ...Object.fromEntries(
      pages.flatMap((name) => [
        [
          `content/${name}.md`,
          `---\ntitle: Page ${name}\n---\n\nSee the [pricing](/pricing/) page.\n`,
        ],
        [
          `dist/${name}/index.html`,
          `<title>Page ${name}</title><meta name="description" content="Page ${name}."><link rel="canonical" href="https://example.com/${name}/"><nav><a class="nav" href="/pricing/">Pricing</a></nav><main><h1>Page ${name}</h1><p>See the <a href="/pricing/">pricing</a> page.</p></main>`,
        ],
      ]),
    ),
    'dist/index.html':
      '<title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><h1>Home</h1>',
  })

  const { out } = await check(root)
  const report = out.slice(out.indexOf('Built-page findings'), out.indexOf('  Errors'))
  expect(report).toContain(
    'error CB_LINK_PAGE_MISSING  nav a.nav on 3 pages: /a/ (/pricing/), /b/ (/pricing/) and /c/ (/pricing/)',
  )
  expect(report).toContain('error CB_LINK_PAGE_MISSING  3 findings on 3 pages')
  for (const name of pages) {
    expect(report.split(`content/${name}.md:5:19 `)).toHaveLength(2)
  }
  expect(out).toMatch(/Errors\s+4/)
})

const routedBlog = {
  'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}/' } }, site: { dateField: 'publishedOn' } }`,
  'content/blog/post.md': '---\nslug: post\ntitle: How to proof dough\n---\n\nText.\n',
  'content/blog/new.md': '---\nslug: new\ntitle: A new post\n---\n\nText.\n',
  'content/blog/draft.md': '---\nslug: draft\ntitle: A draft\ndraft: true\n---\n\nText.\n',
  'content/blog/later.md':
    '---\nslug: later\ntitle: Later\npublishedOn: 2999-01-01\n---\n\nText.\n',
  'dist/index.html':
    '<title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><h1>Home</h1>',
  'dist/blog/post/index.html':
    '<title>Bread basics | Example</title><meta name="description" content="A post."><link rel="canonical" href="https://example.com/blog/post/"><h1>Bread basics</h1>',
}

test('with links.routes, check compares each source document with its built page and reports a published one never built', async () => {
  const root = await project(routedBlog)

  const { code, out } = await check(root, ['--json'])
  expect(code).toBe(1)
  expect(JSON.parse(out).findings).toEqual([
    {
      code: 'CB_SITE_SOURCE_NOT_BUILT',
      severity: 'error',
      message:
        'links.routes gives this document the route /blog/new/, which has no built page, redirect or host route.',
      hint: expect.any(String),
      target: '/blog/new/',
      origin: {
        kind: 'source',
        file: 'content/blog/new.md',
        line: 1,
        page: '/blog/new/',
      },
    },
    {
      code: 'CB_PAGE_TITLE_MISMATCH',
      severity: 'warning',
      message:
        'The page\'s title "Bread basics | Example" does not contain the title "How to proof dough" from its source document.',
      hint: expect.any(String),
      target: 'Bread basics | Example',
      element: 'title',
      origin: {
        kind: 'source',
        file: 'content/blog/post.md',
        line: 3,
        column: 8,
        page: '/blog/post/',
      },
    },
  ])

  const report = (await check(root)).out
  expect(report).toContain('error CB_SITE_SOURCE_NOT_BUILT  1 finding on 1 page')
  expect(report).toContain('     content/blog/new.md:1  links.routes gives this document')
  expect(report).toContain('warning CB_PAGE_TITLE_MISMATCH  1 finding on 1 page')
  expect(report).toContain('     content/blog/post.md:3:8  The page\'s title "Bread basics')
})

test('drafts and documents dated after today get no finding, and the checks across files leave them out', async () => {
  const doc = (locale: string, slug: string, key: string, extra: string, body: string) =>
    `---\nslug: ${slug}\nkey: ${key}\nlocale: ${locale}\ntitle: ${slug}\n${extra}---\n\n# ${slug}\n\n${body}\n`
  const files = {
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', seo: './seo.mjs', site: { dateField: 'publishedOn' } }`,
    'seo.mjs': `export default { pageTypes: { post: { requiredSections: ['Summary'] } }, pageDefaults: [{ pathPrefix: 'content/', type: 'post' }] }`,
    'content/en/salt.md': doc('en', 'salt', 'salt', '', '## Summary\n\nFine salt.'),
    'content/fr/sel.md': doc('fr', 'sel', 'salt', '', '## Summary\n\nSel fin.'),
    'content/de/roggen.md': doc('de', 'roggen', 'rye', 'draft: true\n', '#### Skipped'),
    'content/en/pepper.md': doc(
      'en',
      'pepper',
      'pepper',
      'publishedOn: 2999-01-01\n',
      '#### Skipped',
    ),
  }
  const findings = async (root: string) =>
    JSON.parse((await check(root, ['--json'])).out).content.findings

  expect(await findings(await project(files))).toEqual([])
  expect(
    await findings(await project({ ...files, 'dist/index.html': page('https://example.com/') })),
  ).toEqual([])
})

test('a Markdown file newer than the build gives a notice, and its source findings become warnings', async () => {
  const root = await project(routedBlog)
  const age = (seconds: number, ...files: string[]) =>
    Promise.all(files.map((file) => utimes(join(root, file), seconds, seconds)))
  await age(1_000, 'dist/index.html', 'dist/blog/post/index.html')
  await age(500, 'content/blog/post.md', 'content/blog/later.md')
  await age(2_000, 'content/blog/new.md', 'content/blog/draft.md')

  const { code, out, err } = await check(root, ['--json'])
  expect(code).toBe(0)
  expect(err).toBe(
    "check: 1 Markdown file changed after the build in dist, so its pages may not show them yet. Rebuild the site with your site's build command and check again.",
  )
  const result = JSON.parse(out)
  expect(result.staleSources).toEqual(['content/blog/new.md'])
  expect(result.summary.errors).toBe(0)
  expect(result.findings[0]).toMatchObject({
    code: 'CB_SITE_SOURCE_NOT_BUILT',
    severity: 'warning',
    message: expect.stringContaining('The document changed after the build'),
  })

  const report = await check(root)
  expect(report.out).toContain('warning CB_SITE_SOURCE_NOT_BUILT  1 finding on 1 page')
  expect(report.out).not.toContain('error CB_SITE_SOURCE_NOT_BUILT')
  expect(report.err).toBe(err)
})

test('the report says how many Markdown files have a built page, and points to adopt when none has', async () => {
  const files = {
    'content/blog/post.md': '---\nslug: post\ntitle: Post\n---\n\n# Post\n',
    'content/blog/notes.md': '---\nslug: notes\ntitle: Notes\n---\n\n# Notes\n',
    'dist/index.html': page('https://example.com/'),
    'dist/blog/post/index.html':
      '<title>Post</title><meta name="description" content="Post."><link rel="canonical" href="https://example.com/blog/post/"><h1>Post</h1>',
  }

  const unrouted = await project({
    ...files,
    'contentbit.config.mjs': `export default { content: 'content/**/*.md' }`,
  })
  const none = await check(unrouted)
  expect(none.out).toMatch(/Markdown\s+2 files, 0 with a built page/)
  expect(none.err).toBe(
    'check: none of the 2 Markdown files has a built page, so no finding points at a Markdown line. Run contentbit adopt to propose the links.routes that attach them.',
  )
  const json = JSON.parse((await check(unrouted, ['--json'])).out)
  expect(json.content).toMatchObject({ files: 2, attached: 0 })

  const routed = await project({
    ...files,
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}/' } } }`,
  })
  const some = await check(routed)
  expect(some.out).toMatch(/Markdown\s+2 files, 1 with a built page/)
  expect(some.err).toBe('')
})

test('a site without built-page findings prints no built-page section', async () => {
  const root = await project({ 'dist/index.html': page('https://example.com/') })

  const { code, out } = await check(root)
  expect(code).toBe(0)
  expect(out).not.toContain('Built-page findings')
})

test('the checks use the resolved origin and the links.hostRoutes of the config', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { links: { hostRoutes: ['/api/status'] } }`,
    'dist/index.html': page(
      'https://www.example.com/',
      '<h1>Home</h1><a href="/api/status">Status</a><a href="https://example.com/gone/">Gone</a>',
    ),
  })

  const withOrigin = JSON.parse(
    (await check(root, ['--json', '--origin', 'https://example.com'])).out,
  )
  expect(withOrigin.findings.map(({ code }: { code: string }) => code)).toEqual([
    'CB_LINK_PAGE_MISSING',
    'CB_PAGE_CANONICAL_ORIGIN',
  ])

  const inferred = JSON.parse((await check(root, ['--json'])).out)
  expect(inferred.origin).toEqual({ url: 'https://www.example.com', source: 'canonicals' })
  expect(inferred.findings).toEqual([])
})

test('the Markdown checks leave the h1, internal URLs and anchors to the built pages, with or without a build', async () => {
  const markdown = {
    'contentbit.config.mjs': `export default { content: 'content/*.md' }`,
    'content/post.md':
      '---\nslug: post\n---\n\nSee [a page](/nowhere), [a section](#nope) and [a file](./gone.md).\n',
  }
  type Result = { content: { findings: Array<{ source: string; code: string }> } }
  const codes = (result: Result, source?: string) =>
    result.content.findings
      .filter((finding) => source === undefined || finding.source === source)
      .map(({ code }) => code)

  const markdownOnly = JSON.parse((await check(await project(markdown), ['--json'])).out)
  expect(codes(markdownOnly, 'integrity')).toEqual(['CB_MARKDOWN_LINK_UNRESOLVED'])

  const built = await project({ ...markdown, 'dist/index.html': page('https://example.com/') })
  const withBuild = JSON.parse((await check(built, ['--json'])).out)
  expect(withBuild.findings).toEqual([])
  expect(codes(withBuild)).toEqual([])
})

test('with a build, a problem that a built page shows is reported once, from the built pages, whether or not its file attaches', async () => {
  const post = (title: string) =>
    `---\nslug: ${title.toLowerCase()}\ntitle: Same\ndescription: Same.\n---\n\n# ${title}\n\n# Again\n\nSee [a file](./gone.md).\n\n![](/loaf.png)\n`
  const built = (slug: string) =>
    `<title>Same</title><meta name="description" content="Same."><link rel="canonical" href="https://example.com/blog/${slug}/"><h1>${slug}</h1><h1>Again</h1><main><a href="./gone.md">a file</a><img src="/loaf.png"></main>`
  const files = {
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}/' } } }`,
    'content/blog/one.md': post('One'),
    'content/blog/two.md': post('Two'),
    'content/notes/three.md': post('Three'),
  }
  const root = await project({
    ...files,
    'dist/index.html':
      '<title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><h1>Home</h1>',
    'dist/blog/one/index.html': built('one'),
    'dist/blog/two/index.html': built('two'),
  })
  const twins = [
    'CB_TITLE_DUPLICATE',
    'CB_DESCRIPTION_DUPLICATE',
    'CB_H1_MULTIPLE',
    'CB_MARKDOWN_LINK_UNRESOLVED',
    'CB_IMAGE_ALT_MISSING',
  ]
  const markdownCodes = (result: { content: { findings: Array<{ code: string }> } }) =>
    new Set(result.content.findings.map(({ code }) => code))

  const result = JSON.parse((await check(root, ['--json'])).out)
  expect(markdownCodes(result)).toEqual(new Set())
  expect(new Set(result.findings.map(({ code }: { code: string }) => code))).toEqual(
    new Set([
      'CB_PAGE_TITLE_DUPLICATE',
      'CB_PAGE_DESCRIPTION_DUPLICATE',
      'CB_PAGE_H1_MULTIPLE',
      'CB_LINK_FILE_MISSING',
      'CB_PAGE_IMAGE_ALT_MISSING',
    ]),
  )

  const markdownOnly = JSON.parse((await check(await project(files), ['--json'])).out)
  expect(markdownCodes(markdownOnly)).toEqual(new Set(twins))
  const alt = markdownOnly.content.findings.find(
    ({ code }: { code: string }) => code === 'CB_IMAGE_ALT_MISSING',
  )
  expect(alt.message).toBe('1 image is missing alt text')
})

test('--origin wins over site.origin, which wins over the canonicals', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { site: { build: ${JSON.stringify(
      fixture('astro-like'),
    )}, origin: 'https://Config.example/blog/' } }`,
  })

  const fromConfig = JSON.parse((await check(root, ['--json'])).out)
  expect(fromConfig.origin).toEqual({ url: 'https://config.example', source: 'config' })

  const fromFlag = JSON.parse(
    (await check(root, ['--json', '--origin', 'https://flag.example/x/'])).out,
  )
  expect(fromFlag.origin).toEqual({ url: 'https://flag.example', source: 'flag' })
})

test('the most common canonical origin is inferred, and none without an absolute canonical', async () => {
  const mixed = await project({
    'dist/index.html': page('https://www.example.com/'),
    'dist/a/index.html': page('https://staging.example.com/a/'),
    'dist/b/index.html': page('https://www.example.com/b/'),
  })
  expect(JSON.parse((await check(mixed, ['--json'])).out).origin).toEqual({
    url: 'https://www.example.com',
    source: 'canonicals',
  })

  const noCanonicals = await project({ 'dist/index.html': page('/') })
  const { code, out } = await check(noCanonicals, ['--json'])
  expect(code).toBe(0)
  expect(JSON.parse(out).origin).toBeUndefined()
  expect((await check(noCanonicals)).out).toMatch(/Origin\s+unknown/)
})

test('an --origin that is not an absolute http or https URL is an input error', async () => {
  const { code, err } = await check(await project(), [fixture('astro-like'), '--origin', 'x.com'])

  expect(code).toBe(2)
  expect(err).toContain('--origin must be an absolute http or https URL')
})

test('detection takes the first of dist/client, dist, out, build, _site and public with an index.html', async () => {
  const folders = ['dist/client', 'dist', 'out', 'build', '_site', 'public']
  const root = await project(
    Object.fromEntries(folders.map((folder) => [`${folder}/index.html`, page()])),
  )

  for (const folder of folders) {
    const { code, out } = await check(root, ['--json'])
    expect(code).toBe(0)
    expect(JSON.parse(out).input).toEqual({ kind: 'folder', path: folder })
    await rm(join(root, folder), { recursive: true })
  }

  await mkdir(join(root, 'public'))
  await writeFile(join(root, 'public/favicon.svg'), '<svg/>')
  const { code, err } = await check(root)
  expect(code).toBe(2)
  expect(err).toContain('check: nothing to check.')
  expect(err).toContain('No build folder in dist/client, dist, out, build, _site or public')
})

test.each([
  ['@11ty/eleventy', '_site'],
  ['next', 'out'],
  ['astro', 'dist'],
])('detection looks first where %s writes its build, %s', async (dependency, folder) => {
  const root = await project({
    'package.json': JSON.stringify({ devDependencies: { [dependency]: '1.0.0' } }),
    'dist/client/index.html': page(),
    [`${folder}/index.html`]: page(),
  })

  const { code, out } = await check(root, ['--json'])
  expect(code).toBe(0)
  expect(JSON.parse(out).input).toEqual({ kind: 'folder', path: folder })
})

test.each(['http://localhost:4321', 'https://example.com/'])(
  'a URL target %s is an input error: check reads build folders for now',
  async (target) => {
    const { code, err } = await check(await project(), [target])

    expect(code).toBe(2)
    expect(err).toContain('check reads a build folder for now')
    expect(err).toContain('checking a running server comes later')
  },
)

test('a target that does not exist or is not a folder is an input error naming it', async () => {
  const root = await project({ 'notes.txt': 'not a folder' })

  const missing = await check(root, ['missing-build'])
  expect(missing.code).toBe(2)
  expect(missing.err).toBe(
    "check: the build folder missing-build does not exist. Build the site with your site's build command first, or set site.build in contentbit.config.ts to the folder its build writes.",
  )

  const file = await check(root, ['notes.txt'])
  expect(file.code).toBe(2)
  expect(file.err).toBe('check: notes.txt is not a folder.')
})

test('site.build resolves against the config file, not the current directory', async () => {
  const root = await project({
    'package.json': '{}',
    'contentbit.config.mjs': `export default { site: { build: 'web/out' } }`,
    'web/out/index.html': page('https://example.com/'),
  })

  const { code, out } = await check(join(root, 'web'), ['--json'])
  expect(code).toBe(0)
  expect(JSON.parse(out).input).toEqual({ kind: 'folder', path: 'web/out' })

  const missing = await project({
    'contentbit.config.mjs': `export default { site: { build: 'gone' } }`,
  })
  const { code: missingCode, err } = await check(missing)
  expect(missingCode).toBe(2)
  expect(err).toBe(
    "check: the build folder gone does not exist. Build the site with your site's build command first, or set site.build in contentbit.config.ts to the folder its build writes.",
  )
})

test('a folder passed from a monorepo root is checked with the config of the app around it', async () => {
  const root = await project({
    'package.json': JSON.stringify({ private: true }),
    'apps/web/package.json': '{}',
    'apps/web/contentbit.config.mjs': `export default { content: 'content/*.md', links: { routes: { content: '/{path}' } } }`,
    'apps/web/content/post.md': '# Post\n\nA [missing page](/gone/).\n',
    'apps/web/out/index.html': page(),
    'apps/web/out/post/index.html': page(
      'https://example.com/post/',
      '<h1>Post</h1><p>A <a href="/gone/">missing page</a>.</p>',
    ),
  })

  const { code, out, err } = await check(root, ['apps/web/out'])
  expect(code).toBe(1)
  expect(out).toMatch(/Markdown\s+1 file/)
  expect(out).toContain('content/post.md:3:18  The link /gone/ points to no built page')
  expect(err).toContain(
    `check: paths are relative to the project root, ${join('apps', 'web')}, not to the current folder.`,
  )
})

test('a configured build folder that holds no HTML page fails, and says how to build it', async () => {
  const root = await project({
    'package.json': JSON.stringify({ dependencies: { astro: '^5.0.0' } }),
    'contentbit.config.mjs': `export default { content: 'content/*.md', site: { build: 'dist' } }`,
    'content/post.md': '# Post\n',
    'dist/_astro/app.js': '',
  })

  const { code, out, err } = await check(root)
  expect(code).toBe(2)
  expect(out).toBe('')
  expect(err).toBe(
    'check: the build folder dist holds no HTML page. Build the site with astro build first, or set site.build in contentbit.config.ts to the folder its build writes.',
  )
})

test.each([
  [
    'next',
    'next.config.mjs',
    'export default { reactStrictMode: true }',
    "Set output: 'export' in next.config",
  ],
  [
    '@tanstack/react-start',
    'vite.config.ts',
    'export default defineConfig({ plugins: [tanstackStart()] })',
    'Turn on prerendering in vite.config',
  ],
  [
    'astro',
    'astro.config.mjs',
    "export default defineConfig({ output: 'server', adapter: node() })",
    "Set output: 'static' in astro.config",
  ],
])(
  'on a server-rendered %s site, a missing build folder fails and names the fix',
  async (dependency, configFile, config, fix) => {
    const root = await project({
      'package.json': JSON.stringify({ dependencies: { [dependency]: '1.0.0' } }),
      [configFile]: config,
      'contentbit.config.mjs': `export default { content: 'content/*.md', site: { build: 'out' } }`,
      'content/post.md': '# Post\n',
    })

    const { code, err } = await check(root)
    expect(code).toBe(2)
    expect(err).toContain('check: the build folder out does not exist.')
    expect(err).toContain('renders this site on a server')
    expect(err).toContain(fix)
  },
)

test('without a build, the Markdown checks run alone and a notice names the build command', async () => {
  const root = await project({
    'package.json': JSON.stringify({ devDependencies: { astro: '^5.0.0' } }),
    'contentbit.config.mjs': `export default { content: 'content/*.md', genericBlocks: true }`,
    'content/bad.md': unknownBlock,
    'content/loose.md': unmatchedClose,
  })

  const { code, out, err } = await check(root)
  expect(code).toBe(1)
  expect(out).toMatch(/Build\s+not found/)
  expect(out).toMatch(/Markdown\s+2 files/)
  expect(out).toContain('Markdown findings')
  expect(out).toContain('error validation CB_UNKNOWN_BLOCK')
  expect(out).toContain('content/bad.md:1:1')
  expect(out).toMatch(/Errors\s+1/)
  expect(out).toMatch(/Warnings\s+1/)
  expect(err).toBe(
    'check: no build folder was found, so only the Markdown checks ran. Build the site first with astro build, or pass its folder: contentbit check <folder>',
  )

  const json = await check(root, ['--json'])
  const result = JSON.parse(json.out)
  expect(result).toMatchObject({
    input: {
      kind: 'none',
      searched: ['dist', 'dist/client', 'out', 'build', '_site', 'public'],
    },
    summary: { pages: 0, errors: 1, warnings: 1 },
    pages: [],
    content: { files: 2 },
  })
})

test.each([
  [{ dependencies: { next: '16.0.0' } }, 'next build'],
  [{ devDependencies: { '@11ty/eleventy': '3.0.0' } }, 'eleventy'],
  [{}, "your site's build command"],
])(
  'the no-build notice reads the build command from package.json %j',
  async (manifest, command) => {
    const root = await project({
      'package.json': JSON.stringify(manifest),
      'contentbit.config.mjs': `export default { content: 'content/*.md' }`,
      'content/post.md': 'Prose.\n',
    })

    const { code, err } = await check(root)
    expect(code).toBe(0)
    expect(err).toContain(`Build the site first with ${command}, or pass its folder`)
  },
)

test('warnings exit 0 unless --strict; errors exit 1', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md', genericBlocks: true }`,
    'content/loose.md': unmatchedClose,
    'dist/index.html': page('https://example.com/'),
  })

  const loose = await check(root, ['--json'])
  expect(loose.code).toBe(0)
  expect(JSON.parse(loose.out)).toMatchObject({
    summary: { pages: 1, errors: 0, warnings: 1 },
    content: { files: 1 },
  })
  expect((await check(root, ['--strict'])).code).toBe(1)

  await writeFile(join(root, 'content/bad.md'), unknownBlock)
  expect((await check(root)).code).toBe(1)
})

test("block findings come only from a project that defines blocks, so another tool's directives are fine", async () => {
  const aside =
    '# Salt\n\n:::note\nUse fine salt.\n:::\n\n:::tip[Keep it dry]\nStore it sealed.\n:::\n'
  const codes = async (config: string) => {
    const root = await project({
      'contentbit.config.mjs': `export default { content: 'content/*.md'${config} }`,
      'content/salt.md': aside,
      'blocks.mjs': 'export default []\n',
    })
    const { code, out } = await check(root, ['--json'])
    return [code, JSON.parse(out).content.findings.map((finding: { code: string }) => finding.code)]
  }

  expect(await codes('')).toEqual([0, []])
  expect(await codes(', genericBlocks: true')).toEqual([
    1,
    ['CB_UNKNOWN_BLOCK', 'CB_UNMATCHED_CLOSE'],
  ])
  expect(await codes(", registry: './blocks.mjs'")).toEqual([
    1,
    ['CB_UNKNOWN_BLOCK', 'CB_UNMATCHED_CLOSE'],
  ])

  const root = await project({ 'dist/index.html': page('https://example.com/') })
  for (const flag of ['--registry', '--no-generic-blocks']) {
    const { code, err } = await check(root, [flag, ...(flag === '--registry' ? ['x.mjs'] : [])])
    expect(code).toBe(2)
    expect(err).toContain(`Unknown option '${flag}'`)
  }
})

test('--strict-seo fails on SEO warnings, which exit 0 without it, and --no-seo turns them off', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md', seo: './seo.mjs' }`,
    'seo.mjs': `export default {
      pageTypes: {
        alternative: { requiredSections: [{ id: 'alternatives', headings: ['Best alternatives'] }] },
      },
    }`,
    'content/page.md': '---\nslug: page\ntype: alternative\n---\n\n# Ahrefs alternatives\n',
  })
  const seo = (out: string) =>
    JSON.parse(out).content.findings.filter(({ source }: { source: string }) => source === 'seo')

  const loose = await check(root, ['--json'])
  expect(loose.code).toBe(0)
  expect(seo(loose.out)).toMatchObject([{ severity: 'warning', code: 'CB_SEO_SECTION_MISSING' }])
  expect((await check(root, ['--strict-seo'])).code).toBe(1)

  const off = await check(root, ['--json', '--strict-seo', '--no-seo'])
  expect(off.code).toBe(0)
  expect(seo(off.out)).toEqual([])
})

test('check reports a page type the SEO config does not define, and the frontmatter and blocks a page type requires', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md', seo: './seo.mjs' }`,
    'seo.mjs': `export default {
      pageTypes: { recipe: { requiredFrontmatter: ['author'], requiredBlocks: ['steps'] } },
    }`,
    'content/bread.md': '---\nslug: bread\ntype: recipe\n---\n\n# Bread\n',
    'content/rye.md':
      '---\nslug: rye\ntype: recipe\nauthor: Ana\n---\n\n# Rye\n\n:::steps\n1. Mix\n2. Bake\n:::\n',
    'content/news.md': '---\nslug: news\ntype: news\n---\n\n# News\n',
  })

  const result = await check(root, ['--json'])
  expect(result.code).toBe(0)
  expect(
    JSON.parse(result.out)
      .content.findings.filter(({ source }: { source: string }) => source === 'seo')
      .map(({ file, code, severity }: Record<string, string>) => [file, code, severity]),
  ).toEqual([
    ['content/bread.md', 'CB_SEO_BLOCK_REQUIRED', 'warning'],
    ['content/bread.md', 'CB_SEO_FRONTMATTER_MISSING', 'warning'],
    ['content/news.md', 'CB_SEO_TYPE_UNKNOWN', 'warning'],
  ])
  expect((await check(root, ['--strict-seo'])).code).toBe(1)
})

test("the SEO config's link minimums count content links on the built pages only, and --strict-seo fails on them", async () => {
  const guide = (slug: string, linksTo: string) =>
    `---\nslug: ${slug}\ntitle: ${slug}\ntype: guide\nlinksTo: [${linksTo}]\n---\n\n# ${slug}\n`
  const built = (slug: string, nav: string, content: string) =>
    `<title>${slug}</title><meta name="description" content="${slug}."><link rel="canonical" href="https://example.com/guides/${slug}/"><header><nav><a href="/guides/${nav}/">${nav}</a></nav></header><main><h1>${slug}</h1>${content}</main>`
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', seo: './seo.mjs', links: { routes: { 'content/guides': '/guides/{slug}/' } } }`,
    'seo.mjs': 'export default { pageTypes: { guide: { minIncomingLinks: 1 } } }',
    // Only the built pages say a links to b, and only the frontmatter says b links to a.
    'content/guides/a.md': guide('a', ''),
    'content/guides/b.md': guide('b', 'a'),
    'content/notes/c.md': guide('c', 'a'),
    'dist/index.html': page('https://example.com/'),
    'dist/guides/a/index.html': built('a', 'b', '<p>See <a href="/guides/b/">b</a>.</p>'),
    'dist/guides/b/index.html': built('b', 'a', '<p>Only the nav links to a.</p>'),
  })
  const contract = (out: string) => {
    const { findings, content } = JSON.parse(out)
    return [
      ...findings
        .filter(({ code }: { code: string }) => code.includes('LINKS_MIN'))
        .map(({ code, origin }: { code: string; origin: { page: string } }) => [origin.page, code]),
      ...content.findings
        .filter(({ source }: { source: string }) => source === 'seo')
        .map(({ file, code }: { file: string; code: string }) => [file, code]),
    ]
  }

  const result = await check(root, ['--json'])
  expect(result.code).toBe(0)
  expect(contract(result.out)).toEqual([['/guides/a/', 'CB_PAGE_INCOMING_LINKS_MIN']])

  const strict = await check(root, ['--json', '--strict-seo'])
  expect(contract(strict.out)).toEqual(contract(result.out))
  expect(strict.code).toBe(1)
})

test('frontmatter links give no finding: translations share a key, and linksTo names nothing check reads', async () => {
  const built = (path: string, title: string, main: string) =>
    `<title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://example.com${path}"><main><h1>${title}</h1>${main}</main>`
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/en': '/{slug}/', 'content/fr': '/fr/{slug}/' } } }`,
    'content/en/salt.md':
      '---\nslug: salt\nkey: salt\nlocale: en\ntitle: Salt\nlinksTo: [pepper]\n---\n\n# Salt\n',
    'content/fr/sel.md': '---\nslug: sel\nkey: salt\nlocale: fr\ntitle: Sel\n---\n\n# Sel\n',
    'dist/index.html': built('/', 'Home', '<a href="/salt/">Salt</a> <a href="/fr/sel/">Sel</a>'),
    'dist/salt/index.html': built('/salt/', 'Salt', '<p>Fine salt.</p>'),
    'dist/fr/sel/index.html': built('/fr/sel/', 'Sel', '<p>Sel fin.</p>'),
  })

  const { code, out } = await check(root, ['--json'])
  expect(code).toBe(0)
  expect(JSON.parse(out)).toMatchObject({ findings: [], content: { files: 2, findings: [] } })

  const flag = await check(root, ['--link-resolve', 'same-locale-key'])
  expect(flag.code).toBe(2)
  expect(flag.err).toContain("Unknown option '--link-resolve'")
})

test('the SEO config is read only when a Markdown file matches, so a site without Markdown needs none', async () => {
  const root = await project({
    'package.json': '{}',
    'contentbit.config.mjs': `export default { content: ['content/**/*.md'], seo: './seo.config.ts', site: { build: 'dist' } }`,
    'dist/index.html': page('https://example.com/'),
  })

  const { code, out, err } = await check(root, ['--json'])
  expect(err).toBe('')
  expect(code).toBe(0)
  const report = JSON.parse(out)
  expect(report.summary.pages).toBe(1)
  expect(report.content).toBeUndefined()
})

test('check never nags about blocks: a long document without one and a short section are fine', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md' }`,
    'content/post.md': `# Post\n\n${'Plain prose. '.repeat(150)}\n\n## Deploy\n\nShip it.\n`,
  })

  const { code, out } = await check(root, ['--json'])
  expect(code).toBe(0)
  expect(JSON.parse(out).content.findings).toEqual([])

  const flag = await check(root, ['--min-section-words', '3'])
  expect(flag.code).toBe(2)
  expect(flag.err).toContain("Unknown option '--min-section-words'")
})

test('a Claude Code skill older than the one the CLI ships is a warning', async () => {
  const root = await project({
    'package.json': '{"name":"docs"}\n',
    'contentbit.config.mjs': `export default { content: '*.md' }`,
    'post.md': 'Plain prose with enough shape to be valid.\n',
    '.claude/skills/contentbit-author/SKILL.md': '---\nname: contentbit-author\nversion: 1\n---\n',
  })

  const { code, out } = await check(root)
  expect(code).toBe(0)
  expect(out).toContain('warning agents CB_SKILL_DRIFT')
  expect(out).toContain('contentbit-author skill is stale')
  expect(out).toContain('Re-run contentbit agents')
  expect((await check(root, ['--strict'])).code).toBe(1)
})

test('a stale Claude Code skill is a warning on a site without Markdown too', async () => {
  const root = await project({
    'package.json': '{"name":"site"}\n',
    'dist/index.html': page('https://example.com/'),
    '.claude/skills/contentbit-author/SKILL.md': '---\nname: contentbit-author\nversion: 1\n---\n',
  })

  const { out } = await check(root)
  expect(out).toContain('CB_SKILL_DRIFT')
})

test('--seo-config resolves against the shell folder when check is given a build folder of another project', async () => {
  const root = await project({
    'app/package.json': '{"name":"app"}\n',
    'app/contentbit.config.mjs': `export default { content: 'content/*.md' }`,
    'app/content/a.md': '---\ntitle: A\n---\n\n# A\n',
    'app/dist/index.html': page('https://example.com/'),
    'app/seo.mjs': `export default { pageTypes: { guide: {} } }`,
  })

  const { err } = await check(root, ['app/dist', '--seo-config', 'app/seo.mjs'])
  expect(err).not.toContain('Cannot find module')
})

test('a link to a noindex page is a suggestion, so a footer link to a legal page passes --strict', async () => {
  const root = await project({
    'dist/index.html': page(
      'https://example.com/',
      '<h1>Home</h1><footer><a href="/legal/">Legal</a></footer>',
    ),
    'dist/legal/index.html':
      '<!doctype html><html><head><title>Legal</title><meta name="robots" content="noindex"></head><body><h1>Legal</h1></body></html>',
  })

  const { code, out } = await check(root, ['--strict'])

  expect(out).toContain('info CB_LINK_NOINDEX_TARGET')
  expect(code).toBe(0)
})

const withCheckSettings = (settings: string, content = "'content/*.md'") =>
  `export default { content: ${content}, links: { routes: { content: '/{path}/' } }, check: ${settings} }`

const navSite = {
  'content/a.md': '---\ntitle: Page a\n---\n\nSee the [old menu](/old-menu/).\n',
  'content/legal.md': '---\ntitle: Legal\n---\n\n# Legal\n\n#### Article 1\n\nText.\n',
  'dist/index.html':
    '<html lang="en"><head><title>Home</title><meta name="description" content="Home."><link rel="canonical" href="https://example.com/"><link rel="alternate" hreflang="en" href="https://example.com/"><link rel="alternate" hreflang="fr" href="https://example.com/fr/"></head><body><h1>Home</h1></body></html>',
  'dist/fr/index.html':
    '<html lang="fr"><head><title>Accueil</title><meta name="description" content="Accueil."><link rel="canonical" href="https://example.com/fr/"><link rel="alternate" hreflang="en" href="https://example.com/"><link rel="alternate" hreflang="fr" href="https://example.com/fr/"></head><body><h1>Accueil</h1></body></html>',
  ...Object.fromEntries(
    ['a', 'b', 'c'].map((name) => [
      `dist/${name}/index.html`,
      `<title>Page ${name}</title><meta name="description" content="Page ${name}."><link rel="canonical" href="https://example.com/${name}/"><nav><a class="nav" href="/shop/">Shop</a></nav><main><h1>Page ${name}</h1>${name === 'a' ? '<p>See the <a href="/old-menu/">old menu</a>.</p>' : ''}</main>`,
    ]),
  ),
  'dist/legal/index.html':
    '<title>Legal</title><link rel="canonical" href="https://example.com/legal/"><main><h1>Legal</h1><h4>Article 1</h4><p>Text.</p></main>',
}

test('check.severity gives a code another severity or turns it off, and the report counts what it ignored', async () => {
  const root = await project({ ...navSite, 'contentbit.config.mjs': withCheckSettings('{}') })
  const before = JSON.parse((await check(root, ['--json'])).out)
  expect(before.summary).toEqual({ pages: 6, errors: 2, warnings: 3, ignored: 0 })

  await writeFile(
    join(root, 'contentbit.config.mjs'),
    withCheckSettings(
      "{ severity: { CB_SITE_HREFLANG_X_DEFAULT_MISSING: 'off', CB_PAGE_DESCRIPTION_MISSING: 'error', CB_HEADING_LEVEL_SKIPPED: 'info' } }",
    ),
  )
  const { code, out } = await check(root)
  expect(code).toBe(1)
  expect(out).not.toContain('CB_SITE_HREFLANG_X_DEFAULT_MISSING')
  expect(out).toContain('error CB_PAGE_DESCRIPTION_MISSING  1 finding on 1 page')
  expect(out).toContain('1. info integrity CB_HEADING_LEVEL_SKIPPED')
  expect(out).toMatch(
    /Errors\s+3\n\s+Warnings\s+0\n\s+Ignored\s+1 finding, by check\.severity and check\.ignore/,
  )
  const after = JSON.parse((await check(root, ['--json'])).out)
  expect(after.summary).toEqual({ pages: 6, errors: 3, warnings: 0, ignored: 1 })
  expect(
    after.findings.find(
      (finding: { code: string }) => finding.code === 'CB_PAGE_DESCRIPTION_MISSING',
    ),
  ).toMatchObject({ severity: 'error' })
})

test('--strict fails on the warnings left after the check settings, so a code set to info never fails it', async () => {
  const root = await project({
    ...navSite,
    'contentbit.config.mjs': withCheckSettings(
      "{ severity: { CB_LINK_PAGE_MISSING: 'off', CB_SITE_HREFLANG_X_DEFAULT_MISSING: 'info', CB_PAGE_DESCRIPTION_MISSING: 'info', CB_HEADING_LEVEL_SKIPPED: 'info' } }",
    ),
  })

  const { code, out } = await check(root, ['--strict'])
  expect(code).toBe(0)
  expect(out).toContain('info CB_SITE_HREFLANG_X_DEFAULT_MISSING  link[rel=alternate] on 2 pages')
  expect(out).toMatch(/Errors\s+0\n\s+Warnings\s+0\n\s+Ignored\s+2 findings/)
})

test('an ignore entry matches findings by page, Markdown file or target, and a template finding keeps the pages left', async () => {
  const root = await project({
    ...navSite,
    'contentbit.config.mjs': withCheckSettings(`{ ignore: [
      { code: 'CB_LINK_PAGE_MISSING', pages: ['/a', '/b/'], reason: 'Old pages.' },
      { code: ['CB_HEADING_LEVEL_SKIPPED'], files: 'content/legal.*' },
    ] }`),
  })

  const { out } = await check(root)
  expect(out).toContain('error CB_LINK_PAGE_MISSING  1 finding on 1 page')
  expect(out).toContain('/c/  The link /shop/ points to no built page')
  expect(out).not.toContain('nav a.nav on')
  expect(out).not.toContain('CB_HEADING_LEVEL_SKIPPED')
  // The ignored nav links on /a/ and /b/ count once, as the template finding check would report.
  expect(JSON.parse((await check(root, ['--json'])).out).summary).toMatchObject({
    errors: 1,
    ignored: 3,
  })

  await writeFile(
    join(root, 'contentbit.config.mjs'),
    withCheckSettings(
      "{ ignore: [{ code: 'CB_LINK_PAGE_MISSING', targets: ['/shop/**', '/old-menu'] }] }",
    ),
  )
  const byTarget = JSON.parse((await check(root, ['--json'])).out)
  expect(byTarget.findings.map(({ code }: { code: string }) => code)).not.toContain(
    'CB_LINK_PAGE_MISSING',
  )
  expect(byTarget.summary).toMatchObject({ errors: 0, ignored: 2 })
})

test('an ignore entry that matches no finding is a warning at the config, which --strict fails on', async () => {
  const root = await project({
    ...navSite,
    'contentbit.config.mjs': withCheckSettings(`{
      severity: { CB_LINK_PAGE_MISSING: 'off', CB_SITE_HREFLANG_X_DEFAULT_MISSING: 'off', CB_PAGE_DESCRIPTION_MISSING: 'off', CB_HEADING_LEVEL_SKIPPED: 'off' },
      ignore: [{ code: 'CB_PAGE_TITLE_DUPLICATE', pages: '/fr/**', reason: 'The French pages once shared a title.' }],
    }`),
  })

  const { code, out } = await check(root)
  expect(code).toBe(0)
  expect(out).toContain(
    [
      'Config findings',
      '  1. warning config CB_CONFIG_IGNORE_UNUSED',
      '     at contentbit.config.mjs',
      '     check.ignore[0] matches no finding: CB_PAGE_TITLE_DUPLICATE on pages /fr/**. Its reason: The French pages once shared a title.',
    ].join('\n'),
  )
  expect(out).toMatch(/Warnings\s+1/)
  expect((await check(root, ['--strict'])).code).toBe(1)
  const report = JSON.parse((await check(root, ['--json'])).out)
  expect(report.configFindings).toEqual([
    expect.objectContaining({
      code: 'CB_CONFIG_IGNORE_UNUSED',
      severity: 'warning',
      file: 'contentbit.config.mjs',
    }),
  ])

  await rm(join(root, 'dist'), { recursive: true })
  const withoutBuild = await check(root)
  expect(withoutBuild.out).not.toContain('CB_CONFIG_IGNORE_UNUSED')
})

test('an unknown finding code or field in the check settings is a config error that names the closest one', async () => {
  const root = await project({
    ...navSite,
    'contentbit.config.mjs': withCheckSettings("{ severity: { CB_PAGE_TITLE_MISING: 'off' } }"),
  })
  const code = await check(root)
  expect(code.code).toBe(2)
  expect(code.err).toMatch(
    /^Contentbit config "check.severity" names CB_PAGE_TITLE_MISING, which check does not report: .*contentbit\.config\.mjs\. Did you mean CB_PAGE_TITLE_MISSING\?$/,
  )

  await writeFile(
    join(root, 'contentbit.config.mjs'),
    withCheckSettings("{ ignore: [{ code: 'CB_LINK_PAGE_MISSING', page: '/shop/' }] }"),
  )
  const field = await check(root)
  expect(field.code).toBe(2)
  expect(field.err).toMatch(/"check.ignore\[0\]" has no field "page": .*\. Did you mean "pages"\?$/)
})

test('a frontmatter link code, which validate reports and check does not, is a config error in the check settings', async () => {
  const root = await project({
    'contentbit.config.mjs': withCheckSettings(
      "{ ignore: [{ code: ['CB_LINK_PAGE_MISSING', 'CB_LINK_ORPHAN'], files: 'content/bread.md' }] }",
    ),
    'content/bread.md': '---\nslug: bread\ntitle: Bread\n---\n\n# Bread\n',
    'dist/index.html': page('https://example.com/'),
  })

  const result = await check(root)
  expect(result.code).toBe(2)
  expect(result.err).toMatch(
    /^Contentbit config "check.ignore\[0\].code" names CB_LINK_ORPHAN, which check does not report: /,
  )
})

test('--watch cannot be combined with --json', async () => {
  const { code, out, err } = await check(await project(), ['--watch', '--json'])

  expect(code).toBe(2)
  expect(out).toBe('')
  expect(err).toBe('check: --watch cannot be combined with --json.')
})

test('--watch reruns after a content file appears in a new nested folder, and Ctrl+C stops it', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md' }`,
    'content/current.md': '# Current\n',
  })

  const { code, reports } = await watchUntil(
    root,
    async () => {
      await mkdir(join(root, 'content/new-section'))
      await writeFile(join(root, 'content/new-section/new.md'), '# New\n')
    },
    (report) => /Markdown\s+2 files/.test(report),
  )
  expect(code).toBe(0)
  expect(reports[0]).toMatch(/Markdown\s+1 file\b/)
})

test('--watch reruns after a page in the build folder changes', async () => {
  const root = await project({ 'dist/index.html': page('https://example.com/') })

  const { reports } = await watchUntil(
    root,
    () =>
      writeFile(
        join(root, 'dist/index.html'),
        page('https://example.com/', '<h1>Home</h1><a href="/gone/">Gone</a>'),
      ),
    (report) => report.includes('error CB_LINK_PAGE_MISSING'),
  )
  expect(reports[0]).not.toContain('Built-page findings')
})

test('--watch reruns with an edited registry', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/*.md', registry: './blocks/registry.mjs' }`,
    'content/post.md': ':::shout\nHEY\n:::\n',
    'blocks/registry.mjs': 'export default []\n',
  })

  const { reports } = await watchUntil(
    root,
    async () => {
      await writeFile(
        join(root, 'blocks/registry.mjs'),
        `import { defineBlock, markdownBody } from "${coreUrl}";
export default [defineBlock({ name: "shout", description: "Shouts.", content: markdownBody() })];
`,
      )
      await writeFile(join(root, 'content/post.md'), ':::shout\nHEY THERE\n:::\n')
    },
    (report) => /Errors\s+0/.test(report),
  )
  expect(reports[0]).toContain('CB_UNKNOWN_BLOCK')
  expect(reports.at(-1)).not.toContain('CB_UNKNOWN_BLOCK')
})

test('nothing to check is an input error', async () => {
  const { code, out, err } = await check(await project())

  expect(code).toBe(2)
  expect(out).toBe('')
  expect(err).toContain('check: nothing to check.')
})
