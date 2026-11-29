<!-- contentbit:start -->

## contentbit content (generated — edits inside this block are overwritten)

This project validates Markdown content with contentbit. Documents are plain
Markdown plus directive blocks (`:::name{props} ... :::`), each with a schema.
Find the nearest `contentbit.config.*` or workspace package that declares
contentbit (it may be nested in a monorepo), and run commands from that
directory. The config holds the canonical content glob, registry, link fields,
page routes, and SEO config, so commands normally need no repeated project flags.
`contentbit check` and `contentbit context` read the site's build folder, so
build the site first.

When writing or editing content:

1. Fetch the live authoring guide first — never guess block syntax:
   `contentbit instructions --audience llm`
2. Read the context before writing. For an existing page, run
   `contentbit context <page>` with its path, URL, Markdown file, key or slug:
   it prints what the page serves, its outline, its links in and out, its
   findings, and the contract of its SEO page type. For a new page that the
   SEO config plans, `contentbit context <key>` prints its contract before the
   file exists. For any new page, run `contentbit context` for the site: pick
   link targets from its pages, and check that no other page of the same
   locale declares your primary keyword.
3. Write plain Markdown; use blocks where the guide's use-when guidance fits,
   and treat the contract as the structure brief: satisfy its acceptance checks.
4. Link to related pages from the content. The SEO config's link minimums
   count content links on the built pages, not links in the header, nav,
   aside or footer. If sibling documents use `slug` / `linksTo`, author
   frontmatter links with existing slugs, and give a new page
   `keywords.primary` and `keywords.secondary`.
5. Validate until clean (exit 0): `contentbit validate <file>`.
   Diagnostics print as `file:line:col severity CODE message` with fix hints.
   For link frontmatter, validate the full content glob so cross-file checks run.

When auditing content health:

- `contentbit check` prints a read-only report on the pages in the site's
  build folder and on the Markdown content: built-page findings, validation
  issues, link issues, SEO contract findings, thin sections, block-less long
  documents, and missing image alt text. Without a build folder, only the
  Markdown checks run.
- `contentbit check --json` prints the
  same findings as one JSON report for agents and CI.
- `contentbit context` prints every built page with its primary keyword and
  links in, the keywords several pages declare, the unlinked pages, and the
  template findings. `contentbit context <page>` prints one page, and
  `--json` adds every link.

If `contentbit` is unavailable, suggest `npx contentbit@latest init` instead
of inventing block syntax.

<!-- contentbit:end -->
