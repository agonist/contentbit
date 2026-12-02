import { analyzeDocument, extractFrontmatter, readContentPageFacts } from '@contentbit/core'
import { expect, test } from 'vitest'

import {
  checkSite,
  locateFindings,
  pagePath,
  siteFinding,
  siteSources,
  type BuiltPage,
  type BuiltSite,
  type Landmark,
  type RenderedLink,
  type RenderedPageFacts,
  type SiteSources,
} from './index.js'

function builtPage(path: string, facts: Partial<RenderedPageFacts> = {}): BuiltPage {
  return {
    path: pagePath(path),
    file: `${path.slice(1)}index.html`,
    facts: {
      title: `Title of ${path}`,
      description: `About ${path}`,
      canonical: path,
      robots: { noindex: false, nofollow: false },
      alternates: [],
      structuredData: [],
      headings: [{ level: 1, text: `Heading of ${path}`, body: '', words: 0 }],
      outline: [],
      ids: [],
      links: [],
      images: [],
      intro: '',
      words: 0,
      textLength: 400,
      ...facts,
    },
  }
}

function builtSite(pages: BuiltPage[]): BuiltSite {
  return { root: '/site/dist', pages, files: pages.map(({ file }) => file), redirects: [] }
}

const link = (href: string, landmark?: Landmark, selector = 'a'): RenderedLink => ({
  href,
  selector,
  placement: landmark === 'main' || landmark === undefined ? 'content' : 'layout',
  text: '',
  ...(landmark && { landmark }),
})

function sources(documents: Record<string, string>): SiteSources {
  const pages = new Map(
    Object.entries(documents).map(([path, text]) => [
      pagePath(path),
      {
        file: `/site/content${path.slice(0, -1)}.md`,
        text,
        route: path,
        facts: readContentPageFacts(extractFrontmatter(text)?.data ?? {}),
        outline: analyzeDocument(text).outline,
        modifiedMs: 0,
      },
    ]),
  )
  return { pages, unbuilt: [], unpublished: new Set(), stale: new Set() }
}

const origins = (site: BuiltSite, documents: Record<string, string>) =>
  locateFindings(checkSite(site), sources(documents)).map(({ code, target, origin }) => ({
    code,
    target,
    origin,
  }))

test('a finding whose target the source document writes points at the first place it is written', () => {
  const site = builtSite([
    builtPage('/guide/', {
      links: [link('/gone/', 'main'), link('/fr/', 'nav'), link('/old/', 'main')],
    }),
    builtPage('/other/', { links: [link('/gone/', 'main')] }),
  ])
  const guide = [
    '---',
    'title: Guide',
    '---',
    '',
    'Read [the old page](/gone/) and the [French one](/fr/blog/).',
    'See [it again](/gone/ "Gone").',
  ].join('\n')

  expect(origins(site, { '/guide/': guide })).toEqual([
    {
      code: 'CB_LINK_PAGE_MISSING',
      target: '/gone/',
      origin: {
        kind: 'source',
        file: '/site/content/guide.md',
        line: 5,
        column: 21,
        page: '/guide/',
      },
    },
    { code: 'CB_LINK_PAGE_MISSING', target: '/fr/', origin: { kind: 'page', page: '/guide/' } },
    { code: 'CB_LINK_PAGE_MISSING', target: '/old/', origin: { kind: 'page', page: '/guide/' } },
    { code: 'CB_LINK_PAGE_MISSING', target: '/gone/', origin: { kind: 'page', page: '/other/' } },
  ])
})

