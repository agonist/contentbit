---
name: contentbit-author
description: |
  Write or edit contentbit Markdown content (directive blocks like :::callout).
  Use when asked to create or modify content documents in a project that uses
  contentbit — blog posts, docs pages, changelogs, any Markdown covered by
  `contentbit validate`.
version: 9
---

# Writing contentbit content

contentbit documents are plain Markdown plus directive blocks
(`:::name{props} ... :::`). Every block has a schema. Never guess block names,
props, or body shapes — fetch the live guide from the project's registry first.

## Find the project conventions

Find the nearest `contentbit.config.*` or workspace package that declares
contentbit (it may be nested in a monorepo), and run commands from that
directory. The config holds the content glob, registry, link fields, page
routes, and SEO config; command-line flags only override it for one invocation.
`contentbit context` reads the site's build folder. If it finds none, build
the site first, or pass the folder with `--build <folder>`.

## The loop

1. **Fetch the authoring guide** (always — it covers this project's custom blocks):

   ```sh
   contentbit instructions --audience llm
   ```

   Read it before writing. It documents every available block: props, body
   shape, and when to use or avoid it.

2. **Read the context.** For an existing page, run:

   ```sh
   contentbit context <page>
   ```

   The page is its path, URL, Markdown file, key or slug. It prints what the
   built page serves, the facts its frontmatter declares, its outline with
   each section's words, its links in and out, and its findings. When the SEO
   config gives the page a type, its Contract section lists the acceptance
   checks: treat it as the structure brief (required sections, blocks and
   links).

   For a new page, run the site context:

   ```sh
   contentbit context
   ```

   Pick link targets from its pages. Check its primary keywords: if another
   page of the same locale already declares the primary keyword you plan to
   target, edit that page or choose another keyword. When the SEO config plans
   the new page, run `contentbit context <key>` with its key or slug: it
   prints the page's declared facts, its planned links and the contract of its
   type before the Markdown file exists.

3. **Write the document.** Plain Markdown everywhere; blocks only where the
   guide's use-when guidance fits. Keep frontmatter consistent with sibling
   documents in the same folder. Link to related pages from the body: the SEO
   config's link minimums count content links on the built pages, not links
   in the header, nav, aside or footer. If sibling documents use `slug`,
   `linksTo`, `aliases`, or `keywords`, author them with existing slugs and
   never write derived `linkedFrom` into source files. When creating a linked
   page, include `keywords.primary` and `keywords.secondary` with
   search-intent phrases that would help future agents choose it as a link
   target.

4. **Validate and fix until clean:**

   ```sh
   contentbit validate <file>
   ```

   Diagnostics print to stderr as `file:line:col severity CODE message`, often
   with a `hint:` line suggesting the fix. Exit 0 means clean; exit 1 means
   errors remain. If the document has link frontmatter, validate the full
   content glob so cross-file links are checked against the whole graph. Fix
   every diagnostic and re-run. Never finish with a failing validate. After
   the site is rebuilt, `contentbit check` reports what the built page shows,
   its contract included.

## Failure modes

- `contentbit` not found or no registry resolvable: the project is not set up.
  Say so and suggest `npx contentbit@latest init` — do not invent block syntax.
- A block you want does not exist: use plain Markdown, or ask whether to define
  a custom block in the registry. Never emit an unregistered block name.
