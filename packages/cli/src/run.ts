import { VERSION } from '@contentbit/core'
import { Command, CommanderError, Option, type OptionValues } from 'commander'

import { color, section } from './cli-format.js'

export type { ContentbitConfigInput, SeoConfigInput } from '@contentbit/core'

export interface Io {
  stdout(line: string): void
  stderr(line: string): void
  writeFile(path: string, content: string): Promise<void>
}

/**
 * A command-input failure with a chosen exit code and a ready-to-print message
 * (e.g. no positionals, no files matched). `run()` prints the plain message and
 * returns `exitCode`; any other throw is treated as an unexpected crash.
 */
export class CliError extends Error {
  constructor(
    readonly exitCode: number,
    message: string,
  ) {
    super(message)
    this.name = 'CliError'
  }
}

export const USAGE = `contentbit

Usage:
  contentbit <command> [options]

Commands:
  init          set up check, context, agent guidance and CI in a project
  adopt         inspect an existing Markdown library without changing it
  check         check site health on built pages and Markdown
  context       print what a built page or the site serves, says and links
  validate      check Markdown blocks and internal links
  studio        browse built pages and Markdown locally
  render        render one file to plain Markdown
  instructions  print LLM authoring instructions
  docs          print human authoring docs
  agents        install coding-agent guidance

Setup:
  init [-y] [--ci github] [--seo] [--claude] [--no-install] [--no-agents] [--blocks [-t react|markdown|astro] [--md ...] [--no-page] [--no-styled]]
  adopt [globs...] [--build <folder>] [--dry-run] [--registry <module.ts>] [--no-generic-blocks] [--json]
  agents [--claude] [--check|--dry-run] [--no-agents-md]

Common:
  check [folder] [--origin <url>] [--watch] [--strict] [--strict-seo] [--json] [--min-section-words <n>] [--registry <module.ts>] [--no-generic-blocks] [--seo-config <module.ts>] [--no-seo] [--link-resolve <mode>]
  context [target] [--build <folder>] [--origin <url>] [--json]
  validate [globs...] [--registry <module.ts>] [--no-generic-blocks] [--strict-warnings] [--link-resolve <mode>]
  studio [globs...] [--build <folder>] [--origin <url>] [--registry <module.ts>] [--port <n>] [--host <host>] [--no-open] [--no-generic-blocks] [--seo-config <module.ts>] [--no-seo] [--link-resolve <mode>]
  render <file> [--target markdown] [--registry <module.ts>] [--no-generic-blocks] [--out <file>]
  instructions [--audience llm|human] [--no-examples] [--registry <module.ts>] [--no-generic-blocks] [--out <file>]
  docs [--registry <module.ts>] [--no-generic-blocks] [--out <file>]`

const REMOVED_COMMANDS = new Map([
  [
    'doctor',
    'contentbit doctor is now contentbit check, and contentbit check --json replaces contentbit doctor --json.',
  ],
  [
    'links',
    "contentbit links was removed in 2.0. contentbit context lists every page's links in and out.",
  ],
  [
    'stats',
    "contentbit stats was removed in 2.0. contentbit context gives each page's outline and words.",
  ],
  ['snapshot', 'contentbit snapshot was removed in 2.0. Use contentbit context --json.'],
  [
    'brief',
    'contentbit brief was removed in 2.0. contentbit context <page> carries the brief as its contract.',
  ],
])

export async function run(argv: string[], io: Io): Promise<number> {
  const name = argv[0]
  if (!name) {
    io.stderr(USAGE)
    return 2
  }
  const removed = REMOVED_COMMANDS.get(name)
  if (removed) {
    io.stderr(removed)
    return 2
  }
  let exitCode = 0
  const program = createProgram(io, (code) => {
    exitCode = code
  })
  try {
    await program.parseAsync(argv, { from: 'user' })
    return exitCode
  } catch (err) {
    if (err instanceof CliError) {
      io.stderr(err.message)
      return err.exitCode
    }
    if (err instanceof CommanderError) {
      if (
        err.code === 'commander.helpDisplayed' ||
        err.code === 'commander.help' ||
        err.code === 'commander.version'
      ) {
        return 0
      }
      io.stderr(
        [
          section(`contentbit ${commandNameForError(argv)}`),
          `  ${color('error', 'error')} ${stripCommanderError(err.message)}`,
        ].join('\n'),
      )
      return err.code === 'commander.unknownCommand' || err.code === 'commander.invalidArgument'
        ? 2
        : 1
    }
    io.stderr(
      [
        section(`contentbit ${commandNameForError(argv)}`),
        `  ${color('error', 'error')} ${err instanceof Error ? err.message : String(err)}`,
      ].join('\n'),
    )
    return 1
  }
}

