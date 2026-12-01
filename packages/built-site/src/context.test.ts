import {
  analyzeDocument,
  evaluateSeoProject,
  extractFrontmatter,
  readContentPageFacts,
} from '@contentbit/core'
import { expect, test } from 'vitest'

import {
  attributeToSources,
  checkSite,
  findContextPage,
  groupTemplateFindings,
  pageContext,
  pagePath,
  readRenderedPageFacts,
  siteContext,
  siteSources,
  type BuiltPage,
  type BuiltSite,
  type ContextInput,
  type SourceDocument,
} from './index.js'

const html = (title: string, body: string, head = '') =>
  `<html lang="en"><head><title>${title}</title>${head}</head><body><header><a href="/">Home</a><a href="/guide/">Guide</a></header><main>${body}</main><footer><a href="/blog/sourdough/">Sourdough</a></footer></body></html>`

function builtPage(path: string, page: string): BuiltPage {
  return {
    path: pagePath(path),
    file: `${path.slice(1)}index.html`,
    facts: readRenderedPageFacts(page),
  }
}

function document(name: string, frontmatter: string, body = '# Title\n'): SourceDocument {
  const text = `---\n${frontmatter}\n---\n${body}`
  return {
    file: `/site/content/blog/${name}.md`,
    text,
    route: `/blog/${name}/`,
    facts: readContentPageFacts(extractFrontmatter(text)?.data ?? {}),
    outline: analyzeDocument(text).outline,
    modifiedMs: 0,
  }
}

const pages = [
  builtPage(
    '/',
    html(
      'Bakery',
      '<h1>Bakery</h1><p>Bread every day. Read about <a href="/blog/sourdough/">sourdough</a>.</p>',
    ),
  ),
  builtPage(
    '/blog/sourdough/',
    html(
      'Sourdough | Bakery',
      '<p>A short intro.</p><h1 id="sourdough">Sourdough</h1><p>Flour and water.</p><h2 id="shape">Shape</h2><p>Fold it twice.</p><a href="#shape">Shape</a><a href="/blog/rye/#proof">Rye proofing</a><a href="/gone/">Gone</a><a href="https://example.org/">Elsewhere</a>',
      '<meta name="description" content="How to bake sourdough."><link rel="canonical" href="https://bakery.example/blog/sourdough/"><link rel="alternate" hreflang="fr" href="https://bakery.example/fr/blog/levain/"><script type="application/ld+json">{"@type":"Article","author":{"@type":"Person"}}</script><script type="application/ld+json">{"@type":"Article"}</script>',
    ),
  ),
  builtPage(
    '/blog/rye/',
    html(
      'Rye | Bakery',
      '<h1>Rye</h1><h2 id="proof">Proof</h2><p>See <a href="/blog/sourdough/#shape">shaping</a>.</p>',
    ),
  ),
  builtPage('/guide/', html('Guide | Bakery', '<h1>Guide</h1><p>Only the header links here.</p>')),
  builtPage(
    '/hidden/',
    html('Hidden | Bakery', '<h1>Hidden</h1>', '<meta name="robots" content="noindex">'),
  ),
]

const site: BuiltSite = {
  root: '/site/dist',
  pages,
  files: pages.map(({ file }) => file),
  redirects: [],
}

const documents = [
  document(
    'sourdough',
    'title: Sourdough\ndescription: How to bake sourdough.\ntype: guide\nintent: learn\nkeywords:\n  primary: Sourdough Bread\n  secondary: [levain]',
    '# Sourdough\n\nSee [what is gone](/gone/).\n',
  ),
  document('rye', 'title: Rye\nkeywords:\n  primary: "  sourdough   bread "'),
  document('draft', 'title: Draft\ndraft: true'),
]

