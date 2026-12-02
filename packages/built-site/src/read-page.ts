import { countWords } from '@contentbit/core'
import { Parser, type Handler } from 'htmlparser2'

import {
  LAYOUT_LANDMARKS,
  type ElementContext,
  type Landmark,
  type RenderedHeading,
  type RenderedLink,
  type RenderedPageFacts,
  type StructuredDataBlock,
} from './model.js'

const HEADING_LEVELS = new Map<string, RenderedHeading['level']>([
  ['h1', 1],
  ['h2', 2],
  ['h3', 3],
  ['h4', 4],
  ['h5', 5],
  ['h6', 6],
])
const SECTIONING_TAGS = new Set(['article', 'aside', 'main', 'nav', 'section'])
const SECTIONING_ROLES = new Set(['article', 'complementary', 'main', 'navigation', 'region'])
const SECTIONING_ROOTS = new Set(['blockquote', 'details', 'dialog', 'fieldset', 'figure', 'td'])
const LANDMARK_ROLES = new Map<string, Landmark>([
  ['banner', 'header'],
  ['navigation', 'nav'],
  ['main', 'main'],
  ['complementary', 'aside'],
  ['contentinfo', 'footer'],
])
const HIDDEN_TEXT_TAGS = new Set(['head', 'title', 'script', 'style', 'template', 'noscript'])
// Leaves out a, though it is inline: a link's edges always separate words.
const INLINE_TAGS = new Set([
  'abbr',
  'b',
  'bdi',
  'bdo',
  'cite',
  'code',
  'data',
  'del',
  'dfn',
  'em',
  'i',
  'ins',
  'kbd',
  'label',
  'mark',
  'q',
  's',
  'samp',
  'small',
  'span',
  'strong',
  'sub',
  'sup',
  'time',
  'u',
  'var',
  'wbr',
])
const WHITESPACE = /[\t\n\f\r ]+/
const WHITESPACE_RUNS = /[\t\n\f\r ]+/g
const WORD_START = /^[\p{L}\p{N}]/u
const WORD_END = /[\p{L}\p{N}]$/u

interface Frame {
  name: string
  landmark?: Landmark
  /** Inside, or itself, an element of SECTIONING_TAGS or SECTIONING_ROLES. */
  sectioning: boolean
  /**
   * The nearest element of SECTIONING_TAGS, SECTIONING_ROLES or SECTIONING_ROOTS that holds this
   * element or is it, as a footer belongs to it: none, main, the outermost article in main, or
   * another one.
   */
  scope: 'page' | 'main' | 'article' | 'other'
  visible: boolean
  svg: boolean
  content: boolean
  main: boolean
  /** The outermost article in main that holds this element, or is it. */
  article?: Region
  /**
   * Inside the footer of that article. Its text and links are the article's only when the page
   * content is main: a card's footer is content, the footer of the article that is the page
   * content is layout.
   */
  articleFooter: boolean
  heading: boolean
}

interface Section {
  heading?: RenderedHeading
  parts: string[]
}

/** Content text in sections: the intro, then one section per content heading. Text goes to the
 * open section, the last one. */
interface Region {
  sections: Section[]
  open: Section
}

function emptyRegion(): Region {
  const open: Section = { parts: [] }
  return { sections: [open], open }
}

function openSection(region: Region, heading: RenderedHeading): void {
  region.open = { heading, parts: [] }
  region.sections.push(region.open)
}

type ElementHandler = Pick<Handler, 'onopentag' | 'ontext' | 'onclosetag'>

interface Capture {
  depth: number
  parts: string[]
  visibleOnly: boolean
  imageAlts: boolean
  finish: (text: string) => void
}

