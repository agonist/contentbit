import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseDocument, stripFrontmatter, VERSION } from '@contentbit/core'
import { expect, test } from 'vitest'

import { run } from '../run'
import { fakeIo } from '../run.test'
import { tempDir } from '../../../../test/temp-dir.js'

const CLI = fileURLToPath(new URL('../../dist/bin.js', import.meta.url))

async function project(pkg: object): Promise<string> {
  const dir = await tempDir('cb-init-')
  await writeFile(join(dir, 'package.json'), JSON.stringify(pkg, null, 2), 'utf8')
  return dir
}

/** Make @contentbit/* and zod resolvable from the temp project, as a real install would. */
async function linkModules(dir: string): Promise<void> {
  const root = fileURLToPath(new URL('../../../..', import.meta.url))
  await mkdir(join(dir, 'node_modules/@contentbit'), { recursive: true })
  for (const name of ['core', 'blocks']) {
    await symlink(join(root, 'packages', name), join(dir, 'node_modules/@contentbit', name))
  }
  await symlink(join(root, 'packages/core/node_modules/zod'), join(dir, 'node_modules/zod'))
}

test('init scaffolds a react project non-interactively', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)

  await expect(readFile(join(dir, 'blocks/registry.ts'), 'utf8')).resolves.toContain(
    "name: 'quote'",
  )
  await expect(readFile(join(dir, 'content/example.md'), 'utf8')).resolves.toContain(':::quote')
  await expect(readFile(join(dir, 'content/example.md'), 'utf8')).resolves.toContain(
    'slug: hello-content-blocks',
  )
  await expect(readFile(join(dir, 'content/related.md'), 'utf8')).resolves.toContain(
    'related-contentbit-workflows',
  )
  const component = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(component).toContain('ContentBlocks')
  expect(component).toContain('compileDocument')
  expect(component).toContain('assertValidDocument(compileDocument(source, registry))')
  expect(component).toContain('blockComponents')
  const blockComponents = await readFile(join(dir, 'blocks/components.tsx'), 'utf8')
  expect(blockComponents).toContain('defineBlockComponent(quote')
  expect(blockComponents).not.toContain(' as ')
  await expect(readFile(join(dir, 'contentbit.config.ts'), 'utf8')).resolves.toContain(
    "content: 'content/**/*.{md,mdx}'",
  )
  await expect(readFile(join(dir, 'contentbit-guide.md'), 'utf8')).resolves.toContain(':::callout')

  const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
  expect(pkg.scripts['content:check']).toBe('contentbit check')
  expect(pkg.scripts['content:context']).toBe('contentbit context')
  expect(pkg.scripts['content:doctor']).toBeUndefined()
  expect(pkg.scripts.studio).toBe('contentbit studio')
  expect(io.out.join('\n')).toContain('Next steps')
})

test('react init wires react-markdown by default and installs it', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  const component = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(component).toContain('ReactMarkdown')
  expect(component).not.toContain('TODO')
  expect(io.out.join('\n')).toContain('react-markdown')
  expect(io.out.join('\n')).toContain(`@contentbit/studio@${VERSION} (dev)`)
})

test('init --seo scaffolds a starter SEO config', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  expect(
    await run(['init', '--blocks', '-y', '--seo', '--no-install', '--cwd', dir], fakeIo()),
  ).toBe(0)
  const config = await readFile(join(dir, 'contentbit.seo.config.ts'), 'utf8')

  expect(config).toContain("import type { SeoConfigInput } from 'contentbit'")
  expect(config).toContain('} satisfies SeoConfigInput')
  expect(config).toContain('article')
  expect(config).toContain('alternative')
  expect(config).toContain('requiredSections')
  await expect(readFile(join(dir, 'content/example.md'), 'utf8')).resolves.toContain(
    'type: article',
  )
  await expect(readFile(join(dir, 'contentbit.config.ts'), 'utf8')).resolves.toContain(
    "seo: './contentbit.seo.config.ts'",
  )
})

test('--md none scaffolds the unwired component', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  expect(
    await run(['init', '--blocks', '-y', '--md', 'none', '--no-install', '--cwd', dir], fakeIo()),
  ).toBe(0)
  const component = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(component).toContain('TODO')
})

