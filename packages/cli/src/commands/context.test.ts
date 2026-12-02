import { mkdir, realpath, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { expect, test } from 'vitest'

import { run } from '../run.js'
import { fakeIo } from '../run.test.js'
import { tempDir } from '../../../../test/temp-dir.js'

async function project(files: Record<string, string>): Promise<string> {
  const root = await realpath(await tempDir('cb-context-'))
  for (const [name, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true })
    await writeFile(join(root, name), content, 'utf8')
  }
  return root
}

async function context(cwd: string, args: string[] = []) {
  const io = fakeIo()
  const previous = process.cwd()
  process.chdir(cwd)
  try {
    const code = await run(['context', ...args], io)
    return { code, out: io.out.join('\n'), err: io.err.join('\n') }
  } finally {
    process.chdir(previous)
  }
}

const page = (title: string, main: string, path = '/') =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://bakery.example${path}"></head><body><header><a href="/">Home</a><a href="/about/">About</a></header><main>${main}</main></body></html>`

const bakery = {
  'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}/' } } }`,
  'content/blog/sourdough.md':
    '---\nslug: sourdough\nkey: bread/sourdough\ntitle: Sourdough\nkeywords:\n  primary: Sourdough bread\n---\n\n# Sourdough\n\nFlour and water.\n',
  'content/blog/rye.md':
    '---\nslug: rye\ntitle: Rye\nkeywords:\n  primary: sourdough  BREAD\n---\n\n# Rye\n\nRye flour.\n',
  'content/blog/unbuilt.md': '---\nslug: unbuilt\ntitle: Unbuilt\n---\n\n# Unbuilt\n\nText.\n',
  'content/blog/draft.md': '---\nslug: draft\ntitle: Draft\ndraft: true\n---\n\n# Draft\n\nText.\n',
  'content/notes.md': '---\ntitle: Notes\n---\n\n# Notes\n\nText.\n',
  'dist/index.html': page(
    'Bakery',
    '<h1>Bakery</h1><p>Start with <a href="/blog/sourdough/">our sourdough</a>.</p>',
  ),
  'dist/blog/sourdough/index.html': page(
    'Sourdough',
    '<h1 id="sourdough">Sourdough</h1><p>Flour and water. Then <a href="/blog/rye/#rye">rye</a>.</p>',
    '/blog/sourdough/',
  ),
  'dist/blog/rye/index.html': page(
    'Rye',
    '<h1 id="rye">Rye</h1><p>Rye flour, like <a href="/blog/sourdough/">sourdough</a>.</p>',
    '/blog/rye/',
  ),
  'dist/about/index.html': page(
    'About',
    '<h1>About</h1><p>Only the header links here.</p>',
    '/about/',
  ),
}

test('with no target, context prints the site: its pages, competing keywords and unlinked pages', async () => {
  const root = await project(bakery)

  const { code, out, err } = await context(root)
  expect(code).toBe(0)
  expect(err).toBe('')
  expect(out).toContain('- Build: dist, 4 pages')
  expect(out).toContain('- Origin: https://bakery.example (inferred from canonicals)')
  expect(out).toContain('- Markdown: 5 files, 2 with a built page')
  expect(out).toContain(
    '| /blog/sourdough/ | Sourdough | content/blog/sourdough.md |  | Sourdough bread | 6 | 2 | 0 |',
  )
  expect(out).toContain(
    '1 primary keyword, 1 declared by more than one page:\n\n- sourdough BREAD: /blog/rye/, /blog/sourdough/',
  )
  expect(out).toContain(
    '1 indexable page other than the home page has no content link from another page:\n\n- /about/',
  )
})

test('--json prints the versioned site context and nothing else, with paths relative to the project', async () => {
  const root = await project(bakery)

  const { code, out, err } = await context(root, ['--json'])
  expect(code).toBe(0)
  expect(err).toBe('')
  const result = JSON.parse(out)
  expect(result).toMatchObject({
    schemaVersion: 'contentbit.site-context.v1',
    build: 'dist',
    origin: { url: 'https://bakery.example', source: 'canonicals' },
    keywords: [{ keyword: 'sourdough BREAD', pages: ['/blog/rye/', '/blog/sourdough/'] }],
    unlinked: ['/about/'],
  })
  expect(result.pages[0]).toEqual({
    path: '/',
    title: 'Bakery',
    words: 5,
    linksIn: { content: 0, layout: 3 },
  })
})

test.each([
  ['a page path', '/blog/sourdough/'],
  ['a page path without its trailing slash', '/blog/sourdough'],
  ['a URL on the origin', 'https://bakery.example/blog/sourdough/'],
  ['a Markdown file relative to the current folder', 'content/blog/sourdough.md'],
  ['a page key', 'bread/sourdough'],
  ['a page slug', 'sourdough'],
])('%s names the page whose context to print', async (_, target) => {
  const root = await project(bakery)

  const { code, out, err } = await context(root, [target])
  expect(code).toBe(0)
  expect(err).toBe('')
  expect(out).toMatch(/^# Page context: \/blog\/sourdough\/\n/)
  expect(out).toContain('- Source: content/blog/sourdough.md, route /blog/sourdough/')
})

test('the source route is the path the build serves, whatever slashes the page route has', async () => {
  const root = await project({
    ...bakery,
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}' } } }`,
  })

  const { out } = await context(root, ['/blog/sourdough/'])
  expect(out).toContain('- Source: content/blog/sourdough.md, route /blog/sourdough/\n')
  const json = JSON.parse((await context(root, ['/blog/sourdough/', '--json'])).out)
  expect(json.source).toEqual({ file: 'content/blog/sourdough.md', route: '/blog/sourdough/' })
})

