import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'

import type { Io } from '../run.js'

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'

export const WORKFLOW_PATH = '.github/workflows/contentbit.yml'

interface PackageManagerSetup {
  /** Steps that put the package manager on PATH. They run before actions/setup-node, whose `cache: pnpm` calls pnpm to find its store. */
  setup: string[]
  /** actions/setup-node's `cache` input, which takes only npm, yarn and pnpm. */
  cache?: string
  lockfile: string
  install: string
}

const PACKAGE_MANAGERS: Record<PackageManager, PackageManagerSetup> = {
  npm: { setup: [], cache: 'npm', lockfile: 'package-lock.json', install: 'npm ci' },
  pnpm: {
    setup: ['- uses: pnpm/action-setup@v6'],
    cache: 'pnpm',
    lockfile: 'pnpm-lock.yaml',
    install: 'pnpm install --frozen-lockfile',
  },
  yarn: {
    setup: [],
    cache: 'yarn',
    lockfile: 'yarn.lock',
    install: 'yarn install --frozen-lockfile',
  },
  bun: {
    setup: ['- uses: oven-sh/setup-bun@v2'],
    lockfile: 'bun.lock',
    install: 'bun install --frozen-lockfile',
  },
}

export interface PackageJson {
  packageManager?: string
  devEngines?: { packageManager?: { name?: string; version?: string } }
}

export interface CheckJob {
  pm: PackageManager
  packageJson: PackageJson
  hasBuildScript: boolean
}

/** Actions read files from the repository root, so the steps for a project in a folder below it,
 * dir, name the project's files by their path from the root. */
function checkSteps(
  { pm, packageJson, hasBuildScript }: CheckJob,
  cwd: string,
  dir?: string,
): string[] {
  const { setup, cache, lockfile, install } = PACKAGE_MANAGERS[pm]
  const ownLockfile = dir !== undefined && existsSync(join(cwd, lockfile))
  return [
    '- uses: actions/checkout@v7',
    ...setup,
    ...(pm === 'pnpm' ? withInputs(pnpmInputs(packageJson, dir)) : []),
    '- uses: actions/setup-node@v7',
    ...withInputs([
      'node-version: 24',
      ...(cache ? [`cache: ${cache}`] : []),
      ...(cache && ownLockfile ? [`cache-dependency-path: ${dir}/${lockfile}`] : []),
    ]),
    `- run: ${install}`,
    ...(hasBuildScript ? ['- name: Build the site', `  run: ${pm} run build`] : []),
    '- name: Check the built pages and the Markdown',
    `  run: ${pm} run content:check`,
  ]
}

function withInputs(inputs: string[]): string[] {
  return inputs.length === 0 ? [] : ['  with:', ...inputs.map((input) => `    ${input}`)]
}

function pnpmInputs({ packageManager, devEngines }: PackageJson, dir?: string): string[] {
  const pinned =
    packageManager?.startsWith('pnpm@') ||
    (devEngines?.packageManager?.name === 'pnpm' && Boolean(devEngines.packageManager.version))
  if (!pinned) return [`version: ${localPnpmMajor()}`]
  return dir === undefined ? [] : [`package_json_file: ${dir}/package.json`]
}

/** pnpm/action-setup fails without a `version` input unless package.json pins pnpm in `packageManager` or `devEngines.packageManager`. */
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

export async function writeGithubWorkflow(cwd: string, job: CheckJob, io: Io): Promise<boolean> {
  const folder = resolve(cwd)
  const root = gitRoot(folder)
  if (root !== undefined && root !== folder) {
    const dir = relative(root, folder).split(sep).join('/')
    io.stdout(
      `skipped: ${WORKFLOW_PATH}, since GitHub reads workflows only at the repository root. Add these steps to a job there, with working-directory: ${dir}`,
    )
    for (const line of checkSteps(job, cwd, dir)) io.stdout(`  ${line}`)
    return false
  }
  const steps = checkSteps(job, cwd)
  const path = join(cwd, WORKFLOW_PATH)
  if (existsSync(path)) {
    io.stdout(`skipped: ${WORKFLOW_PATH} already exists. Add these steps to its job:`)
    for (const line of steps) io.stdout(`  ${line}`)
    return false
  }
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, githubWorkflow(steps), 'utf8')
  io.stdout(`created: ${WORKFLOW_PATH}`)
  if (!job.hasBuildScript) {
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