type SetExitCode = (code: number) => void

function createProgram(io: Io, setExitCode: SetExitCode): Command {
  const program = new Command()
    .name('contentbit')
    .description('Structured Markdown components for LLM-written content.')
    .version(VERSION)
    .exitOverride((err) => {
      throw err
    })
    .configureOutput({
      writeOut: (str) => io.stdout(str.trimEnd()),
      writeErr: () => {},
      outputError: () => {},
    })

  program
    .command('init')
    .description('set up check, context, agent guidance and CI in a project')
    .option('--blocks', 'Also set up typed Markdown blocks: a registry, renderers and Studio')
    .addOption(
      new Option('-t, --target <target>', 'With --blocks, the render adapter to scaffold').choices([
        'react',
        'markdown',
        'astro',
      ]),
    )
    .addOption(
      new Option('--md <library>', 'With --blocks, the Markdown prose adapter to wire').choices([
        'react-markdown',
        'none',
      ]),
    )
    .option('-y, --yes', 'Accept detected defaults without prompting')
    .option('--cwd <path>', 'Project directory to initialize')
    .option('--no-install', 'Scaffold files without installing packages')
    .option('--no-page', 'With --blocks, skip the example route or page')
    .option('--no-styled', 'With --blocks, skip installing the editable styled block pack')
    .option('--no-agents', 'Skip AGENTS.md and Claude Code guidance')
    .option('--claude', 'Create .claude/ if needed and install Claude Code skills')
    .option('--seo', 'Scaffold SEO contracts and connect them in project config')
    .addOption(
      new Option(
        '--ci <provider>',
        'Write a CI workflow that builds the site and runs check',
      ).choices(['github']),
    )
    .action(async (rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { initCommand } = await import('./commands/init.js')
      setExitCode(
        await initCommand(
          {
            blocks: Boolean(options.blocks),
            target: options.target,
            md: options.md,
            yes: Boolean(options.yes),
            cwd: options.cwd,
            noInstall: options.install === false,
            noPage: options.page === false,
            noStyled: options.styled === false,
            noAgents: options.agents === false,
            claude: Boolean(options.claude),
            seo: Boolean(options.seo),
            ci: options.ci,
          },
          io,
        ),
      )
    })

  program
    .command('adopt')
    .description('inspect an existing Markdown library without changing it')
    .argument('[globs...]', 'Content files or quoted globs; defaults to content/**/*.{md,mdx}')
    .option('--build <folder>', 'Build folder; defaults to site.build or a detected build folder')
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--dry-run', 'Explicitly confirm the read-only adoption report')
    .option('--json', 'Print stable machine-readable JSON')
    .action(async (globs: string[], rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { adoptCommand } = await import('./commands/adopt.js')
      setExitCode(
        await adoptCommand(
          {
            globs,
            build: options.build,
            registry: options.registry,
            noGenericBlocks: options.genericBlocks === false,
            dryRun: Boolean(options.dryRun),
            json: Boolean(options.json),
          },
          io,
        ),
      )
    })

  const check = program
    .command('check')
    .description('check site health on built pages and Markdown')
    .argument('[folder]', 'Build folder; defaults to site.build or a detected build folder')
    .option('--origin <url>', "Site origin; defaults to site.origin or the pages' canonicals")
    .option('--strict', 'Exit 1 when warnings are present')
    .option('--strict-seo', 'Exit 1 when SEO warnings are present')
    .option('--watch', 'Re-run when a content or build file changes')
    .option('--json', 'Print stable machine-readable JSON')
    .option('--min-section-words <n>', 'Set the thin-section suggestion threshold')
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--seo-config <module>', 'Load SEO contracts from this module')
    .option('--no-seo', 'Disable SEO config discovery and findings')
  addLinkOptions(check)
  check.action(async (target: string | undefined, rawOptions: Command | OptionValues) => {
    const options = optionsFrom(rawOptions)
    const { checkCommand } = await import('./commands/check.js')
    setExitCode(
      await checkCommand(
        {
          target,
          origin: options.origin,
          strict: Boolean(options.strict),
          strictSeo: Boolean(options.strictSeo),
          watch: Boolean(options.watch),
          json: Boolean(options.json),
          minSectionWords: options.minSectionWords,
          registry: options.registry,
          noGenericBlocks: options.genericBlocks === false,
          seoConfig: options.seoConfig,
          noSeo: options.seo === false ? true : undefined,
          ...linkOptionsFrom(options),
        },
        io,
      ),
    )
  })

  program
    .command('context')
    .description('print what a built page or the site serves, says and links')
    .argument(
      '[target]',
      'Page path or URL, Markdown file, or page key or slug; the site without one',
    )
    .option('--build <folder>', 'Build folder; defaults to site.build or a detected build folder')
    .option('--origin <url>', "Site origin; defaults to site.origin or the pages' canonicals")
    .option('--json', 'Print stable machine-readable JSON')
    .action(async (target: string | undefined, rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { contextCommand } = await import('./commands/context.js')
      setExitCode(
        await contextCommand(
          { target, build: options.build, origin: options.origin, json: Boolean(options.json) },
          io,
        ),
      )
    })

  const validate = program
    .command('validate')
    .description('check Markdown blocks and internal links')
    .argument('[globs...]', 'Content files or quoted globs; defaults to project config')
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--strict-warnings', 'Exit 1 when validation warnings are present')
  addLinkOptions(validate)
  validate.action(async (globs: string[], rawOptions: Command | OptionValues) => {
    const options = optionsFrom(rawOptions)
    const { validateCommand } = await import('./commands/validate.js')
    setExitCode(
      await validateCommand(
        {
          globs,
          registry: options.registry,
          noGenericBlocks: options.genericBlocks === false,
          strictWarnings: Boolean(options.strictWarnings),
          ...linkOptionsFrom(options),
        },
        io,
      ),
    )
  })

  const studio = program
    .command('studio')
    .description('browse built pages and Markdown locally')
    .argument('[globs...]', 'Content files or quoted globs; defaults to project config')
    .option('--build <folder>', 'Build folder; defaults to site.build or a detected build folder')
    .option('--origin <url>', "Site origin; defaults to site.origin or the pages' canonicals")
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--port <n>', 'First local port to try; defaults to 4377')
    .option('--host <host>', 'Host interface to bind; defaults to 127.0.0.1')
    .option('--no-open', 'Do not open Studio in the default browser')
    .option('--no-generic-blocks', 'Do not include generic blocks or previews')
    .option('--min-section-words <n>', 'Set the thin-section suggestion threshold')
    .option('--seo-config <module>', 'Load SEO contracts from this module')
    .option('--no-seo', 'Disable SEO config discovery and findings')
  addLinkOptions(studio)
  studio.action(async (globs: string[], rawOptions: Command | OptionValues) => {
    const options = optionsFrom(rawOptions)
    const { studioCommand } = await import('./commands/studio.js')
    setExitCode(
      await studioCommand(
        {
          globs,
          build: options.build,
          origin: options.origin,
          registry: options.registry,
          port: options.port,
          host: options.host,
          noOpen: options.open === false,
          noGenericBlocks: options.genericBlocks === false,
          minSectionWords: options.minSectionWords,
          seoConfig: options.seoConfig,
          noSeo: options.seo === false ? true : undefined,
          ...linkOptionsFrom(options),
        },
        io,
      ),
    )
  })

  program
    .command('render')
    .description('render one file to plain Markdown')
    .argument('[file]', 'One source Markdown file')
    .addOption(
      new Option('--target <target>', 'Output adapter').choices(['markdown']).default('markdown'),
    )
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--out <file>', 'Write output to a file instead of stdout')
    .action(async (file: string | undefined, rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { renderCommand } = await import('./commands/render.js')
      setExitCode(
        await renderCommand(
          {
            file,
            target: options.target,
            registry: options.registry,
            noGenericBlocks: options.genericBlocks === false,
            out: options.out,
          },
          io,
        ),
      )
    })

  program
    .command('instructions')
    .description('print LLM authoring instructions')
    .addOption(
      new Option('--audience <audience>', 'Guide style').choices(['llm', 'human']).default('llm'),
    )
    .option('--no-examples', 'Omit block syntax examples')
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--out <file>', 'Write the guide to a file instead of stdout')
    .action(async (rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { instructionsCommand } = await import('./commands/instructions.js')
      setExitCode(
        await instructionsCommand(
          {
            audience: options.audience,
            noExamples: options.examples === false,
            registry: options.registry,
            noGenericBlocks: options.genericBlocks === false,
            out: options.out,
          },
          io,
        ),
      )
    })

  program
    .command('docs')
    .description('print human authoring docs')
    .option('--registry <module>', 'Load custom block definitions from this module')
    .option('--no-generic-blocks', 'Do not include the built-in generic block pack')
    .option('--out <file>', 'Write the guide to a file instead of stdout')
    .action(async (rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { docsCommand } = await import('./commands/docs.js')
      setExitCode(
        await docsCommand(
          {
            registry: options.registry,
            noGenericBlocks: options.genericBlocks === false,
            out: options.out,
          },
          io,
        ),
      )
    })

  program
    .command('agents')
    .description('install coding-agent guidance')
    .option('--claude', 'create .claude/ if needed and install Claude Code skills')
    .option('--check', 'show agent integration status without writing files')
    .option('--dry-run', 'alias for --check')
    .option('--no-agents-md', 'skip writing the AGENTS.md contentbit block')
    .option('--cwd <path>', 'install guidance in another directory')
    .action(async (rawOptions: Command | OptionValues) => {
      const options = optionsFrom(rawOptions)
      const { agentsCommand } = await import('./commands/agents.js')
      setExitCode(
        await agentsCommand(
          {
            claude: Boolean(options.claude),
            check: Boolean(options.check || options.dryRun),
            noAgentsMd: options.agentsMd === false,
            cwd: options.cwd,
          },
          io,
        ),
      )
    })

  return program
}

