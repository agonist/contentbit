import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

import { linkPlacement, readRenderedPageFacts } from './index.js'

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

  test('gives each link its text, selector and landmark', () => {
    expect(facts.links).toStrictEqual([
      { href: '/', selector: 'a.brand', landmark: 'nav', text: 'Harbor Notes' },
      { href: '/blog/first-post/', selector: 'a.nav-link.active', landmark: 'nav', text: 'Blog' },
      { href: '#why-static', selector: 'a.toc-link', landmark: 'nav', text: 'Why static' },
      {
        href: '#choosing-a-host',
        selector: 'a.toc-link',
        landmark: 'nav',
        text: 'Choosing a host',
      },
      {
        href: '#what-doesnt-work',
        selector: 'a.toc-link',
        landmark: 'nav',
        text: "What doesn't work",
      },
      {
        href: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching',
        rel: 'noopener noreferrer',
        selector: 'a',
        landmark: 'main',
        text: 'cache',
      },
      {
        href: '/fr/blog/first-post/#ce-qui-ne-marche-pas',
        selector: 'a',
        landmark: 'main',
        text: 'French version',
      },
      { href: '/', selector: 'a.related-link', landmark: 'aside', text: 'Home' },
      {
        href: '/fr/blog/first-post/',
        selector: 'a.lang-link',
        landmark: 'footer',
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
    { href: '/a', selector: 'a', landmark: 'nav', text: 'A' },
    { href: '/b', selector: 'a', landmark: 'footer', text: 'B' },
    { href: '/c', selector: 'a', text: 'C' },
  ])
})

test.each([
  ['an article', '<article>', '</article>'],
  ['a section', '<section>', '</section>'],
  ['main', '<main>', '</main>'],
  ['an element with the region role', '<div role="region" aria-label="Post">', '</div>'],
])(
  'a header and a footer inside %s are its own, so their headings and links are content',
  (_, open, close) => {
    const facts = readRenderedPageFacts(
      `<header><a href="/">Site</a></header>${open}<header><h1>Title</h1><a href="/tags/bread/">Bread</a></header><p>Lead.</p><footer><a href="/edit/">Edit this page</a></footer>${close}<footer><a href="/about/">About</a></footer>`,
    )
    expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
      { text: 'Title', body: 'Bread Lead. Edit this page' },
    ])
    expect(facts.links.map((link) => [link.text, linkPlacement(link)])).toStrictEqual([
      ['Site', 'layout'],
      ['Bread', 'content'],
      ['Edit this page', 'content'],
      ['About', 'layout'],
    ])
  },
)

test('a docs page with its h1 in the header of its article, as Docusaurus renders it, has that h1 as its first section', () => {
  const facts = readRenderedPageFacts(
    '<nav aria-label="Main"><a href="/">My Site</a></nav><main><article><nav aria-label="Breadcrumbs"><a href="/docs/">Docs</a></nav><div class="theme-doc-markdown markdown"><header><h1>Tutorial Intro</h1></header><p>Discover Docusaurus.</p><h2 id="start">Start</h2><p>Run it.</p></div><footer class="theme-doc-footer"><a href="https://github.com/x/edit/intro.md">Edit this page</a></footer></article><nav class="pagination-nav" aria-label="Docs pages"><a href="/docs/next/">Next</a></nav></main><footer class="footer"><a href="/blog/">Blog</a></footer>',
  )
  expect(facts.intro).toBe('')
  expect(facts.headings.map(({ text, body }) => ({ text, body }))).toStrictEqual([
    { text: 'Tutorial Intro', body: 'Discover Docusaurus.' },
    { text: 'Start', body: 'Run it. Edit this page' },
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
    '<header><h1>Site</h1></header><main><p>Before the title.</p><h1>Title</h1><p>One two</p><aside><h2>Related</h2><p>Skipped</p></aside><p>three.</p><script>var x = "not text"</script></main><footer><p>Footer</p></footer>',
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
])('on a page with %s, only the text inside it is content', (_, open, close) => {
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
  expect(facts.links.map(({ text }) => text)).toEqual(['Skip to content', 'Steps'])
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
    '<header><h1>Site</h1></header><main><p>Before the title.</p><h1>Title</h1><p>One two</p><aside><h2>Related</h2><p>Skipped</p></aside><p>three.</p><h2>Empty</h2></main><footer><h2>Footer</h2></footer>',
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
    { href: '/x', selector: 'a.one.two', landmark: 'main', text: 'X Cut off' },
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
  expect(facts.links).toStrictEqual([{ href: '/y', selector: 'a', text: 'y' }])
})