test('a Markdown file resolves against the current folder, not the project root', async () => {
  const root = await project(bakery)

  const { code, out } = await context(join(root, 'content'), ['blog/rye.md'])
  expect(code).toBe(0)
  expect(out).toMatch(/^# Page context: \/blog\/rye\/\n/)
})

test('a Markdown file name, or the end of its path, names the one file that has it', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/posts': '/blog/{path}/', 'content/guides': '/guides/{path}/' } } }`,
    'content/posts/lac-blanc.md': '---\ntitle: Lac Blanc\n---\n\n# Lac Blanc\n',
    'content/posts/index.md': '---\ntitle: Posts\n---\n\n# Posts\n',
    'content/guides/index.md': '---\ntitle: Guides\n---\n\n# Guides\n',
    'dist/index.html': page('Home', '<h1>Home</h1>'),
    'dist/blog/lac-blanc/index.html': page('Lac Blanc', '<h1>Lac Blanc</h1>', '/blog/lac-blanc/'),
  })

  for (const target of ['lac-blanc.md', 'posts/lac-blanc.md']) {
    const { code, out } = await context(root, [target])
    expect(code, target).toBe(0)
    expect(out).toMatch(/^# Page context: \/blog\/lac-blanc\/\n/)
  }
  expect(await context(root, ['index.md'])).toMatchObject({
    code: 2,
    err: 'context: index.md names 2 Markdown files: content/guides/index.md, content/posts/index.md. Pass the path of one of them.',
  })
  expect((await context(root, ['lac-blanc'])).err).toBe(
    'context: no built page, Markdown file, key or slug matches lac-blanc. Did you mean "lac-blanc.md"?',
  )
})

test('on a page with a main element, the outline holds the headings inside it, and its sections add up to the total', async () => {
  const root = await project({
    'dist/index.html':
      '<!doctype html><html lang="en"><head><title>Guide</title></head><body><nav><a href="/">Home</a></nav><article role="main"><h1>Guide</h1><p>One two.</p><h2 id="steps">Steps</h2><p>Three.</p></article><div class="toc"><h3 id="toc-title">On this page</h3><a href="#steps">Steps</a></div></body></html>',
  })

  const { out } = await context(root, ['/'])
  expect(out).toContain(
    '## Outline, 5 words\n\n- h1 Guide, 3 words\n  One two.\n  - h2 Steps #steps, 2 words\n    Three.\n\n## Links in',
  )
})

test('a page context says what the page serves, declares and says, and how it links', async () => {
  const root = await project(bakery)

  const { out } = await context(root, ['/blog/sourdough/'])
  expect(out).toContain('- URL: https://bakery.example/blog/sourdough/')
  expect(out).toContain('## Served\n\n- Title: Sourdough\n- Description: Sourdough.')
  expect(out).toContain('## Declared\n\n- Title: Sourdough')
  expect(out).toContain('- Primary keyword: Sourdough bread')
  expect(out).toContain(
    '## Outline, 6 words\n\n- h1 Sourdough #sourdough, 6 words\n  Flour and water. Then rye.',
  )
  expect(out).toContain(
    [
      '## Links in',
      '',
      '2 links from content on other pages, 0 from the layout.',
      '',
      'From content:',
      '- / "our sourdough"',
      '- /blog/rye/ "sourdough"',
    ].join('\n'),
  )
  expect(out).toContain('- "rye" to /blog/rye/#rye')

  const { out: home } = await context(root, ['/'])
  expect(home).toContain(
    'From the layout:\n- "Home" on 3 pages: /about/, /blog/rye/, /blog/sourdough/',
  )
})

