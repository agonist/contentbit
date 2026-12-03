import { expect, test } from 'vitest'

import {
  checkSite,
  pagePath,
  type BuiltPage,
  type BuiltSite,
  type Landmark,
  type RenderedLink,
  type RenderedPageFacts,
} from '../index.js'

type PageFacts = Partial<Omit<RenderedPageFacts, 'links'>> & {
  links?: Array<string | RenderedLink>
}

function builtPage(path: string, facts: PageFacts = {}): BuiltPage {
  const { links = [], ...rest } = facts
  return {
    path: pagePath(path),
    file: path.endsWith('/') ? `${path.slice(1)}index.html` : `${path.slice(1)}.html`,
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
      images: [],
      intro: '',
      words: 0,
      textLength: 400,
      ...rest,
      links: links.map((link) =>
        typeof link === 'string'
          ? { href: link, selector: 'a', placement: 'content', text: '' }
          : link,
      ),
    },
  }
}

function builtSite(pages: BuiltPage[], extra: Partial<BuiltSite> = {}): BuiltSite {
  return {
    root: '/site/dist',
    pages,
    files: pages.map(({ file }) => file),
    redirects: [],
    ...extra,
  }
}

function check(site: BuiltSite, options: Parameters<typeof checkSite>[1] = {}) {
  return checkSite(site, options).map(({ code, origin, message }) => ({
    code,
    page: origin.kind === 'template' ? origin.pages : origin.page,
    message,
  }))
}

const noindex = { robots: { noindex: true, nofollow: false } }

test('a site whose pages have their metadata, one h1 and working links has no findings', () => {
  const site = builtSite(
    [
      builtPage('/', { links: ['/blog/', '/blog/post/#intro', '#', 'mailto:hi@example.com'] }),
      builtPage('/blog/', { links: ['post/', '/old', '/guide.pdf', '/api/status'] }),
      builtPage('/blog/post/', {
        ids: ['intro'],
        images: [{ src: '/a.png', alt: '', selector: 'img' }],
      }),
    ],
    {
      files: ['index.html', 'blog/index.html', 'blog/post/index.html', 'guide.pdf'],
      redirects: [{ from: '/old', to: '/blog/', status: 301 }],
    },
  )

  expect(checkSite(site, { origin: 'https://example.com', hostRoutes: ['/api/status'] })).toEqual(
    [],
  )
})

test('a page with no headings and under 50 characters of text is reported as browser-rendered, and only that', () => {
  const site = builtSite([
    builtPage('/app/', {
      headings: [],
      intro: '',
      words: 0,
      textLength: 49,
      title: undefined,
      images: [{ src: '/x.png', selector: 'img' }],
    }),
    builtPage('/short/', { headings: [], textLength: 50 }),
    builtPage('/moved/', { headings: [], textLength: 12, redirect: '/short/', ...noindex }),
    builtPage('/hidden/', { headings: [], textLength: 0, ...noindex }),
  ])

  expect(check(site)).toEqual([
    {
      code: 'CB_PAGE_BROWSER_RENDERED',
      page: '/app/',
      message:
        "The HTML has no headings and 49 characters of text, so the page's content renders only in the browser.",
    },
    { code: 'CB_PAGE_BROWSER_RENDERED', page: '/hidden/', message: expect.any(String) },
    { code: 'CB_PAGE_H1_MISSING', page: '/short/', message: 'The page has no h1 heading.' },
  ])
})

