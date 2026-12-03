import { watch, type FSWatcher } from 'node:fs'
import { dirname, resolve as resolvePath, sep } from 'node:path'

import {
  elementParts,
  DEFAULT_SEVERITY_BY_CODE,
  SEO_CONTRACT_CODES,
  type FindingElement,
  type PagePath,
  type SiteCheck,
  type SiteFinding,
  type SiteFindingCode,
  type SiteFindingOrigin,
} from '@contentbit/built-site'
import { buildCommand, siteCheck } from '@contentbit/project'

import { CliError, type Io } from '../run.js'

import {
  color,
  displayPath,
  formatFinding,
  formatRows,
  projectRootNote,
  reportJson,
  section,
  severityLabel,
} from '../cli-format.js'
import type { LinkOptionValues } from '../link-options.js'
import { loadSite, ORIGIN_SOURCES } from '../load-site.js'
import { loadContentbitConfig } from '../project-config.js'

export interface CheckCommandInput extends LinkOptionValues {
  target?: string
  json?: boolean
  strict?: boolean
  strictSeo?: boolean
  watch?: boolean
  origin?: string
  seoConfig?: string
  noSeo?: boolean
}

interface CheckSettings {
  startDir: string
  target?: string
  origin?: string
}

interface CheckRun {
  exitCode: number
  folders: string[]
  root: string
}

const MAX_EXAMPLES = 5
const MAX_TEMPLATE_EXAMPLES = 3

export async function checkCommand(input: CheckCommandInput, io: Io): Promise<number> {
  if (input.target !== undefined && /^https?:\/\//i.test(input.target)) {
    throw new CliError(
      2,
      `check: ${input.target} is a URL. check reads a build folder for now; checking a running server comes later.`,
    )
  }
  if (input.watch && input.json) {
    throw new CliError(2, 'check: --watch cannot be combined with --json.')
  }
  const target = input.target === undefined ? undefined : resolvePath(input.target)
  const settings: CheckSettings = {
    startDir: await configStart(target),
    target,
    origin: input.origin,
  }
  const first = await checkOnce(input, settings, io)
  if (!input.watch) return first.exitCode
  return watchCheck(() => checkOnce(input, settings, io), first, io)
}

async function checkOnce(
  input: CheckCommandInput,
  settings: CheckSettings,
  io: Io,
): Promise<CheckRun> {
  const loaded = await loadSite(
    'check',
    {
      ...input,
      seoConfig: input.seoConfig === undefined ? undefined : resolvePath(input.seoConfig),
      build: settings.target,
      origin: settings.origin,
    },
    settings.startDir,
  )
  const { root, searched, site, markdown } = loaded
  const note = projectRootNote('check', root)
  if (note) io.stderr(note)
  if (!site && !markdown) {
    const folders = searched.map((folder) => displayPath(folder, root))
    throw new CliError(
      2,
      `check: nothing to check. No build folder in ${folders.slice(0, -1).join(', ')} or ${folders.at(-1)}, and no Markdown files from a contentbit config. Build the site first or pass its folder: contentbit check <folder>`,
    )
  }

  const check = siteCheck(loaded)
  io.stdout(input.json ? reportJson(check, root, site?.root) : formatCheck(check, root))
  if (!site) {
    io.stderr(
      `check: no build folder was found, so only the Markdown checks ran. Build the site first with ${buildCommand(root)}, or pass its folder: contentbit check <folder>`,
    )
  } else if (check.staleSources) {
    io.stderr(
      `check: ${plural(check.staleSources.length, 'Markdown file')} changed after the build in ${displayPath(site.root, root)}, so its pages may not show them yet. Rebuild the site with ${buildCommand(root)} and check again.`,
    )
  }
  if (site && check.content && check.content.attached === 0) {
    io.stderr(
      `check: none of the ${plural(check.content.files, 'Markdown file')} has a built page, so no finding points at a Markdown line. Run contentbit adopt to propose the links.routes that attach them.`,
    )
  }

  const { errors, warnings } = check.summary
  const seoWarnings =
    check.findings.some(
      ({ code, severity }) => SEO_CONTRACT_CODES.has(code) && severity === 'warning',
    ) ||
    check.content?.findings.some(
      ({ source, severity }) => source === 'seo' && severity === 'warning',
    )
  const failed = errors > 0 || (input.strict && warnings > 0) || (input.strictSeo && seoWarnings)
  return {
    exitCode: failed ? 1 : 0,
    folders: [...contentFolders(markdown?.files ?? []), ...(site ? [site.root] : [])],
    root,
  }
}

