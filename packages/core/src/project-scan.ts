import type { Diagnostic } from './diagnostics.js'
import type { LinkDiagnostic, LinkIndex, LinkInput, LinkResolverOptions } from './links.js'
import type { BlockRegistry } from './registry.js'
import type { DocumentStats } from './analyze.js'
import type { ValidationResult } from './validate.js'

import { analyzeDocument } from './analyze.js'
import { compileDocument } from './compile.js'
import { extractFrontmatter } from './frontmatter.js'
import { createLinkGraphView, type LinkGraphSummary } from './link-graph.js'
import { analyzeLinks } from './links.js'
import { evaluateSeoProject, type SeoProjectEvaluation } from './seo.js'
import { scanContentIntegrity } from './content-integrity.js'

export type ContentProjectFindingSource = 'validation' | 'links' | 'stats' | 'integrity' | 'seo'

export interface ContentProjectSourceFile {
  path: string
  source: string
}

export interface ContentProjectFinding {
  severity: Diagnostic['severity']
  source: ContentProjectFindingSource
  code: string
  file: string
  line?: number
  column?: number
  message: string
  hint?: string
}

export interface ContentProjectFindingSummary {
  errors: number
  warnings: number
  suggestions: number
}

export interface ContentProjectFileScan {
  path: string
  source: string
  frontmatter: Record<string, unknown>
  stats: DocumentStats
  validation: ValidationResult
  findings: ContentProjectFinding[]
}

export type ContentProjectLinkGraph = LinkGraphSummary

export interface ContentProjectScan {
  files: ContentProjectFileScan[]
  findings: ContentProjectFinding[]
  summary: ContentProjectFindingSummary
  linkInputs: LinkInput[]
  linkDiagnostics?: LinkDiagnostic[]
  linkIndex?: LinkIndex
  linkGraph?: ContentProjectLinkGraph
  seo?: SeoProjectEvaluation
}

export interface ScanContentProjectOptions {
  linkOptions?: LinkResolverOptions
  includeStatsFindings?: boolean
  /** Include cross-document page-quality findings. Defaults to true. */
  includeIntegrityFindings?: boolean
  seoConfig?: unknown
  seoConfigPath?: string
  /** The project root: a finding names another file, and an SEO page id its file, by its path
   * from here. */
  root?: string
  /** Unpublished documents, such as drafts, are read for their facts and outline and never
   * checked: they get no finding, and the checks across documents leave them out. */
  isUnpublished?: (file: { path: string; frontmatter: Record<string, unknown> }) => boolean
}

