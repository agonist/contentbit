import {
  elementParts,
  SEO_CONTRACT_CODES,
  siteFinding,
  type FindingElement,
  type SiteFinding,
  type SiteFindingCode,
  type SiteFindingOrigin,
} from './findings.js'
import { LAYOUT_LANDMARKS, type PagePath } from './model.js'
import type { SourceDocument } from './sources.js'

const FRONTMATTER_FACTS: Partial<Record<SiteFindingCode, 'title' | 'description'>> = {
  CB_PAGE_TITLE_MISSING: 'title',
  CB_PAGE_DESCRIPTION_MISSING: 'description',
}

// The frontmatter writes the target of these findings, even where its YAML escapes or folds it.
const WRITTEN_IN_FRONTMATTER = new Set<SiteFindingCode>([
  'CB_PAGE_TITLE_MISMATCH',
  'CB_PAGE_DESCRIPTION_MISMATCH',
])

// Besides a link or image in the page content, a source document writes these in its frontmatter.
const FRONTMATTER_SUBJECTS = new Set<FindingElement>([
  'title',
  'meta[name=description]',
  'link[rel=canonical]',
])

// A duplicate finding already names several pages. A link contract finding counts one page's
// content links, never its layout's, so no shared layout causes it.
const NEVER_GROUPED = new Set<SiteFindingCode>([
  'CB_PAGE_TITLE_DUPLICATE',
  'CB_PAGE_DESCRIPTION_DUPLICATE',
  ...SEO_CONTRACT_CODES,
])

// One extra h1 that several pages repeat comes from the layout; different ones are each page's own.
const GROUPED_BY_TARGET = new Set<SiteFindingCode>(['CB_PAGE_H1_MULTIPLE'])

const VALUE_EDGE = /[\s"'`()<>[\]{},]/

type TemplateMember = SiteFinding & { origin: { kind: 'page' }; element: FindingElement }

/**
 * Gives each page finding the place to fix it. Page findings that no source document writes
 * group first: those that one element gives on two or more pages become one template finding.
 * A finding left that its source document writes then points at that line, and the rest stay
 * on their page. A source document writes only what Markdown can render: a link or image in
 * the page content, a heading, or a frontmatter fact. A finding with no element never groups.
 */
export function locateFindings(
  findings: SiteFinding[],
  sources: ReadonlyMap<PagePath, SourceDocument>,
): SiteFinding[] {
  const written = new Map<SiteFinding, SiteFindingOrigin>()
  const groups = new Map<string, TemplateMember[]>()
  for (const finding of findings) {
    if (finding.origin.kind !== 'page') continue
    const { page } = finding.origin
    const source = sources.get(page)
    const location = source && sourceLocation(finding, source)
    if (source && location) {
      written.set(finding, { kind: 'source', file: source.file, ...location, page })
      continue
    }
    const key = groupKey(finding)
    if (key === undefined) continue
    const group = groups.get(key)
    const member = finding as TemplateMember
    if (group) group.push(member)
    else groups.set(key, [member])
  }

  const templates = new Map<SiteFinding, SiteFinding>()
  const grouped = new Set<SiteFinding>()
  for (const group of groups.values()) {
    const pages = [...new Set(group.map(({ origin }) => origin.page))]
    if (pages.length < 2) continue
    templates.set(group[0], templateFinding(group, pages))
    for (const member of group) grouped.add(member)
  }
  return findings.flatMap((finding) => {
    const template = templates.get(finding)
    if (template) return template
    if (grouped.has(finding)) return []
    const origin = written.get(finding)
    return origin ? { ...finding, origin } : finding
  })
}

function sourceLocation(
  { code, element, target }: SiteFinding,
  { text, facts, outline }: SourceDocument,
): { line: number; column?: number } | undefined {
  const fact = FRONTMATTER_FACTS[code]
  if (fact) return facts[fact] ? undefined : { line: 1 }
  if (code === 'CB_PAGE_H1_MULTIPLE') {
    const heading = outline.find((entry) => entry.level === 1 && entry.text === target)
    return heading && { line: heading.line }
  }
  if (element === undefined || !markdownWrites(element)) return undefined
  const index = target ? indexOfWholeValue(text, target) : -1
  if (index === -1) return WRITTEN_IN_FRONTMATTER.has(code) ? { line: 1 } : undefined
  const before = text.slice(0, index)
  return { line: before.split('\n').length, column: index - before.lastIndexOf('\n') }
}

/** Markdown renders bare links and images in the page content, outside the layout landmarks. */
function markdownWrites(element: FindingElement): boolean {
  const parts = elementParts(element)
  if (!parts) return FRONTMATTER_SUBJECTS.has(element)
  return !LAYOUT_LANDMARKS.has(parts.landmark) && !parts.selector.includes('.')
}

function indexOfWholeValue(text: string, value: string): number {
  for (let index = text.indexOf(value); index !== -1; index = text.indexOf(value, index + 1)) {
    const before = text[index - 1]
    const after = text[index + value.length]
    if ((!before || VALUE_EDGE.test(before)) && (!after || VALUE_EDGE.test(after))) return index
  }
  return -1
}

/**
 * A bare element in the page's content, such as `main a`, says nothing about a layout: two
 * pages that each have their own broken link there are two content problems. It groups only
 * with the same target on other pages. Every other element groups by itself.
 */
function groupKey({ code, element, target }: SiteFinding): string | undefined {
  if (element === undefined || NEVER_GROUPED.has(code)) return undefined
  if (isLayoutElement(element) && !GROUPED_BY_TARGET.has(code)) return `${code} ${element}`
  return `${code} ${element} ${target ?? ''}`
}

function isLayoutElement(element: FindingElement): boolean {
  const parts = elementParts(element)
  return !parts || LAYOUT_LANDMARKS.has(parts.landmark) || parts.selector.includes('.')
}

function templateFinding(group: TemplateMember[], pages: PagePath[]): SiteFinding {
  const [first] = group
  const { code, element, message, hint } = first
  return {
    ...siteFinding(
      code,
      { kind: 'template', element, pages },
      `${element} gives this finding on ${pages.length} pages, so the layout or a shared component renders it. On ${first.origin.page}: ${message}`,
      hint,
      { element },
    ),
    occurrences: group.map(({ origin: { page }, target }) => ({
      page,
      ...(target !== undefined && { target }),
    })),
  }
}
