import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

import {
  contentPageUrlResolver,
  readContentPageFacts,
  type ContentIntegrityFinding,
  type ContentProjectFinding,
  type LinkResolverOptions,
  type SeoFindingCode,
  type SeoProjectEvaluation,
} from '@contentbit/core'
import {
  attributeToSources,
  checkSite,
  createSiteCheck,
  groupTemplateFindings,
  inferOrigin,
  readBuildFolder,
  siteSources,
  type BuiltSite,
  type ContentFinding,
  type ContextInput,
  type HttpOrigin,
  type SiteCheck,
  type SiteFindingCode,
  type SiteOrigin,
  type SiteSources,
  type SourceDocument,
} from '@contentbit/built-site'

import { detectFramework, serverRendered } from './frameworks.js'
import {
  loadContentFiles,
  ProjectLoadError,
  resolveContentFiles,
  type LoadedContentProject,
} from './content.js'

export interface SiteSettings {
  buildPath?: string
  origin?: string
  draftField?: string
  dateField?: string
}

export interface LoadSiteInput {
  cmd: string
  root: string
  globs: string[]
  registry?: string
  includeGenericBlocks?: boolean
  linkOptions: LinkResolverOptions
  minSectionWords?: number
  loadSeo(): Promise<{ config?: unknown; path?: string }>
  build?: string
  origin?: HttpOrigin
  site?: SiteSettings
}

interface LoadedProject {
  root: string
  searched: string[]
  markdown?: LoadedContentProject
  seo?: SeoProjectEvaluation
  origin?: SiteOrigin
  contentFindings: ContentProjectFinding[]
}

type LoadedBuild = Pick<ContextInput, 'site' | 'sources' | 'hostRoutes' | 'documents' | 'findings'>

export type LoadedSite = LoadedProject &
  (LoadedBuild | { [field in keyof LoadedBuild]?: undefined })

const BUILD_FOLDERS = ['dist/client', 'dist', 'out', 'build', '_site', 'public']

/** Where a build may be, in the order detection looks: the framework's folder, then the usual ones. */
export function buildFolders(root: string): string[] {
  const framework = detectFramework(root)?.build
  const folders = new Set(framework === undefined ? BUILD_FOLDERS : [framework, ...BUILD_FOLDERS])
  return [...folders].map((folder) => join(root, folder))
}

export function detectBuildFolder(root: string): string | undefined {
  return buildFolders(root).find((folder) => existsSync(join(folder, 'index.html')))
}

/** Whether detectBuildFolder returns folder once folder holds an index.html. */
export function detectionWouldFind(root: string, folder: string): boolean {
  for (const candidate of buildFolders(root)) {
    if (candidate === folder) return true
    if (existsSync(join(candidate, 'index.html'))) return false
  }
  return false
}

export function findBuildFolder(
  root: string,
  build: string | undefined,
  site: SiteSettings | undefined,
): string | undefined {
  const folder = build ?? site?.buildPath
  return folder === undefined ? detectBuildFolder(root) : resolve(root, folder)
}

const OWNED_BY_BUILT_PAGE: Partial<Record<string, SiteFindingCode>> = {
  CB_TITLE_DUPLICATE: 'CB_PAGE_TITLE_DUPLICATE',
  CB_DESCRIPTION_DUPLICATE: 'CB_PAGE_DESCRIPTION_DUPLICATE',
  CB_H1_MULTIPLE: 'CB_PAGE_H1_MULTIPLE',
  CB_MARKDOWN_LINK_UNRESOLVED: 'CB_LINK_FILE_MISSING',
  CB_SEO_LINK_REQUIRED: 'CB_PAGE_LINK_REQUIRED',
  CB_SEO_OUTGOING_LINKS_MIN: 'CB_PAGE_OUTGOING_LINKS_MIN',
  CB_SEO_INCOMING_LINKS_MIN: 'CB_PAGE_INCOMING_LINKS_MIN',
} satisfies Partial<Record<ContentIntegrityFinding['code'] | SeoFindingCode, SiteFindingCode>>

export async function loadSite(input: LoadSiteInput): Promise<LoadedSite> {
  const { cmd, root, linkOptions } = input
  const searched = buildFolders(root)
  const buildPath = findBuildFolder(root, input.build, input.site)

  const [site, markdown] = await Promise.all([
    buildPath === undefined ? undefined : readBuild(cmd, buildPath, root),
    loadMarkdown(input),
  ])
  const seo = markdown?.scan.seo
  const origin = resolveOrigin(input.origin, input.site?.origin, site)
  if (!site) {
    return { root, searched, markdown, seo, origin, contentFindings: markdown?.scan.findings ?? [] }
  }

  const documents = markdown ? await sourceDocuments(markdown) : []
  const sources = siteSources(site, documents, {
    draftField: input.site?.draftField,
    dateField: input.site?.dateField,
    now: new Date(),
  })
  const contentFindings = markdown ? notOwnedByBuiltPages(markdown.scan.findings, sources) : []
  const { hostRoutes } = linkOptions
  const findings = attributeToSources(
    checkSite(site, { origin: origin?.url, hostRoutes, sources, seo }),
    sources.pages,
  )
  return {
    root,
    searched,
    site,
    markdown,
    seo,
    origin,
    hostRoutes,
    documents,
    sources,
    findings: groupTemplateFindings(findings),
    contentFindings,
  }
}