test('a page context reports what check reports: its links come from the built pages only', async () => {
  const root = await project({
    ...bakery,
    'contentbit.seo.config.ts': `export default {
      pageTypes: { recipe: { minIncomingLinks: 1 } },
      pageDefaults: [{ pathPrefix: 'content/blog/', type: 'recipe' }],
    }`,
  })

  const result = JSON.parse((await context(root, ['/blog/sourdough/', '--json'])).out)
  expect(
    result.linksIn.filter(({ placement }: { placement: string }) => placement === 'content'),
  ).toHaveLength(2)
  expect(result.findings).toEqual([])
  expect(result.contentFindings).toEqual([])
  expect(result.contract.acceptanceChecks).toEqual(['At least 1 other page links to the document.'])
  expect(result.contract).not.toHaveProperty('findings')
  expect(result.contract.target).not.toHaveProperty('linkedFrom')
})

test("a page context's contract holds what the page type asks, with the fields that name each page", async () => {
  const root = await project({
    ...bakery,
    'content/blog/sourdough.md':
      '---\nslug: sourdough\nkey: bread/sourdough\ntitle: Sourdough\nreviewer: Anna\nlinksTo: [rye, about]\nkeywords:\n  primary: Sourdough bread\n---\n\n# Sourdough\n\nFlour and water.\n',
    'contentbit.seo.config.ts': `export default {
      pageTypes: { recipe: { requiredLinksTo: ['rye'] } },
      pageDefaults: [{ pathPrefix: 'content/blog/', type: 'recipe' }],
      pages: { focaccia: { type: 'recipe', title: 'Focaccia' } },
    }`,
  })

  const { out } = await context(root, ['/blog/sourdough/'])
  expect(out).toContain('- Document links to rye.')
  expect(out).not.toContain('Planned links')
  expect(out).toContain('Related pages: Focaccia (planned), Rye, Unbuilt.')

  const { contract } = JSON.parse((await context(root, ['/blog/sourdough/', '--json'])).out)
  expect(contract.schemaVersion).toBe('contentbit.seo.brief.v2')
  expect(contract.requiredLinksTo).toEqual(['rye'])
  expect(contract.target).toEqual({
    id: 'bread/sourdough',
    source: 'existing',
    path: 'content/blog/sourdough.md',
    key: 'bread/sourdough',
    slug: 'sourdough',
    title: 'Sourdough',
    type: 'recipe',
  })
  expect(contract.relatedPages).toEqual([
    { id: 'focaccia', source: 'planned', key: 'focaccia', title: 'Focaccia', type: 'recipe' },
    {
      id: 'rye',
      source: 'existing',
      path: 'content/blog/rye.md',
      slug: 'rye',
      title: 'Rye',
      type: 'recipe',
    },
    {
      id: 'unbuilt',
      source: 'existing',
      path: 'content/blog/unbuilt.md',
      slug: 'unbuilt',
      title: 'Unbuilt',
      type: 'recipe',
    },
  ])
})

test('a page context in JSON gives paths relative to the project, and a template finding as this page has it', async () => {
  const built = (path: string, title: string) =>
    `<title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://bakery.example${path}"><header><nav><a class="menu" href="/gone${path}">Old</a></nav></header><main><h1>${title}</h1></main>`
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/blog': '/blog/{slug}/' } } }`,
    'content/blog/sourdough.md': '---\nslug: sourdough\ntitle: Sourdough\n---\n\n# Sourdough\n',
    'dist/index.html': built('/', 'Bakery'),
    'dist/blog/sourdough/index.html': built('/blog/sourdough/', 'Sourdough'),
    'dist/blog/rye/index.html': built('/blog/rye/', 'Rye'),
  })

  const result = JSON.parse((await context(root, ['/blog/sourdough/', '--json'])).out)
  expect(result.source).toEqual({ file: 'content/blog/sourdough.md', route: '/blog/sourdough/' })
  expect(result.findings).toMatchObject([
    {
      code: 'CB_LINK_PAGE_MISSING',
      origin: { kind: 'template', pages: ['/', '/blog/rye/', '/blog/sourdough/'] },
      message:
        'nav a.menu gives this finding on 3 pages, so the layout or a shared component renders it. On this page: /gone/blog/sourdough/.',
    },
  ])

  const { out } = await context(root, ['/blog/sourdough/'])
  expect(out).toContain('On this page: /gone/blog/sourdough/.')
  expect(out).not.toContain('On /:')
})

