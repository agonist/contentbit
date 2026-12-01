import type { ContentProjectFinding } from '@contentbit/core'

import type { SiteFinding } from './findings.js'
import type { BuiltSite, PagePath } from './model.js'
import type { SiteSources } from './sources.js'

export const SITE_CHECK_SCHEMA_VERSION = 'contentbit.site-check.v1' as const

export interface SiteOrigin {
  url: string
  source: 'flag' | 'config' | 'canonicals'
}

/** A finding about the coding-agent guidance a project installed, such as an outdated skill. */
export type AgentGuidanceSource = 'agents'

/** A finding about the check settings of the contentbit config, such as an unused ignore entry. */
export type ConfigSource = 'config'

export interface ContentFinding extends Omit<ContentProjectFinding, 'source'> {
  source: ContentProjectFinding['source'] | AgentGuidanceSource | ConfigSource
}

/**
 * The code of every finding that is not a built-page finding: the Markdown findings, the agent
 * guidance and the check settings. The site build fails when this list misses a code in the source.
 */
export const CONTENT_FINDING_CODES: readonly string[] = [
  'CB_UNCLOSED_BLOCK',
  'CB_UNMATCHED_CLOSE',
  'CB_FENCE_MISMATCH',
  'CB_CHILD_OUTSIDE_BLOCK',
  'CB_PROPS_SYNTAX',
  'CB_URL_PROTOCOL',
  'CB_UNKNOWN_BLOCK',
  'CB_UNKNOWN_PROP',
  'CB_PROPS_INVALID',
  'CB_NESTING_DEPTH',
  'CB_CHILD_ONLY',
  'CB_BODY_EMPTY',
  'CB_BODY_LENGTH',
  'CB_ROW_SYNTAX',
  'CB_ROW_COLUMNS',
  'CB_ROW_COUNT',
  'CB_ITEM_SYNTAX',
  'CB_ITEM_COUNT',
  'CB_UNEXPECTED_CONTENT',
  'CB_CHILD_NOT_ALLOWED',
  'CB_CHILD_MISSING',
  'CB_CHILD_COUNT',
  'CB_LINK_SHAPE',
  'CB_SLUG_DUPLICATE',
  'CB_KEY_MISSING',
  'CB_KEY_DUPLICATE',
  'CB_ALIAS_CONFLICT',
  'CB_LINK_SELF',
  'CB_LINK_CROSS_LOCALE',
  'CB_LINK_LOCALE_MISSING',
  'CB_LINK_UNRESOLVED',
  'CB_LINK_ORPHAN',
  'CB_TITLE_DUPLICATE',
  'CB_DESCRIPTION_DUPLICATE',
  'CB_H1_MULTIPLE',
  'CB_HEADING_LEVEL_SKIPPED',
  'CB_LOCALE_KEY_MISSING',
  'CB_LOCALE_KEY_INCOMPLETE',
  'CB_MARKDOWN_LINK_UNRESOLVED',
  'CB_IMAGE_ALT_MISSING',
  'CB_SEO_CONFIG_INVALID',
  'CB_SEO_PAGE_ID_DUPLICATE',
  'CB_SEO_TYPE_MISSING',
  'CB_SEO_TYPE_UNKNOWN',
  'CB_SEO_FRONTMATTER_MISSING',
  'CB_SEO_SECTION_MISSING',
  'CB_SEO_BLOCK_REQUIRED',
  'CB_SEO_BLOCK_RECOMMENDED',
  'CB_SKILL_DRIFT',
  'CB_CONFIG_IGNORE_UNUSED',
]

export interface SiteCheck {
  schemaVersion: typeof SITE_CHECK_SCHEMA_VERSION
  input:
    | { kind: 'folder'; path: string }
    | { kind: 'url'; url: string }
    | { kind: 'none'; searched: string[] }
  origin?: SiteOrigin
  /** errors and warnings count every finding listed. ignored counts the findings the check
   * settings ignored, a template finding once, like the findings listed. */
  summary: { pages: number; errors: number; warnings: number; ignored: number }
  pages: Array<{ path: PagePath; file: string; source?: string }>
  findings: SiteFinding[]
  /** attached counts the Markdown files that page routes give a built page. */
  content?: { files: number; attached: number; findings: ContentFinding[] }
  /** The findings about the check settings of the contentbit config. */
  configFindings?: ContentFinding[]
  /** The files of the source documents that changed after the build was made. */
  staleSources?: string[]
}

export function createSiteCheck({
  input,
  site,
  origin,
  findings,
  content,
  configFindings = [],
  ignored = 0,
  sources,
}: {
  input: SiteCheck['input']
  site?: BuiltSite
  origin?: SiteOrigin
  findings: SiteFinding[]
  content?: SiteCheck['content']
  configFindings?: ContentFinding[]
  ignored?: number
  sources?: SiteSources
}): SiteCheck {
  const pages = (site?.pages ?? []).map(({ path, file }) => {
    const source = sources?.pages.get(path)
    return { path, file, ...(source && { source: source.file }) }
  })
  const severities = [...findings, ...(content?.findings ?? []), ...configFindings].map(
    ({ severity }) => severity,
  )
  const staleSources = [...(sources?.stale ?? [])].map(({ file }) => file)
  return {
    schemaVersion: SITE_CHECK_SCHEMA_VERSION,
    input,
    origin,
    summary: {
      pages: pages.length,
      errors: severities.filter((severity) => severity === 'error').length,
      warnings: severities.filter((severity) => severity === 'warning').length,
      ignored,
    },
    pages,
    findings,
    content,
    ...(configFindings.length > 0 && { configFindings }),
    ...(staleSources.length > 0 && { staleSources }),
  }
}
