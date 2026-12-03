import { execFile } from 'node:child_process'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const root = dirname(dirname(fileURLToPath(import.meta.url)))

// npm 12 prints the dist-tags of one package as a list of one object. Earlier versions print the object.
export function latestTag(npmViewJson) {
  const parsed = JSON.parse(npmViewJson)
  return (Array.isArray(parsed) ? parsed[0] : parsed)?.latest
}

// Only main publishes to `latest`. Changesets publishes to `latest` outside pre
// mode, and in pre mode for a package that npm has no stable version of.
export function releaseTagProblems({ branch, preState, packages, latest }) {
  if (branch === 'main') return []
  const problems = []
  if (preState?.mode !== 'pre' || preState.tag !== 'next') {
    problems.push(
      `${branch} publishes to the next tag only, so .changeset/pre.json must be in pre mode with the next tag.`,
    )
  }
  for (const { name, version } of packages) {
    if (!/^\d+\.\d+\.\d+-next\.\d+$/.test(version)) {
      problems.push(`${name}@${version} is not a next prerelease.`)
    }
    if (!latest[name] || latest[name].includes('-')) {
      problems.push(`${name} has no stable latest version on npm, so it would publish to latest.`)
    }
  }
  return problems
}

async function main() {
  const branch =
    process.env.GITHUB_REF_NAME ||
    (await exec('git', ['branch', '--show-current'], { cwd: root })).stdout.trim()
  const preState = await readFile(join(root, '.changeset/pre.json'), 'utf8').then(
    JSON.parse,
    () => undefined,
  )
  const packages = []
  for (const dir of await readdir(join(root, 'packages'))) {
    const pkg = JSON.parse(await readFile(join(root, 'packages', dir, 'package.json'), 'utf8'))
    if (!pkg.private) packages.push({ name: pkg.name, version: pkg.version })
  }
  const latest = {}
  if (branch !== 'main') {
    for (const { name } of packages) {
      latest[name] = await exec('npm', ['view', name, 'dist-tags', '--json']).then(
        ({ stdout }) => latestTag(stdout),
        () => undefined,
      )
    }
  }

  const problems = releaseTagProblems({ branch, preState, packages, latest })
  if (problems.length > 0) {
    console.error(`Not publishing from ${branch}:`)
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }
  console.log(
    branch === 'main' ? 'publishing from main' : `publishing ${branch} to the next tag only`,
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main()
