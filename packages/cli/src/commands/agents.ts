import { existsSync, readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'

import type { Io } from '../run.js'

import { resolveContentCommandConfig } from '../command-config.js'
import { writeFileAtomic } from '../write-file.js'
import agentsMdTemplate from './agent-templates/AGENTS.md?raw'
import auditSkill from './agent-templates/contentbit-audit/SKILL.md?raw'
import authorSkill from './agent-templates/contentbit-author/SKILL.md?raw'
import loopTemplate from './agent-templates/loop.md?raw'
import type { PackageManager } from './init-ci.js'
import { GUIDE_PATH } from './init-blocks.js'
import { detectPackageManager } from './package-manager.js'

// The templates hold no project data: the commands they name print it. They
// are rendered with how this project runs those commands and whether it
// defines blocks. Bump the frontmatter version in each SKILL.md when a
// template changes, so CB_SKILL_DRIFT tells existing installs to refresh.
const SKILLS: Array<[string, string]> = [
  ['contentbit-author', authorSkill],
  ['contentbit-audit', auditSkill],
]

/** How the guidance names each command in this project. */
interface Guidance {
  check: string
  context: string
  /** The build command in code font, or words for it when package.json has no build script. */
  build: string
  /** The line on blocks, when the project defines them. */
  blocks?: string
}

const EXEC: Record<PackageManager, string> = {
  npm: 'npx',
  pnpm: 'pnpm exec',
  yarn: 'yarn',
  bun: 'bunx',
}

async function projectGuidance(cwd: string, io: Io): Promise<Guidance> {
  const pm = detectPackageManager(cwd)
  const scripts = await readScripts(cwd)
  const command = (script: string, subcommand: string) =>
    scripts[script] ? `${pm} run ${script}` : `${EXEC[pm]} contentbit ${subcommand}`
  return {
    check: command('content:check', 'check'),
    context: command('content:context', 'context'),
    build: scripts.build ? `\`${pm} run build\`` : "the site's build command",
    blocks: (await definesBlocks(cwd, io)) ? blocksLine(cwd, pm) : undefined,
  }
}

/** Sends the agent to the saved block guide, or to the command that prints it. */
function blocksLine(cwd: string, pm: PackageManager): string {
  const guide = existsSync(join(cwd, GUIDE_PATH))
    ? `Read \`${GUIDE_PATH}\``
    : `Run \`${EXEC[pm]} contentbit instructions\` and read the guide it prints`
  return `This project defines typed blocks (\`:::name{props}\`). ${guide} before you write or change one.`
}

async function readScripts(cwd: string): Promise<Record<string, string>> {
  try {
    const pkg = JSON.parse(await readFile(join(cwd, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>
    }
    return pkg.scripts ?? {}
  } catch {
    return {}
  }
}

/** Whether the project defines blocks, as check decides it, so the guidance names blocks exactly
 * when check reports their findings. */
async function definesBlocks(cwd: string, io: Io): Promise<boolean> {
  try {
    return (await resolveContentCommandConfig('check', { globs: [] }, cwd)).blocks
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split('\n')[0]
    io.stdout(
      `note: the contentbit config did not load (${reason}), so the guidance leaves blocks out. Run contentbit agents again once it loads.`,
    )
    return false
  }
}

function render(template: string, guidance: Guidance): string {
  const commands: Record<string, string> = {
    check: guidance.check,
    context: guidance.context,
    build: guidance.build,
  }
  return template
    .replace(/\{\{blocks\}\}\n+/, guidance.blocks ? `${guidance.blocks}\n\n` : '')
    .replace('{{loop}}', () => loopTemplate.trimEnd())
    .replace(/\{\{(\w+)\}\}/g, (_, name: string) => commands[name])
    .replace(/\n+$/, '\n')
}

const START = '<!-- contentbit:start -->'
const END = '<!-- contentbit:end -->'
const AGENTS_GUIDE_URL = 'https://contentbit.dev/docs/guides/agents'

/** Insert or replace the fenced contentbit block, leaving the rest untouched. */
function upsertBlock(existing: string, block: string): string {
  const start = existing.indexOf(START)
  const end = existing.indexOf(END)
  if (start !== -1 && end !== -1) {
    return existing.slice(0, start) + block + existing.slice(end + END.length)
  }
  if (existing.trim() === '') return `${block}\n`
  return `${existing.replace(/\n*$/, '\n\n')}${block}\n`
}

/** CLAUDE.md with a line that imports AGENTS.md, since Claude Code does not read AGENTS.md. Keeps
 * the person's text, and leaves a CLAUDE.md that already imports AGENTS.md or is AGENTS.md. */
function withAgentsImport(existing: string): string {
  if (existing.includes(START) || /(^|\s)@(\.\/)?AGENTS\.md\b/m.test(existing)) return existing
  if (existing.trim() === '') return '@AGENTS.md\n'
  return `${existing.replace(/\n*$/, '\n\n')}@AGENTS.md\n`
}

function claudeMdLabel(cwd: string, dir: string): string {
  return `${displayRelative(cwd, join(dir, 'CLAUDE.md'))} (@AGENTS.md import)`
}

function rootPointerBlock(packagePath: string): string {
  return [
    START,
    '',
    '## contentbit (generated, edits inside this block are overwritten)',
    '',
    `The site in \`${packagePath}\` uses contentbit. Before you change its pages, read \`${packagePath}/AGENTS.md\` and run its commands from \`${packagePath}\`.`,
    '',
    END,
  ].join('\n')
}

async function readTextIfExists(path: string): Promise<string> {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return ''
  }
}

function isWorkspaceRoot(path: string): boolean {
  if (existsSync(join(path, 'pnpm-workspace.yaml'))) return true
  if (existsSync(join(path, 'lerna.json'))) return true
  if (existsSync(join(path, 'nx.json'))) return true
  try {
    const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')) as {
      workspaces?: unknown
    }
    return Array.isArray(pkg.workspaces) || typeof pkg.workspaces === 'object'
  } catch {
    return false
  }
}

function findMonorepoRoot(cwd: string): string | undefined {
  if (!existsSync(join(cwd, 'package.json'))) return undefined
  let current = dirname(cwd)
  while (current !== dirname(current)) {
    if (isWorkspaceRoot(current)) return current
    current = dirname(current)
  }
  return undefined
}

function displayRelative(from: string, to: string): string {
  const rel = relative(from, to) || '.'
  return rel.split(sep).join('/')
}

async function writeRootPointer(cwd: string, root: string, io: Io): Promise<void> {
  const packagePath = displayRelative(root, cwd)
  const rootAgentsPath = join(root, 'AGENTS.md')
  const existing = await readTextIfExists(rootAgentsPath)
  const updated = upsertBlock(existing, rootPointerBlock(packagePath))
  if (updated !== existing) await writeFileAtomic(rootAgentsPath, updated)
  io.stdout(
    `${writeStatus(existing, updated)}: ${displayRelative(cwd, rootAgentsPath)} (contentbit root pointer)`,
  )
}

function writeStatus(existing: string, updated: string): 'created' | 'updated' | 'unchanged' {
  if (existing === '') return 'created'
  return updated === existing ? 'unchanged' : 'updated'
}

async function importAgentsMd(cwd: string, dir: string, io: Io): Promise<void> {
  const path = join(dir, 'CLAUDE.md')
  const existing = await readTextIfExists(path)
  const updated = withAgentsImport(existing)
  if (updated === existing) return
  await writeFileAtomic(path, updated)
  io.stdout(`${existing === '' ? 'created' : 'updated'}: ${claudeMdLabel(cwd, dir)}`)
}

async function checkFileStatus(
  path: string,
  update: (existing: string) => string,
  label: string,
  io: Io,
): Promise<void> {
  const existing = await readTextIfExists(path)
  if (existing === '') {
    io.stdout(`would create: ${label}`)
    return
  }
  if (update(existing) === existing) {
    io.stdout(`up-to-date: ${label}`)
    return
  }
  io.stdout(`stale: ${label}`)
}

async function checkRootPointer(cwd: string, root: string, io: Io): Promise<void> {
  const packagePath = displayRelative(root, cwd)
  await checkFileStatus(
    join(root, 'AGENTS.md'),
    (existing) => upsertBlock(existing, rootPointerBlock(packagePath)),
    `${displayRelative(cwd, join(root, 'AGENTS.md'))} (contentbit root pointer)`,
    io,
  )
}

async function checkAgentIntegration(cwd: string, options: AgentOptions, io: Io): Promise<void> {
  const claudeDir = join(cwd, '.claude')
  const claudeDirExists = existsSync(claudeDir)
  const claude = options.claude ?? claudeDirExists
  const agentsMd = options.agentsMd ?? true

  const guidance = await projectGuidance(cwd, io)

  if (agentsMd) {
    const block = render(agentsMdTemplate, guidance).trimEnd()
    await checkFileStatus(
      join(cwd, 'AGENTS.md'),
      (existing) => upsertBlock(existing, block),
      'AGENTS.md (contentbit block)',
      io,
    )
    const root = findMonorepoRoot(cwd)
    if (root) await checkRootPointer(cwd, root, io)
    if (claude) {
      for (const dir of root ? [cwd, root] : [cwd]) {
        await checkFileStatus(join(dir, 'CLAUDE.md'), withAgentsImport, claudeMdLabel(cwd, dir), io)
      }
    }
  }

  if (claude) {
    for (const [name, template] of SKILLS) {
      const content = render(template, guidance)
      const path = join(cwd, '.claude/skills', name, 'SKILL.md')
      const installed = await readTextIfExists(path)
      const shippedVersion = skillVersion(content) ?? 'unknown'
      if (installed === '') {
        io.stdout(`would install: .claude/skills/${name}/SKILL.md (version ${shippedVersion})`)
        continue
      }
      const installedVersion = skillVersion(installed) ?? 'unknown'
      if (installed === content) {
        io.stdout(`up-to-date: .claude/skills/${name}/SKILL.md (version ${installedVersion})`)
      } else {
        io.stdout(
          `stale: .claude/skills/${name}/SKILL.md (installed ${installedVersion}, package ${shippedVersion})`,
        )
      }
    }
    if (!claudeDirExists) {
      io.stdout('would create: .claude/ (restart Claude Code after installing skills)')
    }
  } else {
    io.stdout('skipped: .claude/skills (no .claude directory — pass --claude to create it)')
  }
}

function skillVersion(content: string): string | undefined {
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^version:\s*['"]?([^'"\s]+)['"]?\s*$/)
    if (match) return match[1]
  }
  return undefined
}

