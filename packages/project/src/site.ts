import { existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

import {
  contentPageUrlResolver,
  readContentPageFacts,
  type ContentIntegrityFinding,
  type ContentProjectFinding,
  type LinkResolverOptions,
  type SeoProjectEvaluation,
} from '@contentbit/core'
import {
  checkSite,
  createSiteCheck,
  findingPages,
  inferOrigin,
  isUnpublished,
  locateFindings,
  readBuildFolder,
  siteSources,
  type AgentGuidanceSource,
  type BuiltSite,
  type ContentFinding,
  type ContextInput,
  type HttpOrigin,
  type SiteCheck,
  type SiteFinding,
  type SiteFindingCode,
  type SiteOrigin,
  type SiteSourceOptions,
  type SiteSources,
  type SourceDocument,
} from '@contentbit/built-site'

import { matchCheckSettings, type CheckSettings, type FindingPlace } from './check-settings.js'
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
  /** Whether the project defines blocks. Without blocks, a `:::` directive belongs to the
   * site's own Markdown pipeline, such as Starlight's asides, so no block finding is reported. */
  blocks?: boolean
  linkOptions: LinkResolverOptions
  loadSeo: () => Promise<{ config?: unknown; path?: string }>
  build?: string
  origin?: HttpOrigin
  site?: SiteSettings
  check?: CheckSettings
  /** Findings about the coding-agent guidance installed next to these files: the Markdown files,
   * or a file at the project root when there are none. */
  agentGuidanceFindings?: (files: string[]) => Promise<AgentGuidanceFinding[]>
}

type AgentGuidanceFinding = ContentFinding & { source: AgentGuidanceSource }

interface LoadedProject {
  root: string
  searched: string[]
  markdown?: LoadedContentProject
  seo?: SeoProjectEvaluation
  origin?: SiteOrigin
  contentFindings: ContentProjectFinding[]
  agentFindings: AgentGuidanceFinding[]
  /** The findings about the check settings, such as an ignore entry that matches no finding. */
  configFindings: ContentFinding[]
  /** How many findings the check settings ignored, counted as check reports them. */
  ignored: number
}

type LoadedBuild = Pick<ContextInput, 'site' | 'sources' | 'hostRoutes' | 'documents' | 'findings'>

export type LoadedSite = LoadedProject &
  (LoadedBuild | { [field in keyof LoadedBuild]?: undefined })

const BUILD_FOLDERS = ['dist/client', 'dist', 'out', 'build', '_site', 'public']

/** Where a build may be, in the order detection looks: the framework's folder, then the usual ones. */
export function buildFolders(root: string): string[] {
  const framework = detectFramework(root)?.build(root)
  const folders = new Set(framework === undefined ? BUILD_FOLDERS : [framework, ...BUILD_FOLDERS])
  return [...folders].map((folder) => join(root, folder))
}

export function detectBuildFolder(root: string): string | undefined {
  return buildFolders(root).find((folder) => existsSync(join(folder, 'index.html')))
}

export function findBuildFolder(
  root: string,
  build: string | undefined,
  site: SiteSettings | undefined,
): string | undefined {
  const folder = build ?? site?.buildPath
  return folder === undefined ? detectBuildFolder(root) : resolve(root, folder)
}

/** The Markdown checks that a built-page check replaces whenever there is a build. */
const OWNED_BY_BUILT_PAGE: Partial<Record<string, SiteFindingCode>> = {
  CB_TITLE_DUPLICATE: 'CB_PAGE_TITLE_DUPLICATE',
  CB_DESCRIPTION_DUPLICATE: 'CB_PAGE_DESCRIPTION_DUPLICATE',
  CB_H1_MULTIPLE: 'CB_PAGE_H1_MULTIPLE',
  CB_MARKDOWN_LINK_UNRESOLVED: 'CB_LINK_FILE_MISSING',
  CB_IMAGE_ALT_MISSING: 'CB_PAGE_IMAGE_ALT_MISSING',
} satisfies Partial<
  Record<ContentIntegrityFinding['code'] | 'CB_IMAGE_ALT_MISSING', SiteFindingCode>