test('a second h1 points at the line of its # heading, and one the layout renders stays on the page', () => {
  const h1s = (...texts: string[]) =>
    texts.map((text) => ({ level: 1 as const, text, body: '', words: 0 }))
  const site = builtSite([
    builtPage('/code/', { headings: h1s('Tools', 'Use npm') }),
    builtPage('/layout/', { headings: h1s('Fond', 'Proofing') }),
    builtPage('/written/', { headings: h1s('Bread & salt', 'Bread & salt', 'Another') }),
  ])

  expect(
    origins(site, {
      '/code/': '---\ntitle: Tools\n---\n\n```md\n# Use npm\n```\n\n# Use `npm`\n',
      '/layout/': '---\ntitle: Proofing\n---\n\nText about Proofing.\n',
      '/written/': '---\ntitle: Bread & salt\n---\n\n# Bread & salt #\n\nText.\n\n# Another\n',
    }),
  ).toEqual([
    {
      code: 'CB_PAGE_H1_MULTIPLE',
      target: 'Use npm',
      origin: { kind: 'source', file: '/site/content/code.md', line: 9, page: '/code/' },
    },
    { code: 'CB_PAGE_H1_MULTIPLE', target: 'Proofing', origin: { kind: 'page', page: '/layout/' } },
    {
      code: 'CB_PAGE_H1_MULTIPLE',
      target: 'Bread & salt',
      origin: { kind: 'source', file: '/site/content/written.md', line: 5, page: '/written/' },
    },
  ])
})

test('a duplicated title written in the frontmatter points at its line', () => {
  const site = builtSite([
    builtPage('/a/', { title: 'Recipes' }),
    builtPage('/b/', { title: 'Recipes' }),
  ])

  expect(origins(site, { '/a/': '---\nslug: a\ntitle: "Recipes"\n---\n\nText.\n' })).toEqual([
    {
      code: 'CB_PAGE_TITLE_DUPLICATE',
      target: 'Recipes',
      origin: { kind: 'source', file: '/site/content/a.md', line: 3, column: 9, page: '/a/' },
    },
    { code: 'CB_PAGE_TITLE_DUPLICATE', target: 'Recipes', origin: { kind: 'page', page: '/b/' } },
  ])
})

test('a missing title or description is a source finding at line 1 when the frontmatter lacks it too', () => {
  const missing = { title: undefined, description: undefined, canonical: undefined }
  const site = builtSite([
    builtPage('/a/', missing),
    builtPage('/b/', missing),
    builtPage('/c/', missing),
  ])

  expect(
    origins(site, {
      '/a/': '---\ndescription: About A.\n---\n\nText.\n',
      '/b/': '---\ntitle: B\n---\n\nText.\n',
    }).map(({ code, origin }) => [code, origin.kind === 'template' ? origin.pages : origin]),
  ).toEqual([
    ['CB_PAGE_CANONICAL_MISSING', ['/a/', '/b/', '/c/']],
    ['CB_PAGE_DESCRIPTION_MISSING', ['/a/', '/c/']],
    ['CB_PAGE_TITLE_MISSING', { kind: 'source', file: '/site/content/a.md', line: 1, page: '/a/' }],
    [
      'CB_PAGE_DESCRIPTION_MISSING',
      { kind: 'source', file: '/site/content/b.md', line: 1, page: '/b/' },
    ],
    ['CB_PAGE_TITLE_MISSING', ['/b/', '/c/']],
  ])
})

const noindex = { robots: { noindex: true, nofollow: false } }

const located = (site: BuiltSite, documents: Record<string, string> = {}) =>
  locateFindings(checkSite(site), sources(documents))

const places = (findings: ReturnType<typeof located>) =>
  findings.map(({ code, element, origin }) =>
    origin.kind === 'template'
      ? `${code} ${element ?? '-'} on ${origin.pages.join(' ')}`
      : `${code} ${element ?? '-'} at ${origin.kind === 'page' ? origin.page : `${origin.file}:${origin.line}`}`,
  )

