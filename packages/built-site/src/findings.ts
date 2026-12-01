import type { ElementContext, Landmark, PagePath } from './model.js'

export type SiteFindingSeverity = 'error' | 'warning'

export const DEFAULT_SEVERITY_BY_CODE = {
  CB_PAGE_TITLE_MISSING: 'error',
  CB_PAGE_TITLE_DUPLICATE: 'warning',
  CB_PAGE_DESCRIPTION_MISSING: 'warning',
  CB_PAGE_DESCRIPTION_DUPLICATE: 'warning',
  CB_PAGE_CANONICAL_MISSING: 'warning',
  CB_PAGE_CANONICAL_ELSEWHERE: 'warning',
  CB_PAGE_CANONICAL_ORIGIN: 'warning',
  CB_PAGE_CANONICAL_NOT_BUILT: 'error',
  CB_PAGE_H1_MISSING: 'warning',
  CB_PAGE_H1_MULTIPLE: 'warning',
  CB_PAGE_IMAGE_ALT_MISSING: 'warning',
  CB_PAGE_STRUCTURED_DATA_INVALID: 'error',
  CB_PAGE_BROWSER_RENDERED: 'warning',
  CB_PAGE_TITLE_MISMATCH: 'warning',
  CB_PAGE_DESCRIPTION_MISMATCH: 'warning',
  CB_PAGE_LINK_REQUIRED: 'warning',
  CB_PAGE_OUTGOING_LINKS_MIN: 'warning',
  CB_PAGE_INCOMING_LINKS_MIN: 'warning',
  CB_LINK_PAGE_MISSING: 'error',
  CB_LINK_ANCHOR_MISSING: 'error',
  CB_LINK_FILE_MISSING: 'error',
  CB_LINK_NOINDEX_TARGET: 'warning',
  CB_SITE_HREFLANG_NOT_RECIPROCAL: 'warning',
  CB_SITE_HREFLANG_X_DEFAULT_MISSING: 'warning',
  CB_SITE_SITEMAP_URL_NOT_BUILT: 'error',
  CB_SITE_SITEMAP_PAGE_MISSING: 'warning',
  CB_SITE_SITEMAP_NOINDEX: 'warning',
  CB_SITE_SOURCE_NOT_BUILT: 'error',
} as const satisfies Record<string, SiteFindingSeverity>

export type SiteFindingCode = keyof typeof DEFAULT_SEVERITY_BY_CODE

/** The findings that check a page against its SEO page type, which check --strict-seo fails on. */
export const SEO_CONTRACT_CODES: ReadonlySet<SiteFindingCode> = new Set<SiteFindingCode>([
  'CB_PAGE_LINK_REQUIRED',
  'CB_PAGE_OUTGOING_LINKS_MIN',
  'CB_PAGE_INCOMING_LINKS_MIN',
])

export type SiteFindingOrigin =
  | { kind: 'source'; file: string; line: number; column?: number; page: PagePath }
  | { kind: 'template'; element?: FindingElement; pages: PagePath[] }
  | { kind: 'page'; page: PagePath }

export interface SiteFindingSubject {
  target?: string
  element?: FindingElement
}

export interface SiteFindingOccurrence {
  page: PagePath
  target?: string
}

export interface SiteFinding extends SiteFindingSubject {
  code: SiteFindingCode
  severity: SiteFindingSeverity
  message: string
  hint?: string
  origin: SiteFindingOrigin
  /** A template finding's page findings, one for each page and target. */
  occurrences?: SiteFindingOccurrence[]
}

export function findingPages({ origin }: SiteFinding): PagePath[] {
  return origin.kind === 'template' ? origin.pages : [origin.page]
}

export function siteFinding(
  code: SiteFindingCode,
  origin: SiteFindingOrigin,
  message: string,
  hint?: string,
  {
    target,
    element,
    severity = DEFAULT_SEVERITY_BY_CODE[code],
  }: SiteFindingSubject & { severity?: SiteFindingSeverity } = {},
): SiteFinding {
  return {
    code,
    severity,
    message,
    ...(hint !== undefined && { hint }),
    ...(target !== undefined && { target }),
    ...(element !== undefined && { element }),
    origin,
  }
}

/** What has the problem when it is not one link or image. */
export type FixedSubject =
  | 'title'
  | 'meta[name=description]'
  | 'link[rel=canonical]'
  | 'link[rel=alternate]'
  | 'h1'
  | 'script[type=application/ld+json]'

/** A link or image: the landmark it sits in, or body, then its selector. */
export type ElementKey = `${Landmark | 'body'} ${string}`

export type FindingElement = FixedSubject | ElementKey

const FIXED_SUBJECTS: ReadonlySet<string> = new Set<FixedSubject>([
  'title',
  'meta[name=description]',
  'link[rel=canonical]',
  'link[rel=alternate]',
  'h1',
  'script[type=application/ld+json]',
])

export function elementKey({ landmark, selector }: ElementContext): ElementKey {
  return `${landmark ?? 'body'} ${selector}`
}

/** The landmark and selector of a link or image element; undefined for a fixed subject. */
export function elementParts(
  element: FindingElement,
): { landmark: Landmark | 'body'; selector: string } | undefined {
  if (FIXED_SUBJECTS.has(element)) return undefined
  const space = element.indexOf(' ')
  return {
    landmark: element.slice(0, space) as Landmark | 'body',
    selector: element.slice(space + 1),
  }
}