function contextInput(overrides: Partial<ContextInput> = {}): ContextInput {
  const sources = siteSources(site, documents, { now: new Date('2026-11-29') })
  const origin = { url: 'https://bakery.example', source: 'config' as const }
  const findings = groupTemplateFindings(
    attributeToSources(checkSite(site, { origin: origin.url, sources }), sources.pages),
  )
  return {
    site,
    origin,
    documents,
    sources,
    findings,
    contentFindings: [
      {
        severity: 'warning',
        source: 'integrity',
        code: 'CB_HEADING_LEVEL_SKIPPED',
        file: '/site/content/blog/sourdough.md',
        message: 'heading "Shape" jumps from h2 to h4',
      },
      {
        severity: 'warning',
        source: 'integrity',
        code: 'CB_HEADING_LEVEL_SKIPPED',
        file: '/site/content/blog/rye.md',
        message: 'heading "Proof" jumps from h1 to h3',
      },
    ],
    ...overrides,
  }
}

const sourdough = pages[1]

test('a page context says what the built page serves and what its source document declares', () => {
  const context = pageContext(contextInput(), sourdough)

  expect(context).toMatchObject({
    schemaVersion: 'contentbit.page-context.v1',
    page: '/blog/sourdough/',
    url: 'https://bakery.example/blog/sourdough/',
    source: { file: '/site/content/blog/sourdough.md', route: '/blog/sourdough/' },
    served: {
      title: 'Sourdough | Bakery',
      description: 'How to bake sourdough.',
      canonical: 'https://bakery.example/blog/sourdough/',
      lang: 'en',
      robots: { noindex: false, nofollow: false },
      alternates: [{ hreflang: 'fr', href: 'https://bakery.example/fr/blog/levain/' }],
      structuredData: ['Article', 'Person'],
    },
    declared: {
      title: 'Sourdough',
      description: 'How to bake sourdough.',
      type: 'guide',
      intent: 'learn',
      keywords: { primary: 'Sourdough Bread', secondary: ['levain'] },
    },
  })
})

test('a page context carries the intro, every heading with its section, and the total words', () => {
  const context = pageContext(contextInput(), sourdough)

  expect(context.intro).toBe('A short intro.')
  expect(context.outline).toEqual([
    { level: 1, text: 'Sourdough', id: 'sourdough', body: 'Flour and water.', words: 4 },
    {
      level: 2,
      text: 'Shape',
      id: 'shape',
      body: 'Fold it twice. Shape Rye proofing Gone Elsewhere',
      words: 9,
    },
  ])
  expect(context.words).toBe(16)
})

test('links in come from other pages, each with its text, anchor and placement', () => {
  const context = pageContext(contextInput(), sourdough)

  expect(context.linksIn).toEqual([
    { from: '/', text: 'sourdough', placement: 'content' },
    { from: '/', text: 'Sourdough', placement: 'layout' },
    { from: '/blog/rye/', text: 'shaping', anchor: 'shape', placement: 'content' },
    { from: '/blog/rye/', text: 'Sourdough', placement: 'layout' },
    { from: '/guide/', text: 'Sourdough', placement: 'layout' },
    { from: '/hidden/', text: 'Sourdough', placement: 'layout' },
  ])
})

test('links out say where each link resolves', () => {
  const context = pageContext(contextInput(), sourdough)

  expect(context.linksOut).toEqual([
    { href: '/', text: 'Home', placement: 'layout', target: { kind: 'page', page: '/' } },
    {
      href: '/guide/',
      text: 'Guide',
      placement: 'layout',
      target: { kind: 'page', page: '/guide/' },
    },
    {
      href: '#shape',
      text: 'Shape',
      placement: 'content',
      target: { kind: 'page', page: '/blog/sourdough/', anchor: 'shape' },
    },
    {
      href: '/blog/rye/#proof',
      text: 'Rye proofing',
      placement: 'content',
      target: { kind: 'page', page: '/blog/rye/', anchor: 'proof' },
    },
    {
      href: '/gone/',
      text: 'Gone',
      placement: 'content',
      target: { kind: 'missing', path: '/gone/' },
    },
    {
      href: 'https://example.org/',
      text: 'Elsewhere',
      placement: 'content',
      target: { kind: 'external' },
    },
    {
      href: '/blog/sourdough/',
      text: 'Sourdough',
      placement: 'layout',
      target: { kind: 'page', page: '/blog/sourdough/' },
    },
  ])
})

