<p align="center">
  <a href="https://contentbit.dev">
    <img src="./site/public/readme-flow.svg" alt="contentbit turns page contracts into agent briefs and validated programmatic SEO content" width="760" />
  </a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/contentbit"><img src="https://img.shields.io/npm/v/contentbit?label=contentbit&color=10b981" alt="contentbit npm version" /></a>
  <a href="https://www.npmjs.com/package/contentbit"><img src="https://img.shields.io/npm/dm/contentbit?label=downloads&color=0f766e" alt="contentbit monthly downloads" /></a>
  <a href="https://github.com/agonist/contentbit/actions/workflows/ci.yml"><img src="https://github.com/agonist/contentbit/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D22.18-339933" alt="Node >=22.18" /></a>
  <a href="https://pnpm.io"><img src="https://img.shields.io/badge/pnpm-11.5-F69220" alt="pnpm 11.5" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</p>

<p align="center">
  <a href="https://contentbit.dev/programmatic-seo">Programmatic SEO</a>
  ·
  <a href="https://contentbit.dev/docs">Docs</a>
  ·
  <a href="https://contentbit.dev/playground">Playground</a>
  ·
  <a href="https://contentbit.dev/blocks">Blocks</a>
</p>

# contentbit

**Open-source programmatic SEO toolkit for coding agents.**

Define reusable page families, brief writers and agents before they draft, and
validate content structure and internal links before publishing. Content stays
portable Markdown and renders in React, Astro, or plain Markdown.

- **Model page families** with required frontmatter, sections, blocks, and links.
- **Give agents each page's context**: what it serves, its links, and its contract.
- **Give agents live rules** from the same contracts and block registry the CLI checks.
- **Check the built site** and its Markdown with one command and strict CI exit codes.
- **Publish anywhere** through React, Astro, or plain Markdown adapters.

## Quick Start

```bash
npx contentbit@latest init --seo
```

`init` detects your framework and package manager, installs the right packages,
creates the project and SEO configs, wires starter content and a rendered
`/example` page when possible, adds quality scripts, generates the live LLM
guide, and installs agent instructions. In Astro projects the example is
self-contained and leaves existing content collections untouched.

Build the site, give a page's context to a writer or agent, and run the
publishing gate:

```bash
contentbit context <page>            # the built page, its links, and its contract
contentbit check --strict-seo        # built pages, content, structure, and link gate
pnpm run studio                      # preview briefs, pages, links, and findings
```

Or ask the installed coding-agent integration to run the loop:

```text
rewrite the <page> page to meet its contentbit contract
```

Only need structured Markdown and rendering? Run `contentbit init` without
`--seo`.

