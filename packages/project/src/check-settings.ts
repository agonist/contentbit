import type { CheckIgnoreEntry, ContentbitCheckConfig, Severity } from '@contentbit/core'
import { DEFAULT_SEVERITY_BY_CODE, type ContentFinding } from '@contentbit/built-site'
import picomatch from 'picomatch'

/** The check settings of a contentbit config, every code in them a code that check reports. */
export interface CheckSettings extends ContentbitCheckConfig {
  /** The config file. An ignore entry that matches no finding is reported there, and its
   * files globs are relative to the project root, the folder of this file. */
  file: string
}

/** What an ignore entry matches a finding by: its pages, its files relative to the project root, and its targets. */
export interface FindingPlace {
  pages: readonly string[]
  files: readonly string[]
  targets: readonly string[]
}

export interface CheckSettingsMatcher {
  /**
   * Gives each finding the severity its code is set to, and sets aside the findings whose code
   * is off or that an ignore entry matches.
   */
  apply<T extends { code: string; severity: Severity }>(
    findings: T[],
    place: (finding: T) => FindingPlace,
  ): { reported: T[]; ignored: T[] }
  /**
   * A finding for each ignore entry that matched none of the findings applied so far, among the
   * entries this run can judge: one that names a built-page code needs a build, and one that
   * names another code needs Markdown.
   */
  unusedEntries(read: { build: boolean; markdown: boolean }): ContentFinding[]
}

interface CompiledEntry {
  index: number
  codes: string[]
  matches(place: FindingPlace): boolean
  description: string
  reason?: string
}

const NO_SETTINGS: CheckSettingsMatcher = {
  apply: (findings) => ({ reported: findings, ignored: [] }),
  unusedEntries: () => [],
}

export function matchCheckSettings(settings: CheckSettings | undefined): CheckSettingsMatcher {
  if (!settings) return NO_SETTINGS
  const severity = settings.severity ?? {}
  const entries = (settings.ignore ?? []).map(compileEntry)
  const used = new Set<CompiledEntry>()
  return {
    apply(findings, place) {
      const reported: typeof findings = []
      const ignored: typeof findings = []
      for (const finding of findings) {
        let where: FindingPlace | undefined
        const matching = entries.filter(
          (entry) =>
            entry.codes.includes(finding.code) && entry.matches((where ??= place(finding))),
        )
        for (const entry of matching) used.add(entry)
        const level = severity[finding.code]
        if (level === 'off' || matching.length > 0) ignored.push(finding)
        else reported.push(level === undefined ? finding : { ...finding, severity: level })
      }
      return { reported, ignored }
    },
    unusedEntries({ build, markdown }) {
      return entries
        .filter(
          (entry) =>
            !used.has(entry) &&
            entry.codes.some((code) => (code in DEFAULT_SEVERITY_BY_CODE ? build : markdown)),
        )
        .map(({ index, description, reason }) => ({
          severity: 'warning',
          source: 'config',
          code: 'CB_CONFIG_IGNORE_UNUSED',
          file: settings.file,
          message: `check.ignore[${index}] matches no finding: ${description}.${
            reason ? ` Its reason: ${reason}` : ''
          }`,
          hint: 'Remove the entry if its findings are gone, or correct its code, pages, files or targets.',
        }))
    },
  }
}

function compileEntry(entry: CheckIgnoreEntry, index: number): CompiledEntry {
  const codes = list(entry.code)
  const pages = list(entry.pages)
  const files = list(entry.files)
  const targets = list(entry.targets)
  const inPages = globMatcher(pages, withoutTrailingSlash)
  const inFiles = globMatcher(files)
  const ofTargets = globMatcher(targets, withoutTrailingSlash)
  return {
    index,
    codes,
    matches: (place) =>
      (!inPages || inPages(place.pages)) &&
      (!inFiles || inFiles(place.files)) &&
      (!ofTargets || ofTargets(place.targets)),
    description: [
      codes.join(' or '),
      pages.length > 0 && `on pages ${pages.join(', ')}`,
      files.length > 0 && `in files ${files.join(', ')}`,
      targets.length > 0 && `with targets ${targets.join(', ')}`,
    ]
      .filter(Boolean)
      .join(' '),
    ...(entry.reason && { reason: entry.reason }),
  }
}

function list(value: string | string[] | undefined): string[] {
  return value === undefined ? [] : [value].flat()
}

function globMatcher(
  globs: string[],
  normalize: (value: string) => string = (value) => value,
): ((values: readonly string[]) => boolean) | undefined {
  if (globs.length === 0) return undefined
  const isMatch = picomatch(globs.map(normalize), { dot: true, windows: false })
  return (values) => values.some((value) => isMatch(normalize(value)))
}

/** Page paths and targets match with or without a trailing slash, as page routes do. */
function withoutTrailingSlash(value: string): string {
  return value.length > 1 && value.endsWith('/') ? value.slice(0, -1) : value
}
