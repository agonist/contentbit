import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

import { readRenderedPageFacts } from './index.js'

const fixture = (file: string) =>
  readFile(fileURLToPath(new URL(`../fixtures/${file}`, import.meta.url)), 'utf8')

describe('an Astro-like blog post', async () => {
  const facts = readRenderedPageFacts(await fixture('astro-like/blog/first-post/index.html'))

  test('reads the head with entities decoded and the title whitespace collapsed', () => {
    expect(facts.lang).toBe('en')
    expect(facts.title).toBe("Shipping a static site: what works & what doesn't | Harbor Notes")
    expect(facts.description).toBe(
      'What a static build gets right, and the parts that still need care.',
    )
    expect(facts.canonical).toBe('https://harbor.example/blog/first-post/')
    expect(facts.robots).toEqual({ noindex: false, nofollow: false })
    expect(facts.redirect).toBeUndefined()
  })

  test('reads hreflang alternates and ignores alternates without hreflang', () => {
    expect(facts.alternates).toEqual([
      { hreflang: 'en', href: 'https://harbor.example/blog/first-post/' },
      { hreflang: 'fr', href: 'https://harbor.example/fr/blog/first-post/' },
      { hreflang: 'x-default', href: 'https://harbor.example/blog/first-post/' },
    ])
  })

  test('lists every @type in a JSON-LD @graph, nested ones included', () => {
    expect(facts.structuredData).toEqual([
      { valid: true, types: ['BlogPosting', 'Person', 'BreadcrumbList', 'ListItem'] },
    ])
  })

  test('decodes heading text and keeps heading ids exactly as the template wrote them', () => {
    expect(facts.headings.map(({ level, text, id }) => ({ level, text, id }))).toStrictEqual([
      { level: 1, text: 'Shipping a static site', id: undefined },
      { level: 2, text: 'Why static', id: 'why-static' },
      { level: 2, text: 'Choosing a host', id: 'choosing-a-host' },
      { level: 3, text: 'Cache headers', id: 'cache-headers' },
      { level: 2, text: "What doesn't work", id: 'what-doesn39t-work' },
    ])
    expect(facts.ids).toEqual([
      'why-static',
      'choosing-a-host',
      'cache-headers',
      'what-doesn39t-work',
    ])
  })

  test('gives each link its text, selector, landmark and placement', () => {
    expect(facts.links).toStrictEqual([
      {
        href: '/',
        selector: 'a.brand',
        landmark: 'nav',
        placement: 'layout',
        text: 'Harbor Notes',
      },
      {
        href: '/blog/first-post/',
        selector: 'a.nav-link.active',
        landmark: 'nav',
        placement: 'layout',
        text: 'Blog',
      },
      {
        href: '#why-static',
        selector: 'a.toc-link',
        landmark: 'nav',
        placement: 'layout',
        text: 'Why static',
      },
      {
        href: '#choosing-a-host',
        selector: 'a.toc-link',
        landmark: 'nav',
        placement: 'layout',
        text: 'Choosing a host',
      },
      {
        href: '#what-doesnt-work',
        selector: 'a.toc-link',
        landmark: 'nav',
        placement: 'layout',
        text: "What doesn't work",
      },
      {
        href: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching',
        rel: 'noopener noreferrer',
        selector: 'a',
        landmark: 'main',
        placement: 'content',
        text: 'cache',
      },
      {
        href: '/fr/blog/first-post/#ce-qui-ne-marche-pas',
        selector: 'a',
        landmark: 'main',
        placement: 'content',
        text: 'French version',
      },
      {
        href: '/',
        selector: 'a.related-link',
        landmark: 'aside',
        placement: 'layout',
        text: 'Home',
      },
      {
        href: '/fr/blog/first-post/',
        selector: 'a.lang-link',
        landmark: 'footer',
        placement: 'layout',
        text: 'Français',
      },
    ])
  })

  test('splits the content text at each content heading, leaving out the layout landmarks', () => {
    expect(facts.intro).toBe('')
    expect(facts.headings.map(({ text, body, words }) => ({ text, body, words }))).toStrictEqual([
      { text: 'Shipping a static site', body: '', words: 4 },
      {
        text: 'Why static',
        body: 'A static build is a folder of files. Any host can serve it, and a cache can keep it close to readers.',
        words: 24,
      },
      { text: 'Choosing a host', body: '', words: 3 },
      {
        text: 'Cache headers',
        body: 'Hashed assets can be cached for a year; pages should be revalidated.',
        words: 14,
      },
      {
        text: "What doesn't work",
        body: 'Search forms and comments need a server. See the French version.',
        words: 14,
      },
    ])
  })

  test('tells an image with no alt attribute from a decorative one', () => {
    expect(facts.images).toStrictEqual([
      {
        src: '/_astro/harbor.Dq81kLmz_Z1xYq0.webp',
        alt: 'A harbor at dawn',
        selector: 'img.post-cover',
        landmark: 'main',
      },
      { src: '/_astro/divider.svg', alt: '', selector: 'img.divider', landmark: 'main' },
      { src: '/_astro/build-times.B7cq2Lp1.webp', selector: 'img.figure-image', landmark: 'main' },
    ])
  })
})

