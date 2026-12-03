import { relative, resolve, sep } from 'node:path'

import {
  discoverContentProject,
  readContentPageFacts,
  scanContentProject,
  type ContentProjectFileScan,
  type ContentProjectFinding,
  type DiscoveredContentProjectPage,
  type DiscoveredContentPageFacts,
  type LinkResolveMode,
} from '@contentbit/core'
import { isUnpublished, type BuiltSite } from '@contentbit/built-site'
import {
  buildCommand,
  checkedMarkdownFindings,
  buildFolders,
  findBuildFolder,
  readBuild,
} from '@contentbit/project'

import { CliError, type Io } from '../run.js'

import {
  color,
  displayPath,
  formatFinding,
  formatRows,
  projectRootNote,
  reportJson,
  section,
} from '../cli-format.js'
import { resolveContentCommandConfig } from '../command-config.js'
import { loadContentProject, withCliErrors } from '../content-project.js'
import {
  configFile,
  contentConfig,
  linksConfig,
  proposePageRoutes,
  siteBuildConfig,
  type PageRouteProposal,
  type RouteFile,
} from './adopt-routes.js'
import { findMarkdown } from './find-markdown.js'

const ADOPTION_SCHEMA_VERSION = 'contentbit.adoption.v2'

export interface AdoptCommandInput {
  globs: string[]
  build?: string
  registry?: string
  noGenericBlocks?: boolean
  json?: boolean
}

interface ContractProposal {
  type: string
  files: number
  requiredFrontmatter: string[]
  requiredSections: string[]
}

interface PageRoutesReport extends PageRouteProposal {
  /** The build folder read, relative to the root, and how many pages it holds. */
  build?: { path: string; pages: number }
  /** Why no route is proposed. */
  reason?: string
}

interface AdoptionReport {
  schemaVersion: typeof ADOPTION_SCHEMA_VERSION
  files: number
  frontmatter: Record<'slug' | 'key' | 'locale' | 'title' | 'description' | 'linksTo', number>
  inferred: {
    content: string[]
    links: { resolve: LinkResolveMode }
    pageTypes: string[]
    families: Array<{ id: string; files: number }>
    locales: Array<{ id: string; files: number }>
    contracts: ContractProposal[]
  }
  localeCoverage: Array<{ key: string; locales: string[] }>
  pageRoutes: PageRoutesReport
  pages: Array<{ path: string; facts: DiscoveredContentPageFacts }>
  findings: ContentProjectFinding[]
  proposals: {
    contentbitConfig: string
    frontmatter: Array<{ path: string; add: Record<string, string> }>
    seoConfig?: string
  }
}

/** Inspect an existing Markdown library and print reviewable setup proposals.
 * This command intentionally has no write path: adoption starts with an audit,
 * so a project owner chooses what becomes configuration or source edits. */
export async function adoptCommand(input: AdoptCommandInput, io: Io): Promise<number> {
  const startDir = process.cwd()
  const config = await resolveContentCommandConfig(
    'adopt',
    { globs: input.globs, registry: input.registry, noGenericBlocks: input.noGenericBlocks },
    startDir,
  )
  const root = config.cwd ?? startDir
  const note = projectRootNote('adopt', root)
  if (note) io.stderr(note)
  const globs = config.globs.length > 0 ? config.globs : (await findMarkdown(root)).globs
  const project = await loadContentProject({
    cmd: 'adopt',
    positionals: globs,
    cwd: config.cwd,
    registry: config.registry,
    includeGenericBlocks: config.includeGenericBlocks,
    allowEmpty: true,
  })
  const buildPath = findBuildFolder(
    root,
    input.build === undefined ? undefined : resolve(startDir, input.build),
    config.site,
  )
  if (project.files.length === 0 && buildPath === undefined) {
    throw new CliError(
      2,
      globs.length === 0
        ? 'adopt: no Markdown files in the project, and no build folder. Build the site first, or pass globs: contentbit adopt "docs/**/*.md"'
        : `adopt: no files matched ${globs.join(' ')}`,
    )
  }
  const site =
    buildPath === undefined
      ? undefined
      : await withCliErrors(() => readBuild('adopt', buildPath, root))
  const frontmatters = project.scan.files.map((file) => file.frontmatter)
  const linkResolve = inferLinkResolution(frontmatters)
  // Re-run the shared scan with the strategy we just inferred. This avoids
  // treating legitimate localized slugs as duplicates in the adoption report.
  const publishing = {
    draftField: config.site?.draftField,
    dateField: config.site?.dateField,
    now: new Date(),
  }
  const scan = scanContentProject(project.sources, project.registry, {
    root,
    linkOptions: { resolve: linkResolve },
    isUnpublished: ({ frontmatter }) => isUnpublished(frontmatter, publishing),
  })
  const linkOptions = config.resolveLinkOptions()
  const pageRoutes = pageRoutesReport(
    site,
    scan.files.map(({ path, frontmatter }) => ({
      file: path,
      facts: readContentPageFacts(frontmatter, linkOptions),
    })),
    root,
    linkOptions.defaultLocale,
  )
  const report = createAdoptionReport(
    globs,
    project.files.length,
    await checkedMarkdownFindings({ ...project, scan, linkOptions }, site, {
      root,
      blocks: config.blocks,
      check: config.check,
      site: config.site,
    }),
    scan.files,
    root,
    pageRoutes,
    site && fromRoot(root, site.root),
  )

  if (input.json) io.stdout(reportJson(report, root, site?.root))
  else io.stdout(formatAdoptionReport(report, root))
  return 0
}