/** Never throws on malformed HTML. */
export function readRenderedPageFacts(html: string): RenderedPageFacts {
  const facts: RenderedPageFacts = {
    robots: { noindex: false, nofollow: false },
    alternates: [],
    structuredData: [],
    headings: [],
    outline: [],
    ids: [],
    links: [],
    images: [],
    intro: '',
    words: 0,
    textLength: 0,
  }
  const ids = new Set<string>()
  const stack: Frame[] = []
  const captures: Capture[] = []
  let pendingSpace = false
  // The page's content is its main landmark when it has one, unless the page's h1 sits outside
  // it, as in a hero above main. Within main, it is the article that holds every h1 of main, as
  // docs layouts set a table of contents beside that article. That is known only at the end, so
  // the text inside main and inside each article in it is kept apart as well as with the rest,
  // and so is each link's placement.
  const page = emptyRegion()
  const main = emptyRegion()
  let hasMain = false
  let h1OutsideMain = false
  const h1Articles = new Set<Region | undefined>()
  const regions = (frame: Frame | undefined): Region[] => [
    page,
    ...(frame?.main ? [main] : []),
    ...(frame?.article && !frame.articleFooter ? [frame.article] : []),
  ]
  const pendingLinks: { link: RenderedLink; within: Region[] }[] = []
  // A link to the content heading just before it, with no text between them, is that heading's
  // permalink, as Starlight renders it beside each heading with a hidden label.
  let permalink: string | undefined
  const layoutAsides: boolean[] = []
  let asides = 0

  const capture = (finish: Capture['finish'], { visibleOnly = false, imageAlts = false } = {}) =>
    captures.push({ depth: stack.length - 1, parts: [], visibleOnly, imageAlts, finish })
  // A link's edges, and the gap between two elements with no text between them, separate words:
  // cards and menus set spans and links side by side and leave the gap to CSS.
  let wordBreak = false
  let closed = false
  const breakText = () => {
    for (const open of captures) if (open.parts.at(-1) !== ' ') open.parts.push(' ')
    const article = stack.at(-1)?.article
    for (const region of article ? [page, main, article] : [page, main]) {
      const { parts } = region.open
      if (parts.at(-1) !== ' ') parts.push(' ')
    }
  }
  const append = (parts: string[], text: string) => {
    if (wordBreak && WORD_START.test(text) && WORD_END.test(parts.at(-1) ?? '')) parts.push(' ')
    parts.push(text)
  }

  const parser = new Parser(
    deferAsides(layoutAsides, {
      onopentag(name, attribs) {
        const parent = stack.at(-1)
        const role = attribs.role?.trim().toLowerCase().split(WHITESPACE)[0]
        const own = landmarkOf(name, role, parent, name === 'aside' && layoutAsides[asides++])
        const landmark = own ?? parent?.landmark
        const visible = (parent?.visible ?? true) && !HIDDEN_TEXT_TAGS.has(name)
        const level = HEADING_LEVELS.get(name)
        const sectioning =
          SECTIONING_TAGS.has(name) || (role !== undefined && SECTIONING_ROLES.has(role))
        const frame: Frame = {
          name,
          landmark,
          sectioning: sectioning || (parent?.sectioning ?? false),
          scope:
            own === 'main'
              ? 'main'
              : sectioning || SECTIONING_ROOTS.has(name)
                ? 'other'
                : (parent?.scope ?? 'page'),
          visible,
          svg: name === 'svg' || (parent?.svg ?? false),
          content:
            visible &&
            name !== 'pre' &&
            (parent?.content ?? true) &&
            !isLayout(landmark) &&
            !(name === 'a' && attribs.href !== undefined && attribs.href === permalink),
          main: own === 'main' || (parent?.main ?? false),
          article: parent?.article,
          articleFooter:
            (parent?.articleFooter ?? false) ||
            (name === 'footer' && own === undefined && parent?.scope === 'article'),
          heading: level !== undefined || (parent?.heading ?? false),
        }
        const isArticle = role ? role === 'article' : name === 'article'
        if (isArticle && frame.main && frame.content && !frame.article) {
          frame.article = emptyRegion()
          frame.scope = 'article'
        }
        if (own === 'main' && frame.content) hasMain = true
        if (name !== 'a' && !INLINE_TAGS.has(name)) breakText()
        else if (name === 'a' || closed) wordBreak = true
        stack.push(frame)
        if (attribs.id) ids.add(attribs.id)

        if (level) {
          const heading: RenderedHeading = { level, text: '', body: '', words: 0 }
          if (attribs.id !== undefined) heading.id = attribs.id
          facts.headings.push(heading)
          if (frame.content && !parent?.heading) {
            for (const region of regions(frame)) openSection(region, heading)
            permalink = attribs.id === undefined ? undefined : `#${attribs.id}`
          }
          if (level === 1 && frame.content) {
            if (frame.main) h1Articles.add(frame.article)
            else h1OutsideMain = true
          }
          capture(
            (text) => {
              heading.text = collapseWhitespace(text)
              heading.words = countWords(heading.text)
            },
            { visibleOnly: true },
          )
          return
        }

        switch (name) {
          case 'html':
            if (attribs.lang !== undefined) facts.lang ??= attribs.lang
            break
          case 'title':
            if (facts.title === undefined && !frame.svg) {
              capture((text) => (facts.title = collapseWhitespace(text)))
            }
            break
          case 'meta':
            readMeta(facts, attribs)
            break
          case 'link':
            readLink(facts, attribs)
            break
          case 'script':
            if (attribs.type?.trim().toLowerCase() === 'application/ld+json') {
              capture((text) => facts.structuredData.push(readStructuredData(text)))
            }
            break
          case 'a':
            if (attribs.href !== undefined) {
              const link: RenderedLink = {
                href: attribs.href,
                ...(attribs.rel !== undefined && { rel: attribs.rel }),
                ...elementContext(frame, attribs.class),
                placement: 'layout',
                text: '',
              }
              facts.links.push(link)
              if (!isLayout(frame.landmark)) pendingLinks.push({ link, within: regions(frame) })
              const label = attribs['aria-label']
              capture(
                (text) => (link.text = collapseWhitespace(text) || collapseWhitespace(label ?? '')),
                { visibleOnly: true, imageAlts: true },
              )
            }
            break
          case 'img':
            if (attribs.alt) {
              for (const open of captures) if (open.imageAlts) open.parts.push(` ${attribs.alt} `)
            }
            facts.images.push({
              ...(attribs.src !== undefined && { src: attribs.src }),
              ...(attribs.alt !== undefined && { alt: attribs.alt }),
              ...elementContext(frame, attribs.class),
            })
            break
        }
      },
      ontext(text) {
        const frame = stack.at(-1)
        const visible = frame?.visible ?? true
        for (const open of captures) if (visible || !open.visibleOnly) append(open.parts, text)
        if ((frame?.content ?? true) && !frame?.heading) {
          for (const region of regions(frame)) append(region.open.parts, text)
          if (text.trim() !== '') permalink = undefined
        }
        wordBreak = false
        closed = false
        if (!visible) return
        for (let index = 0; index < text.length; index++) {
          if (isWhitespace(text.charCodeAt(index))) {
            pendingSpace = facts.textLength > 0
          } else {
            facts.textLength += pendingSpace ? 2 : 1
            pendingSpace = false
          }
        }
      },
      onclosetag(name) {
        stack.pop()
        if (name === 'a') wordBreak = true
        else if (!INLINE_TAGS.has(name)) breakText()
        closed = true
        const open = captures.at(-1)
        if (open?.depth === stack.length) {
          captures.pop()
          open.finish(open.parts.join(''))
        }
      },
    }),
    { decodeEntities: true },
  )
  parser.write(html)
  parser.end()
  const [h1Article] = h1Articles
  const content =
    !hasMain || h1OutsideMain ? page : h1Articles.size === 1 && h1Article ? h1Article : main
  for (const { link, within } of pendingLinks) {
    if (within.includes(content)) link.placement = 'content'
  }
  for (const { heading, parts } of content.sections) {
    const body = collapseWhitespace(parts.join(''))
    if (!heading) {
      facts.intro = body
      facts.words += countWords(body)
    } else {
      heading.body = body
      heading.words += countWords(body)
      facts.words += heading.words
      facts.outline.push(heading)
    }
  }

  facts.ids = [...ids]
  return facts
}