test('a landmark ends where its element closes, even when the close is implied', () => {
  const facts = readRenderedPageFacts(
    '<body><nav><ul><li><a href="/a">A</nav><div role="contentinfo"><a href="/b">B</a></div><a href="/c">C</a></body>',
  )
  expect(facts.links).toStrictEqual([
    { href: '/a', selector: 'a', landmark: 'nav', placement: 'layout', text: 'A' },
    { href: '/b', selector: 'a', landmark: 'footer', placement: 'layout', text: 'B' },
    { href: '/c', selector: 'a', placement: 'content', text: 'C' },
  ])
})

test.each([
  ['an article', 'content', '<article>', '</article>'],
  ['a section', 'content', '<section>', '</section>'],
  ['main', 'layout', '<main>', '</main>'],
  ['an element with the region role', 'content', '<div role="region" aria-label="Post">', '</div>'],
] as const)(
  'a header inside %s is its own, so its headings and links are content, and a footer there is %s',
  (_, footer, open, close) => {
    const facts = readRenderedPageFacts(
      `<header><a href="/">Site</a></header>${open}<header><h1>Title</h1><a href="/tags/bread/">Bread</a></header><p>Lead.</p><footer><a href="/edit/">Edit this page</a></footer>${close}<footer><a href="/about/">About</a></footer>`,
    )
    expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
      { text: 'Title', body: footer === 'content' ? 'Bread Lead. Edit this page' : 'Bread Lead.' },
    ])
    expect(facts.links.map(({ text, placement }) => [text, placement])).toStrictEqual([
      ['Site', 'layout'],
      ['Bread', 'content'],
      ['Edit this page', footer],
      ['About', 'layout'],
    ])
  },
)

test("the footer of the page content is layout, and a testimonial's or a card's footer inside it is content", () => {
  const facts = readRenderedPageFacts(
    '<main><article><h1>Bakery</h1><blockquote><p>The best rye in town.</p><footer>Ada, <cite>Harbor Notes</cite></footer></blockquote><h2>Breads</h2><section><article class="card"><h3>Rye</h3><p>Dense and sour.</p><footer><a href="/breads/rye/">Read more</a></footer></article></section><footer><a href="https://github.com/x/edit/main/bakery.md">Edit this page</a><p>Last updated on Jul 10, 2026</p></footer></article></main>',
  )
  expect(facts.outline.map(({ text, body }) => [text, body])).toStrictEqual([
    ['Bakery', 'The best rye in town. Ada, Harbor Notes'],
    ['Breads', ''],
    ['Rye', 'Dense and sour. Read more'],
  ])
  expect(facts.links.map(({ text, placement }) => [text, placement])).toStrictEqual([
    ['Read more', 'content'],
    ['Edit this page', 'layout'],
  ])
})