test('init without a framework defaults to the markdown target', async () => {
  const dir = await project({ name: 'x' })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  await expect(readFile(join(dir, 'scripts/render-example.mjs'), 'utf8')).rejects.toThrow()
  expect(io.out.join('\n')).toContain('contentbit render content/example.md')
  expect(io.out.join('\n')).not.toContain('@contentbit/html')
})

test('init rejects an unknown markdown library', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  const io = fakeIo()
  expect(
    await run(['init', '--blocks', '--md', 'remarkable', '--no-install', '--cwd', dir], io),
  ).toBe(2)
  expect(io.err.join('\n')).toContain(
    'Allowed choices are react-markdown, @astrojs/markdown-satteri, @astrojs/markdown-remark, none',
  )
  const astro = await project({ name: 'x', dependencies: { astro: '^7.0.0' } })
  const astroIo = fakeIo()
  expect(
    await run(
      ['init', '--blocks', '--md', 'react-markdown', '--no-install', '--cwd', astro],
      astroIo,
    ),
  ).toBe(2)
  expect(astroIo.err.join('\n')).toContain(
    'Unknown markdown library "react-markdown". Use one of: @astrojs/markdown-satteri, none',
  )
})

test('tanstack projects get the component and an example route in src/', async () => {
  const dir = await project({
    name: 'x',
    dependencies: { react: '^19.0.0', '@tanstack/react-router': '^1.0.0' },
  })
  await mkdir(join(dir, 'src/routes'), { recursive: true })
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())).toBe(0)
  const route = await readFile(join(dir, 'src/routes/example.tsx'), 'utf8')
  expect(route).toContain("createFileRoute('/example')")
  expect(route).toContain('example.md?raw')
  await expect(readFile(join(dir, 'src/components/content-blocks.tsx'), 'utf8')).resolves.toContain(
    'ReactMarkdown',
  )
})

test('next projects get an app-router page reading the file, with the title and description check asks for', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0', next: '^16.0.0' } })
  await mkdir(join(dir, 'app'), { recursive: true })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  expect(io.out.join('\n')).toContain(
    'found Markdown: none, so init adds example content to content/',
  )
  expect(io.out.join('\n')).toContain('Check the built pages and the Markdown')
  const page = await readFile(join(dir, 'app/example/page.tsx'), 'utf8')
  expect(page).toContain('readFile')
  expect(page).toContain("  title: 'Hello, Content Blocks',")
  expect(page).toContain('  description: ')
  const component = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(component).toContain("'use client'")
})

test('without the styled pack, the React components have one for every block of the example', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0', next: '^16.0.0' } })
  await mkdir(join(dir, 'app'), { recursive: true })
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())).toBe(0)

  const example = await readFile(join(dir, 'content/example.md'), 'utf8')
  const blocks = parseDocument(stripFrontmatter(example)).document.children.flatMap((node) =>
    node.type === 'block' ? [node.name] : [],
  )
  expect(blocks).toEqual(['callout', 'steps', 'quote'])
  const components = await readFile(join(dir, 'blocks/components.tsx'), 'utf8')
  const map = /defineBlockComponents\(\[.*\], \{\n([^}]*)\}\)/.exec(components)?.[1]
  for (const name of blocks) expect(map).toContain(`  ${name}: `)
})

test.each(['app', 'src/app'])(
  'Next init resolves example imports without aliases in %s',
  async (appDir) => {
    const dir = await project({ name: 'x', dependencies: { react: '^19.0.0', next: '^16.0.0' } })
    await mkdir(join(dir, appDir), { recursive: true })
    expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())).toBe(0)

    const pagePath = join(dir, appDir, 'example/page.tsx')
    const page = await readFile(pagePath, 'utf8')
    const componentImport = page.match(/import \{ Content \} from '([^']+)'/)?.[1]
    expect(componentImport).toMatch(/^\.\.?\//)
    const componentPath = resolve(dirname(pagePath), `${componentImport}.tsx`)
    const component = await readFile(componentPath, 'utf8')
    const registryImport = component.match(/import customBlocks from '([^']+)'/)?.[1]
    expect(existsSync(resolve(dirname(componentPath), `${registryImport}.ts`))).toBe(true)
  },
)

