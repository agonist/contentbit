import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { PackageManager } from './init-ci.js'

export interface PackageManagerSetup {
  name: PackageManager
  /** The lockfile's absolute path. A workspace keeps it at its root, above the project. */
  lockfile?: string
  /** The package.json whose `packageManager` or `devEngines.packageManager` pins this package manager. */
  pinnedBy?: string
  /** Yarn 2 or later, which CI runs through corepack. */
  berry: boolean
}

const LOCKFILES: Array<[file: string, name: PackageManager]> = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
  ['package-lock.json', 'npm'],
  ['npm-shrinkwrap.json', 'npm'],
]

const NAMES: PackageManager[] = ['npm', 'pnpm', 'yarn', 'bun']

interface Pin {
  name: PackageManager
  major?: number
  path: string
}

/** The package manager the project installs with. */
export function detectPackageManager(cwd: string): PackageManager {
  return packageManagerSetup(cwd).name
}

/**
 * The package manager the project installs with: its lockfile's, found by walking up to the
 * repository root, then the one package.json pins, then the one that started the CLI, then npm.
 */
export function packageManagerSetup(cwd: string): PackageManagerSetup {
  let lockfile: { path: string; name: PackageManager } | undefined
  let pin: Pin | undefined
  let yarnrc = false
  for (const dir of upToRepositoryRoot(cwd)) {
    pin ??= readPin(join(dir, 'package.json'))
    yarnrc ||= existsSync(join(dir, '.yarnrc.yml'))
    const found = LOCKFILES.find(([file]) => existsSync(join(dir, file)))
    if (found) {
      lockfile = { path: join(dir, found[0]), name: found[1] }
      break
    }
  }
  const name = lockfile?.name ?? pin?.name ?? runnerName() ?? 'npm'
  const ownPin = pin?.name === name ? pin : undefined
  return {
    name,
    ...(lockfile && { lockfile: lockfile.path }),
    ...(ownPin && { pinnedBy: ownPin.path }),
    berry: name === 'yarn' && (yarnrc || (ownPin?.major ?? 1) >= 2),
  }
}

/** The repository root: the nearest folder above dir, or dir itself, that holds .git. */
export function repositoryRoot(dir: string): string | undefined {
  for (let current = dir; ; current = dirname(current)) {
    if (existsSync(join(current, '.git'))) return current
    if (dirname(current) === current) return undefined
  }
}

export function addCommand(pm: PackageManager, packages: string[], dev: boolean): string[] {
  return [pm === 'npm' ? 'install' : 'add', ...(dev ? ['-D'] : []), ...packages]
}

export function runInstall(bin: string, args: string[], cwd: string): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(bin, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
    child.on('close', (code) => resolve(code ?? 1))
    child.on('error', () => resolve(1))
  })
}

function upToRepositoryRoot(cwd: string): string[] {
  const stop = repositoryRoot(cwd)
  const dirs: string[] = []
  for (let current = cwd; ; current = dirname(current)) {
    dirs.push(current)
    if (current === stop || dirname(current) === current) return dirs
  }
}

function readPin(path: string): Pin | undefined {
  let manifest: { packageManager?: unknown; devEngines?: { packageManager?: unknown } }
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return undefined
  }
  const field = manifest.packageManager
  if (typeof field === 'string') return pinFrom(field.split('@')[0], field.split('@')[1], path)
  const engine = manifest.devEngines?.packageManager as
    | { name?: unknown; version?: unknown }
    | undefined
  if (engine && typeof engine.name === 'string' && typeof engine.version === 'string') {
    return pinFrom(engine.name, engine.version, path)
  }
  return undefined
}

function pinFrom(name: string, version: string | undefined, path: string): Pin | undefined {
  if (!NAMES.includes(name as PackageManager)) return undefined
  const major = /(\d+)/.exec(version ?? '')?.[1]
  return { name: name as PackageManager, path, ...(major && { major: Number(major) }) }
}

function runnerName(): PackageManager | undefined {
  const agent = process.env.npm_config_user_agent ?? ''
  return NAMES.find((name) => agent.startsWith(`${name}/`))
}
