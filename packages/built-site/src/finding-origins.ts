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
import type { SiteSources, SourceDocument } from './sources.js'

type Fact = 'title' | 'description'

const MISSING_FACTS: Partial<Record<SiteFindingCode, Fact>> = {
  CB_PAGE_TITLE_MISSING: 'title',
  CB_PAGE_DESCRIPTION_MISSING: 'description',
}

// A mismatch's target is the value the page renders. The frontmatter writes the other one, even
// where its YAML escapes or folds it, so a mismatch the layout does not repeat points there.
const MISMATCHED_FACTS: Partial<Record<SiteFindingCode, Fact>> = {
  CB_PAGE_TITLE_MISMATCH: 'title',
  CB_PAGE_DESCRIPTION_MISMATCH: 'description',
}

// A layout that renders one title on pages whose documents each write their own also makes
// those pages share it: the template finding of the mismatch is the duplicate's cause.
const EXPLAINED_DUPLICATES: Partial<Record<SiteFindingCode, SiteFindingCode>> = {
  CB_PAGE_TITLE_MISMATCH: 'CB_PAGE_TITLE_DUPLICATE',
  CB_PAGE_DESCRIPTION_MISMATCH: 'CB_PAGE_DESCRIPTION_DUPLICATE',
}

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

// One value that several pages repeat comes from the layout; different ones are each page's own.
const GROUPED_BY_TARGET = new Set<SiteFindingCode>([
  'CB_PAGE_H1_MULTIPLE',
  'CB_PAGE_TITLE_MISMATCH',
  'CB_PAGE_DESCRIPTION_MISMATCH',
])

const VALUE_EDGE = /[\s"'`()<>[\]{},]/
const CHANGED_AFTER_BUILD =
  ' The document changed after the build, so rebuild the site and check again.'

type TemplateMember = SiteFinding & { origin: { kind: 'page' }; element: FindingElement }

/**
 * Gives each page finding the place to fix it. Page findings that no source document writes
 * group first: those that one element gives on two or more pages become one template finding,
 * and so does a mismatch whose rendered value the layout repeats. A finding left that its
 * source document writes then points at that line, and the rest stay on their page. A source
 * document writes only what Markdown can render: a link or image in the page content, a
 * heading, or a frontmatter fact. A finding with no element never groups. An error at a
 * document changed after the build, or on its page, is a warning, since a rebuild may clear it.
 */
export function locateFindings(findings: SiteFinding[], sources: SiteSources): SiteFinding[] {
  const written = new Map<SiteFinding, SiteFindingOrigin>()
  const groups = new Map<string, TemplateMember[]>()
  for (const finding of findings) {
    if (finding.origin.kind !== 'page') continue
    const { page } = finding.origin
    const source = sources.pages.get(page)
    const location = source && sourceLocation(finding, source)
    if (source && location) {
      written.set(finding, { kind: 'source', file: source.file, ...location, page })
      if (!MISMATCHED_FACTS[finding.code]) continue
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
  const explained = new Set<string>()
  for (const group of groups.values()) {
    const pages = [...new Set(group.map(({ origin }) => origin.page))]
    if (pages.length < 2) continue
    templates.set(group[0], templateFinding(group, pages))
    for (const member of group) {
      grouped.add(member)
      const duplicate = EXPLAINED_DUPLICATES[member.code]
      if (duplicate) explained.add(`${duplicate} ${member.origin.page} ${member.target}`)
    }
  }
  const staleFiles = new Set([...sources.stale].map(({ file }) => file))
  const isStale = (origin: SiteFindingOrigin) =>
    origin.kind === 'source'
      ? staleFiles.has(origin.file)
      : origin.kind === 'page' && staleFiles.has(sources.pages.get(origin.page)?.file ?? '')
  return findings.flatMap((finding) => {
    const template = templates.get(finding)
    if (template) return template
    if (grouped.has(finding)) return []
    const { code, origin, target } = finding
    if (origin.kind !== 'template' && explained.has(`${code} ${origin.page} ${target}`)) return []
    const located = { ...finding, origin: written.get(finding) ?? origin }
    return isStale(located.origin) ? rebuildFirst(located) : located
  })
}

function rebuildFirst(finding: SiteFinding): SiteFinding {
  const severity = finding.severity === 'error' ? 'warning' : finding.severity
  return { ...finding, severity, message: `${finding.message}${CHANGED_AFTER_BUILD}` }
}

function sourceLocation(
  { code, element, target }: SiteFinding,
  { text, facts, outline }: SourceDocument,
): { line: number; column?: number } | undefined {
  const missing = MISSING_FACTS[code]
  if (missing) return facts[missing] ? undefined : { line: 1 }
  const mismatched = MISMATCHED_FACTS[code]
  if (mismatched) return textLocation(text, facts[mismatched]) ?? { line: 1 }
  if (code === 'CB_PAGE_H1_MULTIPLE') {
    const heading = outline.find((entry) => entry.level === 1 && entry.text === target)
    return heading && { line: heading.line }
  }
  if (element === undefined || !markdownWrites(element)) return undefined
  return textLocation(text, target)
}

function textLocation(
  text: string,
  value: string | undefined,
): { line: number; column: number } | undefined {
  const index = value ? indexOfWholeValue(text, value) : -1
  if (index === -1) return undefined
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

/** What a template finding says of all its pages, before the example of its first page. */
export function templateReach(element: FindingElement, pages: number): string {
  return `${element} gives this finding on ${pages} pages, so the layout or a shared component renders it.`
}

function templateFinding(group: TemplateMember[], pages: PagePath[]): SiteFinding {
  const [first] = group
  const { code, element, message, hint, severity } = first
  return {
    ...siteFinding(
      code,
      { kind: 'template', element, pages },
      `${templateReach(element, pages.length)} On ${first.origin.page}: ${message}`,
      hint,
      { element, severity },
    ),
    occurrences: group.map(({ origin: { page }, target }) => ({
      page,
      ...(target !== undefined && { target }),
    })),
  }
}