test('a page context leaves out the findings the check settings ignore, as check does', async () => {
  const built = (path: string, title: string) =>
    `<title>${title}</title><meta name="description" content="${title}."><link rel="canonical" href="https://bakery.example${path}"><header><nav><a class="menu" href="/gone${path}">Old</a></nav></header><main><h1>${title}</h1></main>`
  const root = await project({
    'contentbit.config.mjs': `export default {
      content: 'content/**/*.md',
      links: { routes: { 'content/blog': '/blog/{slug}/' } },
      check: { ignore: [
        { code: 'CB_LINK_PAGE_MISSING', pages: '/blog/rye/' },
        { code: 'CB_HEADING_LEVEL_SKIPPED', files: 'content/blog/*.md' },
      ] },
    }`,
    'content/blog/sourdough.md':
      '---\nslug: sourdough\ntitle: Sourdough\n---\n\n# Sourdough\n\n### Starter\n\nText.\n',
    'dist/index.html': built('/', 'Bakery'),
    'dist/blog/sourdough/index.html': built('/blog/sourdough/', 'Sourdough'),
    'dist/blog/rye/index.html': built('/blog/rye/', 'Rye'),
  })

  const sourdough = JSON.parse((await context(root, ['/blog/sourdough/', '--json'])).out)
  expect(sourdough.findings).toMatchObject([
    {
      code: 'CB_LINK_PAGE_MISSING',
      origin: { kind: 'template', pages: ['/', '/blog/sourdough/'] },
    },
  ])
  expect(sourdough.contentFindings).toEqual([])
  const rye = JSON.parse((await context(root, ['/blog/rye/', '--json'])).out)
  expect(rye.findings).toEqual([])
})

test('a page context in JSON carries the links in with their placement', async () => {
  const root = await project(bakery)

  const { code, out, err } = await context(root, ['/', '--json'])
  expect(code).toBe(0)
  expect(err).toBe('')
  const result = JSON.parse(out)
  expect(result.schemaVersion).toBe('contentbit.page-context.v1')
  expect(result.linksIn).toEqual([
    { from: '/about/', text: 'Home', placement: 'layout' },
    { from: '/blog/rye/', text: 'Home', placement: 'layout' },
    { from: '/blog/sourdough/', text: 'Home', placement: 'layout' },
  ])
})

test('a target that matches nothing exits 2 and suggests the closest page, file, key or slug', async () => {
  const root = await project(bakery)

  expect(await context(root, ['/blog/sourdouh/'])).toMatchObject({
    code: 2,
    out: '',
    err: 'context: no built page, Markdown file, key or slug matches /blog/sourdouh/. Did you mean "/blog/sourdough/"?',
  })
  expect((await context(root, ['content/blog/rey.md'])).err).toContain(
    'Did you mean "content/blog/rye.md"?',
  )
  expect((await context(root, ['bread/sourdou'])).err).toContain('Did you mean "bread/sourdough"?')
  expect((await context(root, ['zzzzzzzz'])).err).toBe(
    'context: no built page, Markdown file, key or slug matches zzzzzzzz.',
  )
})

test('a source document with no built page exits 2 and says why', async () => {
  const root = await project(bakery)

  expect(await context(root, ['content/blog/unbuilt.md'])).toMatchObject({
    code: 2,
    err: 'context: content/blog/unbuilt.md has no built page. links.routes gives it the route /blog/unbuilt/, which the build does not have. Build the site, or fix links.routes if the site serves the file at another URL.',
  })
  expect((await context(root, ['unbuilt'])).code).toBe(2)
  expect((await context(root, ['content/notes.md'])).err).toBe(
    'context: content/notes.md has no built page. links.routes gives it no route. Add its folder to links.routes in the contentbit config.',
  )
  expect((await context(root, ['draft'])).err).toBe(
    'context: content/blog/draft.md has no built page. It is a draft or dated after today, so the site does not publish it yet.',
  )
})

