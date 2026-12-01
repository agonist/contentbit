import type {
  ContentbitCheckConfig,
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

export type AgentGuidanceFinding = Omit<ContentProjectFinding, 'source'> & { source: 'agents' }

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
  agentGuidanceFindings: AgentGuidanceFinding[]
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
  /** The paths of the built pages this file is the source of. */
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
  /** Whether the project defines blocks, so Studio lists block findings as check does. */
  blocks?: boolean
  cwd?: string
  linkOptions?: LinkResolverOptions
  /** Called on each read of the site that matches Markdown files, so a refresh shows an edited config. */
  loadSeo?: () => Promise<{ config?: unknown; path?: string }>
  /** Called with the matched Markdown files each time Studio summarizes the built pages or the documents; each view counts its findings and lists them, as check does. */
  agentGuidanceFindings?: (files: string[]) => Promise<AgentGuidanceFinding[]>
  /** The build folder to read instead of site.buildPath or a detected one. A relative path resolves against cwd, as globs do. */
  build?: string
  /** An http or https origin to use instead of site.origin or the pages' canonicals. */
  origin?: string
  site?: { buildPath?: string; origin?: string; draftField?: string; dateField?: string }
  /** The check settings of the contentbit config at file, so Studio reports the findings check does. */
  check?: ContentbitCheckConfig & { file: string }
  previewComponents?: () => Promise<Record<string, BlockComponent> | undefined>
}

export interface StartStudioOptions extends StudioOptions {
  host?: string
  port?: number
  open?: boolean
}