>

export async function loadSite(input: LoadSiteInput): Promise<LoadedSite> {
  const { cmd, root, linkOptions } = input
  const searched = buildFolders(root)
  const buildPath = findBuildFolder(root, input.build, input.site)
  const publishing = publishingOptions(input.site)

  const [site, markdown] = await Promise.all([
    buildPath === undefined ? undefined : readBuild(cmd, buildPath, root),
    loadMarkdown(input, publishing),
  ])
  const seo = markdown?.scan.seo
  const origin = resolveOrigin(input.origin, input.site?.origin, site)
  const settings = matchCheckSettings(input.check)

  let built: LoadedBuild | undefined
  let ignored = 0
  if (site) {
    const documents = markdown ? await sourceDocuments(markdown) : []
    const sources = siteSources(site, documents, publishing)
    const { hostRoutes } = linkOptions
    const pageFindings = settings.apply(
      checkSite(site, { origin: origin?.url, hostRoutes, sources, seo }),
      pageFindingPlace(root, sources),
    )
    const findings = locateFindings(pageFindings.reported, sources)
    ignored += locateFindings(pageFindings.ignored, sources).length
    built = { site, hostRoutes, documents, sources, findings }
  }

  const fileFindingPlace = filePlace(root, built?.sources)
  const content = settings.apply(
    reportedFindings(markdown?.scan.findings ?? [], input, site !== undefined),
    fileFindingPlace,
  )
  const agents = settings.apply(
    (await input.agentGuidanceFindings?.(markdown?.files ?? [join(root, 'package.json')])) ?? [],
    fileFindingPlace,
  )
  const config = settings.apply(
    settings.unusedEntries({ build: site !== undefined, markdown: markdown !== undefined }),
    fileFindingPlace,
  )
  ignored += content.ignored.length + agents.ignored.length + config.ignored.length
  const project: LoadedProject = {
    root,
    searched,
    markdown,
    seo,
    origin,
    contentFindings: content.reported,
    agentFindings: agents.reported,
    configFindings: config.reported,
    ignored,
  }
  return built ? { ...project, ...built } : project
}

export function siteCheck(loaded: LoadedSite): SiteCheck {
  const { site, searched, origin, sources, findings, markdown, contentFindings, agentFindings } =
    loaded
  return createSiteCheck({
    input: site ? { kind: 'folder', path: site.root } : { kind: 'none', searched },
    site,
    origin,
    sources,
    findings: findings ?? [],
    content: markdown && {
      files: markdown.files.length,
      attached: new Set(sources?.pages.values()).size,
      findings: [...contentFindings, ...agentFindings],
    },
    configFindings: markdown ? loaded.configFindings : [...loaded.configFindings, ...agentFindings],
    ignored: loaded.ignored,
  })
}

export function buildCommand(root: string): string {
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
        `${cmd}: the build folder ${displayPath(path, root)} does not exist. ${buildAdvice(root)}`,
      )
    }
    if (code === 'ENOTDIR') {
      throw new ProjectLoadError(2, `${cmd}: ${displayPath(path, root)} is not a folder.`)
    }
    throw error
  }
  if (site.pages.length === 0) {
    throw new ProjectLoadError(
      2,
      `${cmd}: the build folder ${displayPath(path, root)} holds no HTML page. ${buildAdvice(root)}`,
    )
  }
  return site
}

function buildAdvice(root: string): string {
  const framework = detectFramework(root)
  const server = framework && serverRendered(root, framework)
  if (server) return server
  return `Build the site with ${buildCommand(root)} first, or set site.build in contentbit.config.ts to the folder its build writes.`
}

/** A path as the CLI prints it: from the project root, or whole for a file outside the root. */
export function displayPath(file: string, root: string): string {
  if (relative(root, file) === '') return '.'
  return relativeInside(root, file) ?? file
}

/**
 * A JSON.stringify replacer that writes every path in the project or its build relative to the
 * project root, in forward slashes, so a report reads the same on any machine.
 */
