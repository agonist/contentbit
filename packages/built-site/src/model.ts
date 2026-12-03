/** A URL path the site serves: starts with '/', percent-decoded, no query or hash. Directory index pages end in '/'. */
export type PagePath = string & { readonly __brand: 'PagePath' }

/** Throws a TypeError on a value without a leading '/'. */
export function pagePath(value: string): PagePath {
  const path = value.replace(/[?#].*$/s, '')
  if (!path.startsWith('/')) {
    throw new TypeError(`A page path starts with '/': ${JSON.stringify(value)}`)
  }
  return path.split('/').map(decodeSegment).join('/') as PagePath
}

/** 'index.html' -> '/', 'blog/x/index.html' -> '/blog/x/', 'about.html' -> '/about'. Accepts posix or Windows separators. */
export function pagePathFromFile(relativeFile: string): PagePath {
  const file = relativeFile.replaceAll('\\', '/').replace(/^\.?\//, '')
  if (file === 'index.html' || file.endsWith('/index.html')) {
    return `/${file.slice(0, -'index.html'.length)}` as PagePath
  }
  return `/${file.replace(/\.html$/, '')}` as PagePath
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

export type Landmark = 'header' | 'nav' | 'main' | 'aside' | 'footer'

export const LAYOUT_LANDMARKS: ReadonlySet<string> = new Set<Landmark>([
  'header',
  'nav',
  'aside',
  'footer',
])

export interface ElementContext {
  /** The tag plus its classes in document order, e.g. 'a.content-toc-link'. */
  selector: string
  /** The nearest landmark ancestor element, by tag or by its ARIA role. As in HTML, a header inside an article, aside, main, nav or section is not one. A footer is one as the footer of the page or of main, and an aside when at least half of its words are link text. */
  landmark?: Landmark
}

/** `content` for a link in the page content (see RenderedPageFacts.intro), outside its layout landmarks and its article's footer; `layout` anywhere else. */
export type LinkPlacement = 'content' | 'layout'

export interface RenderedLink extends ElementContext {
  href: string
  rel?: string
  placement: LinkPlacement
  /**
   * The link's visible text and the alt of each image inside it, whitespace collapsed, with a
   * space at the edge of every element but inline text markup, and between two elements that touch.
   * The aria-label when that is empty.
   */
  text: string
}

/** alt undefined = no alt attribute; '' = decorative image. */
export interface RenderedImage extends ElementContext {
  src?: string
  alt?: string
}

export interface RenderedHeading {
  level: 1 | 2 | 3 | 4 | 5 | 6
  text: string
  id?: string
  /** The content text (see RenderedPageFacts.intro) from this heading to the next content heading of any level. Empty for a heading that is not a content heading. */
  body: string
  /** countWords from @contentbit/core over the heading's text, plus the same over its body. Inline code and URLs shown as link text count, unlike in the Markdown outline. */
  words: number
}

export interface HreflangAlternate {
  hreflang: string
  href: string
}

export type StructuredDataBlock = { valid: true; types: string[] } | { valid: false; error: string }

export interface RenderedPageFacts {
  /** <html lang> */
  lang?: string
  /** The first <title> outside <svg>, trimmed, whitespace collapsed. */
  title?: string
  /** <meta name="description" content>, trimmed, whitespace collapsed. */
  description?: string
  /** The first <link rel="canonical" href>. */
  canonical?: string
  /** From <meta name="robots"> and <meta name="googlebot">. */
  robots: { noindex: boolean; nofollow: boolean }
  /** The URL in the first <meta http-equiv="refresh" content>, after its delay. */
  redirect?: string
  /** Each <link rel="alternate" hreflang href>. */
  alternates: HreflangAlternate[]
  /** Each <script type="application/ld+json">. types: every @type in the block, first occurrence first. */
  structuredData: StructuredDataBlock[]
  /** h1-h6 in document order. text: the decoded text content, whitespace collapsed. */
  headings: RenderedHeading[]
  /** The content headings, the headings of the content region (see intro) not nested in another, in document order. */
  outline: RenderedHeading[]
  /** Every id attribute on the page, in order, deduplicated. */
  ids: string[]
  /** Every <a href>. */
  links: RenderedLink[]
  /** Every <img>. */
  images: RenderedImage[]
  /**
   * The content text before the first content heading, all of it when there is none. The page
   * content is the main landmark when the page has one and no h1 outside it, narrowed to the
   * article in main that holds every h1 of main, and the whole page otherwise, outside head,
   * title, script, style, template, noscript, pre, the layout landmarks (header, nav, aside,
   * footer) and the footer of that article. Content text is its text outside headings, whitespace
   * collapsed; a content heading is a heading in it not nested in another.
   */
  intro: string
  /** countWords from @contentbit/core over the intro, plus the words of each heading in outline. */
  words: number
  /** Characters of visible text outside <head>, excluding script, style, template and noscript, whitespace collapsed. */
  textLength: number
}

export interface BuiltPage {
  path: PagePath
  /** Posix path relative to the build root. */
  file: string
  facts: RenderedPageFacts
}

export interface Redirect {
  from: string
  to: string
  status: number
}

export interface BuiltSite {
  root: string
  /** Sorted by path. */
  pages: BuiltPage[]
  files: string[]
  /** Every URL the sitemap lists, in the order read; absent when the build has no sitemap. */
  sitemap?: string[]
  /** From _redirects (Cloudflare Pages and Netlify format); [] when absent. */
  redirects: Redirect[]
  builtAtMs?: number
}