export interface AgentOptions {
  /** Install Claude Code skills; defaults to detecting a .claude/ directory. */
  claude?: boolean
  /** Manage the AGENTS.md block; defaults to true. */
  agentsMd?: boolean
}

/** Install or refresh the agent integration. Shared by `agents` and `init`. */
export async function installAgentIntegration(
  cwd: string,
  options: AgentOptions,
  io: Io,
): Promise<void> {
  const claudeDir = join(cwd, '.claude')
  const claudeDirExists = existsSync(claudeDir)
  const claude = options.claude ?? claudeDirExists
  const agentsMd = options.agentsMd ?? true

  const guidance = await projectGuidance(cwd, io)

  if (agentsMd) {
    const path = join(cwd, 'AGENTS.md')
    const existing = await readTextIfExists(path)
    const updated = upsertBlock(existing, render(agentsMdTemplate, guidance).trimEnd())
    if (updated !== existing) await writeFileAtomic(path, updated)
    io.stdout(`${writeStatus(existing, updated)}: AGENTS.md (contentbit block)`)
    const root = findMonorepoRoot(cwd)
    if (root) await writeRootPointer(cwd, root, io)
    if (claude) for (const dir of root ? [cwd, root] : [cwd]) await importAgentsMd(cwd, dir, io)
  }

  if (claude) {
    for (const [name, template] of SKILLS) {
      await writeFileAtomic(
        join(cwd, '.claude/skills', name, 'SKILL.md'),
        render(template, guidance),
      )
      io.stdout(`installed: .claude/skills/${name}/SKILL.md`)
    }
    if (!claudeDirExists) {
      io.stdout('restart your Claude Code session so skills are picked up.')
    }
  } else {
    io.stdout('skipped: .claude/skills (no .claude directory — pass --claude to create it)')
  }
}

export interface AgentsCommandInput {
  claude?: boolean
  check?: boolean
  noAgentsMd?: boolean
  cwd?: string
}

export async function agentsCommand(input: AgentsCommandInput, io: Io): Promise<number> {
  const cwd = resolve(input.cwd ?? process.cwd())
  const options = {
    claude: input.claude || undefined, // false means "detect", not "skip"
    agentsMd: !input.noAgentsMd,
  }
  if (input.check) await checkAgentIntegration(cwd, options, io)
  else await installAgentIntegration(cwd, options, io)
  io.stdout(`Guide: ${AGENTS_GUIDE_URL}`)
  return 0
}
