import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'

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
  groupTemplateFindings,
  inferOrigin,
  readBuildFolder,
  siteSources,
  type BuiltSite,
  type SiteFinding,
  type SiteFindingCode,
  type SiteOrigin,
  type SiteSources,
  type SourceDocument,
} from '@contentbit/built-site'

import { loadContentProject, ProjectLoadError, type LoadedContentProject } from './content.js'

/** The `site` section of the contentbit config, its build path resolved against the config. */
export interface SiteSettings {
  buildPath?: string
  origin?: string
  draftField?: string
  dateField?: string
}

export interface LoadSiteInput {
  cmd: string
  /** The folder of the contentbit config, or the folder the command runs in. Globs resolve and build folders are looked for here. */
  root: string
  globs: string[]
  registry?: string
  includeGenericBlocks?: boolean
  linkOptions: LinkResolverOptions
  minSectionWords?: number
  /** Called only when there are globs, so a project without Markdown never imports its SEO config. */
  loadSeo(): Promise<{ config?: unknown; path?: string }>
  /** The build folder to read instead of site.build or a detected one. */
  build?: string
  /** An http or https origin to use instead of site.origin or the pages' canonicals. */
  origin?: string
  site?: SiteSettings
}

interface LoadedProject {
  root: string
  /** The folders build detection looks in, in order. */
  searched: string[]
  markdown?: LoadedContentProject
  seo?: SeoProjectEvaluation
  origin?: SiteOrigin
  /** The Markdown findings, less those a built-page check owns (BUILT_PAGE_TWINS) on a file with a built page, whether that check reports them or not. */
  contentFindings: ContentProjectFinding[]
}

interface LoadedBuild {
  site: BuiltSite
  sources: SiteSources
  hostRoutes?: string[]
  documents: SourceDocument[]
  /** Attributed to sources and grouped into template findings. */
  findings: SiteFinding[]
}

/** A project with a build is a ContextInput for `pageContext` and `siteContext`. */
export type LoadedSite = LoadedProject &
  (LoadedBuild | { [field in keyof LoadedBuild]?: undefined })

const BUILD_FOLDERS = ['dist/client', 'dist', 'out', 'build', 'public']

export function buildFolders(root: string): string[] {
  return BUILD_FOLDERS.map((folder) => join(root, folder))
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

/** The build folder a command reads: the one passed, then site.build, then the first build folder found in root. */
export function findBuildFolder(
  root: string,
  build: string | undefined,
  site: SiteSettings | undefined,
): string | undefined {
  return build ?? site?.buildPath ?? detectBuildFolder(root)
}

const BUILD_COMMANDS: Array<[dependency: string, command: string]> = [
  ['astro', 'astro build'],
  ['next', 'next build'],
  ['@11ty/eleventy', 'eleventy'],
]

const BUILT_PAGE_TWINS: Partial<Record<string, SiteFindingCode>> = {
  CB_TITLE_DUPLICATE: 'CB_PAGE_TITLE_DUPLICATE',
  CB_DESCRIPTION_DUPLICATE: 'CB_PAGE_DESCRIPTION_DUPLICATE',
  CB_H1_MULTIPLE: 'CB_PAGE_H1_MULTIPLE',
  CB_MARKDOWN_LINK_UNRESOLVED: 'CB_LINK_FILE_MISSING',
  CB_SEO_LINK_REQUIRED: 'CB_PAGE_LINK_REQUIRED',
  CB_SEO_OUTGOING_LINKS_MIN: 'CB_PAGE_OUTGOING_LINKS_MIN',
  CB_SEO_INCOMING_LINKS_MIN: 'CB_PAGE_INCOMING_LINKS_MIN',
} satisfies Partial<Record<ContentIntegrityFinding['code'] | SeoFindingCode, SiteFindingCode>>

/** Reads a site's build and its Markdown, attaches the Markdown to the built pages, and checks both, as `check`, `context` and Studio see the site. */
export async function loadSite(input: LoadSiteInput): Promise<LoadedSite> {
  const { cmd, root, linkOptions } = input
  const searched = buildFolders(root)
  const buildPath = findBuildFolder(root, input.build, input.site)

  const [site, markdown] = await Promise.all([
    buildPath === undefined ? undefined : readBuild(cmd, buildPath),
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
  const contentFindings = markdown ? withoutBuiltPageTwins(markdown.scan.findings, sources) : []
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

interface PackageManifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
}

export async function buildCommand(root: string): Promise<string> {
  const manifest = await readFile(join(root, 'package.json'), 'utf8')
    .then((text): PackageManifest => JSON.parse(text))
    .catch((): PackageManifest => ({}))
  const dependencies = { ...manifest.dependencies, ...manifest.devDependencies }
  const known = BUILD_COMMANDS.find(([dependency]) => dependency in dependencies)
  return known?.[1] ?? "your site's build command"
}

export async function readBuild(cmd: string, path: string): Promise<BuiltSite> {
  try {
    return await readBuildFolder(path)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      throw new ProjectLoadError(2, `${cmd}: build folder not found: ${displayPath(path)}`)
    }
    if (code === 'ENOTDIR') {
      throw new ProjectLoadError(2, `${cmd}: ${displayPath(path)} is not a folder.`)
    }
    throw error
  }
}

/** A path relative to the folder the process runs in, when it is inside it. */
export function displayPath(file: string): string {
  const path = relative(process.cwd(), file)
  if (path && !path.startsWith('..') && !isAbsolute(path)) return path
  return file
}

/**
 * A built page judges these problems for its own source file, so the Markdown finding goes even
 * where the built-page check stays silent, as the H1 and duplicate checks do on a page that is
 * not indexable.
 */
function withoutBuiltPageTwins(
  findings: ContentProjectFinding[],
  sources: SiteSources,
): ContentProjectFinding[] {
  const built = new Set([...sources.pages.values()].map(({ file }) => file))
  return findings.filter(({ code, file }) => !(BUILT_PAGE_TWINS[code] && built.has(file)))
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
  if (globs.length === 0) return undefined
  const seoConfig = await loadSeo()
  const project = await loadContentProject({
    cmd,
    positionals: globs,
    cwd: root,
    registry,
    includeGenericBlocks,
    linkOptions,
    scan: { minSectionWords, seoConfig: seoConfig.config, seoConfigPath: seoConfig.path },
    allowEmpty: true,
  })
  return project.files.length === 0 ? undefined : project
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
