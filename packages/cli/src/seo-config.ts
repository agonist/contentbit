import { importFresh } from '@contentbit/project'
import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'

const DEFAULT_SEO_CONFIGS = ['contentbit.seo.config.ts', 'contentbit.seo.config.mts']

export interface LoadSeoConfigInput {
  cwd?: string
  seoConfig?: string
  noSeo?: boolean
}

export interface LoadedSeoConfig {
  config?: unknown
  path?: string
}

export async function loadSeoConfig(input: LoadSeoConfigInput = {}): Promise<LoadedSeoConfig> {
  if (input.noSeo) return {}
  const cwd = input.cwd ?? process.cwd()
  const path = input.seoConfig
    ? isAbsolute(input.seoConfig)
      ? input.seoConfig
      : join(cwd, input.seoConfig)
    : DEFAULT_SEO_CONFIGS.map((name) => join(cwd, name)).find((file) => existsSync(file))
  if (!path) return {}
  const mod = (await importFresh(path)) as { default?: unknown }
  if (mod.default === undefined) {
    throw new Error(`SEO config must default-export a config object: ${path}`)
  }
  return { config: mod.default, path }
}
