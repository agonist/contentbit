import { countWords } from '@contentbit/core'
import { Parser } from 'htmlparser2'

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
const LANDMARK_TAGS = new Set(['header', 'nav', 'main', 'aside', 'footer'])
// As HTML maps them, a header or footer inside sectioning content or main belongs to that element
// rather than to the page, so it is not a landmark.
const SECTIONING_TAGS = new Set(['article', 'aside', 'main', 'nav', 'section'])
const SECTIONING_ROLES = new Set(['article', 'complementary', 'main', 'navigation', 'region'])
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
  visible: boolean
  svg: boolean
  content: boolean
  main: boolean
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
  // it, as in a hero above main. That is known only at the end, so the text inside main is kept
  // apart as well as with the rest.
  const page = emptyRegion()
  const main = emptyRegion()
  let hasMain = false
  let h1OutsideMain = false
  const regions = (frame: Frame | undefined) => (frame?.main ? [page, main] : [page])
  // A link to the content heading just before it, with no text between them, is that heading's
  // permalink, as Starlight renders it beside each heading with a hidden label.
  let permalink: string | undefined

  const capture = (finish: Capture['finish'], { visibleOnly = false, imageAlts = false } = {}) =>
    captures.push({ depth: stack.length - 1, parts: [], visibleOnly, imageAlts, finish })
  // A link's edges, and the gap between two elements with no text between them, separate words:
  // cards and menus set spans and links side by side and leave the gap to CSS.
  let wordBreak = false
  let closed = false
  const breakText = () => {
    for (const open of captures) if (open.parts.at(-1) !== ' ') open.parts.push(' ')
    for (const region of [page, main]) {
      const { parts } = region.open
      if (parts.at(-1) !== ' ') parts.push(' ')
    }
  }
  const append = (parts: string[], text: string) => {
    if (wordBreak && WORD_START.test(text) && WORD_END.test(parts.at(-1) ?? '')) parts.push(' ')
    parts.push(text)
  }

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const parent = stack.at(-1)
        const role = attribs.role?.trim().toLowerCase().split(WHITESPACE)[0]
        const own = landmarkOf(name, role, parent?.sectioning ?? false)
        const landmark = own ?? parent?.landmark
        const visible = (parent?.visible ?? true) && !HIDDEN_TEXT_TAGS.has(name)
        const level = HEADING_LEVELS.get(name)
        const frame: Frame = {
          name,
          landmark,
          sectioning:
            (parent?.sectioning ?? false) ||
            SECTIONING_TAGS.has(name) ||
            (role !== undefined && SECTIONING_ROLES.has(role)),
          visible,
          svg: name === 'svg' || (parent?.svg ?? false),
          content:
            visible &&
            name !== 'pre' &&
            (parent?.content ?? true) &&
            !(landmark && LAYOUT_LANDMARKS.has(landmark)) &&
            !(name === 'a' && attribs.href !== undefined && attribs.href === permalink),
          main: own === 'main' || (parent?.main ?? false),
          heading: level !== undefined || (parent?.heading ?? false),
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
          if (level === 1 && frame.content && !frame.main) h1OutsideMain = true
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
                text: '',
              }
              facts.links.push(link)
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
    },
    { decodeEntities: true },
  )
  parser.write(html)
  parser.end()
  for (const { heading, parts } of (hasMain && !h1OutsideMain ? main : page).sections) {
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

function landmarkOf(
  name: string,
  role: string | undefined,
  inSectioning: boolean,
): Landmark | undefined {
  const scoped = inSectioning && (name === 'header' || name === 'footer')
  if (LANDMARK_TAGS.has(name) && !scoped) return name as Landmark
  return role === undefined ? undefined : LANDMARK_ROLES.get(role)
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