test('an indexable page without a title, description or canonical gets one finding for each', () => {
  const site = builtSite([
    builtPage('/', { title: '', description: undefined, canonical: undefined }),
    builtPage('/private/', {
      title: undefined,
      description: undefined,
      canonical: undefined,
      ...noindex,
    }),
    builtPage('/moved/', { title: undefined, canonical: undefined, redirect: '/' }),
  ])

  expect(checkSite(site)).toEqual([
    {
      code: 'CB_PAGE_CANONICAL_MISSING',
      severity: 'warning',
      message: 'The page has no canonical URL.',
      hint: 'Add a <link rel="canonical"> with the URL of the page itself.',
      element: 'link[rel=canonical]',
      origin: { kind: 'page', page: '/' },
    },
    {
      code: 'CB_PAGE_DESCRIPTION_MISSING',
      severity: 'warning',
      message: 'The page has no meta description.',
      hint: 'Add a <meta name="description"> that sums up the page in a sentence or two.',
      element: 'meta[name=description]',
      origin: { kind: 'page', page: '/' },
    },
    {
      code: 'CB_PAGE_TITLE_MISSING',
      severity: 'error',
      message: 'The page has no title.',
      hint: 'Add a <title> that says what the page is about.',
      element: 'title',
      origin: { kind: 'page', page: '/' },
    },
  ])
})

test('a canonical that resolves to another built page points elsewhere; one to the page itself does not', () => {
  const site = builtSite([
    builtPage('/a/', { canonical: 'https://example.com/b/' }),
    builtPage('/b/', { canonical: 'https://example.com/b' }),
    builtPage('/c/', { canonical: '../c/?utm=x' }),
    builtPage('/e/', { canonical: '/b/', ...noindex }),
  ])

  expect(check(site, { origin: 'https://example.com' })).toEqual([
    {
      code: 'CB_PAGE_CANONICAL_ELSEWHERE',
      page: '/a/',
      message:
        'The canonical URL points to /b/, so search engines index that page instead of this one.',
    },
  ])
})

test('a canonical URL the build does not serve is an error, and the page stays its own canonical', () => {
  const site = builtSite(
    [
      builtPage('/', { canonical: 'https://example.com/' }),
      builtPage('/a/', { title: 'Same', canonical: 'https://example.com/old-a/' }),
      builtPage('/b/', { title: 'Same', canonical: '/old-b.html' }),
      builtPage('/c/', { canonical: '/menu.pdf' }),
      builtPage('/d/', { canonical: '/moved/' }),
    ],
    {
      redirects: [{ from: '/moved/', to: '/d/', status: 301 }],
      sitemap: ['https://example.com/'],
    },
  )

  expect(check(site, { origin: 'https://example.com' })).toEqual([
    {
      code: 'CB_PAGE_CANONICAL_NOT_BUILT',
      page: '/a/',
      message:
        'The canonical URL https://example.com/old-a/ points to no built page, redirect or host route.',
    },
    { code: 'CB_PAGE_TITLE_DUPLICATE', page: '/a/', message: expect.any(String) },
    { code: 'CB_SITE_SITEMAP_PAGE_MISSING', page: '/a/', message: expect.any(String) },
    { code: 'CB_PAGE_CANONICAL_NOT_BUILT', page: '/b/', message: expect.any(String) },
    { code: 'CB_PAGE_TITLE_DUPLICATE', page: '/b/', message: expect.any(String) },
    { code: 'CB_SITE_SITEMAP_PAGE_MISSING', page: '/b/', message: expect.any(String) },
    { code: 'CB_PAGE_CANONICAL_NOT_BUILT', page: '/c/', message: expect.any(String) },
    { code: 'CB_SITE_SITEMAP_PAGE_MISSING', page: '/c/', message: expect.any(String) },
  ])
})

test('an absolute canonical on another origin is reported when the site origin is known', () => {
  const site = builtSite([
    builtPage('/', { canonical: 'https://example.com/' }),
    builtPage('/a/', { canonical: 'https://staging.example.com/a/' }),
    builtPage('/b/', { canonical: 'http://example.com/b/' }),
  ])

  expect(check(site, { origin: 'https://example.com' })).toEqual([
    {
      code: 'CB_PAGE_CANONICAL_ORIGIN',
      page: '/a/',
      message:
        'The canonical URL https://staging.example.com/a/ is on https://staging.example.com, not on the site origin https://example.com.',
    },
    { code: 'CB_PAGE_CANONICAL_ORIGIN', page: '/b/', message: expect.any(String) },
  ])
  expect(check(site)).toEqual([])
})