For a production-shaped Astro implementation, use
[`astro-speedrun-seo`](https://github.com/agonist/astro-speedrun-seo). It is the
separate reference template for multilingual programmatic SEO, while the small
starters in this repository remain compatibility fixtures for package CI.

Prefer the pieces? Install the core packages and a renderer:

```bash
pnpm add @contentbit/core @contentbit/blocks @contentbit/react
```

## Why Contentbit

Programmatic content drifts when the plan lives in a spreadsheet, the writing
rules live in a prompt, and the quality checks happen during review. Contentbit
puts those rules in the codebase so humans, agents, Studio, and CI use the same
contract.

```ts
import { defineSeoConfig } from '@contentbit/core'

export default defineSeoConfig({
  pageTypes: {
    alternative: {
      requiredSections: ['Overview', 'Comparison', 'FAQ'],
      requiredBlocks: ['comparison'],
      recommendedBlocks: ['faq'],
      minOutgoingLinks: 2,
    },
  },
  pages: {
    'semrush-alternatives': {
      type: 'alternative',
      slug: 'semrush-alternatives',
      intent: 'commercial comparison',
      keywords: { primary: 'semrush alternatives' },
      linksTo: ['seo-tools-comparison'],
    },
  },
})
```

Once the page is written and built, `contentbit check` checks it against the
plan and reports exactly what needs repair.

## Structured Markdown underneath

Markdown remains the authoring format. Typed directive blocks add structure
where ordinary prose is not enough:

```md
:::comparison{left="Basic" right="Pro"}
- Price | Free | $12/mo
- Support | Community | Priority
:::
```

Every block has a schema. Invalid content fails with diagnostics a human or
model can fix:

```text
article.md:12:1 error CB_PROPS_INVALID
:::callout props invalid: type must be one of note|tip|warning|important|tldr.
hint: Did you mean type="warning"?
```

The same registry writes the authoring rules the agent sees, so custom blocks,
validation, docs, and prompts stay together.

## Agent Loop

After `init --seo`, your agent has a short, repeatable writing loop:

1. Read `contentbit.config.ts` for the content glob, registry, links, and SEO setup.
2. Run `contentbit context <page>` for an existing page and its contract, or
   `contentbit context` for the site to pick link targets.
3. Run `contentbit instructions --audience llm` for the live block guide.
4. Write plain Markdown, using blocks only when the guide says they fit.
5. Run `contentbit check --strict-seo` and repair findings until it exits 0.

Refresh or add the integration at any time:

```bash
contentbit agents
```

The installed agent files hold no schemas. They read from the CLI at runtime, so
custom blocks are picked up automatically. See the
[LLM agents guide](https://contentbit.dev/docs/guides/agents).

## What You Get

| File or command       | Why it matters                                                     |
| --------------------- | ------------------------------------------------------------------ |
| `content/example.md`  | Starter content with built-in blocks and one custom block          |
| `blocks/registry.ts`  | Shared block schemas for validation, renderers, docs, and agents   |
| `contentbit.config.ts` | Shared content glob, registry, links, and SEO command defaults    |
| `contentbit.seo.config.ts` | Page-family contracts and plans for existing or future pages |
| `contentbit-guide.md` | Generated authoring rules for LLMs                                 |
| `AGENTS.md`           | Compact instructions for Codex, Cursor, Copilot, and other agents  |
| `.claude/skills/*`    | Claude Code author/audit skills when `.claude` is present          |
| `content:check`       | Checks the built pages and the content with `contentbit check`     |
| `content:context`     | Prints the built pages, their links, and contracts for an agent    |
| `studio`              | Read-only browser for built pages, page context, and Markdown previews |
| `/example`            | Rendered route when the detected framework supports it             |

## Render Anywhere

contentbit treats structured Markdown as the portable content format. Use your
own prose pipeline for Markdown between blocks, then choose the surface:

- `@contentbit/react` for React components with headless accessible defaults.
- `@contentbit/astro` for `.astro` components with per-block overrides.
- `renderToMarkdown()` for plain Markdown fallbacks.

The styled React and Astro packs ship through a shadcn registry:

```bash
pnpm dlx shadcn@latest add @contentbit/generic-pack
```

Registry URL: `https://contentbit.dev/r/{name}.json`.

## Content Graph

Use frontmatter to declare relationships and let contentbit keep links honest:

```yaml
---
slug: beginner-pizza-dough
linksTo:
  - cold-fermentation-pizza
aliases:
  - intro-pizza-dough
---
```

`contentbit validate` checks every `linksTo` target when files declare slugs,
and aliases keep old slugs resolving. After a build, `contentbit context` lists
every page's links in and out, as the built pages render them.
Read [Declare links in frontmatter](https://contentbit.dev/docs/guides/seo-contracts#declare-links-in-frontmatter).

## Programmatic SEO Contracts

Create `contentbit.seo.config.ts` with reusable page-type contracts and planned
pages, or let `contentbit init --seo` scaffold a starter. When that file exists,
`contentbit check` reports SEO contract findings with the other findings,
Studio shows a read-only Brief view for each page, and
`contentbit context <page>` prints its contract: the structure, links, required
blocks, and acceptance checks an agent should satisfy before publishing. The
link minimums count content links on the built pages. See the
[SEO contracts guide](https://contentbit.dev/docs/guides/seo-contracts).

Without an agent, the same loop is ordinary CLI-assisted writing: print the
page's context, write the Markdown, build, run `check`, inspect the page in
Studio, and publish.

## Packages

| Package                                                                         | Purpose                                                        |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [`@contentbit/core`](https://www.npmjs.com/package/@contentbit/core)            | Parser, AST, diagnostics, registry, validation, Markdown output |
| [`@contentbit/blocks`](https://www.npmjs.com/package/@contentbit/blocks)        | Generic blocks: callout, steps, comparison, tabs, faq, and more |
| [`@contentbit/react`](https://www.npmjs.com/package/@contentbit/react)          | React renderer                                                 |
| [`@contentbit/astro`](https://www.npmjs.com/package/@contentbit/astro)          | Astro renderer                                                 |
| [`@contentbit/studio`](https://www.npmjs.com/package/@contentbit/studio)        | Local read-only content studio                                 |
| [`contentbit`](https://www.npmjs.com/package/contentbit)                        | CLI: init, check, context, validate, studio, render             |

## Explore

- [Docs](https://contentbit.dev/docs) with live-rendered examples
- [Compatibility and stability](https://contentbit.dev/docs/reference/compatibility) for the v1 public interfaces and upgrade policy
- [All blocks](https://contentbit.dev/blocks) from the generic pack
- [Playground](https://contentbit.dev/playground) with live validation
- [Blog](https://contentbit.dev/blog) written as validated contentbit documents
- [Changelog](https://contentbit.dev/docs/changelog) for release notes
- [llms.txt](https://contentbit.dev/llms.txt) and the
  [authoring guide](https://contentbit.dev/contentbit-guide.md) for LLM context

## Development

```bash
pnpm install
pnpm -r build
pnpm -r test
pnpm lint && pnpm fmt:check
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the repo layout and guidelines.

## License

[MIT](./LICENSE)
