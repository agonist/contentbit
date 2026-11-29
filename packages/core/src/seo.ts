import { z } from 'zod'

import type { Diagnostic } from './diagnostics.js'
import type { DocumentStats } from './analyze.js'
import type { LinkIndex, LinkResolverOptions } from './links.js'
import {
  contentPageIdentity,
  readContentPageFacts,
  type ContentPageKeywords,
} from './page-facts.js'

export const SEO_BRIEF_SCHEMA_VERSION = 'contentbit.seo.brief.v1'
export const SEO_RESULT_SCHEMA_VERSION = 'contentbit.seo.v1'

const KeywordsSchema = z.object({
  primary: z.string().min(1).optional(),
  secondary: z.array(z.string().min(1)).optional(),
  lsi: z.array(z.string().min(1)).optional(),
})

const RequiredSectionSchema = z.union([
  z.string().min(1),
  z.object({
    id: z.string().min(1),
    headings: z.array(z.string().min(1)).min(1),
  }),
])

const SeoPageTypeSchema = z.object({
  requiredFrontmatter: z.array(z.string().min(1)).optional(),
  requiredSections: z.array(RequiredSectionSchema).optional(),
  requiredBlocks: z.array(z.string().min(1)).optional(),
  recommendedBlocks: z.array(z.string().min(1)).optional(),
  requiredLinksTo: z.array(z.string().min(1)).optional(),
  minOutgoingLinks: z.number().int().nonnegative().optional(),
  minIncomingLinks: z.number().int().nonnegative().optional(),
})

const SeoConfigPageSchema = z.object({
  type: z.string().min(1).optional(),
  key: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  intent: z.string().min(1).optional(),
  keywords: KeywordsSchema.optional(),
  linksTo: z.array(z.string().min(1)).optional(),
})

const SeoPageDefaultsSchema = SeoConfigPageSchema.extend({
  path: z.string().min(1).optional(),
  pathPrefix: z.string().min(1).optional(),
})

const SeoConfigSchema = z.object({
  pageTypes: z.record(z.string().min(1), SeoPageTypeSchema).default({}),
  pageDefaults: z.array(SeoPageDefaultsSchema).default([]),
  pages: z.record(z.string().min(1), SeoConfigPageSchema).default({}),
})

export type SeoRequiredSectionInput = z.input<typeof RequiredSectionSchema>
export type SeoConfigInput = z.input<typeof SeoConfigSchema>
export type SeoPageTypeContract = z.infer<typeof SeoPageTypeSchema>
export type SeoConfigPage = z.infer<typeof SeoConfigPageSchema>
export type SeoPageDefaults = z.infer<typeof SeoPageDefaultsSchema>
export type SeoConfig = z.infer<typeof SeoConfigSchema>

export interface NormalizedSeoSection {
  id: string
  headings: string[]
}

export interface SeoProjectFile {
  path: string
  frontmatter: Record<string, unknown>
  stats: DocumentStats
}

export interface SeoConfigDiagnostic {
  code: 'CB_SEO_CONFIG_INVALID'
  severity: Extract<Diagnostic['severity'], 'error'>
  source: 'seo'
  file: string
  message: string
}

export type SeoFindingCode =
  | 'CB_SEO_CONFIG_INVALID'
  | 'CB_SEO_TYPE_MISSING'
  | 'CB_SEO_TYPE_UNKNOWN'
  | 'CB_SEO_PAGE_ID_DUPLICATE'
  | 'CB_SEO_FRONTMATTER_MISSING'
  | 'CB_SEO_SECTION_MISSING'
  | 'CB_SEO_BLOCK_REQUIRED'
  | 'CB_SEO_BLOCK_RECOMMENDED'
  | 'CB_SEO_LINK_REQUIRED'
  | 'CB_SEO_OUTGOING_LINKS_MIN'
  | 'CB_SEO_INCOMING_LINKS_MIN'

