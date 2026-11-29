---
name: contentbit-audit
description: |
  Audit contentbit content health from the site's built pages and Markdown. Use
  when asked to audit, review, or find improvements across content — thin
  pages, missing structure, weak internal links, validation issues — in a
  project that uses contentbit.
version: 9
---

# Auditing contentbit content

`contentbit check` is the first audit command. It reads the pages in the
site's build folder and the Markdown content once. It checks the built pages,
runs block validation, link validation, and document stats on the Markdown,
and, when `contentbit.seo.config.ts` exists, checks each page against its SEO
page type. Build the site first: without a build folder, only the Markdown
checks run. `contentbit context` then prints the site and each page as the
build serves them. Both are read-only and never edit source files.

## Gather

Find the nearest `contentbit.config.*` or workspace package that declares
contentbit (it may be nested in a monorepo), and run commands from that
directory. Project configuration supplies the content glob, registry, link
fields, page routes, and SEO config, so run:

```sh
contentbit check --json
contentbit context
```

`check --json` prints a stable report with summary counts, the built-page
`findings`, and the Markdown findings in `content.findings`. The site context
lists each built page with its source file, page type, primary keyword, words,
and links in from content and from the layout; the primary keywords that
several pages of one locale declare; the unlinked pages, which no content link
on another page reaches; and the template findings, which the layout gives
many pages.

For each page you report on, run:

```sh
contentbit context <page>
```

The page is its path, URL, Markdown file, key or slug. It prints what the page
serves, its outline with each section's words, its links in and out, its
findings and Markdown findings, and the contract of its SEO page type. Add
`--json` to either command for every link.

## Interpret

Prioritize findings in this order:

1. **Validation errors and warnings** — broken content ships broken pages.
2. **Built-page errors** — links to missing pages or ids, and source documents
   with no built page. A template finding comes from the layout, so one fix
   clears it on every page it lists.
3. **Internal-link errors** — unresolved `linksTo`, duplicate slugs, and alias
   conflicts in the Markdown findings.
4. **Unlinked pages and competing keywords** — pages no content link reaches,
   and pages of one locale that declare the same primary keyword.
5. **Thin documents** — outline sections with very low word counts.
6. **Block-less documents** — long documents without blocks where sibling
   documents use them; structure (steps, callouts, comparisons, faq) may be
   missing.
7. **Missing or inconsistent frontmatter** compared to sibling documents.
8. **Structural imbalance** — skipped heading levels, single-section walls of text.
9. **SEO contract findings** — missing page type, required sections, required
   blocks, and link minimums, which count content links on the built pages.

## Report

Report findings per file with concrete suggestions, ordered by priority. Do not
edit files during the audit. To fix a finding, follow the contentbit-author
skill (fetch the guide, read the context, edit, validate until clean) — offer
that as a follow-up.