test('--no-page skips the route scaffold', async () => {
  const dir = await project({
    name: 'x',
    dependencies: { react: '^19.0.0', '@tanstack/react-router': '^1.0.0' },
  })
  await mkdir(join(dir, 'src/routes'), { recursive: true })
  expect(
    await run(['init', '--blocks', '-y', '--no-page', '--no-install', '--cwd', dir], fakeIo()),
  ).toBe(0)
  await expect(readFile(join(dir, 'src/routes/example.tsx'), 'utf8')).rejects.toThrow()
})

test('shadcn projects get the registry namespace and a styled wrapper', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  await writeFile(
    join(dir, 'components.json'),
    JSON.stringify({ style: 'new-york', aliases: { components: '@/components' } }),
    'utf8',
  )
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  const componentsJson = JSON.parse(await readFile(join(dir, 'components.json'), 'utf8'))
  expect(componentsJson.registries['@contentbit']).toContain('contentbit.dev')
  const wrapper = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(wrapper).toContain('ContentRenderer')
})

test('the styled pack hint runs shadcn with the package manager of the project', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  await writeFile(join(dir, 'package-lock.json'), '{}', 'utf8')
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  expect(io.out.join('\n')).toContain(
    'Styled components: npx shadcn@latest add @contentbit/generic-pack',
  )
  expect(io.out.join('\n')).not.toContain('pnpm')
})

test('--no-styled keeps the headless wrapper in shadcn projects', async () => {
  const dir = await project({ name: 'x', dependencies: { react: '^19.0.0' } })
  await writeFile(join(dir, 'components.json'), '{}', 'utf8')
  expect(
    await run(['init', '--blocks', '-y', '--no-styled', '--no-install', '--cwd', dir], fakeIo()),
  ).toBe(0)
  const wrapper = await readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')
  expect(wrapper).toContain('ContentBlocks')
  expect(wrapper).not.toContain('ContentRenderer')
})

test('init without react does not scaffold a component renderer', async () => {
  const dir = await project({ name: 'x' })
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())).toBe(0)
  await expect(readFile(join(dir, 'components/content-blocks.tsx'), 'utf8')).rejects.toThrow()
})

test('init is idempotent and never overwrites existing files', async () => {
  const dir = await project({ name: 'x' })
  await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())
  await writeFile(join(dir, 'content/example.md'), 'edited by the user\n', 'utf8')

  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  await expect(readFile(join(dir, 'content/example.md'), 'utf8')).resolves.toBe(
    'edited by the user\n',
  )
  expect(io.out.join('\n')).toContain('kept: contentbit.config.ts')
  expect(io.out.join('\n')).toContain('skipped: blocks/registry.ts')
})

test('the scaffolded content validates against the scaffolded registry', async () => {
  const dir = await project({ name: 'x' })
  await linkModules(dir) // simulate the install so registry.mjs is importable
  await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())
  // vite-node cannot follow loadRegistry's dynamic import of a scaffolded
  // module, so this one runs end to end against the built binary.
  const bin = fileURLToPath(new URL('../../dist/bin.js', import.meta.url))
  if (!existsSync(bin)) {
    execFileSync('pnpm', ['build'], { cwd: fileURLToPath(new URL('../..', import.meta.url)) })
  }
  const out = execFileSync(
    'node',
    [bin, 'validate', join(dir, 'content/*.md'), '--registry', join(dir, 'blocks/registry.ts')],
    { encoding: 'utf8' },
  )
  // The scaffolded pages' blocks and frontmatter links validate cleanly.
  expect(out).toMatch(/Errors\s+0/)
  expect(out).toMatch(/Warnings\s+0/)
  // With modules resolvable, the generated guide covers the custom block too.
  await expect(readFile(join(dir, 'contentbit-guide.md'), 'utf8')).resolves.toContain(':::quote')
  expect(existsSync(join(dir, 'blocks/package.json'))).toBe(false)
})

test('init installs the agent integration by default', async () => {
  const dir = await project({ name: 'x' })
  await mkdir(join(dir, '.claude'))
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  const agentsMd = await readFile(join(dir, 'AGENTS.md'), 'utf8')
  expect(agentsMd).toContain('<!-- contentbit:start -->')
  await expect(
    readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8'),
  ).resolves.toContain('contentbit-author')
})