/**
 * As HTML maps it, a header inside sectioning content or main is that element's, not the page's.
 * A footer is layout as the footer of the page or of main, and stays content in a blockquote, a
 * card or a comment. The footer of the article in main is layout only when that article is the
 * page content (see Frame.articleFooter). An aside is layout as a sidebar or a table of contents.
 */
function landmarkOf(
  name: string,
  role: string | undefined,
  parent: Frame | undefined,
  layoutAside: boolean | undefined,
): Landmark | undefined {
  switch (name) {
    case 'main':
    case 'nav':
      return name
    case 'header':
      if (!parent?.sectioning) return name
      break
    case 'footer':
      if (parent === undefined || parent.scope === 'page' || parent.scope === 'main') return name
      break
    case 'aside':
      if (layoutAside) return name
      break
  }
  return role === undefined ? undefined : LANDMARK_ROLES.get(role)
}

/**
 * Holds back the events inside each aside until it closes, then sends them on, so that the reader
 * knows at its start whether it is layout, and pushes each verdict to layout in document order. An
 * aside is layout as a sidebar or a table of contents is, when at least half of its words are link
 * text, and not as a callout or a pull quote is. One with no words is layout too.
 */
function deferAsides(layout: boolean[], reader: ElementHandler): ElementHandler {
  const held: (() => void)[] = []
  const open: { index: number; depth: number; text: string[]; linkText: string[] }[] = []
  const stack: { visible: boolean; link: boolean }[] = []
  const breakText = () => {
    for (const aside of open) {
      aside.text.push(' ')
      aside.linkText.push(' ')
    }
  }
  return {
    onopentag(name, attribs, implied) {
      if (name === 'aside') {
        open.push({ index: layout.length, depth: stack.length, text: [], linkText: [] })
        layout.push(true)
      }
      if (open.length === 0) {
        reader.onopentag(name, attribs, implied)
        return
      }
      held.push(() => reader.onopentag(name, attribs, implied))
      if (!INLINE_TAGS.has(name)) breakText()
      const parent = stack.at(-1)
      stack.push({
        visible: (parent?.visible ?? true) && !HIDDEN_TEXT_TAGS.has(name),
        link: (parent?.link ?? false) || (name === 'a' && attribs.href !== undefined),
      })
    },
    ontext(text) {
      if (open.length === 0) {
        reader.ontext(text)
        return
      }
      held.push(() => reader.ontext(text))
      const frame = stack.at(-1)
      if (frame?.visible === false) return
      for (const aside of open) {
        aside.text.push(text)
        if (frame?.link) aside.linkText.push(text)
      }
    },
    onclosetag(name, implied) {
      if (open.length === 0) {
        reader.onclosetag(name, implied)
        return
      }
      held.push(() => reader.onclosetag(name, implied))
      stack.pop()
      if (!INLINE_TAGS.has(name)) breakText()
      const aside = open.at(-1)
      if (aside?.depth !== stack.length) return
      open.pop()
      const words = countWords(aside.text.join(''))
      layout[aside.index] = countWords(aside.linkText.join('')) * 2 >= words
      if (open.length === 0) for (const event of held.splice(0)) event()
    },
  }
}