function pageRoutesReport(
  site: BuiltSite | undefined,
  files: RouteFile[],
  root: string,
  defaultLocale: string | undefined,
): PageRoutesReport {
  const none = { routes: [], unmatched: [], files: files.length, attached: 0 }
  if (!site) {
    const folders = buildFolders(root).map((folder) => displayPath(folder, root))
    return {
      ...none,
      reason: `No build folder in ${folders.slice(0, -1).join(', ')} or ${folders.at(-1)}, so no page routes are proposed. Build the site first with ${buildCommand(root)}, or pass its folder: contentbit adopt --build <folder>`,
    }
  }
  const build = { path: fromRoot(root, site.root), pages: site.pages.length }
  if (files.length === 0) {
    return {
      build,
      ...none,
      reason:
        'No Markdown files to attach to the built pages. Pass globs when the Markdown is outside the project or in a build folder: contentbit adopt "docs/**/*.md"',
    }
  }
  const proposal = proposePageRoutes(site, files, { root, defaultLocale })
  return {
    build,
    ...proposal,
    ...(proposal.routes.length === 0 && {
      reason: 'No route pattern gives a Markdown file the URL of a built page.',
    }),
  }
}

function fromRoot(root: string, path: string): string {
  return relative(root, path).split(sep).join('/') || '.'
}

function createAdoptionReport(
  globs: string[],
  files: number,
  findings: ContentProjectFinding[],
  scannedFiles: ContentProjectFileScan[],
  root: string,
  pageRoutes: PageRoutesReport,
  build: string | undefined,
): AdoptionReport {
  const frontmatters = scannedFiles.map((file) => file.frontmatter)
  const frontmatter = countFrontmatter(frontmatters)
  const links = inferLinkResolution(frontmatters)
  const pageTypes = valuesForField(frontmatters, 'type')
  const contracts = inferContracts(scannedFiles, pageTypes)
  const localeCoverage = coverageByKey(frontmatters)
  const discovery = discoverContentProject(scannedFiles, { root })
  const pages = discovery.pages.map((page) => ({ path: page.path, facts: page.facts }))
  const contentbitConfig = contentbitConfigProposal(globs, links, pageRoutes, build)
  const seoConfig = contracts.length > 0 ? seoConfigProposal(contracts) : undefined
  return {
    schemaVersion: ADOPTION_SCHEMA_VERSION,
    files,
    frontmatter,
    inferred: {
      content: globs,
      links: { resolve: links },
      pageTypes,
      families: discovery.families,
      locales: discovery.locales,
      contracts,
    },
    localeCoverage,
    pageRoutes,
    pages,
    findings,
    proposals: {
      contentbitConfig,
      frontmatter: frontmatterProposals(scannedFiles, discovery.pages, root),
      ...(seoConfig ? { seoConfig } : {}),
    },
  }
}

function countFrontmatter(frontmatters: Record<string, unknown>[]): AdoptionReport['frontmatter'] {
  const fields: Array<keyof AdoptionReport['frontmatter']> = [
    'slug',
    'key',
    'locale',
    'title',
    'description',
    'linksTo',
  ]
  const out = Object.fromEntries(fields.map((field) => [field, 0])) as AdoptionReport['frontmatter']
  for (const fm of frontmatters) {
    for (const field of fields) if (fm[field] !== undefined) out[field]++
  }
  return out
}