test('pages that share a title get one finding each, naming the count and up to three others', () => {
  const site = builtSite([
    builtPage('/', { title: 'Fond' }),
    builtPage('/a/', { title: 'fond' }),
    builtPage('/b/', { title: 'Fond' }),
    builtPage('/c/', { title: 'Fond' }),
    builtPage('/d/', { title: 'Fond' }),
    builtPage('/copy/', { title: 'Fond', canonical: '/' }),
    builtPage('/hidden/', { title: 'Fond', ...noindex }),
    builtPage('/x/', { title: 'Pair' }),
    builtPage('/y/', { title: 'Pair' }),
  ])

  const titles = check(site).filter(({ code }) => code === 'CB_PAGE_TITLE_DUPLICATE')
  expect(titles.map(({ page }) => page)).toEqual(['/', '/a/', '/b/', '/c/', '/d/', '/x/', '/y/'])
  expect(titles[0].message).toBe(
    '5 pages share the title "Fond": this one, /a/, /b/, /c/ and 1 more.',
  )
  expect(titles[1].message).toBe(
    '5 pages share the title "fond": this one, /, /b/, /c/ and 1 more.',
  )
  expect(titles[5].message).toBe('2 pages share the title "Pair": this one and /y/.')
})

test('pages that share a description are reported the same way', () => {
  const site = builtSite([
    builtPage('/a/', { description: 'Recipes.' }),
    builtPage('/b/', { description: 'Recipes.' }),
    builtPage('/c/', { description: 'Recipes.' }),
  ])

  expect(check(site)).toEqual([
    {
      code: 'CB_PAGE_DESCRIPTION_DUPLICATE',
      page: '/a/',
      message: '3 pages share the description "Recipes.": this one, /b/ and /c/.',
    },
    { code: 'CB_PAGE_DESCRIPTION_DUPLICATE', page: '/b/', message: expect.any(String) },
    { code: 'CB_PAGE_DESCRIPTION_DUPLICATE', page: '/c/', message: expect.any(String) },
  ])
})

test('an indexable page needs exactly one h1', () => {
  const site = builtSite([
    builtPage('/none/', { headings: [{ level: 2, text: 'Section', body: '', words: 0 }] }),
    builtPage('/two/', {
      headings: [
        { level: 1, text: 'Fond', body: '', words: 0 },
        { level: 2, text: 'Section', body: '', words: 0 },
        { level: 1, text: 'Recipes', body: '', words: 0 },
      ],
    }),
    builtPage('/hidden/', {
      headings: [{ level: 2, text: 'Section', body: '', words: 0 }],
      ...noindex,
    }),
  ])

  expect(check(site)).toEqual([
    { code: 'CB_PAGE_H1_MISSING', page: '/none/', message: 'The page has no h1 heading.' },
    {
      code: 'CB_PAGE_H1_MULTIPLE',
      page: '/two/',
      message: 'The page has 2 h1 headings: "Fond" and "Recipes".',
    },
  ])
})

test('images without an alt attribute give one finding per page, source and element', () => {
  const img = (src?: string, alt?: string, landmark?: Landmark) => ({
    ...(src !== undefined && { src }),
    ...(alt !== undefined && { alt }),
    selector: 'img',
    ...(landmark && { landmark }),
  })
  const site = builtSite([
    builtPage('/a/', {
      images: [
        img('/1.png'),
        img('/2.png'),
        img('/1.png'),
        img('/1.png', undefined, 'footer'),
        img(),
        img('/d.png', ''),
      ],
    }),
    builtPage('/b/', { images: [img('/1.png'), img('/2.png', 'A chart')] }),
    builtPage('/hidden/', { images: [img('/1.png')], ...noindex }),
    builtPage('/app/', { headings: [], textLength: 0, images: [img('/1.png')] }),
  ])

  expect(
    checkSite(site)
      .filter(({ code }) => code === 'CB_PAGE_IMAGE_ALT_MISSING')
      .map(({ origin, message, target, element }) => ({
        page: origin.kind === 'page' && origin.page,
        message,
        target,
        element,
      })),
  ).toEqual([
    {
      page: '/a/',
      message: 'The image /1.png has no alt attribute.',
      target: '/1.png',
      element: 'body img',
    },
    { page: '/a/', message: expect.any(String), target: '/2.png', element: 'body img' },
    { page: '/a/', message: expect.any(String), target: '/1.png', element: 'footer img' },
    {
      page: '/a/',
      message: 'An image without a src has no alt attribute.',
      target: undefined,
      element: 'body img',
    },
    { page: '/b/', message: expect.any(String), target: '/1.png', element: 'body img' },
    { page: '/hidden/', message: expect.any(String), target: '/1.png', element: 'body img' },
  ])
})