test.each([
  [
    'Starlight',
    '<main><h1 id="_top">Getting Started</h1><div class="sl-markdown-content"><p>Starlight is a documentation theme.</p><aside aria-label="See it in action" class="starlight-aside starlight-aside--tip"><p class="starlight-aside__title" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>See it in action</p><div class="starlight-aside__content"><p>Try Starlight in your browser: <a href="https://stackblitz.com/github/withastro/starlight">open the template on StackBlitz</a>.</p></div></aside></div></main>',
    'Starlight is a documentation theme. See it in action Try Starlight in your browser: open the template on StackBlitz.',
  ],
  [
    "the starters' callout block",
    '<main><article><h1>Grinder notes</h1><p>Write every change down.</p><aside data-cb-styled class="bg-card my-6 border"><div class="flex items-center gap-2"><svg aria-hidden="true"></svg><span class="font-mono">Tip</span><span class="ml-1">Move in one language</span></div><div class="px-4 py-3"><p>Record each change in <a href="/blog/dialing-in-espresso/">one unit</a>.</p></div></aside></article></main>',
    'Write every change down. Tip Move in one language Record each change in one unit.',
  ],
])('a callout as %s renders it is content', (_, html, body) => {
  const facts = readRenderedPageFacts(html)
  expect(facts.outline.map((heading) => heading.body)).toStrictEqual([body])
  expect(facts.links.map(({ landmark, placement }) => [landmark, placement])).toStrictEqual([
    ['main', 'content'],
  ])
})

test.each([
  [
    'a table of contents in a nav, as Starlight, VitePress, Docusaurus and MDN render it',
    '<aside class="right-sidebar"><nav aria-labelledby="toc-title"><h2 id="toc-title">On this page</h2><ul><li><a href="#steps">Steps</a></li><li><a href="#notes">Notes</a></li></ul></nav></aside>',
    'nav',
  ],
  [
    'a sidebar of links with no nav, as Nextra and Fumadocs render it',
    '<aside class="nextra-sidebar"><ul><li><a href="/docs/">Introduction</a></li><li><button>Guide</button><ul><li><a href="/docs/guide/markdown/">Markdown</a></li></ul></li></ul></aside>',
    'aside',
  ],
  [
    'a list of related posts',
    '<aside><h2>Related</h2><ul><li><a href="/blog/rye/">Rye bread at home</a></li><li><a href="/blog/spelt/">Baking with spelt</a></li></ul></aside>',
    'aside',
  ],
])('%s is layout, even inside the page content', (_, aside, landmark) => {
  const facts = readRenderedPageFacts(
    `<main><h1>Title</h1><p>One two.</p>${aside}<h2 id="steps">Steps</h2><p>Three.</p></main>`,
  )
  expect(facts.outline.map(({ text, body }) => [text, body])).toStrictEqual([
    ['Title', 'One two.'],
    ['Steps', 'Three.'],
  ])
  expect(facts.links.map((link) => [link.landmark, link.placement])).toStrictEqual([
    [landmark, 'layout'],
    [landmark, 'layout'],
  ])
})