function inferLinkResolution(frontmatters: Record<string, unknown>[]): LinkResolveMode {
  const locales = valuesForField(frontmatters, 'locale')
  const hasKeys = frontmatters.some((fm) => stringValue(fm.key) !== undefined)
  if (locales.length > 1 && hasKeys) return 'prefer-same-locale-key-fallback-slug'
  if (locales.length > 1) return 'same-locale-slug'
  return 'global-slug'
}

function coverageByKey(frontmatters: Record<string, unknown>[]): AdoptionReport['localeCoverage'] {
  const coverage = new Map<string, Set<string>>()
  for (const fm of frontmatters) {
    const key = stringValue(fm.key)
    const locale = stringValue(fm.locale)
    if (!key || !locale) continue
    const locales = coverage.get(key) ?? new Set<string>()
    locales.add(locale)
    coverage.set(key, locales)
  }
  return [...coverage]
    .map(([key, locales]) => ({ key, locales: [...locales].toSorted() }))
    .toSorted((a, b) => a.key.localeCompare(b.key))
}

function valuesForField(frontmatters: Record<string, unknown>[], field: string): string[] {
  return [
    ...new Set(
      frontmatters.map((fm) => stringValue(fm[field])).filter((value) => value !== undefined),
    ),
  ].toSorted()
}

function inferContracts(files: ContentProjectFileScan[], pageTypes: string[]): ContractProposal[] {
  return pageTypes.map((type) => {
    const members = files.filter((file) => stringValue(file.frontmatter.type) === type)
    const requiredFrontmatter = ['type']
    if (members.every((file) => stringValue(file.frontmatter.intent)))
      requiredFrontmatter.push('intent')
    if (members.every((file) => primaryKeyword(file.frontmatter))) {
      requiredFrontmatter.push('keywords.primary')
    }
    const sectionSets = members.map(
      (file) =>
        new Set(
          file.stats.outline
            .filter((heading) => heading.level === 2)
            .map((heading) => heading.text),
        ),
    )
    const requiredSections =
      sectionSets.length === 0
        ? []
        : [...sectionSets[0]]
            .filter((heading) => sectionSets.every((set) => set.has(heading)))
            .toSorted()
    return { type, files: members.length, requiredFrontmatter, requiredSections }
  })
}

function primaryKeyword(frontmatter: Record<string, unknown>): string | undefined {
  const keywords = frontmatter.keywords
  if (!keywords || typeof keywords !== 'object' || Array.isArray(keywords)) return undefined
  return stringValue((keywords as Record<string, unknown>).primary)
}

/** A title for each file whose frontmatter has none, so check can compare it with the title its
 * built page serves. Page routes attach a file by its path, so no file needs a slug. */
function frontmatterProposals(
  files: ContentProjectFileScan[],
  pages: DiscoveredContentProjectPage[],
  root: string,
): AdoptionReport['proposals']['frontmatter'] {
  const proposals: AdoptionReport['proposals']['frontmatter'] = []
  for (const file of files) {
    const discovered = pages.find((page) => page.sourcePath === file.path)?.facts
    if (!discovered || stringValue(file.frontmatter.title)) continue
    proposals.push({ path: fromRoot(root, file.path), add: { title: discovered.title.value } })
  }
  return proposals
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function contentbitConfigProposal(
  globs: string[],
  linkResolve: LinkResolveMode,
  pageRoutes: PageRoutesReport,
  build: string | undefined,
): string {
  return configFile([
    ...contentConfig(globs),
    ...linksConfig({
      resolve: linkResolve === 'global-slug' ? undefined : linkResolve,
      ...pageRoutes,
    }),
    ...(build === undefined ? [] : siteBuildConfig(build)),
  ])
}

function seoConfigProposal(contracts: ContractProposal[]): string {
  const pageTypes = contracts
    .map((contract) => {
      const fields = [`requiredFrontmatter: ${JSON.stringify(contract.requiredFrontmatter)}`]
      if (contract.requiredSections.length > 0) {
        const sections = contract.requiredSections.map((heading) => ({
          id: heading
            .toLocaleLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, ''),
          headings: [heading],
        }))
        fields.push(`requiredSections: ${JSON.stringify(sections)}`)
      }
      return `    ${JSON.stringify(contract.type)}: { ${fields.join(', ')} },`
    })
    .join('\n')
  return `import { defineSeoConfig } from '@contentbit/core'

export default defineSeoConfig({
  // Generated from existing page types. Review each contract before enabling it in CI.
  pageTypes: {
${pageTypes}
  },
  pages: {},
})
`
}