/** A folder passed to check belongs to the project around it, as from a monorepo root, so that
 * project's config wins over the current directory's when it has one. */
async function configStart(target: string | undefined): Promise<string> {
  return target !== undefined && (await loadContentbitConfig(target)) ? target : process.cwd()
}

function watchCheck(
  rerun: () => Promise<CheckRun>,
  { folders, root }: CheckRun,
  io: Io,
): Promise<number> {
  let watchers: FSWatcher[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let running = false
  let changedWhileRunning = false
  let stopped = false

  const watchFolders = (next: string[]) => {
    for (const watcher of watchers) watcher.close()
    watchers = stopped ? [] : next.flatMap((folder) => watchFolder(folder))
  }
  const watchFolder = (folder: string): FSWatcher[] => {
    try {
      const watcher = watch(folder, { recursive: true }, schedule)
      watcher.on('error', (error) =>
        io.stderr(`check: watching ${displayPath(folder, root)} failed: ${error.message}`),
      )
      return [watcher]
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
  }
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => void runAgain(), 100)
  }
  const runAgain = async () => {
    if (running) {
      changedWhileRunning = true
      return
    }
    running = true
    try {
      watchFolders((await rerun()).folders)
    } catch (error) {
      io.stderr(
        error instanceof CliError
          ? error.message
          : `check: ${error instanceof Error ? error.message : String(error)}`,
      )
    }
    running = false
    if (stopped) return
    io.stdout('\nWatching for changes…')
    if (changedWhileRunning) {
      changedWhileRunning = false
      schedule()
    }
  }

  watchFolders(folders)
  io.stdout('\nWatching for changes… Press Ctrl+C to stop.')
  return new Promise((resolve) => {
    const stop = () => {
      stopped = true
      clearTimeout(timer)
      watchFolders([])
      process.off('SIGINT', stop)
      process.off('SIGTERM', stop)
      resolve(0)
    }
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  })
}

function contentFolders(files: string[]): string[] {
  const folders = [...new Set(files.map(dirname))]
  if (folders.length <= 1) return folders
  const [first, ...rest] = folders.map((folder) => folder.split(sep))
  const shared: string[] = []
  for (const [index, part] of first.entries()) {
    if (rest.some((parts) => parts[index] !== part)) break
    shared.push(part)
  }
  return [shared.join(sep) || sep]
}

function formatCheck(check: SiteCheck, root: string): string {
  const { input, origin, findings, content, configFindings, summary } = check
  const lines = [section('contentbit check'), '']
  lines.push(
    ...formatRows([
      {
        label: 'Build',
        value:
          input.kind === 'folder'
            ? `${displayPath(input.path, root)}, ${plural(summary.pages, 'page')}`
            : 'not found',
        tone: input.kind === 'folder' ? undefined : 'warning',
      },
      {
        label: 'Origin',
        value: origin ? `${origin.url} (${ORIGIN_SOURCES[origin.source]})` : 'unknown',
      },
      ...(content
        ? [
            {
              label: 'Markdown',
              value:
                input.kind === 'folder'
                  ? `${plural(content.files, 'file')}, ${content.attached} with a built page`
                  : plural(content.files, 'file'),
            },
          ]
        : []),
    ]),
  )
  if (findings.length > 0) {
    lines.push('', section('Built-page findings'), ...formatSiteFindings(findings, root))
  }
  if (content && content.findings.length > 0) {
    lines.push('', section('Markdown findings'))
    content.findings.forEach((finding, index) =>
      lines.push(...formatFinding(index + 1, finding, root)),
    )
  }
  if (configFindings) {
    lines.push('', section('Config findings'))
    configFindings.forEach((finding, index) =>
      lines.push(...formatFinding(index + 1, finding, root)),
    )
  }
  lines.push('')
  lines.push(
    ...formatRows([
      { label: 'Errors', value: summary.errors, tone: summary.errors > 0 ? 'error' : 'success' },
      {
        label: 'Warnings',
        value: summary.warnings,
        tone: summary.warnings > 0 ? 'warning' : 'success',
      },
      ...(summary.ignored > 0
        ? [
            {
              label: 'Ignored',
              value: `${plural(summary.ignored, 'finding')}, by check.severity and check.ignore`,
            },
          ]
        : []),
    ]),
  )
  return lines.join('\n')
}