const DOCS_PAGES = {
  Docusaurus: [
    '<nav aria-label="Main" class="navbar"><a href="/">My Site</a></nav>',
    '<div class="main-wrapper"><div class="docRoot"><aside class="theme-doc-sidebar-container"><nav aria-label="Docs sidebar"><a href="/docs/intro/">Intro</a></nav></aside>',
    '<main class="docMainContainer"><div class="container"><div class="row"><div class="col docItemCol"><div class="docItemContainer"><article>',
    '<nav class="theme-doc-breadcrumbs" aria-label="Breadcrumbs"><ul class="breadcrumbs"><li><a href="/docs/">Docs</a></li></ul></nav>',
    '<div class="theme-doc-markdown markdown"><header><h1>Installation</h1></header><p>Docusaurus is a set of <a href="https://www.npmjs.com/">npm</a> packages.</p><h2 id="requirements">Requirements</h2><p>Node.js 20 or above.</p></div>',
    '<footer class="theme-doc-footer"><a href="https://github.com/x/edit/main/docs/installation.mdx" class="theme-edit-this-page">Edit this page</a><span class="theme-last-updated">Last updated on Jul 10, 2026</span></footer>',
    '</article><nav class="pagination-nav" aria-label="Docs pages"><a class="pagination-nav__link--next" href="/docs/configuration/"><div class="pagination-nav__sublabel">Next</div><div class="pagination-nav__label">Configuration</div></a></nav></div></div>',
    '<div class="col col--3"><div class="theme-doc-toc-desktop"><ul class="table-of-contents"><li><a href="#requirements" class="table-of-contents__link">Requirements</a></li></ul></div></div>',
    '</div></div></main></div></div><footer class="theme-layout-footer footer"><a href="/blog/">Blog</a></footer>',
  ],
  VitePress: [
    '<a href="#VPContent" class="VPSkipLink visually-hidden">Skip to content</a>',
    '<div class="Layout"><header class="VPNav"><nav aria-label="Main Navigation"><a href="/guide/what-is-vitepress">Guide</a></nav></header>',
    '<aside class="VPSidebar"><nav class="nav" id="VPSidebarNav"><a href="/guide/getting-started">Getting Started</a></nav></aside>',
    '<div class="VPContent" id="VPContent"><div class="VPDoc"><div class="container">',
    '<div class="aside"><div class="VPDocAside"><nav aria-labelledby="doc-outline-aria-label" class="VPDocAsideOutline"><div class="outline-title" role="heading" aria-level="2" id="doc-outline-aria-label">On this page</div><ul><li><a href="#installation" class="outline-link">Installation</a></li></ul></nav></div></div>',
    '<div class="content"><div class="content-container"><main class="main"><div class="vp-doc"><h1 id="getting-started">Getting Started</h1><p>Try it on <a href="https://vitepress.new">StackBlitz</a>.</p><h2 id="installation">Installation</h2><p>Install Node.js 22.</p></div></main>',
    '<footer class="VPDocFooter"><div class="edit-info"><div class="edit-link"><a href="https://github.com/vuejs/vitepress/edit/main/docs/en/guide/getting-started.md">Edit this page on GitHub</a></div></div><nav class="prev-next" aria-labelledby="doc-footer-aria-label"><span class="visually-hidden" id="doc-footer-aria-label">Pager</span><a href="/guide/routing" class="pager-link next"><span class="desc">Next page</span><span class="title">Routing</span></a></nav></footer>',
    '</div></div></div></div></div><footer class="VPFooter"><p>Released under the MIT License.</p></footer></div>',
  ],
  Starlight: [
    '<a href="#_top" class="sl-skip-link">Skip to content</a>',
    '<div class="page sl-flex"><header class="header"><a href="/" class="site-title">Starlight</a></header>',
    '<nav class="sidebar" aria-label="Main"><a href="/getting-started/" aria-current="page">Getting Started</a></nav>',
    '<div class="main-frame"><div class="lg:sl-flex"><aside class="right-sidebar-container"><starlight-toc><nav aria-labelledby="starlight__on-this-page"><h2 id="starlight__on-this-page">On this page</h2><ul><li><a href="#_top">Overview</a></li><li><a href="#quick-start">Quick Start</a></li></ul></nav></starlight-toc></aside>',
    '<div class="main-pane"><main><div class="content-panel"><div class="sl-container"><h1 id="_top">Getting Started</h1></div></div>',
    '<div class="content-panel"><div class="sl-container"><div class="sl-markdown-content"><p>Starlight is a documentation theme built on <a href="https://astro.build">Astro</a>.</p><div class="sl-heading-wrapper level-h2"><h2 id="quick-start">Quick Start</h2><a class="sl-anchor-link" href="#quick-start"><span class="sr-only">Section titled “Quick Start”</span></a></div><p>Run the create command.</p></div>',
    '<footer class="sl-flex"><div class="meta sl-flex"><a href="https://github.com/withastro/starlight/edit/main/docs/src/content/docs/getting-started.mdx" class="sl-flex">Edit page</a><p>Last updated: <time datetime="2025-10-15">Oct 15, 2025</time></p></div><div class="pagination-links" dir="ltr"><a href="/manual-setup/" rel="next"><span>Next<br><span class="link-title">Manual Setup</span></span></a></div></footer>',
    '</div></div></main></div></div></div></div>',
  ],
  Nextra: [
    '<a href="#nextra-skip-nav" class="nextra-skip-nav">Skip to Content</a>',
    '<div class="nextra-banner"><a href="https://the-guild.dev/blog/nextra-4">Nextra 4.0 is released. Read blogpost</a></div>',
    '<header class="nextra-navbar"><nav><a href="/" aria-label="Home page">Nextra</a></nav></header>',
    '<div class="x:mx-auto x:flex"><aside class="nextra-sidebar"><a href="/docs/guide/markdown">Markdown</a></aside>',
    '<nav class="nextra-toc" aria-label="table of contents"><p>On This Page</p><ul><li><a href="#mdx">MDX</a></li></ul></nav>',
    '<article class="x:w-full"><div class="nextra-breadcrumb"><a title="Documentation" href="/docs">Documentation</a><a title="Guide" href="/docs/guide">Guide</a><span title="Markdown">Markdown</span></div>',
    '<main data-pagefind-body="true"><h1>Markdown</h1><h2 id="mdx">MDX</h2><p>Nextra renders every page with <a href="https://mdxjs.com/about">MDX</a>.</p></main>',
    '<div class="x:mt-12">Last updated on <time datetime="2025-10-03T23:36:17.000Z">October 3, 2025</time></div>',
    '<div class="x:mb-8 x:flex"><a title="Guide" href="/docs/guide">Guide</a><a title="Syntax Highlighting" href="/docs/guide/syntax-highlighting">Syntax Highlighting</a></div>',
    '</article></div><footer><p>MIT 2026 © Nextra.</p></footer>',
  ],
  Fumadocs: [
    '<a href="#nd-page" class="sr-only focus-visible:not-sr-only">Skip to Content</a>',
    '<div id="fd-spacious-layout"><aside id="nd-sidebar"><a href="/docs">Introduction</a></aside><header id="nd-subnav"><a href="/">Fumadocs</a></header>',
    '<main id="nd-page-panel"><header class="sticky z-10 flex"><button type="button">On this page</button><button type="button">Ask AI</button></header>',
    '<div class="flex flex-1 items-start"><article id="nd-page" class="flex flex-col"><h1 class="font-semibold">Navigation</h1><p>Organize sidebar pages.</p>',
    '<div class="prose"><h2 id="overview">Overview</h2><p>Fumadocs UI provides <a href="/docs/ui/layouts">layouts</a>.</p></div>',
    '<nav class="grid grid-cols-2"><a href="/docs/search"><span>Previous Page</span><p>Search</p></a></nav></article>',
    '<div id="nd-toc" class="sticky flex flex-col"><h3 id="toc-title">On this page</h3><div><a href="#overview">Overview</a></div></div></div></main></div>',
  ],
}