test('--no-agents skips the agent integration', async () => {
  const dir = await project({ name: 'x' })
  await mkdir(join(dir, '.claude'))
  expect(
    await run(['init', '--blocks', '-y', '--no-agents', '--no-install', '--cwd', dir], fakeIo()),
  ).toBe(0)
  await expect(readFile(join(dir, 'AGENTS.md'), 'utf8')).rejects.toThrow()
  await expect(
    readFile(join(dir, '.claude/skills/contentbit-author/SKILL.md'), 'utf8'),
  ).rejects.toThrow()
})

test('init rejects an unknown target', async () => {
  const dir = await project({ name: 'x' })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-t', 'vue', '--no-install', '--cwd', dir], io)).toBe(2)
  expect(io.err.join('\n')).toContain('Allowed choices are react, markdown, astro')
})

test('init fails cleanly without a package.json', async () => {
  const dir = await tempDir('cb-init-empty-')
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(1)
  expect(io.err.join('\n')).toContain('No package.json')
})

test('init scaffolds an astro project non-interactively', async () => {
  // astro outranks react when both are present
  const dir = await project({
    name: 'x',
    dependencies: { astro: '^6.0.0', react: '^19.0.0' },
  })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)

  await expect(readFile(join(dir, 'src/content.config.ts'), 'utf8')).rejects.toThrow()
  const page = await readFile(join(dir, 'src/pages/example.astro'), 'utf8')
  expect(page).toContain("from '@contentbit/astro/components'")
  expect(page).toContain("import source from '../../content/example.md?raw'")
  expect(page).toContain(
    "assertValidDocument(compileDocument(source, registry), 'content/example.md')",
  )
  expect(page).toContain('QuoteBlock')
  await expect(readFile(join(dir, 'blocks/QuoteBlock.astro'), 'utf8')).resolves.toContain(
    'Astro.props',
  )
  // Astro renders Markdown with remark before Astro 7.
  await expect(readFile(join(dir, 'blocks/markdown.ts'), 'utf8')).resolves.toContain(
    "import { createMarkdownProcessor } from '@astrojs/markdown-remark'",
  )
  await expect(readFile(join(dir, 'content/example.md'), 'utf8')).resolves.toContain(':::quote')
  await expect(readFile(join(dir, 'content/related.md'), 'utf8')).resolves.toContain(
    'related-contentbit-workflows',
  )
  expect(io.out.join('\n')).toContain('@contentbit/astro')
  expect(io.out.join('\n')).toContain('Next steps')
})

test('the Astro example page has a component for every block of the example, and renders prose with Astro', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^7.0.0' } })
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], fakeIo())).toBe(0)

  const example = await readFile(join(dir, 'content/example.md'), 'utf8')
  const blocks = parseDocument(stripFrontmatter(example)).document.children.flatMap((node) =>
    node.type === 'block' ? [node.name] : [],
  )
  expect(blocks).toEqual(['callout', 'steps', 'quote'])
  const page = await readFile(join(dir, 'src/pages/example.astro'), 'utf8')
  const components = /components=\{\{ (.*) \}\}/.exec(page)?.[1]
  for (const name of blocks) expect(components).toContain(`${name}: `)
  expect(page).toContain("import { renderMarkdown } from '../../blocks/markdown'")
  expect(page).toContain('renderMarkdown={renderMarkdown}')
  await expect(readFile(join(dir, 'blocks/markdown.ts'), 'utf8')).resolves.toContain(
    "import { createSatteriMarkdownProcessor } from '@astrojs/markdown-satteri'",
  )
})

test('astro init leaves an existing content config alone and scaffolds an independent page', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^6.0.0' } })
  await mkdir(join(dir, 'src'), { recursive: true })
  await writeFile(join(dir, 'src/content.config.ts'), 'export const collections = {}\n', 'utf8')
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)

  await expect(readFile(join(dir, 'src/content.config.ts'), 'utf8')).resolves.toBe(
    'export const collections = {}\n',
  )
  await expect(readFile(join(dir, 'src/pages/example.astro'), 'utf8')).resolves.toContain(
    'example.md?raw',
  )
  expect(io.out.join('\n')).not.toContain('astro-speedrun-seo')
})

