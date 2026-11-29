import { httpOrigin, type SiteOrigin } from '@contentbit/built-site'
import { loadSite as loadProjectSite, type LoadedSite } from '@contentbit/project'

import { resolveContentCommandConfig, type ResolvedContentCommandConfig } from './command-config.js'
import { withCliErrors } from './content-project.js'
import type { LinkOptionValues } from './link-options.js'
import { CliError } from './run.js'

export type SiteCommand = 'check' | 'context' | 'studio'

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

export const ORIGIN_SOURCES: Record<SiteOrigin['source'], string> = {
  flag: 'from --origin',
  config: 'from site.origin',
  canonicals: 'inferred from canonicals',
}

export async function loadSite(
  command: SiteCommand,
  input: LoadSiteInput,
  startDir: string,
): Promise<LoadedSite> {
  const config = await resolveContentCommandConfig(command, { ...input, globs: [] }, startDir)
  const origin = input.origin === undefined ? undefined : parseFlagOrigin(command, input.origin)
  return loadConfiguredSite(command, config, { ...input, origin }, startDir)
}

/** Reads the site from a resolved contentbit config. origin is the --origin value, parsed. */
export function loadConfiguredSite(
  command: SiteCommand,
  config: ResolvedContentCommandConfig,
  input: Pick<LoadSiteInput, 'build' | 'origin' | 'minSectionWords'>,
  startDir: string,
): Promise<LoadedSite> {
  return withCliErrors(() =>
    loadProjectSite({
      cmd: command,
      root: config.cwd ?? startDir,
      globs: config.globs,
      registry: config.registry,
      includeGenericBlocks: config.includeGenericBlocks,
      linkOptions: config.resolveLinkOptions(),
      minSectionWords: input.minSectionWords,
      loadSeo: config.loadSeo,
      build: input.build,
      origin: input.origin,
      site: config.site,
    }),
  )
}

export function parseFlagOrigin(command: SiteCommand, value: string): string {
  const origin = httpOrigin(value)
  if (!origin) {
    throw new CliError(
      2,
      `${command}: --origin must be an absolute http or https URL, not ${JSON.stringify(value)}.`,
    )
  }
  return origin
}
