import { existsSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

import {
  contentPageUrlResolver,
  readContentPageFacts,
  type ContentIntegrityFinding,
  type ContentProjectFinding,
  type SeoFindingCode,
} from '@contentbit/core'
import {
  attributeToSources,
  checkSite,
  groupTemplateFindings,
  httpOrigin,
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

import { displayPath } from './cli-format.js'
import { resolveContentCommandConfig, type ResolvedContentCommandConfig } from './command-config.js'
import { loadContentProject, type LoadedContentProject } from './content-project.js'
import type { LinkOptionValues } from './link-options.js'
import { CliError } from './run.js'

export type SiteCommand = 'check' | 'context'

export interface LoadSiteInput extends LinkOptionValues {
  build?: string
  /** The --origin value as typed. */
  origin?: string
  minSectionWords?: number
  registry?: string
  noGenericBlocks?: boolean
  seoConfig?: string
  noSeo?: boolean
}

interface LoadedProject {
  /** The folder of the contentbit config, or the folder the command runs in. */
  root: string
  /** The folders build detection looks in, in order. */
  searched: string[]
  markdown?: LoadedContentProject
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

export type LoadedSite = LoadedProject &
  (LoadedBuild | { [field in keyof LoadedBuild]?: undefined })

const BUILD_FOLDERS = ['dist/client', 'dist', 'out', 'build', 'public']

/** The folders build detection looks in under the root, in order. */
export function buildFolders(root: string): string[] {
  return BUILD_FOLDERS.map((folder) => join(root, folder))
}

/** The first of buildFolders that has an index.html. */
export function detectBuildFolder(root: string): string | undefined {
  return buildFolders(root).find((folder) => existsSync(join(folder, 'index.html')))
}

export const ORIGIN_SOURCES: Record<SiteOrigin['source'], string> = {
  flag: 'from --origin',
  config: 'from site.origin',
  canonicals: 'inferred from canonicals',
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

export async function loadSite(
  command: SiteCommand,
  input: LoadSiteInput,
  startDir: string,
): Promise<LoadedSite> {
  const config = await resolveContentCommandConfig(command, { ...input, globs: [] }, startDir)
  const root = config.cwd ?? startDir
  const searched = buildFolders(root)
  const buildPath = input.build ?? config.site?.buildPath ?? detectBuildFolder(root)

  const [site, markdown] = await Promise.all([
    buildPath === undefined ? undefined : readBuild(command, buildPath),
    loadMarkdown(command, config, input.minSectionWords),
  ])
  const origin = resolveOrigin(
    input.origin === undefined ? undefined : parseFlagOrigin(command, input.origin),
    config.site?.origin,
    site,
  )
  if (!site)
    return { root, searched, markdown, origin, contentFindings: markdown?.scan.findings ?? [] }

  const documents = markdown ? await sourceDocuments(markdown) : []
  const sources = siteSources(site, documents, {
    draftField: config.site?.draftField,
    dateField: config.site?.dateField,
    now: new Date(),
  })
  const contentFindings = markdown ? withoutBuiltPageTwins(markdown.scan.findings, sources) : []
  const { hostRoutes } = config.resolveLinkOptions()
  const findings = attributeToSources(
    checkSite(site, { origin: origin?.url, hostRoutes, sources, seo: markdown?.scan.seo }),
    sources.pages,
  )
  return {
    root,
    searched,
    site,
    markdown,
    origin,
    hostRoutes,
    documents,
    sources,
    findings: groupTemplateFindings(findings),
    contentFindings,
  }
}

function parseFlagOrigin(command: SiteCommand, value: string): string {
  const origin = httpOrigin(value)
  if (!origin) {
    throw new CliError(
      2,
      `${command}: --origin must be an absolute http or https URL, not ${JSON.stringify(value)}.`,
    )
  }
  return origin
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

export async function readBuild(command: string, path: string): Promise<BuiltSite> {
  try {
    return await readBuildFolder(path)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      throw new CliError(2, `${command}: build folder not found: ${displayPath(path)}`)
    }
    if (code === 'ENOTDIR') {
      throw new CliError(2, `${command}: ${displayPath(path)} is not a folder.`)
    }
    throw error
  }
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

async function loadMarkdown(
  command: SiteCommand,
  config: ResolvedContentCommandConfig,
  minSectionWords: number | undefined,
): Promise<LoadedContentProject | undefined> {
  if (config.globs.length === 0) return undefined
  const seoConfig = await config.loadSeo()
  const project = await loadContentProject({
    cmd: command,
    positionals: config.globs,
    cwd: config.cwd,
    registry: config.registry,
    includeGenericBlocks: config.includeGenericBlocks,
    linkOptions: config.resolveLinkOptions(),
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
