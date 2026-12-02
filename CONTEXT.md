# contentbit — domain glossary

The shared, ubiquitous language of contentbit. Use these terms exactly in code,
tests, commit messages, and architecture discussion. When a new load-bearing
concept earns a name, add it here.

## Content & validation

- **Block** — a typed directive (`:::name{...}` … `:::`) with a schema. Defined
  once as a `BlockDefinition` (props schema + content model + authoring meta);
  validated and rendered from that single definition.
- **Registry** (`BlockRegistry`) — the store of block definitions. The single
  dispatch point for validation and the source for authoring-guide generation.
- **Diagnostic** — a `file:line:col` finding with a severity and an optional fix
  hint. The lingua franca for everything that can go wrong in a document.
- **Processed document** (`ProcessedDocumentNode`) — a parsed document whose
  blocks have been checked and enriched where valid. Preview adapters accept it
  so they can render invalid-block fallbacks.
- **Validated document** (`ValidatedDocumentNode`) — a processed document with
  no error diagnostics. Strict render/export paths obtain one through
  `assertValidDocument()`.
- **Content project scan** (`ContentProjectScan`) — the result of running the
  full per-file pipeline (frontmatter → parse → validate → analyze) plus the
  cross-file link graph over a set of source files. Produced by
  `scanContentProject()` in `@contentbit/core`; this is the deep module the CLI
  read-commands are built on.
- **Page facts** (`ContentPageFacts`) — the canonical page-level facts derived
  from frontmatter for a document: identity (`key`, `slug`, `locale`), title,
  description, type, intent, keywords, and declared outgoing links. Page facts
  normalize project-specific field names and accepted aliases such as
  `seoKeywords` before SEO, links, or Studio read them.
- **Discovered page facts** (`DiscoveredContentPageFacts`) — page facts resolved
  from the strongest information currently available, with provenance and
  confidence attached to every value. Authored/configured facts are exact;
  document and path fallbacks let Adoption understand unconfigured libraries
  without presenting guesses as authored truth.
- **Content project discovery** (`DiscoveredContentProject`) — the portable,
  read-only view that resolves discovered page facts relative to a project root
  and conservatively groups repeated path patterns into likely families and
  locales. Adoption is its adapter.
- **Link graph view** (`LinkGraphView`) — the read model of a link index for
  adapters that need graph-shaped data: summary, nodes, edges, and edge status.
  It is derived from the link index and structured link diagnostics, not from
  formatted diagnostic messages.
- **Page routes** (`links.routes`, `links.hostRoutes`) — the configured map
  from content directories to public URL patterns, plus the routes the host
  app serves outside content. It gives each page the URL a reader reaches it
  at, so integrity checks internal URLs exactly instead of guessing from slugs.

## Built site

- **Built page** — one URL the site serves, as the HTML a reader or crawler
  receives for it. It is the unit of site health. A built page has zero or one
  source document (a Markdown content file), linked through page routes; a
  site's home and listing pages often have none, and a site without Markdown
  has only built pages. _Avoid:_ output page, HTML page, route.
- **Rendered page facts** — what a built page says about itself: title, meta
  description, canonical, hreflang alternates, robots directives, structured
  data, headings with their ids, and links. They are the counterpart of page
  facts, read from the built page instead of from frontmatter. _Avoid:_ HTML
  facts, output facts.
- **Unpublished document** — a source document that is a draft or is dated
  after today, read from the frontmatter fields `site.draftField` (default
  `draft`) and `site.dateField` (default `date`). The site does not publish it
  yet, so `check` neither expects its built page nor checks it, and the checks
  across documents leave it out.
- **Stale build** — a build folder older than some of its published source
  documents: their files changed after its root `index.html`, or its newest
  page without one. `check` says how many and to rebuild, and reports every
  built-page error at those documents or on their pages as a warning, since a
  rebuild may clear it.