test('each invalid JSON-LD block is an error with its parse error', () => {
  const site = builtSite([
    builtPage('/', {
      structuredData: [
        { valid: true, types: ['WebSite'] },
        { valid: false, error: "Expected ',' or '}' after property value in JSON at position 40" },
        { valid: false, error: 'JSON-LD must be an object or an array.' },
      ],
    }),
  ])

  expect(
    checkSite(site).map(({ code, severity, message }) => ({ code, severity, message })),
  ).toEqual([
    {
      code: 'CB_PAGE_STRUCTURED_DATA_INVALID',
      severity: 'error',
      message:
        "JSON-LD block 2 is invalid: Expected ',' or '}' after property value in JSON at position 40.",
    },
    {
      code: 'CB_PAGE_STRUCTURED_DATA_INVALID',
      severity: 'error',
      message: 'JSON-LD block 3 is invalid: JSON-LD must be an object or an array.',
    },
  ])
})

test('broken links give one finding per distinct href and element on each page', () => {
  const site = builtSite(
    [
      builtPage('/', {
        links: [
          '/nowhere/',
          '/nowhere/',
          '/nowhere',
          '#missing',
          '#missing',
          '/post/#gone',
          '/post/#intro',
          '/report.pdf',
          '/guide.pdf',
          '/old/#anything',
          '/api/live',
          'https://other.example/nowhere/',
          {
            href: '/nowhere/',
            selector: 'a.link',
            landmark: 'footer',
            placement: 'layout',
            text: '',
          },
          {
            href: '/nowhere/',
            selector: 'a.link',
            landmark: 'footer',
            placement: 'layout',
            text: '',
          },
        ],
      }),
      builtPage('/post/', { ids: ['intro'], links: ['/nowhere/'] }),
    ],
    {
      files: ['index.html', 'post/index.html', 'guide.pdf'],
      redirects: [{ from: '/old/*', to: '/', status: 301 }],
    },
  )

  expect(check(site, { origin: 'https://example.com', hostRoutes: ['/api/live'] })).toEqual([
    {
      code: 'CB_LINK_ANCHOR_MISSING',
      page: '/',
      message: 'The link #missing points to an id that this page does not have.',
    },
    {
      code: 'CB_LINK_ANCHOR_MISSING',
      page: '/',
      message: 'The link /post/#gone points to an id that /post/ does not have.',
    },
    {
      code: 'CB_LINK_FILE_MISSING',
      page: '/',
      message: 'The link /report.pdf points to a file that is not in the build.',
    },
    {
      code: 'CB_LINK_PAGE_MISSING',
      page: '/',
      message: 'The link /nowhere/ points to no built page, redirect or host route.',
    },
    {
      code: 'CB_LINK_PAGE_MISSING',
      page: '/',
      message: 'The link /nowhere points to no built page, redirect or host route.',
    },
    {
      code: 'CB_LINK_PAGE_MISSING',
      page: '/',
      message: 'The link /nowhere/ points to no built page, redirect or host route.',
    },
    { code: 'CB_LINK_PAGE_MISSING', page: '/post/', message: expect.any(String) },
  ])
})