export function pathsFromRoot(
  root: string,
  build?: string,
): (key: string, value: unknown) => unknown {
  const folders = build === undefined ? [root] : [root, build]
  const isPath = (text: string) =>
    folders.some((folder) => text === folder || text.startsWith(`${folder}${sep}`))
  return (_key, value) =>
    typeof value === 'string' && isPath(value)
      ? relative(root, value).split(sep).join('/') || '.'
      : value
}

export function relativeInside(folder: string, file: string): string | undefined {
  const path = relative(folder, file)
  const outside = path === '' || path === '..' || path.startsWith(`..${sep}`) || isAbsolute(path)
  return outside ? undefined : path
}

/**
 * The Markdown findings that check reports for a scanned project: those reportedFindings keeps,
 * with the check settings applied. A finding is at its file and at the built pages that the
 * project's page routes attach that file to.
 */
export async function checkedMarkdownFindings(
  markdown: LoadedContentProject,
  site: BuiltSite | undefined,
  input: Pick<LoadSiteInput, 'root' | 'blocks' | 'check' | 'site'>,
): Promise<ContentProjectFinding[]> {
  const sources =
    site && siteSources(site, await sourceDocuments(markdown), publishingOptions(input.site))
  return matchCheckSettings(input.check).apply(
    reportedFindings(markdown.scan.findings, input, site !== undefined),
    filePlace(input.root, sources),
  ).reported
}

function publishingOptions(site: SiteSettings | undefined): SiteSourceOptions {
  return { draftField: site?.draftField, dateField: site?.dateField, now: new Date() }
}

/** The Markdown findings that check, context, Studio and adopt report. The built pages are the
 * one source of truth for links, so the frontmatter link graph reports nothing here. */
export function reportedFindings(
  findings: ContentProjectFinding[],
  { blocks }: Pick<LoadSiteInput, 'blocks'>,
  built: boolean,
): ContentProjectFinding[] {
  return findings.filter(
    ({ source, code }) =>
      source !== 'links' &&
      (blocks || source !== 'validation') &&
      !(built && OWNED_BY_BUILT_PAGE[code]),
  )
}

/** A page finding is at its page, the source document of that page, and its target. */
function pageFindingPlace(
  root: string,
  sources: SiteSources,
): (finding: SiteFinding) => FindingPlace {
  return (finding) => {
    const pages = findingPages(finding)
    const files =
      finding.origin.kind === 'source'
        ? [finding.origin.file]
        : pages.flatMap((page) => sources.pages.get(page)?.file ?? [])
    return {
      pages,
      files: files.map((file) => projectPath(root, file)),
      targets: finding.target === undefined ? [] : [finding.target],
    }
  }
}

/** A finding at a file is at that file and at the built pages it is the source document of. */
function filePlace(
  root: string,
  sources: SiteSources | undefined,
): (finding: { file: string }) => FindingPlace {
  const pagesOfFile = new Map<string, string[]>()
  for (const [page, { file }] of sources?.pages ?? []) {
    pagesOfFile.set(file, [...(pagesOfFile.get(file) ?? []), page])
  }
  return ({ file }) => ({
    pages: pagesOfFile.get(file) ?? [],
    files: [projectPath(root, file)],
    targets: [],
  })
}

function projectPath(root: string, file: string): string {
  return relative(root, file).split(sep).join('/')
}

async function loadMarkdown(
  { cmd, root, globs, registry, includeGenericBlocks, linkOptions, loadSeo }: LoadSiteInput,
  publishing: SiteSourceOptions,
): Promise<LoadedContentProject | undefined> {
  const files = await resolveContentFiles(globs, cmd, { cwd: root, allowEmpty: true })
  if (files.length === 0) return undefined
  const seoConfig = await loadSeo()
  return loadContentFiles(files, {
    cwd: root,
    registry,
    includeGenericBlocks,
    linkOptions,
    scan: {
      seoConfig: seoConfig.config,
      seoConfigPath: seoConfig.path,
      isUnpublished: ({ frontmatter }) => isUnpublished(frontmatter, publishing),
    },
  })
}

function sourceDocuments({ scan, linkOptions }: LoadedContentProject): Promise<SourceDocument[]> {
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