test('page findings with the same code and element on two pages become one template finding with every occurrence', () => {
  const toc = (...hrefs: string[]) => hrefs.map((href) => link(href, 'nav', 'a.toc-link'))
  const site = builtSite([
    builtPage('/a/', { links: toc('#one', '#two') }),
    builtPage('/b/', { links: toc('#three') }),
  ])

  expect(located(site)).toEqual([
    {
      code: 'CB_LINK_ANCHOR_MISSING',
      severity: 'error',
      message:
        'nav a.toc-link gives this finding on 2 pages, so the layout or a shared component renders it. On /a/: The link #one points to an id that this page does not have.',
      hint: 'Point the link at an id the page has, or give the element it means that id.',
      element: 'nav a.toc-link',
      origin: { kind: 'template', element: 'nav a.toc-link', pages: ['/a/', '/b/'] },
      occurrences: [
        { page: '/a/', target: '#one' },
        { page: '/a/', target: '#two' },
        { page: '/b/', target: '#three' },
      ],
    },
  ])
})

test('an element on one page stays a page finding, however often it occurs there', () => {
  const site = builtSite([
    builtPage('/a/', { links: [link('#one', 'main'), link('#two', 'main')] }),
    builtPage('/b/', { links: [link('#three', 'aside')], canonical: undefined }),
    builtPage('/c/', { canonical: undefined }),
  ])

  expect(places(located(site))).toEqual([
    'CB_LINK_ANCHOR_MISSING main a at /a/',
    'CB_LINK_ANCHOR_MISSING main a at /a/',
    'CB_LINK_ANCHOR_MISSING aside a at /b/',
    'CB_PAGE_CANONICAL_MISSING link[rel=canonical] on /b/ /c/',
  ])
})

test('the same href in the footer and in main gives one template finding for each element', () => {
  const site = builtSite([
    builtPage('/a/', { links: [link('/private/', 'main'), link('/private/', 'footer')] }),
    builtPage('/b/', { links: [link('/private/', 'footer'), link('/private/', 'main')] }),
    builtPage('/private/', noindex),
  ])

  expect(places(located(site))).toEqual([
    'CB_LINK_NOINDEX_TARGET main a on /a/ /b/',
    'CB_LINK_NOINDEX_TARGET footer a on /a/ /b/',
  ])
})

test('a bare element in the page content groups only when the same target repeats on other pages', () => {
  const site = builtSite([
    builtPage('/a/', { links: [link('/gone-a/', 'main'), link('/private/', 'main')] }),
    builtPage('/b/', { links: [link('/gone-b/', 'main'), link('/private/', 'main')] }),
    builtPage('/private/', noindex),
  ])

  expect(places(located(site))).toEqual([
    'CB_LINK_NOINDEX_TARGET main a on /a/ /b/',
    'CB_LINK_PAGE_MISSING main a at /a/',
    'CB_LINK_PAGE_MISSING main a at /b/',
  ])
})

test('duplicate titles and descriptions never group: each finding already names the other pages', () => {
  const site = builtSite(
    ['/a/', '/b/', '/c/'].map((path) => builtPage(path, { title: 'Same', description: 'Same.' })),
  )

  expect(places(located(site))).toEqual([
    'CB_PAGE_DESCRIPTION_DUPLICATE meta[name=description] at /a/',
    'CB_PAGE_TITLE_DUPLICATE title at /a/',
    'CB_PAGE_DESCRIPTION_DUPLICATE meta[name=description] at /b/',
    'CB_PAGE_TITLE_DUPLICATE title at /b/',
    'CB_PAGE_DESCRIPTION_DUPLICATE meta[name=description] at /c/',
    'CB_PAGE_TITLE_DUPLICATE title at /c/',
  ])
})

test('a finding without an element never becomes a template finding', () => {
  const sitemap = (page: string) =>
    siteFinding(
      'CB_SITE_SITEMAP_URL_NOT_BUILT',
      { kind: 'page', page: pagePath(page) },
      `The sitemap lists ${page}, which is not built.`,
    )

  expect(locateFindings([sitemap('/x/'), sitemap('/y/')], sources({}))).toEqual([
    sitemap('/x/'),
    sitemap('/y/'),
  ])
})

