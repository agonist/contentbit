import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

import type { LinkResolverOptions } from '@contentbit/core'
import type { CheckSettings, SiteSettings } from '@contentbit/project'

import { linkResolverOptions, type LinkOptionValues } from './link-options.js'
import { loadContentbitConfig } from './project-config.js'
import { loadSeoConfig, type LoadedSeoConfig } from './seo-config.js'

interface ContentCommandDefaults extends LinkOptionValues {
  cwd?: string
  globs: string[]
  registry?: string
  noGenericBlocks?: boolean
  genericBlocks?: boolean
  seoConfig?: string
  noSeo?: boolean
  routes?: Record<string, string>
  prefixDefaultLocale?: boolean
  hostRoutes?: string[]
  site?: SiteSettings
  check?: CheckSettings
  source?: string
}

type ContentCommand = 'validate' | 'studio' | 'check' | 'context' | 'adopt'

export interface ContentCommandOptions extends LinkOptionValues {
  globs: string[]
  registry?: string
  noGenericBlocks?: boolean
  seoConfig?: string
  noSeo?: boolean
}

export interface ResolvedContentCommandConfig {
  globs: string[]
  cwd?: string
  registry?: string
  includeGenericBlocks: boolean
  /** Whether the project defines blocks: its config names a registry or sets genericBlocks: true. */
  blocks: boolean
  site?: SiteSettings
  check?: CheckSettings
  resolveLinkOptions(): LinkResolverOptions
  loadSeo: () => Promise<LoadedSeoConfig>
}

/** Resolve invocation flags over Contentbit config or package-script defaults.
 * Link validation and SEO imports remain on demand so commands keep their
 * existing input checks, error ordering, and optional scan behavior. */
export async function resolveContentCommandConfig(
  command: ContentCommand,
  input: ContentCommandOptions,
  startDir = process.cwd(),
): Promise<ResolvedContentCommandConfig> {
  const defaults = await discoverContentCommandDefaults(command, input.globs, startDir)
  const links = {
    linkResolve: input.linkResolve ?? defaults.linkResolve,
    localeField: input.localeField ?? defaults.localeField,
    slugField: input.slugField ?? defaults.slugField,
    keyField: input.keyField ?? defaults.keyField,
    defaultLocale: input.defaultLocale ?? defaults.defaultLocale,
  }
  const routes = {
    ...(defaults.routes ? { routes: defaults.routes } : {}),
    ...(defaults.hostRoutes ? { hostRoutes: defaults.hostRoutes } : {}),
    ...(defaults.prefixDefaultLocale === false ? { prefixDefaultLocale: false } : {}),
  }
  // Flag paths were typed in the user's shell, so they resolve against the
  // invocation directory; config and script paths resolve against their file.
  const seo = {
    cwd: defaults.cwd,
    seoConfig: resolvePath(startDir, input.seoConfig) ?? defaults.seoConfig,
    noSeo: input.noSeo ?? (input.seoConfig ? false : defaults.noSeo),
  }
  const registry = resolvePath(startDir, input.registry) ?? defaults.registry
  return {
    globs: defaults.globs,
    cwd: defaults.cwd,
    registry,
    includeGenericBlocks: !(input.noGenericBlocks || defaults.noGenericBlocks),
    blocks: registry !== undefined || defaults.genericBlocks === true,
    site: defaults.site,
    check: defaults.check,
    resolveLinkOptions: () => ({ ...linkResolverOptions(links), ...routes }),
    loadSeo: () => loadSeoConfig(seo),
  }
}

const SCRIPT_CANDIDATES: Record<ContentCommand, string[]> = {
  validate: ['content:check', 'content:validate'],
  studio: ['studio', 'content:studio', 'content:check'],
  check: [],
  context: [],
  adopt: [],
}

async function discoverContentCommandDefaults(
  command: ContentCommand,
  explicitGlobs: string[],
  startDir = process.cwd(),
): Promise<ContentCommandDefaults> {
  const loadedConfig = await loadContentbitConfig(startDir)
  const configDefaults = loadedConfig
    ? {
        cwd: loadedConfig.cwd,
        registry: resolvePath(loadedConfig.cwd, loadedConfig.config.registry),
        noGenericBlocks: loadedConfig.config.genericBlocks === false ? true : undefined,
        genericBlocks: loadedConfig.config.genericBlocks,
        seoConfig:
          typeof loadedConfig.config.seo === 'string'
            ? resolvePath(loadedConfig.cwd, loadedConfig.config.seo)
            : undefined,
        noSeo: loadedConfig.config.seo === false ? true : undefined,
        linkResolve: loadedConfig.config.links?.resolve,
        localeField: loadedConfig.config.links?.localeField,
        slugField: loadedConfig.config.links?.slugField,
        keyField: loadedConfig.config.links?.keyField,
        defaultLocale: loadedConfig.config.links?.defaultLocale,
        routes: resolveRouteDirs(loadedConfig.cwd, loadedConfig.config.links?.routes),
        hostRoutes: loadedConfig.config.links?.hostRoutes,
        prefixDefaultLocale: loadedConfig.config.links?.prefixDefaultLocale,
        site: loadedConfig.config.site && {
          buildPath: resolvePath(loadedConfig.cwd, loadedConfig.config.site.build),
          origin: loadedConfig.config.site.origin,
          draftField: loadedConfig.config.site.draftField,
          dateField: loadedConfig.config.site.dateField,
        },
        check: loadedConfig.check,
        source: loadedConfig.path,
      }
    : {}

  if (explicitGlobs.length > 0) return { ...configDefaults, cwd: undefined, globs: explicitGlobs }
  if (loadedConfig) return { ...configDefaults, globs: loadedConfig.config.content ?? [] }

  const found = await findPackageScript(command, startDir)
  if (!found) return { globs: [] }

  const parsed = parseContentbitScript(found.script)
  if (!parsed) return { globs: [] }

  return {
    ...flagsFromArgs(parsed.args),
    cwd: found.cwd,
    globs: positionalsFromArgs(parsed.args),
    source: `${found.packageJson}#scripts.${found.scriptName}`,
  }
}

