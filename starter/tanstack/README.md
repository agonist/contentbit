# contentbit TanStack starter

This starter is a working TanStack Start project with contentbit already wired:
Markdown content, block validation, internal links, styled React components, and
LLM-agent instructions.

## First run

```bash
pnpm install
pnpm run build
pnpm run content:check
pnpm run studio
```

`content:check` runs `contentbit check`. It reads the pages the build wrote and
reports SEO and link problems before you deploy, each pointed at a Markdown
line, the layout, or a page. Run it after every build.

Open `http://localhost:4377` to inspect Studio, then stop it and run the app:

```bash
pnpm run dev
```

Open `http://localhost:3000/blog` to see the content graph demo.

Before publishing starter changes, run the same gates as CI:

```bash
pnpm run check
```

## What to edit

- `src/lib/seo.ts` — set `SITE_ORIGIN` to your public origin. Each page's canonical URL is built from it.
- `content/*.md` — Markdown documents with contentbit blocks and link frontmatter.
- `blocks/registry.ts` - custom block schemas shared by the CLI, renderer, and LLM agents.
- `blocks/components.tsx` — React renderers for custom blocks.
- `src/components/content-blocks/*` — styled block components installed from the contentbit registry.
- `AGENTS.md` and `contentbit-guide.md` - instructions your LLM agent reads before writing.

## LLM-agent workflow

Ask your LLM agent to write or audit content:

```text
write a blog post about espresso ratios
audit my content
```

The LLM agent should fetch the live guide with `contentbit instructions`, write
plain Markdown with registered blocks, rebuild, run `pnpm run content:check`,
and fix what it reports until it shows no error or warning.

Refresh the generated agent files at any time:

```bash
pnpm exec contentbit agents
```
