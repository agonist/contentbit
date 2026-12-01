import { httpOrigin, type HttpOrigin, type SiteOrigin } from '@contentbit/built-site'
import { loadSite as loadProjectSite, type LoadedSite } from '@contentbit/project'

import { resolveContentCommandConfig, type ResolvedContentCommandConfig } from './command-config.js'
import { withCliErrors } from './content-project.js'
import type { LinkOptionValues } from './link-options.js'
import { CliError } from './run.js'
import { skillDriftFindings } from './commands/skill-drift.js'

export type SiteCommand = 'check' | 'context' | 'studio'

export interface LoadSiteInput extends LinkOptionValues {
  build?: string
  origin?: string
  seoConfig?: string
  noSeo?: boolean
}

export interface SiteFlags {
  build?: string
  origin?: HttpOrigin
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

export function loadConfiguredSite(
  command: SiteCommand,
  config: ResolvedContentCommandConfig,
  flags: SiteFlags,
  startDir: string,
): Promise<LoadedSite> {
  return withCliErrors(() =>
    loadProjectSite({
      cmd: command,
      root: config.cwd ?? startDir,
      globs: config.globs,
      registry: config.registry,
      includeGenericBlocks: config.includeGenericBlocks,
      blocks: config.blocks,
      linkOptions: config.resolveLinkOptions(),
      loadSeo: config.loadSeo,
      build: flags.build,
      origin: flags.origin,
      site: config.site,
      check: config.check,
      agentGuidanceFindings: skillDriftFindings,
    }),
  )
}

export function parseFlagOrigin(command: SiteCommand, value: string): HttpOrigin {
  const origin = httpOrigin(value)
  if (!origin) {
    throw new CliError(
      2,
      `${command}: --origin must be an absolute http or https URL, not ${JSON.stringify(value)}.`,
    )
  }
  return origin
}