function optionsFrom(raw: Command | OptionValues): OptionValues {
  return typeof (raw as Command).opts === 'function'
    ? (raw as Command).opts()
    : (raw as OptionValues)
}

function addLinkOptions(command: Command): void {
  command
    .addOption(
      new Option('--link-resolve <mode>', 'Internal-link identity strategy').choices([
        'global-slug',
        'same-locale-slug',
        'same-locale-key',
        'prefer-same-locale-key-fallback-slug',
      ]),
    )
    .option('--locale-field <name>', 'Frontmatter field containing the locale')
    .option('--slug-field <name>', 'Frontmatter field containing the page slug')
    .option('--key-field <name>', 'Frontmatter field containing the stable page key')
    .option('--default-locale <locale>', 'Locale assumed when frontmatter omits one')
}

function linkOptionsFrom(options: OptionValues): {
  linkResolve?: string
  localeField?: string
  slugField?: string
  keyField?: string
  defaultLocale?: string
} {
  return {
    linkResolve: options.linkResolve,
    localeField: options.localeField,
    slugField: options.slugField,
    keyField: options.keyField,
    defaultLocale: options.defaultLocale,
  }
}

function commandNameForError(argv: string[]): string {
  const name = argv[0]
  return name && !name.startsWith('-') ? name : ''
}

function stripCommanderError(message: string): string {
  const stripped = message.replace(/^error:\s*/i, '')
  return stripped ? stripped[0].toUpperCase() + stripped.slice(1) : stripped
}