export interface SeoFinding {
  severity: Diagnostic['severity']
  source: 'seo'
  code: SeoFindingCode
  file: string
  line?: number
  column?: number
  message: string
  hint?: string
  pageId?: string
}

export interface SeoPage {
  id: string
  source: 'existing' | 'planned'
  path?: string
  key?: string
  slug?: string
  locale?: string
  title?: string
  description?: string
  type?: string
  intent?: string
  keywords?: ContentPageKeywords
  linksTo: string[]
  linkedFrom: string[]
  frontmatter: Record<string, unknown>
  stats?: DocumentStats
}

export interface SeoProjectEvaluation {
  schemaVersion: typeof SEO_RESULT_SCHEMA_VERSION
  pages: SeoPage[]
  findings: SeoFinding[]
  config: SeoConfig
}

export interface SeoBrief {
  schemaVersion: typeof SEO_BRIEF_SCHEMA_VERSION
  target: SeoPage
  contract?: SeoPageTypeContract
  requiredSections: NormalizedSeoSection[]
  requiredBlocks: string[]
  recommendedBlocks: string[]
  requiredLinksTo: string[]
  findings: SeoFinding[]
  relatedPages: SeoPage[]
  acceptanceChecks: string[]
}

export interface EvaluateSeoProjectInput {
  config: unknown
  files: SeoProjectFile[]
  linkIndex?: LinkIndex
  linkOptions?: LinkResolverOptions
  configPath?: string
}

export type ParseSeoConfigResult =
  | { ok: true; config: SeoConfig }
  | { ok: false; findings: SeoConfigDiagnostic[] }

export function defineSeoConfig<T extends SeoConfigInput>(config: T): T {
  return config
}

export function parseSeoConfig(
  value: unknown,
  configPath = 'contentbit.seo.config.ts',
): ParseSeoConfigResult {
  const parsed = SeoConfigSchema.safeParse(value)
  if (parsed.success) return { ok: true, config: parsed.data }
  return {
    ok: false,
    findings: parsed.error.issues.map((issue) => ({
      severity: 'error',
      source: 'seo',
      code: 'CB_SEO_CONFIG_INVALID',
      file: configPath,
      message: `${issue.path.join('.') || 'config'}: ${issue.message}`,
    })),
  }
}

export function evaluateSeoProject(input: EvaluateSeoProjectInput): SeoProjectEvaluation {
  const parsed = parseSeoConfig(input.config, input.configPath)
  if (!parsed.ok) {
    return {
      schemaVersion: SEO_RESULT_SCHEMA_VERSION,
      pages: [],
      findings: parsed.findings,
      config: { pageTypes: {}, pageDefaults: [], pages: {} },
    }
  }

  const pages = normalizeSeoPages(parsed.config, input.files, input.linkIndex, input.linkOptions)
  const findings = duplicatePageIdFindings(pages)
  for (const page of pages) {
    if (page.source === 'planned') continue
    findings.push(...evaluatePage(page, parsed.config))
  }

  return {
    schemaVersion: SEO_RESULT_SCHEMA_VERSION,
    pages,
    findings: findings.sort(compareSeoFindings),
    config: parsed.config,
  }
}