test('a slug that several built pages share exits 2 and lists them', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { routes: { 'content/en': '/blog/{slug}/', 'content/fr': '/fr/blog/{slug}/' } } }`,
    'content/en/bread.md': '---\nslug: bread\nlocale: en\n---\n\n# Bread\n',
    'content/fr/bread.md': '---\nslug: bread\nlocale: fr\n---\n\n# Pain\n',
    'dist/index.html': page('Home', '<h1>Home</h1>'),
    'dist/blog/bread/index.html': page('Bread', '<h1>Bread</h1>'),
    'dist/fr/blog/bread/index.html': page('Pain', '<h1>Pain</h1>'),
  })

  expect(await context(root, ['bread'])).toMatchObject({
    code: 2,
    err: 'context: bread names 2 built pages: /blog/bread/, /fr/blog/bread/. Pass the path of one of them.',
  })
})

test('a site with no Markdown gets every built-page part of its context', async () => {
  const root = await project({
    'dist/index.html': page('Home', '<h1>Home</h1><p>See <a href="/menu/">the menu</a>.</p>'),
    'dist/menu/index.html': page(
      'Menu',
      '<h1>Menu</h1><h2 id="wine">Wine</h2><p>Red and white.</p>',
      '/menu/',
    ),
  })

  const site = await context(root)
  expect(site.code).toBe(0)
  expect(site.out).toContain('- Markdown: none')
  expect(site.out).toContain('| /menu/ | Menu |  |  |  | 5 | 1 | 0 |')
  expect(site.out).toContain('No page declares a primary keyword.')

  const menu = await context(root, ['/menu/'])
  expect(menu.code).toBe(0)
  expect(menu.out).toContain('- Source: none')
  expect(menu.out).not.toContain('## Declared')
  expect(menu.out).not.toContain('## Markdown findings')
  expect(menu.out).toContain('  - h2 Wine #wine, 4 words\n    Red and white.')
})

test('without a build folder, context exits 2 and says how to build', async () => {
  const root = await project({
    'package.json': JSON.stringify({ devDependencies: { astro: '^5.0.0' } }),
    'content/post.md': '# Post\n',
  })

  const { code, out, err } = await context(root)
  expect(code).toBe(2)
  expect(out).toBe('')
  expect(err).toBe(
    'context: no build folder in dist, dist/client, out, build, _site or public. Build the site first with astro build, or pass its folder: contentbit context --build <folder>',
  )
})

test('--build names the build folder, and site.build gives it otherwise', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { site: { build: 'web/out' } }`,
    'web/out/index.html': page('Configured', '<h1>Configured</h1>'),
    'other/index.html': page('Flag', '<h1>Flag</h1>'),
  })

  expect((await context(root)).out).toContain('- Build: web/out, 1 page')
  expect((await context(root, ['--build', 'other', '/'])).out).toContain('- Title: Flag')
  expect(await context(root, ['--build', 'gone'])).toMatchObject({
    code: 2,
    err: "context: the build folder gone does not exist. Build the site with your site's build command first, or set site.build in contentbit.config.ts to the folder its build writes.",
  })
})

test('--origin sets the origin, as for check', async () => {
  const root = await project({ 'dist/index.html': page('Home', '<h1>Home</h1>') })

  const { out } = await context(root, ['/', '--origin', 'https://www.bakery.example/x'])
  expect(out).toContain('- URL: https://www.bakery.example/')
  expect(await context(root, ['--origin', 'bakery'])).toMatchObject({
    code: 2,
    err: 'context: --origin must be an absolute http or https URL, not "bakery".',
  })
})

test('a key that only the SEO config plans gives the contract of the page before its file exists', async () => {
  const root = await project({
    ...bakery,
    'contentbit.seo.config.ts': `export default {
      pageTypes: { recipe: { requiredFrontmatter: ['title'], minOutgoingLinks: 1 } },
      pages: {
        'bread/focaccia': {
          type: 'recipe',
          slug: 'focaccia',
          title: 'Focaccia',
          keywords: { primary: 'focaccia' },
          linksTo: ['sourdough'],
        },
      },
    }`,
  })

  const byKey = await context(root, ['bread/focaccia'])
  expect(byKey.code).toBe(0)
  expect(byKey.out).toContain('# Planned page: bread/focaccia')
  expect(byKey.out).toContain('- Primary keyword: focaccia')
  expect(byKey.out).toContain('Page type: recipe. Acceptance checks:')
  expect(byKey.out).toContain('- Create the Markdown source file for this planned page.')
  expect(byKey.out).not.toContain('Planned links')

  const json = JSON.parse((await context(root, ['--json', 'focaccia'])).out)
  expect(json).toMatchObject({
    schemaVersion: 'contentbit.page-context.v1',
    planned: { key: 'bread/focaccia', slug: 'focaccia' },
    declared: { title: 'Focaccia', type: 'recipe' },
    contract: { target: { source: 'planned' }, requiredLinksTo: [] },
  })
  expect(json.page).toBeUndefined()

  const written = JSON.parse((await context(root, ['--json', 'sourdough'])).out)
  expect(written.page).toBe('/blog/sourdough/')
})