test("a page context has its own findings, the template findings that include it, and its file's Markdown findings", () => {
  const context = pageContext(contextInput(), sourdough)

  expect(context.findings.map(({ code, origin }) => [code, origin.kind])).toEqual([
    ['CB_LINK_PAGE_MISSING', 'source'],
    ['CB_SITE_HREFLANG_NOT_RECIPROCAL', 'page'],
  ])
  expect(context.contentFindings.map(({ message }) => message)).toEqual([
    'heading "Shape" jumps from h2 to h4',
  ])

  const guide = pageContext(contextInput(), pages[3])
  expect(guide.source).toBeUndefined()
  expect(guide.declared).toBeUndefined()
  expect(guide.contentFindings).toEqual([])
  expect(guide.findings.map(({ code, origin }) => [code, origin.kind])).toEqual([
    ['CB_PAGE_CANONICAL_MISSING', 'template'],
    ['CB_PAGE_DESCRIPTION_MISSING', 'template'],
  ])
})

test('without an origin, a page context has no URL', () => {
  expect(pageContext(contextInput({ origin: undefined }), sourdough).url).toBeUndefined()
})

test('a page context carries the SEO brief of a source document whose SEO page has a type', () => {
  const seo = evaluateSeoProject({
    config: {
      pageTypes: { guide: { requiredFrontmatter: ['title'], recommendedBlocks: ['faq'] } },
    },
    files: documents.map(({ file, text }) => ({
      path: file,
      frontmatter: extractFrontmatter(text)?.data ?? {},
      stats: analyzeDocument(text),
    })),
  })

  const context = pageContext(contextInput({ seo }), sourdough)
  expect(context.contract).toMatchObject({
    schemaVersion: 'contentbit.seo.brief.v1',
    target: { path: '/site/content/blog/sourdough.md', type: 'guide' },
    recommendedBlocks: ['faq'],
    acceptanceChecks: ['Frontmatter includes title.'],
  })
  expect(pageContext(contextInput({ seo }), pages[2]).contract).toBeUndefined()
  expect(pageContext(contextInput(), sourdough).contract).toBeUndefined()
})

test('a page context carries the brief of its own SEO page when another page shares its slug', () => {
  const shared = [
    document('sourdough', 'title: Sourdough\nslug: shared\ntype: guide'),
    document('rye', 'title: Rye\nkey: aaa\nslug: shared\ntype: faq'),
  ]
  const seo = evaluateSeoProject({
    config: { pageTypes: { guide: {}, faq: {} } },
    files: shared.map(({ file, text }) => ({
      path: file,
      frontmatter: extractFrontmatter(text)?.data ?? {},
      stats: analyzeDocument(text),
    })),
  })
  const sources = siteSources(site, shared, { now: new Date('2026-11-29') })

  expect(
    pageContext(contextInput({ seo, documents: shared, sources }), sourdough).contract?.target,
  ).toMatchObject({ path: '/site/content/blog/sourdough.md', type: 'guide' })
})

test('the SEO config completes the declared facts and the site table, and frontmatter wins', () => {
  const seo = evaluateSeoProject({
    config: {
      pageTypes: { guide: {}, recipe: {} },
      pageDefaults: [{ pathPrefix: '/site/content/blog/', type: 'recipe', intent: 'cook' }],
    },
    files: documents.map(({ file, text }) => ({
      path: file,
      frontmatter: extractFrontmatter(text)?.data ?? {},
      stats: analyzeDocument(text),
    })),
  })
  const rye = site.pages.find(({ path }) => path === '/blog/rye/')!

  expect(pageContext(contextInput({ seo }), rye).declared).toMatchObject({
    type: 'recipe',
    intent: 'cook',
  })
  expect(pageContext(contextInput({ seo }), sourdough).declared).toMatchObject({
    type: 'guide',
    intent: 'learn',
  })
  expect(
    siteContext(contextInput({ seo })).pages.map(({ path, type }) => [path, type]),
  ).toContainEqual(['/blog/rye/', 'recipe'])
})