test('astro init leaves alternate content config filenames untouched', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^6.0.0' } })
  await mkdir(join(dir, 'src'), { recursive: true })
  await writeFile(join(dir, 'src/content.config.mts'), 'export const collections = {}\n', 'utf8')
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)

  // No second config that Astro would silently ignore.
  await expect(readFile(join(dir, 'src/content.config.ts'), 'utf8')).rejects.toThrow()
  await expect(readFile(join(dir, 'src/content.config.mts'), 'utf8')).resolves.toBe(
    'export const collections = {}\n',
  )
  expect(io.out.join('\n')).not.toContain('astro-speedrun-seo')
})

test('--target astro works in a project without astro installed', async () => {
  const dir = await project({ name: 'x' })
  const io = fakeIo()
  expect(
    await run(['init', '--blocks', '-y', '--no-install', '--target', 'astro', '--cwd', dir], io),
  ).toBe(0)
  await expect(readFile(join(dir, 'src/pages/example.astro'), 'utf8')).resolves.toContain(
    'example.md?raw',
  )
})

test('astro init in a shadcn project installs the astro pack and uses ContentRenderer', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^6.0.0' } })
  await writeFile(join(dir, 'components.json'), '{}', 'utf8')
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)

  expect(io.out.join('\n')).toContain('skipped: shadcn add @contentbit/astro-pack')
  const componentsJson = JSON.parse(await readFile(join(dir, 'components.json'), 'utf8'))
  expect(componentsJson.registries['@contentbit']).toBe('https://contentbit.dev/r/{name}.json')
  const page = await readFile(join(dir, 'src/pages/example.astro'), 'utf8')
  expect(page).toContain('ContentRenderer')
  expect(page).toContain('../components/content-blocks/content-renderer.astro')
  // The pack install was skipped, so the next steps must say how to get it.
  expect(io.out.join('\n')).toContain('shadcn@latest add @contentbit/astro-pack')
})

test('astro init without components.json stays headless', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^6.0.0' } })
  const io = fakeIo()
  expect(await run(['init', '--blocks', '-y', '--no-install', '--cwd', dir], io)).toBe(0)
  const page = await readFile(join(dir, 'src/pages/example.astro'), 'utf8')
  expect(page).toContain("import { ContentBlocks } from '@contentbit/astro/components'")
  expect(page).not.toContain('ContentRenderer')
})

test('astro init with --no-styled stays headless even with components.json', async () => {
  const dir = await project({ name: 'x', dependencies: { astro: '^6.0.0' } })
  await writeFile(join(dir, 'components.json'), '{}', 'utf8')
  const io = fakeIo()
  expect(
    await run(['init', '--blocks', '-y', '--no-install', '--no-styled', '--cwd', dir], io),
  ).toBe(0)
  const page = await readFile(join(dir, 'src/pages/example.astro'), 'utf8')
  expect(page).not.toContain('ContentRenderer')
})

/** Every file under dir, by its path from dir, with its content. */
async function files(dir: string): Promise<Map<string, string>> {
  const names = await readdir(dir, { recursive: true, withFileTypes: true })
  const entries = names
    .filter((entry) => entry.isFile())
    .map(async (entry) => {
      const path = join(entry.parentPath, entry.name)
      return [path.slice(dir.length + 1), await readFile(path, 'utf8')] as const
    })
  return new Map(await Promise.all(entries))
}

/**
 * Runs the built init in apps/web of a copy of the project, in its own process. With a line, the
 * process dies on the tick after printing it, as it does when its stdout is a pipe that closed,
 * such as `init | head -4`. Returns the files the copy holds then, and how many lines init printed.
 */
async function initDyingAfter(
  source: string,
  line?: number,
): Promise<{ files: Map<string, string>; lines: number }> {
  const dir = await tempDir('cb-init-dies-')
  await cp(source, dir, { recursive: true })
  const runJs = pathToFileURL(fileURLToPath(new URL('../../dist/run.js', import.meta.url))).href
  const script = `import { run } from ${JSON.stringify(runJs)}
let lines = 0
await run(['init', '--no-install', '--claude', '--ci', 'github'], {
  stdout() { if (++lines === ${line}) process.nextTick(() => { throw new Error('EPIPE') }) },
  stderr() {},
  writeFile: async () => {},
})
process.stdout.write(String(lines))`
  const { stdout } = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: join(dir, 'apps/web'),
    encoding: 'utf8',
  })
  return { files: await files(dir), lines: Number(stdout) }
}