- **Template finding** — a finding caused by what a site's layout or shared
  components render rather than by a source document, reported once with every
  built page it affects. It always names the element; a finding with no
  element, such as a sitemap finding, is never one. _Avoid:_ layout error,
  global finding.
- **Page content** — the part of a built page that is the page's own: its main
  landmark, narrowed to the article in main that holds every h1 of main, or
  the whole page when it has no main or an h1 outside it. Its text outside the
  layout landmarks gives the page's outline and words.
- **Link placement** — where a link on a built page sits: `content` in the
  page content outside the header, nav, aside and footer landmarks, `layout`
  anywhere else. As in HTML, a header inside an article, aside, main, nav or
  section belongs to that element and is not a landmark. A footer is layout as
  the footer of the page, of main or of the article that is the page content,
  where it holds the edit link, dates and pagination; inside a blockquote, a
  card or a comment it is content. An aside is layout when at least half of
  its words are link text, as in a sidebar or a table of contents, and a
  callout or a pull quote is content. An
  **unlinked page** is an indexable page, other than the home page, that no
  content link on another built page points to.
- **Page context** — what an agent needs before it writes or audits one built
  page: its rendered page facts, the page facts its source document declares,
  its outline with each section's text, its links in and out with their
  placement, its findings, and its SEO contract. `contentbit context <page>`
  prints it. _Avoid:_ page report.
- **Site context** — every built page with its declared primary keyword and
  its links in, the primary keywords several pages declare, the unlinked
  pages, and the template findings. `contentbit context` prints it.
- **Link contract** — the links a page's SEO page type asks for:
  `requiredLinksTo`, `minOutgoingLinks`, and `minIncomingLinks`. `check` counts
  them on a built page as content links between built pages, and nowhere else:
  the built pages are the one source of truth for links.

## CLI

- **Contentbit config** (`contentbit.config.ts`) — the project-wide source for
  content globs, registry location, generic-block policy, link resolution, SEO
  config, the built site and the check settings. CLI flags override it for one
  invocation; package-script parsing
  remains a compatibility fallback.

- **Resolved Contentbit config** — the effective content globs, registry,
  generic-block policy, link resolution, and SEO settings for one command
  invocation, after combining explicit flags with project or compatibility defaults.

- **Loaded content project** — the Node-side bundle that turns *(positional
  globs, flags)* into a ready-to-use project: the resolved source files, the
  loaded registry, the read sources, the parsed link options, and the produced
  **content project scan**. Created by `loadContentProject()` in the internal
  workspace package `@contentbit/project`. It is the single seam the `validate`,
  `check`, `context`, and Studio read paths cross to obtain their input,
  so the glob → registry-load → read → scan plumbing lives in exactly one place
  without publishing another runtime package.
- **Loaded site** — the bundle `loadSite()` in `@contentbit/project` returns:
  the build folder read, the loaded content project, the source documents its
  page routes attach to built pages, and the findings of both after the check
  settings. Its Markdown
  findings leave out the frontmatter link graph, block findings in a project
  that defines no blocks, and, with a build, every Markdown check that a
  built-page check owns. `check`, `context` and
  Studio all read the site through it; with a build it is the input of the
  page context and site context. The CLI resolves the contentbit config into
  its input.
- **Check settings** (`check` in `contentbit.config.ts`) — a severity for a
  finding code, `off` to ignore all its findings, and ignore entries that
  ignore a code's findings on some built pages, in some Markdown files or about
  some targets. The loaded site applies them to each page finding before
  template findings group, counts the findings it ignored as `check` counts the
  ones it reports, and reports an ignore entry that matches no finding.
  _Avoid:_ rules, suppressions, allowlist.
- **CliError** — a typed error (`exitCode` + user-facing `message`) thrown by
  CLI input resolution (e.g. no positionals, no files matched) from
  `resolveContentFiles` / `loadContentProject`. `run.ts` special-cases it: print
  the plain message, return its exit code. Any *other* throw is treated as an
  unexpected crash (boxed message, exit 1).