test.each([
  [
    'Docusaurus',
    [
      ['Installation', 'Docusaurus is a set of npm packages.'],
      ['Requirements', 'Node.js 20 or above.'],
    ],
    ['npm'],
  ],
  [
    'VitePress',
    [
      ['Getting Started', 'Try it on StackBlitz.'],
      ['Installation', 'Install Node.js 22.'],
    ],
    ['StackBlitz'],
  ],
  [
    'Starlight',
    [
      ['Getting Started', 'Starlight is a documentation theme built on Astro.'],
      ['Quick Start', 'Run the create command.'],
    ],
    ['Astro', 'Section titled “Quick Start”'],
  ],
  [
    'Nextra',
    [
      ['Markdown', ''],
      ['MDX', 'Nextra renders every page with MDX.'],
    ],
    ['MDX'],
  ],
  [
    'Fumadocs',
    [
      ['Navigation', 'Organize sidebar pages.'],
      ['Overview', 'Fumadocs UI provides layouts.'],
    ],
    ['layouts'],
  ],
] as const)(
  'a %s docs page keeps its table of contents, breadcrumbs, edit link and pagination out of its content',
  (framework, outline, contentLinks) => {
    const facts = readRenderedPageFacts(DOCS_PAGES[framework].join(''))
    expect({
      intro: facts.intro,
      outline: facts.outline.map(({ text, body }) => [text, body]),
      contentLinks: facts.links.flatMap(({ text, placement }) =>
        placement === 'content' ? [text] : [],
      ),
    }).toStrictEqual({ intro: '', outline, contentLinks })
  },
)

