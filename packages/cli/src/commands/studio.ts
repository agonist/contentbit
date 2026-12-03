import { CliError, type Io } from '../run.js'

import {
  resolveContentCommandConfig,
  type ResolvedContentCommandConfig,
} from '../command-config.js'
import { VERSION } from '@contentbit/core'
import type * as Studio from '@contentbit/studio'
import { resolve as resolveImport } from 'import-meta-resolve'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { displayPath, formatRows, section } from '../cli-format.js'
import { addCommand, detectPackageManager } from './package-manager.js'
import type { LinkOptionValues } from '../link-options.js'
import { loadConfiguredSite, parseFlagOrigin, type SiteFlags } from '../load-site.js'
import { skillDriftFindings } from './skill-drift.js'

export interface StudioCommandInput extends LinkOptionValues {
  globs: string[]
  build?: string
  origin?: string
  registry?: string
  port?: string
  host?: string
  noOpen?: boolean
  noGenericBlocks?: boolean
  seoConfig?: string
  noSeo?: boolean
}

export async function studioCommand(input: StudioCommandInput, io: Io): Promise<number> {
  const config = await resolveContentCommandConfig('studio', input)
  const port = parsePort(input.port)
  if (port === null) {
    io.stderr('studio: --port must be an integer between 0 and 65535.')
    return 2
  }

  const origin = input.origin === undefined ? undefined : parseFlagOrigin('studio', input.origin)
  const build = input.build === undefined ? undefined : resolve(input.build)
  await requireSiteToShow(config, { build, origin })

  const cwd = config.cwd ?? process.cwd()
  const pm = detectPackageManager(cwd)
  const install = [pm, ...addCommand(pm, [`@contentbit/studio@${VERSION}`], true)].join(' ')
  let studioUrl: string | undefined
  try {
    studioUrl = resolveImport('@contentbit/studio', pathToFileURL(join(cwd, 'package.json')).href)
  } catch (error) {
    if (!isMissingStudio(error)) throw error
  }
  const studioVersion = studioUrl && installedVersion(studioUrl)
  if (studioVersion && studioVersion !== VERSION) {
    throw new CliError(
      2,
      `studio: this project has @contentbit/studio ${studioVersion} and contentbit ${VERSION}, and Studio must be the same version as contentbit. Install it with ${install}, then run contentbit studio again.`,
    )
  }

  let startStudio: typeof Studio.startStudio
  try {
    ;({ startStudio } = (await (studioUrl
      ? import(studioUrl)
      : import('@contentbit/studio'))) as typeof Studio)
  } catch (error) {
    if (!studioUrl && isMissingStudio(error)) {
      throw new CliError(
        2,
        `studio: Studio is a separate package, a local web app that the check does not need. Install it in this project with ${install}, then run contentbit studio again.`,
      )
    }
    throw error
  }
  const studioOptions = {
    globs: config.globs,
    cwd: config.cwd,
    registryPath: config.registry,
    includeGenericBlocks: config.includeGenericBlocks,
    blocks: config.blocks,
    host: input.host,
    ...(port !== undefined ? { port } : {}),
    open: !input.noOpen,
    linkOptions: config.resolveLinkOptions(),
    loadSeo: config.loadSeo,
    agentGuidanceFindings: skillDriftFindings,
    build,
    origin,
    site: config.site,
    check: config.check,
  }
  const server = await startStudio(studioOptions)

  io.stdout(
    [
      section('contentbit studio'),
      ...formatRows([
        { label: 'URL', value: server.url, tone: 'info' },
        { label: 'Stop', value: 'Ctrl+C' },
      ]),
    ].join('\n'),
  )
  if (input.host !== undefined && !isLoopbackHost(input.host)) {
    io.stderr(
      `studio: listening on ${input.host}, so Studio is reachable from your network. ` +
        'Anyone who can connect can read your content, findings and previews. ' +
        'Use --host 127.0.0.1 to keep it on this machine.',
    )
  }

  const close = () => {
    void server.close()
  }
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
  await server.closed
  process.off('SIGINT', close)
  process.off('SIGTERM', close)
  return 0
}

async function requireSiteToShow(
  config: ResolvedContentCommandConfig,
  flags: SiteFlags,
): Promise<void> {
  const loaded = await loadConfiguredSite('studio', config, flags, process.cwd())
  if (loaded.site || loaded.markdown) return
  const folders = loaded.searched.map((folder) => displayPath(folder, loaded.root))
  const markdown =
    config.globs.length === 0
      ? 'no Markdown files from a contentbit config'
      : `no files matched ${config.globs.join(' ')}`
  throw new CliError(
    2,
    `studio: nothing to show. No build folder in ${folders.slice(0, -1).join(', ')} or ${folders.at(-1)}, and ${markdown}. Build the site first or pass its folder: contentbit studio --build <folder>`,
  )
}

function isLoopbackHost(host: string): boolean {
  const name = host.toLowerCase().replace(/^\[(.*)\]$/, '$1')
  return name === 'localhost' || name === '::1' || /^127\.\d+\.\d+\.\d+$/.test(name)
}

function installedVersion(entryUrl: string): string | undefined {
  for (let dir = dirname(fileURLToPath(entryUrl)); dir !== dirname(dir); dir = dirname(dir)) {
    const path = join(dir, 'package.json')
    if (!existsSync(path)) continue
    const manifest = JSON.parse(readFileSync(path, 'utf8')) as { name?: string; version?: string }
    if (manifest.name === '@contentbit/studio') return manifest.version
  }
  return undefined
}

function isMissingStudio(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    error.code === 'ERR_MODULE_NOT_FOUND' &&
    error.message.includes('@contentbit/studio')
  )
}

function parsePort(value: string | undefined): number | null | undefined {
  if (value === undefined) return undefined
  if (!/^\d+$/.test(value)) return null
  const port = Number(value)
  return port >= 0 && port <= 65535 ? port : null
}