test('init leaves every file it writes whole when it dies after any line it prints', async () => {
  if (!existsSync(fileURLToPath(new URL('../../dist/run.js', import.meta.url)))) {
    execFileSync('pnpm', ['build'], { cwd: fileURLToPath(new URL('../..', import.meta.url)) })
  }
  const monorepo = await tempDir('cb-init-monorepo-')
  const write = async (path: string, content: string) => {
    await mkdir(dirname(join(monorepo, path)), { recursive: true })
    await writeFile(join(monorepo, path), content, 'utf8')
  }
  await mkdir(join(monorepo, '.git'))
  await write('package.json', '{ "private": true, "workspaces": ["apps/*"] }\n')
  await write('CLAUDE.md', '# Monorepo\n')
  await write('apps/web/package.json', '{ "name": "web", "scripts": { "build": "astro build" } }\n')
  await write('apps/web/astro.config.mjs', 'export default {}\n')
  await write('apps/web/src/content/blog/first.md', '---\ntitle: First\n---\n\n# First\n')
  await write(
    'apps/web/dist/index.html',
    '<main><h1>Home</h1><a href="/blog/first/">First</a></main>',
  )
  await write('apps/web/dist/blog/first/index.html', '<main><h1>First</h1></main>')
  const before = await files(monorepo)
  const { files: after, lines } = await initDyingAfter(monorepo)
  expect(after.get('apps/web/package.json')).toContain('content:check')
  expect(lines).toBeGreaterThan(10)

  for (let line = 1; line <= lines; line++) {
    const left = (await initDyingAfter(monorepo, line)).files
    const broken = [...left]
      .filter(([path, content]) => content !== before.get(path) && content !== after.get(path))
      .map(([path, content]) => `after line ${line}: ${path} holds ${JSON.stringify(content)}`)
    expect(broken).toEqual([])
  }
}, 120_000)

test('init writes configs that load in a package that declares CommonJS', async () => {
  const dir = await project({ name: 'x', type: 'commonjs' })
  await mkdir(join(dir, 'content'))
  await writeFile(join(dir, 'content/a.md'), '---\ntitle: A\n---\n\n# A\n', 'utf8')
  expect(await run(['init', '-y', '--seo', '--no-install', '--cwd', dir], fakeIo())).toBe(0)

  expect(existsSync(join(dir, 'contentbit.config.mts'))).toBe(true)
  expect(existsSync(join(dir, 'contentbit.seo.config.mts'))).toBe(true)
  await expect(readFile(join(dir, 'contentbit.config.mts'), 'utf8')).resolves.toContain(
    "seo: './contentbit.seo.config.mts'",
  )
  const result = spawnSync(process.execPath, [CLI, 'check'], { cwd: dir, encoding: 'utf8' })
  expect(result.stderr).not.toContain('Unexpected token')
  expect(result.stdout).toContain('Markdown  1 file')
})

test('a config written with export in a CommonJS package says to rename it', async () => {
  const dir = await project({ name: 'x', type: 'commonjs' })
  await writeFile(join(dir, 'contentbit.config.ts'), "export default { content: '*.md' }\n", 'utf8')
  const result = spawnSync(process.execPath, [CLI, 'check'], { cwd: dir, encoding: 'utf8' })
  expect(result.status).toBe(2)
  expect(result.stderr).toContain('Rename it to contentbit.config.mts')
})

test.each(['markdown', 'react', 'astro'] as const)(
  'init --blocks --target %s writes a registry that check and validate load in a package that declares CommonJS',
  async (target) => {
    const dir = await project({ name: 'x', type: 'commonjs' })
    await linkModules(dir)
    const args = ['init', '--blocks', '--target', target, '-y', '--no-install', '--no-agents']
    expect(await run([...args, '--cwd', dir], fakeIo())).toBe(0)

    for (const command of ['validate', 'check']) {
      const result = spawnSync(process.execPath, [CLI, command], { cwd: dir, encoding: 'utf8' })
      expect(result.stderr).not.toContain('"type": "commonjs"')
      expect(result.status).toBe(0)
      expect(result.stdout).toMatch(/Errors\s+0/)
    }
    await expect(readFile(join(dir, 'contentbit-guide.md'), 'utf8')).resolves.toContain(':::quote')
  },
)