test('a page that lists articles under its h1 keeps main as its content, with the footer of each article', () => {
  const facts = readRenderedPageFacts(
    '<main><h1>Blog</h1><article><h2><a href="/blog/rye/">Rye</a></h2><p>Dense and sour.</p><footer><a href="/blog/rye/">Read more</a></footer></article><article><h2><a href="/blog/spelt/">Spelt</a></h2><p>Nutty.</p></article></main>',
  )
  expect(facts.outline.map(({ text, body }) => [text, body])).toStrictEqual([
    ['Blog', ''],
    ['Rye', 'Dense and sour. Read more'],
    ['Spelt', 'Nutty.'],
  ])
  expect(facts.links.map(({ text, placement }) => [text, placement])).toStrictEqual([
    ['Rye', 'content'],
    ['Read more', 'content'],
    ['Spelt', 'content'],
  ])
})

test('an element with a landmark role is a landmark wherever it sits', () => {
  const facts = readRenderedPageFacts(
    '<article><div role="banner"><a href="/">Site</a></div><p>Text.</p><div role="contentinfo"><a href="/about/">About</a></div></article>',
  )
  expect(facts.links.map(({ landmark }) => landmark)).toStrictEqual(['header', 'footer'])
})

test('textLength counts collapsed visible text and skips head, script, style, template and noscript', () => {
  const facts =
    readRenderedPageFacts(`<html><head><title>Not counted</title><style>p{}</style></head>
<body>
  <p>Hello,
     world</p>
  <script>window.counted = false</script><style>.x{}</style>
  <template><p>Not counted</p></template><noscript>Not counted</noscript>
  <p>Caf&eacute;</p>
</body></html>`)
  expect(facts.textLength).toBe('Hello, world Café'.length)
})

test('textLength counts text on a page whose optional head and body tags are left out', () => {
  const facts = readRenderedPageFacts('<!doctype html><title>Short</title><p>Only this')
  expect(facts.title).toBe('Short')
  expect(facts.textLength).toBe('Only this'.length)
})

test('the title is the first title outside svg', () => {
  const facts = readRenderedPageFacts(
    '<body><svg><title>Icon</title></svg><title>Late title</title><title>Second</title></body>',
  )
  expect(facts.title).toBe('Late title')
  expect(readRenderedPageFacts('<svg><title>Icon</title></svg>').title).toBeUndefined()
})

test('robots directives come from the robots and googlebot meta tags', () => {
  const read = (html: string) => readRenderedPageFacts(html).robots
  expect(read('<meta name="robots" content="noindex, follow">')).toEqual({
    noindex: true,
    nofollow: false,
  })
  expect(read('<meta name="GoogleBot" content="NOFOLLOW">')).toEqual({
    noindex: false,
    nofollow: true,
  })
  expect(read('<meta name="robots" content="none">')).toEqual({ noindex: true, nofollow: true })
  expect(read('<meta name="bingbot" content="noindex">')).toEqual({
    noindex: false,
    nofollow: false,
  })
})

test('a meta refresh gives the redirect target', () => {
  const read = (content: string) =>
    readRenderedPageFacts(`<meta http-equiv="refresh" content="${content}">`).redirect
  expect(read('0;url=/docs/')).toBe('/docs/')
  expect(read("1; URL='https://ledger.example/docs/'")).toBe('https://ledger.example/docs/')
  expect(read('0;url=/search?q=a&amp;b=c')).toBe('/search?q=a&b=c')
  expect(read('30')).toBeUndefined()
})

test('invalid JSON-LD becomes an invalid block instead of an error', () => {
  const facts = readRenderedPageFacts(`
    <script type="application/ld+json">{"@type": "Article",}</script>
    <script type="application/ld+json">"just a string"</script>
    <script type="application/ld+json">[{"@type": ["WebSite", "WebPage"]}, {"@type": "Organization"}]</script>
    <script type="application/json">{"not": "structured data"}</script>`)
  expect(facts.structuredData).toEqual([
    { valid: false, error: expect.any(String) },
    { valid: false, error: expect.any(String) },
    { valid: true, types: ['WebSite', 'WebPage', 'Organization'] },
  ])
})