export function scanContentProject(
  files: ContentProjectSourceFile[],
  registry: BlockRegistry,
  options: ScanContentProjectOptions = {},
): ContentProjectScan {
  const includeStatsFindings = options.includeStatsFindings ?? true
  const includeIntegrityFindings = options.includeIntegrityFindings ?? true
  const scannedFiles: ContentProjectFileScan[] = []
  const findings: ContentProjectFinding[] = []
  const linkInputs: LinkInput[] = []
  const unpublished = new Set<string>()

  for (const file of files) {
    const frontmatter = extractFrontmatter(file.source)?.data ?? {}
    linkInputs.push({ path: file.path, data: frontmatter })
    const checked = !options.isUnpublished?.({ path: file.path, frontmatter })
    if (!checked) unpublished.add(file.path)

    const validation = compileDocument(file.source, registry)
    const fileFindings = validation.diagnostics.map((diagnostic) =>
      findingFromDiagnostic('validation', file.path, diagnostic),
    )

    const stats = analyzeDocument(file.source, { path: file.path })
    if (includeStatsFindings) {
      fileFindings.push(...statsFindings(file.path, stats))
    }

    if (checked) findings.push(...fileFindings)
    scannedFiles.push({
      path: file.path,
      source: file.source,
      frontmatter,
      stats,
      validation,
      findings: checked ? fileFindings : [],
    })
  }
  const published = scannedFiles.filter(({ path }) => !unpublished.has(path))

  const scannedByPath = new Map(scannedFiles.map((file) => [file.path, file]))
  let linkIndex: LinkIndex | undefined
  let linkGraph: ContentProjectLinkGraph | undefined
  let linkDiagnostics: LinkDiagnostic[] | undefined
  if (hasLinkFrontmatter(linkInputs, options.linkOptions?.slugField)) {
    const links = analyzeLinks(linkInputs, { ...options.linkOptions, root: options.root })
    linkIndex = links.index
    linkDiagnostics = links.diagnostics
    for (const { file, diagnostic } of linkDiagnostics) {
      if (unpublished.has(file)) continue
      const finding = findingFromDiagnostic('links', file, diagnostic)
      findings.push(finding)
      const scanned = scannedByPath.get(file)
      if (scanned) scanned.findings.push(finding)
    }
    linkGraph = createLinkGraphView(linkIndex, linkDiagnostics).summary
  }

  if (includeIntegrityFindings) {
    for (const integrity of scanContentIntegrity(published, {
      ...options.linkOptions,
      root: options.root,
    })) {
      const finding: ContentProjectFinding = { source: 'integrity', ...integrity }
      findings.push(finding)
      const scanned = scannedByPath.get(finding.file)
      if (scanned) scanned.findings.push(finding)
    }
  }

  const seo = options.seoConfig
    ? evaluateSeoProject({
        config: options.seoConfig,
        configPath: options.seoConfigPath,
        files: published.map((file) => ({
          path: file.path,
          frontmatter: file.frontmatter,
          stats: file.stats,
        })),
        linkOptions: options.linkOptions,
        root: options.root,
      })
    : undefined
  if (seo) {
    findings.push(...seo.findings)
    for (const finding of seo.findings) {
      const scanned = scannedByPath.get(finding.file)
      if (scanned) scanned.findings.push(finding)
    }
  }

  findings.sort(compareContentProjectFindings)
  for (const file of scannedFiles) file.findings.sort(compareContentProjectFindings)

  return {
    files: scannedFiles,
    findings,
    summary: summarizeContentProjectFindings(findings),
    linkInputs,
    ...(linkDiagnostics ? { linkDiagnostics } : {}),
    ...(linkIndex ? { linkIndex } : {}),
    ...(linkGraph ? { linkGraph } : {}),
    ...(seo ? { seo } : {}),
  }
}

export function summarizeContentProjectFindings(
  findings: ContentProjectFinding[],
): ContentProjectFindingSummary {
  return {
    errors: findings.filter((finding) => finding.severity === 'error').length,
    warnings: findings.filter((finding) => finding.severity === 'warning').length,
    suggestions: findings.filter((finding) => finding.severity === 'info').length,
  }
}

export function compareContentProjectFindings(
  a: ContentProjectFinding,
  b: ContentProjectFinding,
): number {
  return (
    findingRank(a) - findingRank(b) ||
    a.file.localeCompare(b.file) ||
    (a.line ?? 0) - (b.line ?? 0) ||
    (a.column ?? 0) - (b.column ?? 0) ||
    a.code.localeCompare(b.code)
  )
}

function findingFromDiagnostic(
  source: Extract<ContentProjectFindingSource, 'validation' | 'links'>,
  file: string,
  diagnostic: Diagnostic,
): ContentProjectFinding {
  return {
    severity: diagnostic.severity,
    source,
    code: diagnostic.code,
    file,
    line: diagnostic.position.start.line,
    column: diagnostic.position.start.column,
    message: diagnostic.message,
    ...(diagnostic.hint ? { hint: diagnostic.hint } : {}),
  }
}

function statsFindings(file: string, stats: DocumentStats): ContentProjectFinding[] {
  const count = stats.images.missingAlt
  if (count === 0) return []
  return [
    {
      severity: 'info',
      source: 'stats',
      code: 'CB_IMAGE_ALT_MISSING',
      file,
      message: `${count} ${count === 1 ? 'image is' : 'images are'} missing alt text`,
      hint: 'Add descriptive alt text for meaningful images; use empty alt only for decorative images.',
    },
  ]
}

function hasLinkFrontmatter(inputs: LinkInput[], configuredSlugField: string | undefined): boolean {
  const slugField = configuredSlugField ?? 'slug'
  return inputs.some((input) => Object.prototype.hasOwnProperty.call(input.data, slugField))
}

function findingRank(finding: ContentProjectFinding): number {
  if (finding.severity === 'error' && finding.source === 'validation') return 0
  if (finding.severity === 'error' && finding.source === 'links') return 1
  if (finding.severity === 'error' && finding.source === 'seo') return 2
  if (finding.severity === 'warning') return 3
  if (finding.code === 'CB_IMAGE_ALT_MISSING') return 4
  return 5
}
