import {
  createSiteCheck,
  pageContext,
  siteContext,
  type PageContext,
  type SiteCheck,
  type SiteContext,
} from '@contentbit/built-site'
import { buildCommand, loadSite, type LoadedSite } from '@contentbit/project'

import type { StudioOptions } from './types.js'

export type { LinkOutTarget, PageContext, SiteContext, SiteFinding } from '@contentbit/built-site'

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
      /** The built-page and Markdown findings, counted as check counts them. */
      summary: SiteCheck['summary']
      /** By page path: the findings its page context lists, its source's Markdown findings included. */
      pageFindings: Record<string, FindingCounts>
      /** The Markdown files changed after the build. */
      staleSources: string[]
    }
  | {
      kind: 'unbuilt'
      root: string
      markdownFiles: number
      /** The folders Studio looked in for a build. */
      searched: string[]
      buildCommand: string
    }

export interface StudioPage {
  root: string
  context: PageContext
}

const reading = new WeakMap<StudioOptions, Promise<LoadedSite>>()

/**
 * Reads the site as check and context do, from the options the CLI resolved. Requests that
 * arrive while a read is under way share it, as the dashboard's parallel requests do.
 */
export function loadStudioSite(options: StudioOptions): Promise<LoadedSite> {
  const current = reading.get(options)
  if (current) return current
  const read = readSite(options).finally(() => reading.delete(options))
  reading.set(options, read)
  return read
}

function readSite(options: StudioOptions): Promise<LoadedSite> {
  return loadSite({
    cmd: 'studio',
    root: options.cwd ?? process.cwd(),
    globs: options.globs,
    registry: options.registryPath,
    includeGenericBlocks: options.includeGenericBlocks,
    linkOptions: options.linkOptions ?? {},
    minSectionWords: options.minSectionWords,
    loadSeo: async () => ({ config: options.seoConfig, path: options.seoConfigPath }),
    build: options.build,
    origin: options.origin,
    site: options.site,
  })
}

export async function scanSite(options: StudioOptions): Promise<StudioSite> {
  const loaded = await loadStudioSite(options)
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
  const check = createSiteCheck({
    input: { kind: 'folder', path: loaded.site.root },
    site: loaded.site,
    origin: loaded.origin,
    sources: loaded.sources,
    findings: loaded.findings,
    content: markdown && { files: markdownFiles, findings: loaded.contentFindings },
  })
  return {
    kind: 'built',
    root,
    markdownFiles,
    context: siteContext(loaded),
    summary: check.summary,
    pageFindings: pageFindings(loaded),
    staleSources: check.staleSources ?? [],
  }
}

export async function scanPage(options: StudioOptions, path: string): Promise<StudioPage | null> {
  const loaded = await loadStudioSite(options)
  if (!loaded.site) return null
  const page = loaded.site.pages.find((candidate) => candidate.path === path)
  return page ? { root: loaded.root, context: pageContext(loaded, page) } : null
}

function pageFindings(loaded: LoadedSite): Record<string, FindingCounts> {
  const counts: Record<string, FindingCounts> = {}
  const add = (page: string, severity: string) => {
    if (severity !== 'error' && severity !== 'warning') return
    counts[page] ??= { errors: 0, warnings: 0 }
    counts[page][severity === 'error' ? 'errors' : 'warnings']++
  }
  for (const { severity, origin } of loaded.findings ?? []) {
    for (const page of origin.kind === 'template' ? origin.pages : [origin.page]) {
      add(page, severity)
    }
  }
  const pagesOfFile = new Map<string, string[]>()
  for (const [page, { file }] of loaded.sources?.pages ?? []) {
    pagesOfFile.set(file, [...(pagesOfFile.get(file) ?? []), page])
  }
  for (const { file, severity } of loaded.contentFindings) {
    for (const page of pagesOfFile.get(file) ?? []) add(page, severity)
  }
  return counts
}
