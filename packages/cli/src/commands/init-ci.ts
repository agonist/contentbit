import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve } from 'node:path'

import type { Io } from '../run.js'

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'

export const WORKFLOW_PATH = '.github/workflows/contentbit.yml'

interface PackageManagerSetup {
  /** The steps that install the package manager, before actions/setup-node. */
  setup: string[]
  /** actions/setup-node's `cache` value, for the package managers it caches. */
  cache?: string
  install: string
}

const PACKAGE_MANAGERS: Record<PackageManager, PackageManagerSetup> = {
  npm: { setup: [], cache: 'npm', install: 'npm ci' },
  pnpm: {
    setup: ['- uses: pnpm/action-setup@v6'],
    cache: 'pnpm',
    install: 'pnpm install --frozen-lockfile',
  },
  yarn: { setup: [], cache: 'yarn', install: 'yarn install --frozen-lockfile' },
  bun: { setup: ['- uses: oven-sh/setup-bun@v2'], install: 'bun install --frozen-lockfile' },
}

export interface CheckJob {
  pm: PackageManager
  /** The `packageManager` field of package.json, which pnpm/action-setup reads its version from. */
  packageManagerField?: string
  /** Whether package.json has a `build` script for the job to run. */
  build: boolean
}

/** The steps of a job that installs, builds the site and runs `content:check`, as YAML lines. */
function checkSteps({ pm, packageManagerField, build }: CheckJob): string[] {
  const { setup, cache, install } = PACKAGE_MANAGERS[pm]
  const pnpmVersion =
    pm === 'pnpm' && !packageManagerField?.startsWith('pnpm@') ? localPnpmMajor() : undefined
  return [
    '- uses: actions/checkout@v7',
    ...setup,
    ...(pnpmVersion ? ['  with:', `    version: ${pnpmVersion}`] : []),
    '- uses: actions/setup-node@v7',
    '  with:',
    '    node-version: 24',
    ...(cache ? [`    cache: ${cache}`] : []),
    `- run: ${install}`,
    ...(build ? ['- name: Build the site', `  run: ${pm} run build`] : []),
    '- name: Check the built pages and the Markdown',
    `  run: ${pm} run content:check`,
  ]
}

/** pnpm/action-setup needs a version when package.json names no `packageManager`. */
function localPnpmMajor(): string {
  const result = spawnSync('pnpm', ['--version'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  return /^(\d+)\./.exec(result.stdout ?? '')?.[1] ?? 'latest'
}

function githubWorkflow(steps: string[]): string {
  return `name: contentbit

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
${steps.map((line) => `      ${line}`).join('\n')}
`
}

/** Write the GitHub Actions workflow, or print its steps when GitHub would not read the file
 * or one is already there. Returns whether it wrote the file. */
export async function writeGithubWorkflow(cwd: string, job: CheckJob, io: Io): Promise<boolean> {
  const steps = checkSteps(job)
  const printSteps = () => {
    for (const line of steps) io.stdout(`  ${line}`)
  }
  const root = gitRoot(resolve(cwd))
  if (root !== undefined && root !== resolve(cwd)) {
    io.stdout(
      `skipped: ${WORKFLOW_PATH}, since GitHub reads workflows only at the repository root. Add these steps to a job there, with working-directory: ${relative(root, resolve(cwd))}`,
    )
    printSteps()
    return false
  }
  const path = join(cwd, WORKFLOW_PATH)
  if (existsSync(path)) {
    io.stdout(`skipped: ${WORKFLOW_PATH} already exists. Add these steps to its job:`)
    printSteps()
    return false
  }
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, githubWorkflow(steps), 'utf8')
  io.stdout(`created: ${WORKFLOW_PATH}`)
  if (!job.build) {
    io.stdout(
      `  package.json has no build script, so the workflow checks the Markdown alone. Add the site's build before content:check.`,
    )
  }
  return true
}

function gitRoot(dir: string): string | undefined {
  for (let current = dir; ; current = dirname(current)) {
    if (existsSync(join(current, '.git'))) return current
    if (dirname(current) === current) return undefined
  }
}