test('ids are listed once each, in document order', () => {
  const facts = readRenderedPageFacts(
    '<h2 id="a">A</h2><p id="b"></p><span id="a"></span><i id=""></i>',
  )
  expect(facts.ids).toEqual(['a', 'b'])
})

test('a link reads its text with the alt of the images inside it, and block elements split words', () => {
  const facts = readRenderedPageFacts(
    '<a href="/logo"><img src="/l.svg" alt="Harbor"></a><a href="/card"><img alt="Boats"><div>Moorings</div><div>Prices</div></a><a href="/word">un<em>believ</em>able</a>',
  )
  expect(facts.links.map(({ text }) => text)).toEqual([
    'Harbor',
    'Boats Moorings Prices',
    'unbelievable',
  ])
})

test('elements that touch with no text between them are separate words, markup inside a word is not', () => {
  const facts = readRenderedPageFacts(
    '<main><a href="/docs/"><span class="hidden sm:inline">Documentation</span><span class="sm:hidden">Docs</span></a><a href="/prices"><span><strong>Prices</strong><small>What each site costs.</small></span></a><p><button><span>Tip</span><span>Rice is mushy</span></button> H<sub>2</sub>O, un<em>believ</em>able, super<wbr>califragilistic</p></main>',
  )
  expect(facts.links.map(({ text }) => text)).toEqual([
    'Documentation Docs',
    'Prices What each site costs.',
  ])
  expect(facts.intro).toBe(
    'Documentation Docs Prices What each site costs. Tip Rice is mushy H2O, unbelievable, supercalifragilistic',
  )
})

test('link and heading text is visible text, and an empty link falls back to its aria-label', () => {
  const facts = readRenderedPageFacts(
    '<main><h2>Run<script>var a = 1</script></h2><a href="/x">Go<script>var a = 1</script><noscript>Enable JS</noscript></a><a href="/gh" aria-label="GitHub"><svg><title>Logo</title><path d=""/></svg></a><p>un<label>believ</label>able super<wbr>califragilistic</p></main>',
  )
  expect(facts.links.map(({ text }) => text)).toEqual(['Go', 'GitHub'])
  expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
    { text: 'Run', body: 'Go unbelievable supercalifragilistic' },
  ])
})

test('the intro holds all content text on a page with no content heading, without code blocks or unrendered templates', () => {
  expect(
    readRenderedPageFacts(
      '<main><p>Intro.</p><pre>npm run build</pre><template><h2>Card</h2></template><p>More.</p></main>',
    ).intro,
  ).toBe('Intro. More.')
})

test('links set side by side keep their words apart, and code blocks are not section text', () => {
  const facts = readRenderedPageFacts(
    '<main><h2>Contents</h2><a href="#a">First part</a><a href="#b">Second part</a><p>Read <a href="/g">the guide</a>. Then run:</p><pre><code>npm run build</code></pre></main>',
  )
  expect(facts.headings).toStrictEqual([
    {
      level: 2,
      text: 'Contents',
      body: 'First part Second part Read the guide. Then run:',
      words: 10,
    },
  ])
})

test('a heading inside a layout landmark does not end the section around it', () => {
  const facts = readRenderedPageFacts(
    '<header><h1>Site</h1></header><main><p>Before the title.</p><h1>Title</h1><p>One two</p><aside><h2>Related</h2><a href="/rye/">Skipped</a></aside><p>three.</p><script>var x = "not text"</script></main><footer><p>Footer</p></footer>',
  )
  expect(facts.intro).toBe('Before the title.')
  expect(facts.headings.map(({ text, body, words }) => ({ text, body, words }))).toStrictEqual([
    { text: 'Site', body: '', words: 1 },
    { text: 'Title', body: 'One two three.', words: 4 },
    { text: 'Related', body: '', words: 1 },
  ])
  expect(facts.outline.map(({ text }) => text)).toEqual(['Title'])
  expect(facts.words).toBe(3 + 4)
})

