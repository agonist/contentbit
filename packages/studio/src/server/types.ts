import type {
  ContentProjectFinding,
  DocumentStats,
  LinkReference,
  LinkResolverOptions,
  SeoBrief,
} from '@contentbit/core'
import type { BlockComponent } from '@contentbit/react'

export type StudioSeverity = 'error' | 'warning' | 'info'
export type StudioStatus = 'error' | 'warning' | 'suggestion' | 'healthy'
export type StudioFindingSource = 'validation' | 'links' | 'stats' | 'integrity' | 'seo'

export interface StudioFinding {
  severity: StudioSeverity
  source: StudioFindingSource
  code: string
  file: string
  relativePath: string
  line?: number
  column?: number
  message: string
  hint?: string
}

export interface StudioKeywordData {
  primary?: string
  secondary?: string[]
  lsi?: string[]
}

export interface StudioFileSummary {
  path: string
  relativePath: string
  title: string
  slug?: string
  key?: string
  locale?: string
  keywords?: StudioKeywordData
  words: number
  readingMinutes: number
  blocks: number
  blockNames: Record<string, number>
  links: number
  externalLinks: number
  missingAlt: number
  seo?: {
    id: string
    source: 'existing' | 'planned'
    type?: string
    intent?: string
    findings: number
  }
  findings: { errors: number; warnings: number; suggestions: number }
  status: StudioStatus
}

export interface StudioProject {
  root: string
  files: StudioFileSummary[]
  summary: {
    files: number
    errors: number
    warnings: number
    suggestions: number
    words: number
    blocks: number
    links: number
    missingAlt: number
  }
  blockUsage: Record<string, number>
  keywordCoverage: { total: number; withPrimary: number; withSecondary: number }
  linkGraph?: { pages: number; links: number; orphans: number }
  seo?: {
    schemaVersion: string
    pages: number
    existing: number
    planned: number
    findings: number
  }
  findings: StudioFinding[]
}

export interface StudioDocument {
  file: StudioFileSummary
  source: string
  frontmatter: Record<string, unknown>
  stats: DocumentStats
  findings: StudioFinding[]
  linksTo: string[] | LinkReference[]
  linkedFrom: string[] | LinkReference[]
  seoBrief?: SeoBrief
  previewHtml: string
  /** The paths of the built pages this file is the source of. A build can serve one file at several paths. */
  pages: string[]
}

export interface StudioGraphNode {
  id: string
  label: string
  path: string
  status: StudioStatus
  slug?: string
  key?: string
  locale?: string
}

export interface StudioGraphEdge {
  from: string
  to?: string
  target: string
  status: 'resolved' | 'unresolved' | 'cross-locale' | 'self'
}

export interface StudioGraph {
  nodes: StudioGraphNode[]
  edges: StudioGraphEdge[]
}

export interface StudioOptions {
  globs: string[]
  registryPath?: string
  includeGenericBlocks?: boolean
  cwd?: string
  linkOptions?: LinkResolverOptions
  minSectionWords?: number
  /** Reads the SEO config. Studio calls it on every read of the site, so a refresh shows an edited config. */
  loadSeo?: () => Promise<{ config?: unknown; path?: string }>
  /** Finds problems in the coding-agent guidance installed beside the Markdown files, such as an outdated skill. The summary counts them, as check does. */
  agentGuidanceFindings?: (
    files: string[],
  ) => Promise<Array<Omit<ContentProjectFinding, 'source'> & { source: 'agents' }>>
  /** The build folder to read instead of site.buildPath or a detected one. A relative path resolves against cwd, as globs do. */
  build?: string
  /** An http or https origin to use instead of site.origin or the pages' canonicals. */
  origin?: string
  /** The site section of the contentbit config, with site.build resolved to an absolute buildPath. */
  site?: { buildPath?: string; origin?: string; draftField?: string; dateField?: string }
  previewComponents?: () => Promise<Record<string, BlockComponent> | undefined>
}

export interface StartStudioOptions extends StudioOptions {
  host?: string
  port?: number
  open?: boolean
}