/** The target is a page key, slug or id, looked up in that order, or one of the evaluation's pages. */
export function createSeoBrief(
  evaluation: SeoProjectEvaluation,
  targetKeyOrSlug: string | SeoPage,
): SeoBrief {
  const target =
    typeof targetKeyOrSlug === 'string'
      ? findSeoPage(evaluation.pages, targetKeyOrSlug)
      : targetKeyOrSlug
  if (!target) throw new Error(`SEO brief target not found: ${targetKeyOrSlug}`)
  const contract = target.type ? evaluation.config.pageTypes[target.type] : undefined
  const requiredSections = normalizeRequiredSections(contract?.requiredSections ?? [])
  const requiredBlocks = contract?.requiredBlocks ?? []
  const recommendedBlocks = contract?.recommendedBlocks ?? []
  const requiredLinksTo = [...(contract?.requiredLinksTo ?? []), ...plannedLinks(target)]
  const findings = evaluation.findings.filter((finding) => finding.pageId === target.id)
  const relatedPages = evaluation.pages
    .filter((page) => page.id !== target.id)
    .filter((page) => page.type === target.type || sharesLinks(page, target))
    .slice(0, 10)

  return {
    schemaVersion: SEO_BRIEF_SCHEMA_VERSION,
    target: publicSeoPage(target),
    ...(contract ? { contract } : {}),
    requiredSections,
    requiredBlocks,
    recommendedBlocks,
    requiredLinksTo: unique(requiredLinksTo),
    findings,
    relatedPages: relatedPages.map(publicSeoPage),
    acceptanceChecks: acceptanceChecks(target, contract),
  }
}

function publicSeoPage(page: SeoPage): SeoPage {
  const { stats: _stats, ...publicPage } = page
  return publicPage
}

export function formatSeoBriefMarkdown(brief: SeoBrief): string {
  const lines: string[] = []
  lines.push(
    `# SEO Brief: ${brief.target.title ?? brief.target.key ?? brief.target.slug ?? brief.target.id}`,
  )
  lines.push('')
  lines.push(`- Page ID: ${brief.target.id}`)
  if (brief.target.source) lines.push(`- Status: ${brief.target.source}`)
  if (brief.target.type) lines.push(`- Page type: ${brief.target.type}`)
  if (brief.target.intent) lines.push(`- Intent: ${brief.target.intent}`)
  if (brief.target.key) lines.push(`- Key: ${brief.target.key}`)
  if (brief.target.slug) lines.push(`- Slug: ${brief.target.slug}`)
  if (brief.target.keywords?.primary)
    lines.push(`- Primary keyword: ${brief.target.keywords.primary}`)
  if ((brief.target.keywords?.secondary?.length ?? 0) > 0) {
    lines.push(`- Secondary keywords: ${brief.target.keywords!.secondary!.join(', ')}`)
  }
  if ((brief.target.keywords?.lsi?.length ?? 0) > 0) {
    lines.push(`- LSI keywords: ${brief.target.keywords!.lsi!.join(', ')}`)
  }

  addList(
    lines,
    'Required Sections',
    brief.requiredSections.map((section) => section.headings.join(' / ')),
  )
  addList(lines, 'Required Blocks', brief.requiredBlocks)
  addList(lines, 'Recommended Blocks', brief.recommendedBlocks)
  addList(lines, 'Required Links', brief.requiredLinksTo)
  addList(
    lines,
    'Current Findings',
    brief.findings.map((finding) => `${finding.code}: ${finding.message}`),
  )
  addList(
    lines,
    'Related Pages',
    brief.relatedPages.map(
      (page) => `${page.title ?? page.key ?? page.slug ?? page.id} (${page.id})`,
    ),
  )
  addList(lines, 'Acceptance Checks', brief.acceptanceChecks)

  return `${lines.join('\n')}\n`
}