export async function siteCheck(
  loaded: LoadedSite,
  agentGuidanceFindings?: (files: string[]) => Promise<ContentFinding[]>,
): Promise<SiteCheck> {
  const { site, searched, origin, sources, findings, markdown, contentFindings } = loaded
  const agentFindings = markdown ? ((await agentGuidanceFindings?.(markdown.files)) ?? []) : []
  return createSiteCheck({
    input: site ? { kind: 'folder', path: site.root } : { kind: 'none', searched },
    site,
    origin,
    sources,
    findings: findings ?? [],
    content: markdown && {
      files: markdown.files.length,
      findings: [...contentFindings, ...agentFindings],
    },
  })
}

export async function buildCommand(root: string): Promise<string> {
  return detectFramework(root)?.command ?? "your site's build command"
}

/** Read a build folder, and fail when it is missing or holds no page to check. */
export async function readBuild(cmd: string, path: string, root: string): Promise<BuiltSite> {
  let site: BuiltSite
  try {
    site = await readBuildFolder(path)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      throw new ProjectLoadError(
        2,
        `${cmd}: the build folder ${displayPath(path)} does not exist. ${await buildAdvice(root)}`,
      )
    }
    if (code === 'ENOTDIR') {
      throw new ProjectLoadError(2, `${cmd}: ${displayPath(path)} is not a folder.`)
    }
    throw error
  }
  if (site.pages.length === 0) {
    throw new ProjectLoadError(
      2,
      `${cmd}: the build folder ${displayPath(path)} holds no HTML page. ${await buildAdvice(root)}`,
    )
  }
  return site
}

async function buildAdvice(root: string): Promise<string> {
  const framework = detectFramework(root)
  const server = framework && serverRendered(root, framework)
  if (server) return server
  return `Build the site with ${await buildCommand(root)} first, or set site.build in contentbit.config.ts to the folder its build writes.`
}

export function displayPath(file: string): string {
  return relativeInside(process.cwd(), file) ?? file
}

export function relativeInside(folder: string, file: string): string | undefined {
  const path = relative(folder, file)
  const outside = path === '' || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)
  return outside ? undefined : path
}

function notOwnedByBuiltPages(
  findings: ContentProjectFinding[],
  sources: SiteSources,
): ContentProjectFinding[] {
  const built = new Set([...sources.pages.values()].map(({ file }) => file))
  return findings.filter(({ code, file }) => !(OWNED_BY_BUILT_PAGE[code] && built.has(file)))
}

async function loadMarkdown({
  cmd,
  root,
  globs,
  registry,
  includeGenericBlocks,
  linkOptions,
  minSectionWords,
  loadSeo,
}: LoadSiteInput): Promise<LoadedContentProject | undefined> {
  const files = await resolveContentFiles(globs, cmd, { cwd: root, allowEmpty: true })
  if (files.length === 0) return undefined
  const seoConfig = await loadSeo()
  return loadContentFiles(files, {
    cwd: root,
    registry,
    includeGenericBlocks,
    linkOptions,
    scan: { minSectionWords, seoConfig: seoConfig.config, seoConfigPath: seoConfig.path },
  })
}

async function sourceDocuments({
  scan,
  linkOptions,
}: LoadedContentProject): Promise<SourceDocument[]> {
  const pageUrl = contentPageUrlResolver(linkOptions)
  return Promise.all(
    scan.files.map(async ({ path, source, frontmatter, stats }) => {
      const facts = readContentPageFacts(frontmatter, linkOptions)
      const route = pageUrl?.(path, facts)
      const modifiedMs = (await stat(path)).mtimeMs
      return {
        file: path,
        text: source,
        ...(route !== undefined && { route }),
        facts,
        outline: stats.outline,
        modifiedMs,
      }
    }),
  )
}

function resolveOrigin(
  flag: string | undefined,
  configured: string | undefined,
  site: BuiltSite | undefined,
): SiteOrigin | undefined {
  if (flag) return { url: flag, source: 'flag' }
  if (configured) return { url: configured, source: 'config' }
  const inferred = site && inferOrigin(site)
  return inferred ? { url: inferred, source: 'canonicals' } : undefined
}