function resolvePath(base: string, path?: string): string | undefined {
  return path ? resolve(base, path) : undefined
}

function resolveRouteDirs(
  base: string,
  routes?: Record<string, string>,
): Record<string, string> | undefined {
  if (!routes) return undefined
  return Object.fromEntries(Object.entries(routes).map(([dir, url]) => [resolve(base, dir), url]))
}

async function findPackageScript(
  command: ContentCommand,
  startDir: string,
): Promise<{ cwd: string; packageJson: string; scriptName: string; script: string } | undefined> {
  let current = resolve(startDir)
  while (true) {
    const packageJson = join(current, 'package.json')
    if (existsSync(packageJson)) {
      const scripts = await packageScripts(packageJson)
      for (const name of SCRIPT_CANDIDATES[command]) {
        const script = scripts[name]
        if (!script) continue
        const parsed = parseContentbitScript(script)
        if (!parsed) continue
        if (
          parsed.command === command ||
          (name === 'content:check' && parsed.command === 'validate')
        ) {
          return { cwd: current, packageJson, scriptName: name, script }
        }
      }
      return undefined // the nearest package.json is the project boundary
    }

    const parent = dirname(current)
    if (parent === current) return undefined
    current = parent
  }
}

async function packageScripts(path: string): Promise<Record<string, string>> {
  try {
    const pkg = JSON.parse(await readFile(path, 'utf8')) as { scripts?: Record<string, unknown> }
    const out: Record<string, string> = {}
    for (const [name, value] of Object.entries(pkg.scripts ?? {})) {
      if (typeof value === 'string') out[name] = value
    }
    return out
  } catch {
    return {}
  }
}

function parseContentbitScript(script: string): { command: string; args: string[] } | undefined {
  const tokens = splitShellArgs(script)
  const bin = tokens.findIndex((token) => token === 'contentbit' || token.endsWith('/contentbit'))
  if (bin === -1) return undefined
  const command = tokens[bin + 1]
  if (!command) return undefined
  const args: string[] = []
  for (const token of tokens.slice(bin + 2)) {
    if (token === '&&' || token === ';') break
    args.push(token)
  }
  return { command, args }
}

function positionalsFromArgs(args: string[]): string[] {
  const out: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--') {
      out.push(...args.slice(i + 1))
      break
    }
    if (arg.startsWith('-')) {
      if (flagTakesValue(arg) && !arg.includes('=')) i++
      continue
    }
    out.push(arg)
  }
  return out
}

function flagsFromArgs(args: string[]): Omit<ContentCommandDefaults, 'globs' | 'cwd' | 'source'> {
  const out: Omit<ContentCommandDefaults, 'globs' | 'cwd' | 'source'> = {}
  for (let i = 0; i < args.length; i++) {
    const raw = args[i]
    const [flag, inlineValue] = raw.split(/=(.*)/s, 2)
    const value = inlineValue ?? args[i + 1]
    if (flag === '--registry' && value) out.registry = value
    else if (flag === '--no-generic-blocks') out.noGenericBlocks = true
    else if (flag === '--seo-config' && value) out.seoConfig = value
    else if (flag === '--no-seo') out.noSeo = true
    else if (flag === '--link-resolve' && value) out.linkResolve = value
    else if (flag === '--locale-field' && value) out.localeField = value
    else if (flag === '--slug-field' && value) out.slugField = value
    else if (flag === '--key-field' && value) out.keyField = value
    else if (flag === '--default-locale' && value) out.defaultLocale = value
    if (flagTakesValue(flag) && inlineValue === undefined) i++
  }
  return out
}

function flagTakesValue(flag: string): boolean {
  return [
    '--registry',
    '--seo-config',
    '--link-resolve',
    '--locale-field',
    '--slug-field',
    '--key-field',
    '--default-locale',
  ].includes(flag)
}

function splitShellArgs(input: string): string[] {
  const args: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  let escaped = false

  for (const ch of input) {
    if (escaped) {
      current += ch
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (quote) {
      if (ch === quote) quote = null
      else current += ch
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current !== '') {
        args.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }
  if (escaped) current += '\\'
  if (current !== '') args.push(current)
  return args
}
