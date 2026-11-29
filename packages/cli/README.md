# contentbit

CLI for [contentbit](https://contentbit.dev): initialize projects, validate
structured Markdown blocks, check built sites, give agents each page's context,
render content, and give LLMs live authoring instructions from your registry.

Fast path:

```bash
# scaffold packages, starter content, registry, renderer, scripts, and LLM-agent files
pnpm dlx contentbit@latest init

# check the built pages, validation, links, and content-quality suggestions together
pnpm run content:check

# open the local read-only Studio dashboard
pnpm run studio

# optionally scaffold SEO contracts for context + check
contentbit init --seo

# refresh AGENTS.md and Claude Code skills for LLM agents
contentbit agents
```

Astro init creates a self-contained `/example` route without editing the
project's content collections. Integrate `content/` into an existing collection
deliberately, or use
[`astro-speedrun-seo`](https://github.com/agonist/astro-speedrun-seo) as the
production-shaped reference template.

Everyday commands:

```bash
# contentbit.config.ts supplies the content glob, registry, links, and SEO config
contentbit check
contentbit context
contentbit validate
contentbit studio
contentbit instructions --audience llm

# explicit files and flags override config for one invocation
# exits 1 with file:line:col diagnostics and fix hints
contentbit validate "content/**/*.md" --registry ./blocks/registry.ts
contentbit validate "content/**/*.md" --registry ./blocks/registry.ts --no-generic-blocks

# built pages plus validation, links, thin sections, block-less long docs,
# and missing image alt text; reads the build folder and the configured content;
# add --json for agents/CI
contentbit check
contentbit check dist --strict
contentbit check --seo-config ./contentbit.seo.config.ts --strict-seo
contentbit check --no-seo

# what a built page serves, its outline, links in and out, findings, and SEO
# contract; the site's pages, keywords, and unlinked pages without a target
contentbit context ahrefs-alternatives
contentbit context /alternatives/ahrefs/ --json
contentbit context

# local read-only web app for previews, stats, diagnostics, links, and keywords
contentbit studio "content/**/*.md" --registry ./blocks/registry.ts
contentbit studio "content/**/*.md" --registry ./blocks/registry.ts --no-open
contentbit studio "content/**/*.md" --registry ./blocks/registry.ts --no-generic-blocks

# compact LLM context generated from the registry
contentbit instructions --audience llm --out guide.md

# render to plain Markdown
contentbit render article.md
```

Point `--registry ./blocks/registry.ts` at a module to add custom blocks.
Pass `--no-generic-blocks` when that registry owns the full block set, including
names that overlap the generic pack.
Add `contentbit.seo.config.ts` with `defineSeoConfig(...)` to let `check`
include SEO contract findings and `contentbit context <page>` print a page's
contract. Use `--no-seo` to keep `check` to the built pages, validation, links,
and stats.
LLM agents should read the same registry with `contentbit instructions`, write
plain Markdown with registered blocks, then run `contentbit validate` until it
exits 0.

New projects keep shared defaults in `contentbit.config.ts`; existing projects
whose package scripts contain full command arguments remain supported.
Studio is installed separately as `@contentbit/studio` so the base CLI stays
lightweight; `contentbit init` installs it automatically.

Docs: [contentbit.dev/docs](https://contentbit.dev/docs)
