import {
  findingPages,
  httpOrigin,
  pageContext,
  siteContext,
  type ContentFinding,
  type HttpOrigin,
  type PageContext,
  type PagePath,
  type SiteCheck,
  type SiteContext,
  type SiteFinding,
  type SiteSources,
} from '@contentbit/built-site'
import { buildCommand, loadSite, siteCheck, type LoadedSite } from '@contentbit/project'

import type { StudioOptions } from './types.js'

export type {
  ContentFinding,
  LinkOutTarget,
  PageContext,
  SiteContext,
  SiteFinding,
} from '@contentbit/built-site'

export interface FindingCounts {
  errors: number
  warnings: number
}

export type StudioSite =
  | {
      kind: 'built'
      root: string
      markdownFiles: number
      context: SiteContext
      summary: SiteCheck['summary']
      agentGuidanceFindings: ContentFinding[]
      /** The findings about the check settings, such as an ignore entry that matches no finding. */
      configFindings: ContentFinding[]
      /** The errors and warnings on each built page, template findings included. */
      findingCountsByPage: Record<string, FindingCounts>
      /** The findings on no built page, such as a sitemap URL or a source document never built. */
      unbuiltFindings: SiteFinding[]
      staleSources: string[]
    }
  | {
      kind: 'unbuilt'
      root: string
      markdownFiles: number
      searched: string[]
      buildCommand: string
    }

export interface StudioPage {
  root: string
  context: PageContext
}

const inFlight = new WeakMap<StudioOptions, Promise<LoadedSite>>()

export function loadSiteOrJoinInFlight(options: StudioOptions): Promise<LoadedSite> {
  const current = inFlight.get(options)
  if (current) return current
  const read = readSite(options).finally(() => inFlight.delete(options))
  inFlight.set(options, read)
  return read
}

async function readSite(options: StudioOptions): Promise<LoadedSite> {
  return loadSite({
    cmd: 'studio',
    root: options.cwd ?? process.cwd(),
    globs: options.globs,
    registry: options.registryPath,
    includeGenericBlocks: options.includeGenericBlocks,
    blocks: options.blocks,
    linkOptions: options.linkOptions ?? {},
    loadSeo: options.loadSeo ?? (async () => ({})),
    build: options.build,
    origin: options.origin === undefined ? undefined : parseOrigin(options.origin),
    site: options.site,
    check: options.check,
    agentGuidanceFindings: options.agentGuidanceFindings,
  })
}

function parseOrigin(value: string): HttpOrigin {
  const origin = httpOrigin(value)
  if (!origin) {
    throw new Error(
      `studio: origin must be an absolute http or https URL, not ${JSON.stringify(value)}.`,
    )
  }
  return origin
}

export async function scanSite(options: StudioOptions): Promise<StudioSite> {
  const loaded = await loadSiteOrJoinInFlight(options)
  const { root, markdown } = loaded
  const markdownFiles = markdown?.files.length ?? 0
  if (!loaded.site) {
    return {
      kind: 'unbuilt',
      root,
      markdownFiles,
      searched: loaded.searched,
      buildCommand: await buildCommand(root),
    }
  }
  const check = siteCheck(loaded)
  return {
    kind: 'built',
    root,
    markdownFiles,
    context: siteContext(loaded),
    summary: check.summary,
    agentGuidanceFindings: loaded.agentFindings,
    configFindings: loaded.configFindings,
    findingCountsByPage: findingCountsByPage(loaded),
    unbuiltFindings: (loaded.findings ?? []).filter((finding) =>
      findingPages(finding).every((page) => !builtPaths(loaded).has(page)),
    ),
    staleSources: check.staleSources ?? [],
  }
}

export async function scanPage(options: StudioOptions, path: string): Promise<StudioPage | null> {
  const loaded = await loadSiteOrJoinInFlight(options)
  if (!loaded.site) return null
  const page = loaded.site.pages.find((candidate) => candidate.path === path)
  return page ? { root: loaded.root, context: pageContext(loaded, page) } : null
}

export function pagesByFile(sources: SiteSources | undefined): Map<string, PagePath[]> {
  const pages = new Map<string, PagePath[]>()
  for (const [page, { file }] of sources?.pages ?? []) {
    pages.set(file, [...(pages.get(file) ?? []), page])
  }
  return pages
}

function builtPaths({ site }: LoadedSite): Set<string> {
  return new Set(site?.pages.map(({ path }) => path))
}

function findingCountsByPage(loaded: LoadedSite): Record<string, FindingCounts> {
  const counts: Record<string, FindingCounts> = {}
  const built = builtPaths(loaded)
  const add = (page: string, severity: string) => {
    if (!built.has(page) || (severity !== 'error' && severity !== 'warning')) return
    counts[page] ??= { errors: 0, warnings: 0 }
    counts[page][severity === 'error' ? 'errors' : 'warnings']++
  }
  for (const finding of loaded.findings ?? []) {
    for (const page of findingPages(finding)) add(page, finding.severity)
  }
  const pagesOfFile = pagesByFile(loaded.sources)
  for (const { file, severity } of loaded.contentFindings) {
    for (const page of pagesOfFile.get(file) ?? []) add(page, severity)
  }
  return counts
}