function formatAdoptionReport(report: AdoptionReport, root: string): string {
  const lines = [
    section('contentbit adopt'),
    '',
    color('Read-only adoption report — no files were changed.', 'info'),
    '',
    section('Inventory'),
    ...formatRows([
      { label: 'Files', value: report.files },
      { label: 'Slugs', value: report.frontmatter.slug },
      { label: 'Keys', value: report.frontmatter.key },
      { label: 'Locales', value: report.frontmatter.locale },
      { label: 'Links', value: report.frontmatter.linksTo },
      {
        label: 'Findings',
        value: report.findings.length,
        tone: report.findings.length > 0 ? 'warning' : 'success',
      },
    ]),
    '',
    section('Inferred Link Strategy'),
    `  ${report.inferred.links.resolve}`,
  ]
  if (report.findings.length > 0) {
    lines.push('', section('Markdown Findings'))
    report.findings.forEach((finding, index) =>
      lines.push(...formatFinding(index + 1, finding, root)),
    )
  }
  lines.push('', ...formatPageRoutes(report.pageRoutes))
  if (report.localeCoverage.length > 0) {
    lines.push('', section('Locale Coverage'))
    for (const item of report.localeCoverage)
      lines.push(`  ${item.key}: ${item.locales.join(', ')}`)
  }
  if (report.proposals.frontmatter.length > 0) {
    lines.push('', section('Suggested Frontmatter Repairs'))
    for (const proposal of report.proposals.frontmatter) {
      const fields = Object.entries(proposal.add)
        .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
        .join(', ')
      lines.push(`  ${proposal.path}: ${fields}`)
    }
  }
  lines.push(
    '',
    section('Suggested contentbit.config.ts'),
    '```ts',
    report.proposals.contentbitConfig.trimEnd(),
    '```',
  )
  if (report.proposals.seoConfig) {
    lines.push(
      '',
      section('Suggested contentbit.seo.config.ts'),
      '```ts',
      report.proposals.seoConfig.trimEnd(),
      '```',
    )
  }
  lines.push('', 'Copy, adapt, and review these proposals before creating files.')
  return lines.join('\n')
}

function formatPageRoutes(report: PageRoutesReport): string[] {
  const lines = [section('Page Routes')]
  const rows = []
  if (report.build) {
    rows.push({
      label: 'Build',
      value: `${report.build.path}, ${report.build.pages} ${report.build.pages === 1 ? 'page' : 'pages'}`,
    })
  }
  if (report.prefixDefaultLocale === false) {
    rows.push({ label: 'Locales', value: `${report.defaultLocale} without a prefix` })
  }
  if (report.files > 0 && report.build) {
    rows.push({
      label: 'Attached',
      value: `${report.attached} of ${report.files} Markdown files`,
      tone: report.attached === report.files ? ('success' as const) : ('warning' as const),
    })
  }
  if (rows.length > 0) lines.push(...formatRows(rows))
  if (report.reason) lines.push(`  ${report.reason}`)
  const width = Math.max(0, ...[...report.routes, ...report.unmatched].map(({ dir }) => dir.length))
  const patternWidth = Math.max(0, ...report.routes.map(({ pattern }) => pattern.length))
  for (const route of report.routes) {
    const files = route.attached + route.unattached
    lines.push(
      `  ${route.dir.padEnd(width)}  ${route.pattern.padEnd(patternWidth)}  ${route.attached} of ${files} files`,
    )
    if (route.unattached > 0) {
      const more = route.unattached - route.examples.length
      lines.push(
        color(
          `  ${' '.repeat(width)}  not attached: ${route.examples.join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
          'muted',
        ),
      )
    }
  }
  for (const { dir, files } of report.unmatched) {
    lines.push(
      `  ${dir.padEnd(width)}  ${color(`no built page matches its ${files === 1 ? 'file' : `${files} files`}`, 'warning')}`,
    )
  }
  return lines
}