function formatSiteFindings(findings: SiteFinding[], root: string): string[] {
  const groups = new Map<string, SiteFinding[]>()
  for (const finding of findings) {
    const key = `${finding.severity} ${finding.code}`
    const group = groups.get(key)
    if (group) group.push(finding)
    else groups.set(key, [finding])
  }
  const codes = Object.keys(DEFAULT_SEVERITY_BY_CODE) as SiteFindingCode[]
  const ordered = (['error', 'warning', 'info'] as const).flatMap((severity) =>
    codes.map((code) => ({ severity, code })),
  )

  const lines: string[] = []
  for (const { severity, code } of ordered) {
    const label = `${severityLabel(severity)} ${code}`
    const located: Array<{ place: string; page: PagePath; finding: SiteFinding }> = []
    for (const finding of groups.get(`${severity} ${code}`) ?? []) {
      const { origin } = finding
      if (origin.kind === 'template') {
        lines.push(`  ${label}  ${formatTemplate(origin, finding.occurrences ?? [])}`)
      } else {
        located.push({ place: formatPlace(origin, root), page: origin.page, finding })
      }
    }
    if (located.length === 0) continue

    const pages = new Set(located.map(({ page }) => page))
    lines.push(`  ${label}  ${plural(located.length, 'finding')} on ${plural(pages.size, 'page')}`)
    const { hint } = located[0].finding
    if (hint && located.every(({ finding }) => finding.hint === hint)) {
      lines.push(`     ${color('hint', 'muted')} ${hint}`)
    }
    for (const { place, finding } of located.slice(0, MAX_EXAMPLES)) {
      lines.push(`     ${color(place, 'muted')}  ${finding.message}`)
    }
    if (located.length > MAX_EXAMPLES) {
      lines.push(
        `     ${color(`and ${located.length - MAX_EXAMPLES} more, listed by contentbit check --json`, 'muted')}`,
      )
    }
  }
  return lines
}

function formatTemplate(
  { element, pages }: Extract<SiteFindingOrigin, { kind: 'template' }>,
  occurrences: NonNullable<SiteFinding['occurrences']>,
): string {
  const examples = pages.slice(0, MAX_TEMPLATE_EXAMPLES).map((page) => {
    const target = occurrences.find((occurrence) => occurrence.page === page)?.target
    return target === undefined ? page : `${page} (${target})`
  })
  if (pages.length > MAX_TEMPLATE_EXAMPLES) {
    examples.push(`${pages.length - MAX_TEMPLATE_EXAMPLES} more`)
  }
  const list =
    examples.length < 2
      ? examples.join('')
      : `${examples.slice(0, -1).join(', ')} and ${examples.at(-1)}`
  return `${shortElement(element)} on ${plural(pages.length, 'page')}: ${list}`
}

function shortElement(element: FindingElement): string {
  const parts = elementParts(element)
  if (!parts) return element
  const { landmark, selector } = parts
  const [tag, ...classes] = selector.split('.')
  const shown = [tag, ...classes.slice(0, 2)].join('.')
  return `${landmark} ${shown}${classes.length > 2 ? '…' : ''}`
}

function formatPlace(
  origin: Exclude<SiteFindingOrigin, { kind: 'template' }>,
  root: string,
): string {
  if (origin.kind === 'page') return origin.page
  const column = origin.column === undefined ? '' : `:${origin.column}`
  return `${displayPath(origin.file, root)}:${origin.line}${column}`
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}
