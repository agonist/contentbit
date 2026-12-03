import { genericBlocks } from '@contentbit/blocks'
import {
  createBlockRegistry,
  scanContentProject,
  type BlockDefinition,
  type BlockRegistry,
  type ContentProjectScan,
  type ContentProjectSourceFile,
  type LinkResolverOptions,
  type ScanContentProjectOptions,
} from '@contentbit/core'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { glob } from 'tinyglobby'

export class ProjectLoadError extends Error {
  constructor(
    readonly exitCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'ProjectLoadError'
  }
}

export interface ResolveContentFilesOptions {
  cwd?: string
  allowEmpty?: boolean
}

export async function resolveContentFiles(
  positionals: string[],
  cmd: string,
  options: ResolveContentFilesOptions = {},
): Promise<string[]> {
  if (positionals.length === 0) {
    if (options.allowEmpty) return []
    throw new ProjectLoadError(2, `${cmd}: provide at least one file or glob.`)
  }
  const files = (
    await glob(positionals, { absolute: true, cwd: options.cwd, ignore: ['**/node_modules/**'] })
  ).toSorted()
  if (files.length === 0) {
    if (options.allowEmpty) return []
    throw new ProjectLoadError(2, `${cmd}: no files matched ${positionals.join(' ')}`)
  }
  return files
}

export interface LoadRegistryOptions {
  cwd?: string
  includeGenericBlocks?: boolean
}

export async function loadRegistry(
  registryPath?: string,
  options: LoadRegistryOptions = {},
): Promise<BlockRegistry> {
  const registry = createBlockRegistry()
  if (options.includeGenericBlocks !== false) registry.use(genericBlocks())
  if (!registryPath) return registry

  const resolvedPath = isAbsolute(registryPath)
    ? registryPath
    : join(options.cwd ?? process.cwd(), registryPath)
  if (!existsSync(resolvedPath)) {
    throw new ProjectLoadError(2, `Registry module not found: ${resolvedPath}`)
  }
  let mod: { default?: BlockDefinition[] }
  try {
    mod = (await importFresh(resolvedPath)) as typeof mod
  } catch (err) {
    if (err instanceof Error && 'code' in err && err.code === 'ERR_UNKNOWN_FILE_EXTENSION') {
      const extension = extname(resolvedPath)
      throw new ProjectLoadError(
        2,
        /^\.[cm]?ts$/.test(extension)
          ? `Importing a TypeScript registry needs Node 22.18+ (native type stripping): ${resolvedPath}`
          : `Node cannot import a ${extension} registry module: ${resolvedPath}. Use a .ts, .mts, .js or .mjs file.`,
      )
    }
    throw err
  }
  if (!Array.isArray(mod.default)) {
    throw new ProjectLoadError(
      2,
      `Registry module must default-export an array of block definitions: ${resolvedPath}`,
    )
  }
  registry.use(mod.default)
  return registry
}

/** Import a project module (registry, Contentbit config, SEO config) as it is
 * on disk now. Node caches ES modules by URL for the life of the process, so
 * Studio and `check --watch` would otherwise keep the first copy. The URL
 * carries a hash of the file's contents: an unchanged file reuses Node's cached
 * module, and each distinct version is evaluated once. Node never evicts a
 * module, so memory grows by one module per version saved during a session,
 * not per load. Modules the file itself imports stay cached. */
export async function importFresh(path: string): Promise<unknown> {
  const { href } = await versionedUrl(path)
  try {
    return await import(href)
  } catch (err) {
    if (err instanceof SyntaxError && (await isEsmInCommonJsPackage(path))) {
      const extension = extname(path)
      throw new ProjectLoadError(
        2,
        `${path} uses import or export, but its package.json sets "type": "commonjs", so Node reads it as CommonJS. Rename it to ${basename(path, extension)}.m${extension.slice(1)}.`,
      )
    }
    throw err
  }
}

/** A .ts or .js module written with import or export, in a package that declares CommonJS. Node
 * detects the module syntax itself only when the package declares no type. */
async function isEsmInCommonJsPackage(path: string): Promise<boolean> {
  if (!/\.[jt]s$/.test(path)) return false
  const source = await readFile(path, 'utf8').catch(() => '')
  if (!/^\s*(?:import|export)\s/m.test(source)) return false
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    const manifest = await readFile(join(dir, 'package.json'), 'utf8').catch(() => undefined)
    if (manifest !== undefined) {
      try {
        return (JSON.parse(manifest) as { type?: unknown }).type === 'commonjs'
      } catch {
        return false
      }
    }
    if (dirname(dir) === dir) return false
  }
}

async function versionedUrl(path: string): Promise<URL> {
  const url = pathToFileURL(path)
  const source = await readFile(path).catch(() => undefined)
  if (source) {
    url.searchParams.set('v', createHash('sha256').update(source).digest('hex').slice(0, 16))
  }
  return url
}

export interface LoadContentProjectInput {
  cmd: string
  positionals: string[]
  cwd?: string
  registry?: string
  includeGenericBlocks?: boolean
  linkOptions?: LinkResolverOptions
  scan?: Omit<ScanContentProjectOptions, 'linkOptions' | 'root'>
  allowEmpty?: boolean
}

export interface LoadedContentProject {
  files: string[]
  registry: BlockRegistry
  sources: ContentProjectSourceFile[]
  linkOptions: LinkResolverOptions
  scan: ContentProjectScan
}

export async function loadContentProject(
  input: LoadContentProjectInput,
): Promise<LoadedContentProject> {
  const files = await resolveContentFiles(input.positionals, input.cmd, {
    cwd: input.cwd,
    allowEmpty: input.allowEmpty,
  })
  return loadContentFiles(files, input)
}

export async function loadContentFiles(
  files: string[],
  input: Omit<LoadContentProjectInput, 'cmd' | 'positionals' | 'allowEmpty'>,
): Promise<LoadedContentProject> {
  const registry = await loadRegistry(input.registry, {
    cwd: input.cwd,
    includeGenericBlocks: input.includeGenericBlocks,
  })
  const sources = await Promise.all(
    files.map(async (path) => ({ path, source: await readFile(path, 'utf8') })),
  )
  const linkOptions = input.linkOptions ?? {}
  const scan = scanContentProject(sources, registry, {
    linkOptions,
    root: input.cwd ?? process.cwd(),
    ...input.scan,
  })
  return { files, registry, sources, linkOptions, scan }
}