test('a finding its source document writes is not grouped with the page findings left', () => {
  const site = builtSite([
    builtPage('/a/', { links: [link('/gone/', 'main')] }),
    builtPage('/b/', { links: [link('/gone/', 'main')] }),
    builtPage('/c/', { links: [link('/gone/', 'main')] }),
  ])

  expect(places(located(site, { '/a/': 'See [the page](/gone/).\n' }))).toEqual([
    'CB_LINK_PAGE_MISSING main a at /site/content/a.md:1',
    'CB_LINK_PAGE_MISSING main a on /b/ /c/',
  ])
  expect(places(located(site, { '/a/': '[x](/gone/)', '/b/': '[x](/gone/)' }))).toEqual([
    'CB_LINK_PAGE_MISSING main a at /site/content/a.md:1',
    'CB_LINK_PAGE_MISSING main a at /site/content/b.md:1',
    'CB_LINK_PAGE_MISSING main a at /c/',
  ])
})

test('a layout link is never a source finding, though the document writes the same href', () => {
  const site = builtSite(
    ['/a/', '/b/', '/c/'].map((path) =>
      builtPage(path, {
        links: [link('/pricing/', 'nav', 'a.nav'), link('/pricing/', 'main')],
      }),
    ),
  )
  const written = 'See the [pricing](/pricing/) page.\n'

  expect(places(located(site, { '/a/': written, '/b/': written, '/c/': written }))).toEqual([
    'CB_LINK_PAGE_MISSING nav a.nav on /a/ /b/ /c/',
    'CB_LINK_PAGE_MISSING main a at /site/content/a.md:1',
    'CB_LINK_PAGE_MISSING main a at /site/content/b.md:1',
    'CB_LINK_PAGE_MISSING main a at /site/content/c.md:1',
  ])
})

test('a link with a class in the content, which a component renders, stays on its page', () => {
  const site = builtSite([
    builtPage('/a/', { links: [link('/gone/', 'main', 'a.card'), link('/gone/', 'aside')] }),
  ])

  expect(places(located(site, { '/a/': 'Read [the old page](/gone/).\n' }))).toEqual([
    'CB_LINK_PAGE_MISSING main a.card at /a/',
    'CB_LINK_PAGE_MISSING aside a at /a/',
  ])
})

test('an extra h1 that several pages repeat is a template finding; different ones stay on their page', () => {
  const h1s = (...texts: string[]) =>
    texts.map((text) => ({ level: 1 as const, text, body: '', words: 0 }))
  const site = builtSite([
    builtPage('/a/', { headings: h1s('A', 'Fond') }),
    builtPage('/b/', { headings: h1s('B', 'Fond') }),
    builtPage('/c/', { headings: h1s('C', 'Team') }),
    builtPage('/d/', { headings: h1s('D', 'Prices') }),
  ])

  expect(places(located(site))).toEqual([
    'CB_PAGE_H1_MULTIPLE h1 on /a/ /b/',
    'CB_PAGE_H1_MULTIPLE h1 at /c/',
    'CB_PAGE_H1_MULTIPLE h1 at /d/',
  ])
})

test('a title the layout renders in place of each document title is one template finding, which its duplicates leave to it', () => {
  const site = builtSite([
    builtPage('/', { title: 'My Site' }),
    builtPage('/a/', { title: 'My Site' }),
    builtPage('/b/', { title: 'My Site' }),
    builtPage('/c/', { title: 'Bread | My Site' }),
  ])
  const titled = (title: string) => `---\ntitle: ${title}\n---\n\nText.\n`
  const documents = sources({ '/a/': titled('A'), '/b/': titled('B'), '/c/': titled('C') })
  const joined = siteSources(site, [...documents.pages.values()], { now: new Date() })

  expect(places(locateFindings(checkSite(site, { sources: joined }), joined))).toEqual([
    'CB_PAGE_TITLE_DUPLICATE title at /',
    'CB_PAGE_TITLE_MISMATCH title on /a/ /b/',
    'CB_PAGE_TITLE_MISMATCH title at /site/content/c.md:2',
  ])
})