function isLayout(landmark: Landmark | undefined): boolean {
  return landmark !== undefined && LAYOUT_LANDMARKS.has(landmark)
}

function elementContext(frame: Frame, classes: string | undefined): ElementContext {
  const classNames = classes?.split(WHITESPACE).filter(Boolean) ?? []
  return {
    selector: [frame.name, ...classNames].join('.'),
    ...(frame.landmark && { landmark: frame.landmark }),
  }
}

function readMeta(facts: RenderedPageFacts, attribs: Record<string, string>) {
  const content = attribs.content
  if (content === undefined) return
  const name = attribs.name?.trim().toLowerCase()
  if (name === 'description') {
    facts.description ??= collapseWhitespace(content)
  } else if (name === 'robots' || name === 'googlebot') {
    for (const directive of content.toLowerCase().split(/[\s,]+/)) {
      if (directive === 'noindex' || directive === 'none') facts.robots.noindex = true
      if (directive === 'nofollow' || directive === 'none') facts.robots.nofollow = true
    }
  } else if (attribs['http-equiv']?.trim().toLowerCase() === 'refresh') {
    const target = /^\s*[\d.]*\s*[;,]\s*(?:url\s*=\s*)?(.+)$/is.exec(content)?.[1]
    if (target !== undefined) facts.redirect ??= target.trim().replace(/^(['"])(.*)\1$/s, '$2')
  }
}

function readLink(facts: RenderedPageFacts, attribs: Record<string, string>) {
  const href = attribs.href
  if (href === undefined) return
  const rels = attribs.rel?.toLowerCase().split(WHITESPACE) ?? []
  if (rels.includes('canonical')) facts.canonical ??= href
  if (rels.includes('alternate') && attribs.hreflang !== undefined) {
    facts.alternates.push({ hreflang: attribs.hreflang, href })
  }
}

function readStructuredData(text: string): StructuredDataBlock {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch (error) {
    return { valid: false, error: (error as Error).message }
  }
  if (typeof data !== 'object' || data === null) {
    return { valid: false, error: 'JSON-LD must be an object or an array.' }
  }
  const types = new Set<string>()
  collectTypes(data, types)
  return { valid: true, types: [...types] }
}

function collectTypes(value: unknown, types: Set<string>) {
  if (typeof value !== 'object' || value === null) return
  if (!Array.isArray(value)) {
    for (const type of [(value as Record<string, unknown>)['@type']].flat()) {
      if (typeof type === 'string') types.add(type)
    }
  }
  for (const child of Object.values(value)) collectTypes(child, types)
}

function collapseWhitespace(text: string): string {
  const collapsed = text.replace(WHITESPACE_RUNS, ' ')
  const start = collapsed.startsWith(' ') ? 1 : 0
  const end = collapsed.endsWith(' ') ? collapsed.length - 1 : collapsed.length
  return collapsed.slice(start, Math.max(start, end))
}

function isWhitespace(code: number): boolean {
  return code === 0x20 || code === 0x0a || code === 0x09 || code === 0x0d || code === 0x0c
}
