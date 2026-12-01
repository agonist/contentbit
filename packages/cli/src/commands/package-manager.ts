import { existsSync } from 'node:fs'
import { join } from 'node:path'

import type { PackageManager } from './init-ci.js'

export function detectPackageManager(cwd: string): PackageManager {
  // The project's lockfile outranks however the CLI itself was launched.
  const locks: Array<[string, PackageManager]> = [
    ['pnpm-lock.yaml', 'pnpm'],
    ['yarn.lock', 'yarn'],
    ['bun.lock', 'bun'],
    ['bun.lockb', 'bun'],
    ['package-lock.json', 'npm'],
  ]
  for (const [file, pm] of locks) {
    if (existsSync(join(cwd, file))) return pm
  }
  const agent = process.env.npm_config_user_agent ?? ''
  for (const pm of ['pnpm', 'yarn', 'bun'] as const) {
    if (agent.startsWith(pm)) return pm
  }
  return 'npm'
}