function normalizeSeoPages(
  config: SeoConfig,
  files: SeoProjectFile[],
  linkIndex: LinkIndex | undefined,
  linkOptions: LinkResolverOptions = {},
): SeoPage[] {
  const plannedById = new Map<string, SeoPage>()
  const plannedByConfigId = new Map<string, SeoPage>()
  for (const [id, page] of Object.entries(config.pages)) {
    const key = page.key ?? id
    const slug = page.slug
    const normalized: SeoPage = {
      id: key,
      source: 'planned',
      ...(key ? { key } : {}),
      ...(slug ? { slug } : {}),
      ...(page.title ? { title: page.title } : {}),
      ...(page.description ? { description: page.description } : {}),
      ...(page.type ? { type: page.type } : {}),
      ...(page.intent ? { intent: page.intent } : {}),
      ...(page.keywords ? { keywords: page.keywords } : {}),
      linksTo: page.linksTo ?? [],
      linkedFrom: [],
      frontmatter: pageToFrontmatter(page),
    }
    plannedById.set(normalized.id, normalized)
    plannedByConfigId.set(id, normalized)
  }

  const linkPageByPath = new Map(
    linkIndex ? [...linkIndex.pages.values()].map((page) => [page.path, page]) : [],
  )
  const existing: SeoPage[] = []
  const claimed = new Set<SeoPage>()
  for (const file of files) {
    const facts = readContentPageFacts(file.frontmatter, linkOptions)
    const fm = facts.frontmatter
    const identity = contentPageIdentity(facts, file.path)
    const id = seoPageId(facts, identity)
    const defaults = pageDefaultsForPath(config.pageDefaults, file.path)
    const planned =
      plannedById.get(id) ??
      (facts.key ? plannedById.get(facts.key) : undefined) ??
      (facts.slug ? plannedById.get(facts.slug) : undefined) ??
      findPlannedByPath(plannedByConfigId, file.path)
    if (planned) claimed.add(planned)
    const pageId = planned && !facts.locale ? planned.id : id
    const linkPage = linkPageByPath.get(file.path)
    const page: SeoPage = {
      ...(planned ?? {
        id,
        source: 'existing' as const,
        linksTo: [],
        linkedFrom: [],
        frontmatter: {},
      }),
      id: pageId,
      source: 'existing',
      path: file.path,
      key: facts.key ?? planned?.key,
      slug: facts.slug ?? planned?.slug,
      locale: facts.locale,
      title: facts.title ?? planned?.title ?? file.stats.outline[0]?.text,
      description: facts.description ?? planned?.description ?? defaults?.description,
      type: facts.type ?? planned?.type ?? defaults?.type,
      intent: facts.intent ?? planned?.intent ?? defaults?.intent,
      keywords: facts.keywords ?? planned?.keywords ?? defaults?.keywords,
      linksTo: linkPage?.linksTo ?? facts.linksTo ?? planned?.linksTo ?? defaults?.linksTo ?? [],
      linkedFrom: linkPage?.linkedFrom ?? planned?.linkedFrom ?? [],
      frontmatter: { ...pageToFrontmatter(defaults), ...planned?.frontmatter, ...fm },
      stats: file.stats,
    }
    existing.push(page)
  }

  const unclaimed = [...plannedById.values()].filter((page) => !claimed.has(page))
  return [...existing, ...unclaimed].sort((a, b) => a.id.localeCompare(b.id))
}

function duplicatePageIdFindings(pages: SeoPage[]): SeoFinding[] {
  const firstPath = new Map<string, string>()
  const findings: SeoFinding[] = []
  for (const page of pages) {
    const prior = firstPath.get(page.id)
    if (prior === undefined) {
      firstPath.set(page.id, page.path ?? page.id)
      continue
    }
    findings.push({
      ...finding(
        page,
        'warning',
        'CB_SEO_PAGE_ID_DUPLICATE',
        `SEO page id "${page.id}" is also used by ${prior}`,
      ),
      hint: 'Give one of the pages a distinct key. An SEO page id is the key, or the slug when there is no key.',
    })
  }
  return findings
}