test('a site context lists every page with its source, keyword, words and links in by placement', () => {
  const context = siteContext(contextInput())

  expect(context.schemaVersion).toBe('contentbit.site-context.v1')
  expect(context.build).toBe('/site/dist')
  expect(context.pages).toEqual([
    {
      path: '/',
      title: 'Bakery',
      words: 7,
      linksIn: { content: 0, layout: 4 },
    },
    {
      path: '/blog/sourdough/',
      source: '/site/content/blog/sourdough.md',
      title: 'Sourdough | Bakery',
      type: 'guide',
      primaryKeyword: 'Sourdough Bread',
      words: 16,
      linksIn: { content: 2, layout: 4 },
    },
    {
      path: '/blog/rye/',
      source: '/site/content/blog/rye.md',
      title: 'Rye | Bakery',
      primaryKeyword: '  sourdough   bread ',
      words: 4,
      linksIn: { content: 1, layout: 0 },
    },
    { path: '/guide/', title: 'Guide | Bakery', words: 6, linksIn: { content: 0, layout: 4 } },
    { path: '/hidden/', title: 'Hidden | Bakery', words: 1, linksIn: { content: 0, layout: 0 } },
  ])
})

test('pages that declare the same primary keyword, ignoring case and spacing, compete in one entry', () => {
  expect(siteContext(contextInput()).keywords).toEqual([
    { keyword: 'Sourdough Bread', pages: ['/blog/sourdough/', '/blog/rye/'] },
  ])
})

test('pages in different locales do not compete for the same keyword', () => {
  const localized = [
    { ...documents[0], facts: { ...documents[0].facts, locale: 'en' } },
    { ...documents[1], facts: { ...documents[1].facts, locale: 'fr' } },
  ]
  const sources = siteSources(site, localized, { now: new Date() })

  expect(siteContext(contextInput({ documents: localized, sources })).keywords).toEqual([
    { keyword: 'Sourdough Bread', locale: 'en', pages: ['/blog/sourdough/'] },
    { keyword: 'sourdough bread', locale: 'fr', pages: ['/blog/rye/'] },
  ])
})

test('an indexable page that no content link on another page reaches is unlinked, but not the home page', () => {
  const context = siteContext(contextInput())

  expect(context.unlinked).toEqual(['/guide/'])
  expect(context.templateFindings.map(({ code, origin }) => [code, origin])).toEqual([
    [
      'CB_PAGE_CANONICAL_MISSING',
      { kind: 'template', element: 'link[rel=canonical]', pages: ['/', '/blog/rye/', '/guide/'] },
    ],
    [
      'CB_PAGE_DESCRIPTION_MISSING',
      {
        kind: 'template',
        element: 'meta[name=description]',
        pages: ['/', '/guide/'],
      },
    ],
  ])
})

test('a site with no Markdown gets every built-page part', () => {
  const sources = siteSources(site, [], { now: new Date() })
  const context = siteContext(
    contextInput({ documents: [], sources, contentFindings: [], findings: [] }),
  )

  expect(
    context.pages.map(({ path, source, primaryKeyword }) => [path, source, primaryKeyword]),
  ).toEqual([
    ['/', undefined, undefined],
    ['/blog/sourdough/', undefined, undefined],
    ['/blog/rye/', undefined, undefined],
    ['/guide/', undefined, undefined],
    ['/hidden/', undefined, undefined],
  ])
  expect(context.keywords).toEqual([])
  expect(context.unlinked).toEqual(['/guide/'])
  expect(pageContext(contextInput({ documents: [], sources }), sourdough).outline).toHaveLength(2)
})

test('without a known origin, an absolute URL names its page by its path', () => {
  const found = findContextPage(
    contextInput({ origin: undefined }),
    'https://bakery.example/blog/rye',
    '/site',
  )
  expect(found).toEqual({ kind: 'page', page: pages[2] })
  expect(findContextPage(contextInput(), 'https://other.example/blog/rye/', '/site')).toEqual({
    kind: 'missing',
  })
})