test('a link finding names its href and element; head findings name a fixed subject', () => {
  const site = builtSite([
    builtPage('/', {
      title: undefined,
      description: undefined,
      canonical: 'https://staging.example.com/',
      headings: [],
      structuredData: [{ valid: false, error: 'Bad JSON' }],
      links: [
        {
          href: '#gone',
          selector: 'a.toc-link.active',
          landmark: 'nav',
          placement: 'layout',
          text: '',
        },
        { href: '#gone', selector: 'a', placement: 'content', text: '' },
      ],
    }),
    builtPage('/a/', { canonical: undefined }),
    builtPage('/b/', { canonical: '/', title: 'Same', description: 'Same.' }),
    builtPage('/c/', { title: 'Same', description: 'Same.' }),
    builtPage('/d/', { title: 'Same', description: 'Same.' }),
  ])

  const subjects = checkSite(site, { origin: 'https://example.com' }).map(
    ({ code, target, element }) => [code, element, target],
  )
  expect(subjects).toEqual([
    ['CB_LINK_ANCHOR_MISSING', 'nav a.toc-link.active', '#gone'],
    ['CB_LINK_ANCHOR_MISSING', 'body a', '#gone'],
    ['CB_PAGE_CANONICAL_ORIGIN', 'link[rel=canonical]', 'https://staging.example.com/'],
    ['CB_PAGE_DESCRIPTION_MISSING', 'meta[name=description]', undefined],
    ['CB_PAGE_H1_MISSING', 'h1', undefined],
    ['CB_PAGE_STRUCTURED_DATA_INVALID', 'script[type=application/ld+json]', undefined],
    ['CB_PAGE_TITLE_MISSING', 'title', undefined],
    ['CB_PAGE_CANONICAL_MISSING', 'link[rel=canonical]', undefined],
    ['CB_PAGE_CANONICAL_ELSEWHERE', 'link[rel=canonical]', '/'],
    ['CB_PAGE_DESCRIPTION_DUPLICATE', 'meta[name=description]', 'Same.'],
    ['CB_PAGE_TITLE_DUPLICATE', 'title', 'Same'],
    ['CB_PAGE_DESCRIPTION_DUPLICATE', 'meta[name=description]', 'Same.'],
    ['CB_PAGE_TITLE_DUPLICATE', 'title', 'Same'],
  ])
})

test('a link from an indexable page to a noindex page is reported; links between noindex pages are not', () => {
  const site = builtSite([
    builtPage('/', { links: ['/private/', '/private/#form', '/fr/private/'] }),
    builtPage('/private/', {
      ids: ['form'],
      links: ['#form', '/private/', '/fr/private/'],
      ...noindex,
    }),
    builtPage('/fr/private/', { links: ['/private/'], ...noindex }),
  ])

  expect(check(site)).toEqual([
    {
      code: 'CB_LINK_NOINDEX_TARGET',
      page: '/',
      message: 'The link /private/ points to /private/, a page marked noindex.',
    },
    {
      code: 'CB_LINK_NOINDEX_TARGET',
      page: '/',
      message: expect.stringContaining('/private/#form'),
    },
    { code: 'CB_LINK_NOINDEX_TARGET', page: '/', message: expect.stringContaining('/fr/private/') },
  ])
})

test('findings come sorted by page path, then code', () => {
  const site = builtSite([
    builtPage('/a/', {
      headings: [{ level: 2, text: 'x', body: '', words: 0 }],
      description: undefined,
    }),
    builtPage('/b/', { title: 'Shared', links: ['/gone/'] }),
    builtPage('/c/', { title: 'Shared' }),
  ])

  expect(check(site).map(({ page, code }) => [page, code])).toEqual([
    ['/a/', 'CB_PAGE_DESCRIPTION_MISSING'],
    ['/a/', 'CB_PAGE_H1_MISSING'],
    ['/b/', 'CB_LINK_PAGE_MISSING'],
    ['/b/', 'CB_PAGE_TITLE_DUPLICATE'],
    ['/c/', 'CB_PAGE_TITLE_DUPLICATE'],
  ])
})
