import {
  analyzeDocument,
  evaluateSeoProject,
  extractFrontmatter,
  readContentPageFacts,
  type SeoConfigInput,
} from '@contentbit/core'
import { expect, test } from 'vitest'

import {
  checkSite,
  pagePath,
  readRenderedPageFacts,
  SEO_CONTRACT_CODES,
  siteSources,
  type BuiltPage,
  type BuiltSite,
  type SourceDocument,
} from '../index.js'

/** A built page whose header nav and footer link to every path in `nav`, around its own content. */
function builtPage(path: string, content: string, { nav = [] as string[], head = '' } = {}) {
  const links = nav.map((href) => `<a href="${href}">${href}</a>`).join('')
  const html = `<html><head><title>${path}</title>${head}</head><body><header><nav>${links}</nav></header><main><h1>${path}</h1>${content}</main><footer>${links}</footer></body></html>`
  return {
    path: pagePath(path),
    file: `${path.slice(1)}index.html`,
    facts: readRenderedPageFacts(html),
  }
}

function document(route: string, frontmatter: string): SourceDocument {
  const text = `---\n${frontmatter}\n---\n\n# ${route}\n`
  return {
    file: `/site/content${route.replace(/\/$/, '')}.md`,
    text,
    route,
    facts: readContentPageFacts(extractFrontmatter(text)?.data ?? {}),
    outline: analyzeDocument(text).outline,
    modifiedMs: 0,
  }
}

function contractFindings(
  pages: BuiltPage[],
  documents: SourceDocument[],
  pageTypes: NonNullable<SeoConfigInput['pageTypes']>,
) {
  const site: BuiltSite = { root: '/site/dist', pages, files: [], redirects: [] }
  const sources = siteSources(site, documents, { now: new Date('2026-11-29') })
  const seo = evaluateSeoProject({
    config: { pageTypes },
    files: documents.map(({ file, text }) => ({
      path: file,
      frontmatter: extractFrontmatter(text)?.data ?? {},
      stats: analyzeDocument(text),
    })),
  })
  return checkSite(site, { sources, seo })
    .filter(({ code }) => SEO_CONTRACT_CODES.has(code))
    .map(({ code, origin, message }) => ({
      code,
      page: origin.kind === 'template' ? origin.pages : origin.page,
      message,
    }))
}

const link = (href: string) => `<p><a href="${href}">Read ${href}</a></p>`
const guides = ['/guides/a/', '/guides/b/', '/guides/c/', '/guides/d/']

test('the minimums count the distinct built pages a content link reaches, never the layout, own sections or repeats', () => {
  const pages = [
    builtPage(
      '/guides/a/',
      link('/guides/b/') + link('/guides/b/') + link('#top') + link('/guides/a/'),
      { nav: guides },
    ),
    builtPage('/guides/b/', link('/guides/a/') + link('/guides/c/'), { nav: guides }),
    builtPage('/guides/c/', '<p>No links of its own.</p>', { nav: guides }),
    builtPage('/guides/d/', link('/guides/a/') + link('/guides/b/'), { nav: guides }),
  ]
  const documents = guides.map((route) => document(route, 'type: guide'))

  expect(
    contractFindings(pages, documents, { guide: { minOutgoingLinks: 2, minIncomingLinks: 1 } }),
  ).toEqual([
    {
      code: 'CB_PAGE_OUTGOING_LINKS_MIN',
      page: '/guides/a/',
      message:
        'This page\'s content links to 1 other page, and page type "guide" asks for at least 2.',
    },
    {
      code: 'CB_PAGE_OUTGOING_LINKS_MIN',
      page: '/guides/c/',
      message:
        'This page\'s content links to 0 other pages, and page type "guide" asks for at least 2.',
    },
    {
      code: 'CB_PAGE_INCOMING_LINKS_MIN',
      page: '/guides/d/',
      message:
        'The content of 0 other pages links to this page, and page type "guide" asks for at least 1.',
    },
  ])
})

test("a required link reaches the built page of that key, in the page's own locale when there is one", () => {
  const pages = [
    builtPage('/en/pricing/', '<p>Plans.</p>'),
    builtPage('/fr/tarifs/', '<p>Offres.</p>'),
    builtPage('/en/guide/', link('/en/pricing/')),
    builtPage('/fr/guide/', link('/en/pricing/')),
    builtPage('/fr/autre/', '<p>Rien.</p>', { nav: ['/fr/tarifs/'] }),
  ]
  const documents = [
    document('/en/pricing/', 'key: pricing\nlocale: en'),
    document('/fr/tarifs/', 'key: pricing\nlocale: fr'),
    document('/en/guide/', 'type: guide\nlocale: en'),
    document('/fr/guide/', 'type: guide\nlocale: fr'),
    document('/fr/autre/', 'type: guide\nlocale: fr'),
  ]

  expect(contractFindings(pages, documents, { guide: { requiredLinksTo: ['pricing'] } })).toEqual(
    ['/fr/autre/', '/fr/guide/'].map((page) => ({
      code: 'CB_PAGE_LINK_REQUIRED',
      page,
      message:
        'Page type "guide" requires a link to "pricing" (/fr/tarifs/), and this page\'s content has none.',
    })),
  )
})

test('a required link names a slug when no page has that key, and no built page may have either', () => {
  const pages = [builtPage('/contact/', '<p>Write.</p>'), builtPage('/guide/', link('/contact/'))]
  const documents = [document('/contact/', 'slug: contact'), document('/guide/', 'type: guide')]

  expect(
    contractFindings(pages, documents, { guide: { requiredLinksTo: ['contact', 'careers'] } }),
  ).toEqual([
    {
      code: 'CB_PAGE_LINK_REQUIRED',
      page: '/guide/',
      message:
        'Page type "guide" requires a link to "careers", and no built page has that key or slug.',
    },
  ])
})

test('only an indexable, published page whose type has link minimums is held to them', () => {
  const pages = [
    builtPage('/hidden/', '<p>Hidden.</p>', { head: '<meta name="robots" content="noindex">' }),
    builtPage('/draft/', '<p>Draft.</p>'),
    builtPage('/faq/', '<p>Questions.</p>'),
    builtPage('/untyped/', '<p>No type.</p>'),
    builtPage('/no-source/', '<p>No Markdown.</p>'),
  ]
  const documents = [
    document('/hidden/', 'type: guide'),
    document('/draft/', 'type: guide\ndraft: true'),
    document('/faq/', 'type: faq'),
    document('/untyped/', 'title: Untyped'),
  ]
  const pageTypes = { guide: { minIncomingLinks: 1, minOutgoingLinks: 1 }, faq: {} }

  expect(contractFindings(pages, documents, pageTypes)).toEqual([])
  const site: BuiltSite = { root: '/site/dist', pages, files: [], redirects: [] }
  const sources = siteSources(site, documents, { now: new Date('2026-11-29') })
  expect(checkSite(site, { sources }).filter(({ code }) => SEO_CONTRACT_CODES.has(code))).toEqual(
    [],
  )
})