function evaluatePage(page: SeoPage, config: SeoConfig): SeoFinding[] {
  const findings: SeoFinding[] = []
  if (!page.type) {
    findings.push(
      finding(page, 'warning', 'CB_SEO_TYPE_MISSING', 'page is missing an SEO page type'),
    )
    return findings
  }
  const contract = config.pageTypes[page.type]
  if (!contract) {
    findings.push(
      finding(
        page,
        'warning',
        'CB_SEO_TYPE_UNKNOWN',
        `page type "${page.type}" is not defined in SEO config`,
      ),
    )
    return findings
  }

  for (const field of contract.requiredFrontmatter ?? []) {
    if (isBlank(getPath(page.frontmatter, field))) {
      findings.push(
        finding(
          page,
          'warning',
          'CB_SEO_FRONTMATTER_MISSING',
          `required frontmatter "${field}" is missing`,
        ),
      )
    }
  }

  const headingTexts = new Set(pageOutlineHeadings(page))
  for (const section of normalizeRequiredSections(contract.requiredSections ?? [])) {
    if (!section.headings.some((heading) => headingTexts.has(normalizeText(heading)))) {
      findings.push(
        finding(
          page,
          'warning',
          'CB_SEO_SECTION_MISSING',
          `required section "${section.headings[0]}" is missing`,
        ),
      )
    }
  }

  for (const block of contract.requiredBlocks ?? []) {
    if (!pageHasBlock(page, block)) {
      findings.push(
        finding(page, 'warning', 'CB_SEO_BLOCK_REQUIRED', `required block "${block}" is missing`),
      )
    }
  }
  for (const block of contract.recommendedBlocks ?? []) {
    if (!pageHasBlock(page, block)) {
      findings.push(
        finding(
          page,
          'info',
          'CB_SEO_BLOCK_RECOMMENDED',
          `recommended block "${block}" is missing`,
        ),
      )
    }
  }

  for (const target of contract.requiredLinksTo ?? []) {
    if (!page.linksTo.includes(target)) {
      findings.push(
        finding(
          page,
          'warning',
          'CB_SEO_LINK_REQUIRED',
          `required link target "${target}" is missing`,
        ),
      )
    }
  }
  if (contract.minOutgoingLinks !== undefined && page.linksTo.length < contract.minOutgoingLinks) {
    findings.push(
      finding(
        page,
        'warning',
        'CB_SEO_OUTGOING_LINKS_MIN',
        `page has ${page.linksTo.length} outgoing SEO link(s), expected at least ${contract.minOutgoingLinks}`,
      ),
    )
  }
  if (
    contract.minIncomingLinks !== undefined &&
    page.linkedFrom.length < contract.minIncomingLinks
  ) {
    findings.push(
      finding(
        page,
        'warning',
        'CB_SEO_INCOMING_LINKS_MIN',
        `page has ${page.linkedFrom.length} incoming SEO link(s), expected at least ${contract.minIncomingLinks}`,
      ),
    )
  }

  return findings
}

function finding(
  page: SeoPage,
  severity: Diagnostic['severity'],
  code: SeoFindingCode,
  message: string,
): SeoFinding {
  return {
    severity,
    source: 'seo',
    code,
    file: page.path ?? page.id,
    message,
    pageId: page.id,
  }
}

function normalizeRequiredSections(sections: SeoRequiredSectionInput[]): NormalizedSeoSection[] {
  return sections.map((section) =>
    typeof section === 'string'
      ? { id: normalizeText(section), headings: [section] }
      : { id: section.id, headings: section.headings },
  )
}

function pageOutlineHeadings(page: SeoPage): string[] {
  return page.stats?.outline.map((entry) => normalizeText(entry.text)) ?? []
}

function pageHasBlock(page: SeoPage, block: string): boolean {
  return (page.stats?.blocks.byName[block] ?? 0) > 0
}

function pageToFrontmatter(
  page: SeoConfigPage | SeoPageDefaults | undefined,
): Record<string, unknown> {
  if (!page) return {}
  return {
    ...(page.type ? { type: page.type } : {}),
    ...(page.key ? { key: page.key } : {}),
    ...(page.slug ? { slug: page.slug } : {}),
    ...(page.title ? { title: page.title } : {}),
    ...(page.description ? { description: page.description } : {}),
    ...(page.intent ? { intent: page.intent } : {}),
    ...(page.keywords ? { keywords: page.keywords } : {}),
    ...(page.linksTo ? { linksTo: page.linksTo } : {}),
  }
}

function stringArray(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined
}

