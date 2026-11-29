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
const LANDMARK_ROLES = new Map<string, Landmark>([
  ['banner', 'header'],
  ['navigation', 'nav'],
  ['main', 'main'],
  ['complementary', 'aside'],
  ['contentinfo', 'footer'],
])
const HIDDEN_TEXT_TAGS = new Set(['head', 'title', 'script', 'style', 'template', 'noscript'])
// Text runs on across these; every other element starts and ends a run, as a browser lays it out.
// A link is inline too, but menus and tables of contents set links side by side as blocks.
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
])
const WHITESPACE = /[\t\n\f\r ]+/
const WHITESPACE_RUNS = /[\t\n\f\r ]+/g
const WORD_START = /^[\p{L}\p{N}]/u
const WORD_END = /[\p{L}\p{N}]$/u

interface Frame {
  name: string
  landmark?: Landmark
  visible: boolean
  svg: boolean
  /** Visible and outside the layout landmarks. */
  content: boolean
  heading: boolean
}

interface Capture {
  depth: number
  parts: string[]
  /** Image alts count as text, as they do in a link. */
  alts: boolean
  finish: (text: string) => void
}

/** Never throws on malformed HTML. */
export function readRenderedPageFacts(html: string): RenderedPageFacts {
  const facts: RenderedPageFacts = {
    robots: { noindex: false, nofollow: false },
    alternates: [],
    structuredData: [],
    headings: [],
    ids: [],
    links: [],
    images: [],
    intro: '',
    textLength: 0,
  }
  const ids = new Set<string>()
  const stack: Frame[] = []
  const captures: Capture[] = []
  let pendingSpace = false
  let section: RenderedHeading | undefined
  let sectionParts: string[] = []

  const capture = (finish: Capture['finish'], alts = false) =>
    captures.push({ depth: stack.length - 1, parts: [], alts, finish })
  let linkEdge = false
  const breakText = () => {
    for (const open of captures) if (open.parts.at(-1) !== ' ') open.parts.push(' ')
    if (sectionParts.at(-1) !== ' ') sectionParts.push(' ')
  }
  const append = (parts: string[], text: string) => {
    if (linkEdge && WORD_START.test(text) && WORD_END.test(parts.at(-1) ?? '')) parts.push(' ')
    parts.push(text)
  }
  const closeSection = () => {
    const body = collapseWhitespace(sectionParts.join(''))
    sectionParts = []
    if (!section) facts.intro = body
    else {
      section.body = body
      section.words += countWords(body)
    }
  }

  const parser = new Parser(
    {
      onopentag(name, attribs) {
        const parent = stack.at(-1)
        const landmark = landmarkOf(name, attribs.role) ?? parent?.landmark
        const visible = (parent?.visible ?? true) && !HIDDEN_TEXT_TAGS.has(name)
        const level = HEADING_LEVELS.get(name)
        const frame: Frame = {
          name,
          landmark,
          visible,
          svg: name === 'svg' || (parent?.svg ?? false),
          content:
            visible &&
            name !== 'pre' &&
            (parent?.content ?? true) &&
            !(landmark && LAYOUT_LANDMARKS.has(landmark)),
          heading: level !== undefined || (parent?.heading ?? false),
        }
        if (name === 'a') linkEdge = true
        else if (!INLINE_TAGS.has(name)) breakText()
        stack.push(frame)
        if (attribs.id) ids.add(attribs.id)

        if (level) {
          const heading: RenderedHeading = { level, text: '', body: '', words: 0 }
          if (attribs.id !== undefined) heading.id = attribs.id
          facts.headings.push(heading)
          if (frame.content && !parent?.heading) {
            closeSection()
            section = heading
          }
          capture((text) => {
            heading.text = collapseWhitespace(text)
            heading.words = countWords(heading.text)
          })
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
              capture((text) => (link.text = collapseWhitespace(text)), true)
            }
            break
          case 'img':
            if (attribs.alt) {
              for (const open of captures) if (open.alts) open.parts.push(` ${attribs.alt} `)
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
        for (const open of captures) append(open.parts, text)
        const frame = stack.at(-1)
        if ((frame?.content ?? true) && !frame?.heading) append(sectionParts, text)
        linkEdge = false
        if (!(frame?.visible ?? true)) return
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
        if (name === 'a') linkEdge = true
        else if (!INLINE_TAGS.has(name)) breakText()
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
  closeSection()

  facts.ids = [...ids]
  return facts
}

function landmarkOf(name: string, role: string | undefined): Landmark | undefined {
  if (LANDMARK_TAGS.has(name)) return name as Landmark
  const firstRole = role?.trim().toLowerCase().split(WHITESPACE)[0]
  return firstRole === undefined ? undefined : LANDMARK_ROLES.get(firstRole)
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