test('an invalid SEO config heads the page and site contexts, and names itself when a key matches nothing', async () => {
  const root = await project({
    ...bakery,
    'contentbit.seo.config.ts': `export default {
      pageTypes: { recipe: { requiredFrontmatter: ['title'] } },
      pageDefaults: { 'content/blog/': { type: 'recipe' } },
      pages: { 'bread/focaccia': { type: 'recipe', slug: 'focaccia', title: 'Focaccia' } },
    }`,
    'valid.seo.mjs': `export default {
      pageTypes: { recipe: { requiredFrontmatter: ['title'] } },
      pageDefaults: [{ pathPrefix: 'content/blog/', type: 'recipe' }],
    }`,
  })
  const notice = [
    'The SEO config is invalid, so this context leaves out its page types, planned pages and contracts. Fix it, then run context again:',
    '',
    '- contentbit.seo.config.ts: pageDefaults: Invalid input: expected array, received object',
  ].join('\n')

  const forPage = await context(root, ['/blog/sourdough/'])
  expect(forPage.code).toBe(0)
  expect(forPage.out.startsWith(`# Page context: /blog/sourdough/\n\n${notice}\n`)).toBe(true)
  const site = await context(root)
  expect(site.out.startsWith(`# Site context\n\n${notice}\n`)).toBe(true)

  const invalid = {
    code: 'CB_SEO_CONFIG_INVALID',
    file: 'contentbit.seo.config.ts',
    message: 'pageDefaults: Invalid input: expected array, received object',
  }
  for (const args of [['/blog/sourdough/'], []]) {
    const json = JSON.parse((await context(root, ['--json', ...args])).out)
    expect(Object.keys(json).slice(0, 2)).toEqual(['schemaVersion', 'seoConfigFindings'])
    expect(json.seoConfigFindings).toEqual([expect.objectContaining(invalid)])
  }

  const planned = await context(root, ['focaccia'])
  expect(planned.code).toBe(2)
  expect(planned.err).toContain(
    'context: no built page, Markdown file, key or slug matches focaccia. The SEO config is invalid, so context cannot see the pages it plans. contentbit.seo.config.ts: pageDefaults: Invalid input: expected array, received object.',
  )

  const ignored = await context(root, ['--no-seo', '/blog/sourdough/'])
  expect(ignored.out).not.toContain('The SEO config is invalid')
  const valid = await context(root, ['--seo-config', 'valid.seo.mjs', '/blog/sourdough/'])
  expect(valid.out).not.toContain('The SEO config is invalid')
  expect(valid.out).toContain('Page type: recipe. Acceptance checks:')
})

test('with prefixDefaultLocale false, the default locale attaches without a locale prefix', async () => {
  const root = await project({
    'contentbit.config.mjs': `export default { content: 'content/**/*.md', links: { defaultLocale: 'en', prefixDefaultLocale: false, routes: { 'content/blog': '/{locale}/blog/{slug}/' } } }`,
    'content/blog/salt/en.md': '---\nslug: salt\nlocale: en\ntitle: Salt\n---\n\n# Salt\n',
    'content/blog/salt/fr.md': '---\nslug: salt\nlocale: fr\ntitle: Sel\n---\n\n# Sel\n',
    'dist/index.html': page('Bakery', '<h1>Bakery</h1>'),
    'dist/blog/salt/index.html': page('Salt', '<h1>Salt</h1>', '/blog/salt/'),
    'dist/fr/blog/salt/index.html': page('Sel', '<h1>Sel</h1>', '/fr/blog/salt/'),
  })

  const { pages } = JSON.parse((await context(root, ['--json'])).out)
  expect(
    pages.map(({ path, source }: { path: string; source?: string }) => [path, source]),
  ).toEqual([
    ['/', undefined],
    ['/blog/salt/', 'content/blog/salt/en.md'],
    ['/fr/blog/salt/', 'content/blog/salt/fr.md'],
  ])
})
