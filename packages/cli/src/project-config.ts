import { CONTENT_FINDING_CODES, DEFAULT_SEVERITY_BY_CODE, httpOrigin } from '@contentbit/built-site'
import {
  closest,
  type CheckIgnoreEntry,
  type CheckSeverity,
  type ContentbitConfig,
  type ContentbitConfigInput,
  type ContentbitSiteConfig,
} from '@contentbit/core'
import { importFresh, type CheckSettings } from '@contentbit/project'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

import { CliError } from './run.js'

const CONFIG_FILES = [
  'contentbit.config.ts',
  'contentbit.config.mts',
  'contentbit.config.mjs',
  'contentbit.config.js',
]

export interface LoadedContentbitConfig {
  config: ContentbitConfig
  /** The config's check settings, read from config.check. */
  check?: CheckSettings
  cwd: string
  path: string
}

export async function loadContentbitConfig(
  startDir = process.cwd(),
  explicitPath?: string,
): Promise<LoadedContentbitConfig | undefined> {
  const path = explicitPath
    ? isAbsolute(explicitPath)
      ? explicitPath
      : resolve(startDir, explicitPath)
    : findConfig(startDir)
  if (!path) return undefined

  const mod = (await importFresh(path)) as { default?: ContentbitConfigInput }
  if (!mod.default || typeof mod.default !== 'object') {
    throw new Error(`Contentbit config must default-export a config object: ${path}`)
  }
  const { content, site, check } = mod.default
  return {
    config: {
      ...mod.default,
      content: content === undefined ? undefined : normalizeContent(content, path),
      site: site === undefined ? undefined : normalizeSite(site, path),
    },
    ...(check !== undefined && { check: checkSettings(check, path) }),
    cwd: dirname(path),
    path,
  }
}

/** A --registry flag was typed in the user's shell, so it resolves against the
 * current directory; a configured registry resolves against its config file. */
export function registryPath(
  flag: string | undefined,
  loaded: LoadedContentbitConfig | undefined,
): string | undefined {
  if (flag) return resolve(flag)
  const configured = loaded?.config.registry
  return configured && loaded ? resolve(loaded.cwd, configured) : undefined
}

function findConfig(startDir: string): string | undefined {
  let current = resolve(startDir)
  while (true) {
    for (const name of CONFIG_FILES) {
      const candidate = join(current, name)
      if (existsSync(candidate)) return candidate
    }
    // The nearest package.json is the project boundary: a config above it
    // belongs to another project and must not shadow this one's scripts.
    if (existsSync(join(current, 'package.json'))) return undefined
    const parent = dirname(current)
    if (parent === current) return undefined
    current = parent
  }
}

function normalizeContent(value: unknown, path: string): string[] {
  const content = typeof value === 'string' ? [value] : value
  if (
    !Array.isArray(content) ||
    content.length === 0 ||
    content.some((item) => typeof item !== 'string' || item.length === 0)
  ) {
    throw new Error(
      `Contentbit config "content" must be a non-empty string or string array: ${path}`,
    )
  }
  return content
}

function normalizeSite(value: unknown, path: string): ContentbitSiteConfig {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new CliError(2, `Contentbit config "site" must be an object: ${path}`)
  }
  const site = value as ContentbitSiteConfig
  for (const field of ['build', 'draftField', 'dateField'] as const) {
    const fieldValue = site[field]
    if (fieldValue !== undefined && (typeof fieldValue !== 'string' || fieldValue === '')) {
      throw new CliError(2, `Contentbit config "site.${field}" must be a non-empty string: ${path}`)
    }
  }
  if (site.origin === undefined) return site
  const origin = typeof site.origin === 'string' ? httpOrigin(site.origin) : undefined
  if (!origin) {
    throw new CliError(
      2,
      `Contentbit config "site.origin" must be an absolute http or https URL, not ${JSON.stringify(site.origin)}: ${path}`,
    )
  }
  return { ...site, origin }
}

const FINDING_CODES = [...Object.keys(DEFAULT_SEVERITY_BY_CODE), ...CONTENT_FINDING_CODES]
const SEVERITIES: readonly unknown[] = ['off', 'info', 'warning', 'error'] satisfies CheckSeverity[]
const CHECK_FIELDS = ['severity', 'ignore']
const IGNORE_FIELDS = ['code', 'pages', 'files', 'targets', 'reason']

function checkSettings(value: unknown, path: string): CheckSettings {
  const fail = (field: string, problem: string, suggestion?: string): never => {
    throw new CliError(
      2,
      `Contentbit config "${field}" ${problem}: ${path}${suggestion ? `. Did you mean ${suggestion}?` : ''}`,
    )
  }
  const object = (field: string, item: unknown, fields?: string[]): Record<string, unknown> => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      return fail(field, 'must be an object')
    }
    const unknown = fields && Object.keys(item).find((key) => !fields.includes(key))
    if (unknown) {
      const suggestion = closest(unknown, fields!)
      fail(field, `has no field "${unknown}"`, suggestion && `"${suggestion}"`)
    }
    return item as Record<string, unknown>
  }
  const strings = (field: string, item: unknown): string[] => {
    const list = typeof item === 'string' ? [item] : item
    if (
      !Array.isArray(list) ||
      list.length === 0 ||
      list.some((x) => typeof x !== 'string' || !x)
    ) {
      return fail(field, 'must be a non-empty string or string array')
    }
    return list
  }
  const codes = (field: string, item: unknown): string[] => {
    const list = strings(field, item)
    const unknown = list.find((code) => !FINDING_CODES.includes(code))
    if (unknown)
      fail(field, `names ${unknown}, which is not a finding code`, closest(unknown, FINDING_CODES))
    return list
  }

  const { severity = {}, ignore = [] } = object('check', value, CHECK_FIELDS)
  const levels = object('check.severity', severity)
  for (const [code, level] of Object.entries(levels)) {
    codes('check.severity', code)
    if (!SEVERITIES.includes(level)) {
      fail(
        `check.severity.${code}`,
        `must be off, info, warning or error, not ${JSON.stringify(level)}`,
      )
    }
  }
  if (!Array.isArray(ignore)) fail('check.ignore', 'must be an array')
  const entries = (ignore as unknown[]).map((item, index): CheckIgnoreEntry => {
    const field = `check.ignore[${index}]`
    const { code, pages, files, targets, reason } = object(field, item, IGNORE_FIELDS)
    if (code === undefined) fail(field, 'has no code')
    const names = codes(`${field}.code`, code)
    if (names.some((name) => name === 'CB_CONFIG_IGNORE_UNUSED')) {
      fail(
        `${field}.code`,
        'cannot name CB_CONFIG_IGNORE_UNUSED, which only check.severity can turn off',
      )
    }
    if (reason !== undefined && typeof reason !== 'string')
      fail(`${field}.reason`, 'must be a string')
    return {
      code: names,
      ...(pages !== undefined && { pages: strings(`${field}.pages`, pages) }),
      ...(files !== undefined && { files: strings(`${field}.files`, files) }),
      ...(targets !== undefined && { targets: strings(`${field}.targets`, targets) }),
      ...(reason !== undefined && { reason: reason as string }),
    }
  })
  return { file: path, severity: levels as Record<string, CheckSeverity>, ignore: entries }
}