function getPath(record: Record<string, unknown>, path: string): unknown {
  let current: unknown = record
  for (const part of path.split('.')) {
    if (!current || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return current
}

/** Absent the way page facts read it: undefined, null, or a blank string. */
function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim())
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

function compareSeoFindings(a: SeoFinding, b: SeoFinding): number {
  return (
    severityRank(a.severity) - severityRank(b.severity) ||
    a.file.localeCompare(b.file) ||
    a.code.localeCompare(b.code)
  )
}

function severityRank(severity: Diagnostic['severity']): number {
  if (severity === 'error') return 0
  if (severity === 'warning') return 1
  return 2
}

function findSeoPage(pages: SeoPage[], target: string): SeoPage | undefined {
  return (
    pages.find((page) => page.key === target) ??
    pages.find((page) => page.slug === target) ??
    pages.find((page) => page.id === target)
  )
}

function pageDefaultsForPath(
  defaults: SeoPageDefaults[],
  filePath: string,
): SeoPageDefaults | undefined {
  const normalizedFilePath = normalizePath(filePath)
  return defaults.find((defaultsEntry) => {
    if (defaultsEntry.path && pathMatches(normalizePath(defaultsEntry.path), normalizedFilePath))
      return true
    if (defaultsEntry.pathPrefix) {
      const prefix = normalizePath(defaultsEntry.pathPrefix).replace(/\/?$/, '/')
      return normalizedFilePath.includes(`/${prefix}`) || normalizedFilePath.startsWith(prefix)
    }
    return false
  })
}

function findPlannedByPath(byId: Map<string, SeoPage>, filePath: string): SeoPage | undefined {
  const normalizedFilePath = normalizePath(filePath)
  for (const [id, page] of byId) {
    if (pathMatches(normalizePath(id), normalizedFilePath)) return page
  }
  return undefined
}

function pathMatches(configId: string, filePath: string): boolean {
  return filePath === configId || filePath.endsWith(`/${configId}`)
}

function normalizePath(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\.\/+/, '')
}

function seoPageId(facts: { locale?: string }, identity: string): string {
  return facts.locale ? `${identity}:${facts.locale}` : identity
}

function plannedLinks(page: SeoPage): string[] {
  return stringArray(page.frontmatter.linksTo) ?? []
}

function sharesLinks(a: SeoPage, b: SeoPage): boolean {
  return (
    a.linksTo.some((link) => b.linksTo.includes(link)) ||
    a.linkedFrom.some((link) => b.linkedFrom.includes(link))
  )
}

function acceptanceChecks(target: SeoPage, contract: SeoPageTypeContract | undefined): string[] {
  const checks: string[] = []
  if (!contract) {
    checks.push('Define a valid SEO page type before writing.')
    return checks
  }
  for (const field of contract.requiredFrontmatter ?? [])
    checks.push(`Frontmatter includes ${field}.`)
  for (const section of normalizeRequiredSections(contract.requiredSections ?? [])) {
    checks.push(`Document includes section: ${section.headings[0]}.`)
  }
  for (const block of contract.requiredBlocks ?? [])
    checks.push(`Document uses required block: ${block}.`)
  for (const targetLink of contract.requiredLinksTo ?? [])
    checks.push(`Document links to ${targetLink}.`)
  if (contract.minOutgoingLinks !== undefined) {
    checks.push(`Document links to at least ${otherPages(contract.minOutgoingLinks)}.`)
  }
  if (contract.minIncomingLinks !== undefined) {
    const verb = contract.minIncomingLinks === 1 ? 'links' : 'link'
    checks.push(`At least ${otherPages(contract.minIncomingLinks)} ${verb} to the document.`)
  }
  if (target.source === 'planned')
    checks.push('Create the Markdown source file for this planned page.')
  return checks
}

function otherPages(count: number): string {
  return count === 1 ? '1 other page' : `${count} other pages`
}

function addList(lines: string[], title: string, items: string[]): void {
  if (items.length === 0) return
  lines.push('')
  lines.push(`## ${title}`)
  for (const item of items) lines.push(`- ${item}`)
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}