test.each([
  ['a main element', '<main>', '</main>'],
  ['the main role', '<div role="main">', '</div>'],
])('on a page with %s, only the text and links inside it are content', (_, open, close) => {
  const facts = readRenderedPageFacts(
    `<a href="#content">Skip to content</a><div class="toc"><h3>On this page</h3><a href="#steps">Steps</a></div>${open}<h1>Title</h1><p>One two.</p><h2 id="steps">Steps</h2><p>Three.</p>${close}<div class="cookies">We use cookies.</div>`,
  )
  expect(facts.intro).toBe('')
  expect(facts.headings.map(({ text, body, words }) => ({ text, body, words }))).toStrictEqual([
    { text: 'On this page', body: '', words: 3 },
    { text: 'Title', body: 'One two.', words: 3 },
    { text: 'Steps', body: 'Three.', words: 2 },
  ])
  expect(facts.outline.map(({ text }) => text)).toEqual(['Title', 'Steps'])
  expect(facts.words).toBe(5)
  expect(facts.links.map(({ text, placement }) => [text, placement])).toStrictEqual([
    ['Skip to content', 'layout'],
    ['Steps', 'layout'],
  ])
})

test('a page whose h1 sits above its main element keeps the whole page as content', () => {
  const facts = readRenderedPageFacts(
    '<header><h1>Site</h1></header><section class="hero"><h1>Title</h1><p>Lead.</p></section><main><p>Body.</p></main>',
  )
  expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
    { text: 'Site', body: '' },
    { text: 'Title', body: 'Lead. Body.' },
  ])
})

test("a link to the heading just before it is the heading's permalink, not section text", () => {
  const facts = readRenderedPageFacts(
    '<main><div class="sl-heading-wrapper"><h2 id="install">Install</h2><a class="sl-anchor-link" href="#install"><span class="sr-only">Section titled “Install”</span></a></div><p>Install it. See <a href="#install">this step</a>.</p></main>',
  )
  expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
    { text: 'Install', body: 'Install it. See this step.' },
  ])
  expect(facts.links.map(({ text }) => text)).toEqual(['Section titled “Install”', 'this step'])
})

test('a main element that does not render leaves the whole page as content', () => {
  const facts = readRenderedPageFacts('<template><main><p>Card</p></main></template><p>Text.</p>')
  expect(facts.intro).toBe('Text.')
})

test("the page's words are its intro and its content headings with their sections", () => {
  const facts = readRenderedPageFacts(
    '<header><h1>Site</h1></header><main><p>Before the title.</p><h1>Title</h1><p>One two</p><aside><h2>Related</h2><a href="/rye/">Skipped</a></aside><p>three.</p><h2>Empty</h2></main><footer><h2>Footer</h2></footer>',
  )
  expect(facts.words).toBe(8)
  expect(readRenderedPageFacts('<main><p>Only an intro here.</p></main>').words).toBe(4)
})

test('malformed HTML still yields the facts it contains', () => {
  const facts = readRenderedPageFacts(
    '<html lang="en"><title>Broken</title><main></div></span><a href="/x" class="one  two ">X<h2 id="cut">Cut <b>off',
  )
  expect(facts.lang).toBe('en')
  expect(facts.title).toBe('Broken')
  expect(facts.links).toStrictEqual([
    {
      href: '/x',
      selector: 'a.one.two',
      landmark: 'main',
      placement: 'content',
      text: 'X Cut off',
    },
  ])
  expect(facts.headings).toStrictEqual([
    { level: 2, text: 'Cut off', id: 'cut', body: '', words: 2 },
  ])
  expect(readRenderedPageFacts('<h2>Cut <b class="unterminated').headings).toStrictEqual([
    { level: 2, text: 'Cut', body: '', words: 1 },
  ])
})

test('tags and roles named like object properties are neither headings nor landmarks', () => {
  const facts = readRenderedPageFacts(
    '<constructor>x</constructor><div role="constructor"><a href="/y">y</a></div>',
  )
  expect(facts.headings).toEqual([])
  expect(facts.links).toStrictEqual([
    { href: '/y', selector: 'a', placement: 'content', text: 'y' },
  ])
})
