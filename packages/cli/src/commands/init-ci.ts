import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'

import type { Io } from '../run.js'

import { repositoryRoot, type PackageManagerSetup } from './package-manager.js'

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun'

export const WORKFLOW_PATH = '.github/workflows/contentbit.yml'

interface Install {
  /** actions/setup-node's `cache` input, which takes only npm, yarn and pnpm. */
  cache?: string
  frozen: string
  plain: string
}

const INSTALLS: Record<PackageManager, Install> = {
  npm: { cache: 'npm', frozen: 'npm ci', plain: 'npm install' },
  pnpm: { cache: 'pnpm', frozen: 'pnpm install --frozen-lockfile', plain: 'pnpm install' },
  yarn: { cache: 'yarn', frozen: 'yarn install --frozen-lockfile', plain: 'yarn install' },
  bun: { frozen: 'bun install --frozen-lockfile', plain: 'bun install' },
}

export interface CheckJob {
  pm: PackageManagerSetup
  hasBuildScript: boolean
}

export interface WrittenWorkflow {
  /** The workflow file, from the project folder. */
  path: string
  branch: string
}

/** Actions read paths from the repository root, so the steps name the lockfile and the
 * package.json that pins pnpm by their path from it. */
function checkSteps({ pm, hasBuildScript }: CheckJob, root: string): string[] {
  const fromRoot = (path: string) => relative(root, path).split(sep).join('/')
  const { cache, frozen, plain } = INSTALLS[pm.name]
  const lockfile = pm.lockfile
  return [
    '- uses: actions/checkout@v7',
    ...(pm.name === 'pnpm'
      ? ['- uses: pnpm/action-setup@v6', ...withInputs(pnpmInputs(pm, root))]
      : []),
    ...(pm.name === 'bun' ? ['- uses: oven-sh/setup-bun@v2'] : []),
    // Yarn 2 and later run through corepack. setup-node's yarn cache calls yarn, so it comes first.
    ...(pm.berry ? ['- run: corepack enable'] : []),
    '- uses: actions/setup-node@v7',
    ...withInputs([
      'node-version: 24',
      ...(lockfile === undefined
        ? ['package-manager-cache: false']
        : [
            ...(cache ? [`cache: ${cache}`] : []),
            ...(cache && dirname(lockfile) !== root
              ? [`cache-dependency-path: ${fromRoot(lockfile)}`]
              : []),
          ]),
    ]),
    `- run: ${lockfile === undefined ? plain : pm.berry ? 'yarn install --immutable' : frozen}`,
    ...(hasBuildScript ? ['- name: Build the site', `  run: ${pm.name} run build`] : []),
    '- name: Check the built pages',
    `  run: ${pm.name} run content:check`,
  ]
}

function withInputs(inputs: string[]): string[] {
  return inputs.length === 0 ? [] : ['  with:', ...inputs.map((input) => `    ${input}`)]
}

/** pnpm/action-setup reads the pnpm version from the root package.json, and fails when it pins none. */
function pnpmInputs({ pinnedBy }: PackageManagerSetup, root: string): string[] {
  if (pinnedBy === undefined) return [`version: ${localPnpmMajor()}`]
  if (pinnedBy === join(root, 'package.json')) return []
  return [`package_json_file: ${relative(root, pinnedBy).split(sep).join('/')}`]
}

function localPnpmMajor(): string {
  const result = spawnSync('pnpm', ['--version'], {
    encoding: 'utf8',
    shell: process.platform === 'win32',
  })
  return /^(\d+)\./.exec(result.stdout ?? '')?.[1] ?? 'latest'
}

function githubWorkflow(steps: string[], branch: string, dir: string): string {
  const defaults =
    dir === '' ? '' : `    defaults:\n      run:\n        working-directory: ${dir}\n`
  return `name: contentbit

on:
  push:
    branches: [${branch}]
  pull_request:

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
${defaults}    steps:
${steps.map((line) => `      ${line}`).join('\n')}
`
}

/** Write the workflow at the repository root, where GitHub reads it, running in the project's folder. */
export async function writeGithubWorkflow(
  cwd: string,
  job: CheckJob,
  io: Io,
): Promise<WrittenWorkflow | undefined> {
  const folder = resolve(cwd)
  const root = repositoryRoot(folder) ?? folder
  const dir = relative(root, folder).split(sep).join('/')
  const steps = checkSteps(job, root)
  const file = join(root, WORKFLOW_PATH)
  const path = relative(folder, file).split(sep).join('/')
  if (existsSync(file)) {
    const where = dir === '' ? '' : `, with working-directory: ${dir}`
    io.stdout(`skipped: ${path} already exists. Add these steps to its job${where}:`)
    for (const line of steps) io.stdout(`  ${line}`)
    return undefined
  }
  const branch = defaultBranch(root)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, githubWorkflow(steps, branch, dir), 'utf8')
  io.stdout(`created: ${path}${dir === '' ? '' : `, which runs in ${dir}`}`)
  if (!job.hasBuildScript) {
    io.stdout(
      `  package.json has no build script, so the workflow checks the Markdown alone. Add the site's build before content:check.`,
    )
  }
  return { path, branch }
}

/** The branch origin/HEAD names, or a local main or master, or main. */
function defaultBranch(root: string): string {
  const head = git(root, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'])
  if (head.ok && head.out !== '') return head.out.replace(/^origin\//, '')
  for (const branch of ['main', 'master']) {
    if (git(root, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]).ok) return branch
  }
  return 'main'
}

function git(cwd: string, args: string[]): { ok: boolean; out: string } {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8' })
  return { ok: result.status === 0, out: (result.stdout ?? '').trim() }
}
