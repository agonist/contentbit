# contentbit

## 2.0.0

### Major Changes

- e94065e: `contentbit check` replaces `contentbit doctor`. It reads the built pages in a site's build folder, and the Markdown files that `content` in the Contentbit config lists, and reports SEO and link problems before you deploy.

  On the built pages, `check` reports a missing or duplicate title, meta description or h1, a canonical URL that is missing or points to another page, another origin or no built page, an image without alt text, JSON-LD that does not parse, and content that renders only in the browser. It checks every internal link, the hreflang alternates and the sitemap. When `links.routes` attaches a Markdown source document to its built page, a finding that the document causes points at its line. `check` then also warns when the page's title or meta description does not contain the frontmatter's, and reports a document whose route has no built page. A problem that the layout causes on several pages is one template finding that names the element. `check` skips drafts and documents dated after today. When the build is older than some Markdown files, it asks for a rebuild and reports their errors as warnings.

  The Contentbit config gains two sections. `site` names the build folder, the public origin, and the frontmatter fields that mark drafts and publication dates. `check` sets the severity of a finding code, or turns the code off, and ignores a code's findings on some pages, files or targets. `content` is optional, so a site without Markdown can have a config. `links.prefixDefaultLocale: false` describes a site that serves its default locale without a locale prefix.

  Breaking changes:

  - `contentbit doctor` exits 2 and names `check`. `doctor --strict-warnings` is `check --strict`. `check` keeps `--strict-seo`, `--watch`, `--json`, `--seo-config`, `--no-seo`, `--key-field`, `--slug-field`, `--locale-field` and `--default-locale`.
  - `check` takes a build folder as its argument, not content globs. It reads Markdown only from `content` in the Contentbit config, not from a `content:doctor` script. Build the site before `check` runs, in CI too. Without a build folder, `check` runs the Markdown checks alone and says so. A build folder that you pass or that `site.build` names must exist and hold an HTML page, or `check` exits 2.
  - `check` has no `--registry` or `--no-generic-blocks`. It reports block findings only when the config names a `registry` or sets `genericBlocks: true`.
  - `check` has no `--link-resolve`, and reports no frontmatter link finding, such as `CB_LINK_ORPHAN`, `CB_LINK_UNRESOLVED` or `CB_KEY_DUPLICATE`. `validate` still reports them.
  - `check` has no `--min-section-words`, and nothing reports `CB_THIN_SECTION` or `CB_BLOCKLESS_DOCUMENT` any more.
  - The Markdown checks no longer report `CB_H1_MISSING`, `CB_INTERNAL_URL_UNRESOLVED` or `CB_MARKDOWN_ANCHOR_UNRESOLVED`, which guessed at the built page. `check` reports `CB_PAGE_H1_MISSING`, `CB_LINK_PAGE_MISSING` and `CB_LINK_ANCHOR_MISSING` from the built pages instead, and the two link findings are errors. A run with no build checks no internal URL or `#anchor` link in Markdown.
  - With a build folder, `check` reports `CB_PAGE_TITLE_DUPLICATE`, `CB_PAGE_DESCRIPTION_DUPLICATE`, `CB_PAGE_H1_MULTIPLE`, `CB_LINK_FILE_MISSING` and `CB_PAGE_IMAGE_ALT_MISSING` from the built pages, in place of the Markdown findings `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_H1_MULTIPLE`, `CB_MARKDOWN_LINK_UNRESOLVED` and `CB_IMAGE_ALT_MISSING`.
  - The SEO config's `requiredLinksTo`, `minOutgoingLinks` and `minIncomingLinks` count content links between built pages. A link in the page's header, nav, aside or footer landmarks does not count, and neither does a link outside the page content or a frontmatter `linksTo` that the page does not render. A `header` inside `main`, an `article` or a `section` is content, and so are a callout `aside` and a `footer` inside a `blockquote` or a card, so their links count. `CB_PAGE_LINK_REQUIRED`, `CB_PAGE_OUTGOING_LINKS_MIN` and `CB_PAGE_INCOMING_LINKS_MIN` replace `CB_SEO_LINK_REQUIRED`, `CB_SEO_OUTGOING_LINKS_MIN` and `CB_SEO_INCOMING_LINKS_MIN`, and a Markdown file with no built page gets none of them.
  - `check --json` prints a `contentbit.site-check.v1` report. The Markdown findings that `doctor --json` printed in `findings` are in `content.findings`, with the same fields and with paths relative to the project root. The report has no `linkGraph` or `seo` section and no `suggestions` count, and the text report has no repair plan.

- e94065e: `contentbit context` replaces `contentbit links`, `stats`, `snapshot` and `brief`. It prints what an agent needs before it writes or audits a page, read from the built pages.

  `contentbit context <page>` prints the page context: what the built page serves, what its source document declares, the outline of its content with each section's text and word count, every link in and out with its placement, its findings, and its SEO contract. The intro and the sections add up to the page's word count. A link's placement is `content` in the page content outside its header, nav, aside and footer landmarks, and `layout` anywhere else. The target is a page path or URL, a Markdown file, or a page key or slug. A key that the SEO config plans before its Markdown file exists prints the planned page's declared facts and the contract of its type. Without a target, `context` prints the site context: every built page with its declared primary keyword and its links in, the primary keywords that several pages declare, the unlinked pages and the template findings. `--json` prints `contentbit.page-context.v1` or `contentbit.site-context.v1`. When the SEO config is invalid, `context` names its problems first.

  Breaking changes:

  - `contentbit links`, `stats`, `snapshot` and `brief` exit 2 and name what replaced them. `context` lists every page's links in and out, gives each page's outline and words, prints the site as JSON with `--json`, and carries a page's SEO brief as its contract.
  - `context` reads the build folder, as `check` does, so build the site first. It takes `--build`, `--origin`, `--seo-config`, `--no-seo` and `--json`. It reads the registry and the link resolver fields from the Contentbit config, in place of `--registry`, `--no-generic-blocks`, `--link-resolve`, `--key-field`, `--slug-field`, `--locale-field` and `--default-locale`. `snapshot --revision`, `stats --no-validate` and `links --out` have no replacement.
  - Nothing writes `.contentbit/link-index.json` any more, and `links --fix` has no replacement. An alias in `linksTo` still resolves to its page, and `validate` still reports a target that no page has.
  - `snapshot` printed a `contentbit.project-snapshot.v1`. `context --json` prints a `contentbit.site-context.v1`, which is a different format.
  - The page context's `contract` is a `contentbit.seo.brief.v2`, where `brief --json` printed a `contentbit.seo.brief.v1`. It has no `findings`, since the page's findings are in `findings` and `contentFindings`. Its `requiredLinksTo` holds the page type's links only, not the frontmatter `linksTo`, and its `relatedPages` are the pages of the same type. `target` and each related page keep `id`, `source`, `path`, `key`, `slug`, `locale`, `title` and `type`.

- e94065e: `contentbit init` and `contentbit adopt` set a project up for `check` and `context` from its build, and the agent guidance teaches the loop they make. Typed Markdown blocks are opt-in.

  `init` installs `contentbit` and writes the Contentbit config, the `content:check` and `content:context` scripts and the agent guidance. It finds the Markdown and the framework's build folder, such as `dist/client` for Astro with the Node or Cloudflare adapter, and writes `site.build`. When a build exists, the config also gets the `links.routes`, `defaultLocale` and `prefixDefaultLocale` that `adopt` proposes. When you run it again, `init` keeps your files and prints the settings that the config lacks. `init` and `agents` write each file to a temporary file next to it and rename it into place, so a run that stops early leaves no file half-written. When the reader of its output stops early, as in `init | head -4`, any command stops quietly and exits 141. `--ci github` writes a GitHub Actions workflow that builds the site and runs `content:check`. `--claude` installs the Claude Code skills and a `CLAUDE.md` that imports `AGENTS.md`, and in a monorepo adds the import to the root `CLAUDE.md` too. `init` and `check` say when a Next.js, TanStack Start or Astro site renders its pages on a server, and how to fix it.

  `adopt` proposes `links.routes` from the build folder, or from `--build <folder>`. For each content directory it keeps the URL pattern under which the most files reach a built page. It also proposes `site.build`, `defaultLocale` and `prefixDefaultLocale`, and `--json` carries the routes as `pageRoutes`.

  `contentbit agents` and `init` write guidance for one loop: check, read the page context, fix the source, rebuild, and check again, with the project's own scripts and package manager. The `contentbit-author` and `contentbit-audit` skills are version 10. The guidance mentions typed blocks only when the config names a `registry`, and `agents --check` reports it as stale when the scripts or the package manager change.

  Breaking changes:

  - `init` installs only `contentbit`. `init --blocks` sets up what 1.x `init` set up by default: the block registry, a renderer, Studio, the block guide and the example content. `--target`, `--md`, `--no-page` and `--no-styled` need `--blocks`.
  - The `content:check` script that `init` writes runs `contentbit check`, not `contentbit validate`. `init` keeps an existing `content:check` script and prints a note, and writes no `content:links` or `content:doctor` script. Remove the scripts that run removed commands.
  - `adopt` has no `--dry-run`, which did nothing, since `adopt` changes no file. It proposes a frontmatter `title` only where one is missing, and no `slug`. `adopt --json` prints a `contentbit.adoption.v2`, where 1.x printed a `contentbit.adoption.v1`. Its finding and proposal paths are relative to the project root, and it has no `dryRun` field.
  - The agent guidance that 1.x installed tells agents to run removed commands. Run `contentbit agents` to replace it. `check` warns with `CB_SKILL_DRIFT` while an installed skill is older than version 10.

- e94065e: Studio shows the site the way `check` and `context` see it. It opens on the built pages: the build, the origin, the counts that `check` gives, and every page with its source file, words, links in by placement and findings. A page opens its page context, template findings have their own view, and a panel shows the check settings and the number of findings they ignore. A document lists the built-page findings that `check` puts at its lines. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and stops where `check` would, with the same message. Without `@contentbit/studio` installed, it exits 2 and prints the install command.

  Breaking changes:

  - The Markdown dashboard moves to `/documents`. It has no link graph, and a document lists no frontmatter links or backlinks, since its built page lists the links in and out.
  - `contentbit studio` has no `--link-resolve` or `--min-section-words`.
  - `startStudio`, `scanProject` and `scanDocument` take `loadSeo`, a function that reads the SEO config, in place of `seoConfig` and `seoConfigPath`, and take no `minSectionWords`. `scanGraph` and the `StudioGraph` type are removed. A `StudioProject` has no `linkGraph`, and a `StudioDocument` has no `linksTo` or `linkedFrom`.

- f8441ba: An unknown option, such as a flag that 2.0 removed, is a usage error and exits 2 in every command. It exited 1, the code `check` uses for a site with errors, so a CI script that kept a removed flag failed as if the site were broken.

  `check <folder> --seo-config <path>` reads the path from the folder you run it in, as every other flag path. With a build folder of another project, it looked for the path inside that project.

  `check` reports `CB_SKILL_DRIFT` on a site without Markdown too, so a project that only checks its built pages learns that its installed agent skills are out of date.

### Patch Changes

- 5c215db: `contentbit agents` leaves `AGENTS.md` alone when its block is already up to date, and prints `unchanged:` for it. It rewrote the file and printed `updated:` on every run.

  `contentbit adopt` proposes `links.resolve` only when the Markdown files call for another mode than the default.

- 892b044: `contentbit agents` and `init` write the line about typed blocks for every project that defines blocks, as `check` decides it: its config names a `registry` or sets `genericBlocks: true`. A project that used the generic blocks without a registry got no word about blocks, while `check` reported their findings. The line sends the agent to `contentbit-guide.md` when the project has it, and otherwise to `contentbit instructions`, which prints the guide, where it named `contentbit-guide.md` even when no such file existed. Run `contentbit agents` again to refresh the guidance in such a project.
- 5b8e0ba: The example page that `init --blocks` writes in an Astro project renders as an article. Its prose went through the escaped-paragraph fallback, so `# Hello` showed as a paragraph, and its valid `callout` and `steps` blocks showed as invalid-block boxes, since the page passed no component for them. `init` now writes `blocks/markdown.ts`, which renders prose with Astro's own Markdown processor, and installs that processor at the version the project's Astro uses: `@astrojs/markdown-satteri` from Astro 7, `@astrojs/markdown-remark` before it. Without the styled pack, it also writes `blocks/CalloutBlock.astro` and `blocks/StepsBlock.astro` for the example page. `--md none` skips the processor.
- 9cd8179: `init --blocks` sets up typed blocks that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There it also writes `blocks/package.json`, which declares ES modules, so Node reads `blocks/registry.ts` and the modules it imports from `blocks/` as the bundlers already did. `check` and `validate` exited 2 on that registry and said to rename it, and the block guide that `init` wrote left out the custom blocks. This holds for the React, Astro and plain Markdown targets.
- 1cc39b2: The check settings take only the codes that `check` reports. They also took the ten frontmatter link codes, such as `CB_LINK_ORPHAN` and `CB_LINK_UNRESOLVED`, which only `validate` reports, since `check` reads links from the built pages. A severity for one of them did nothing, and an ignore entry for one was reported as unused. A config that names one is now a config error, as an unknown code is, and the error says that `check` does not report the code.
- 5836a4c: `init` writes configs that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There the files are `contentbit.config.mts` and `contentbit.seo.config.mts`, and `contentbit.seo.config.mts` is found without a `seo` field. A config, SEO config or registry written with `import` or `export` in such a project used to fail with "Unexpected token 'export'". It now exits 2 and says which file to rename.
- c33efe4: `contentbit context <page>` takes a Markdown file by its name, such as `first-loaf.md`, or by the end of its path, when one file has it. It took a Markdown file only by its path from the current folder, so a file name found nothing unless the frontmatter's `slug` matched it. A name that several files have exits 2 and lists them, and a target that matches nothing suggests a file name too.
- e60de7f: A link to a page marked `noindex` (`CB_LINK_NOINDEX_TARGET`) is an `info` finding. It was a warning, so a site whose footer links to a `noindex` privacy or legal page had a warning on every page and failed `check --strict`. Set `check.severity` in the config to get the warning back.
- ee98a5b: `check`, `context`, `adopt` and `validate` print every path relative to the project root when they run from another folder too, as they do from the root and in `--json`. Run from a subfolder such as `content/`, a finding at a file outside that folder showed its absolute path, `at /home/me/site/content/bread.md`, and a file inside it showed its path from the subfolder; both are now `at content/bread.md`. The command first says where the project root is, on stderr: `check: paths are relative to the project root, .., not to the current folder.` A build folder that is the project root itself shows as `.`, not as its absolute path. In the text output, only a file outside the project root shows its absolute path.
- d64f5a2: The example page that `init --blocks` writes in a React, Next or TanStack project renders its `callout` and `steps` blocks. Without the styled pack, `blocks/components.tsx` had a component for the custom `quote` block alone, so the callout showed as a plain paragraph without its title, and the steps as one paragraph of numbered lines. It now also has components for `callout` and `steps`, which `Content` and Studio previews use.
- 612d890: `check`, `context` and Studio leave a docs theme's table of contents, breadcrumbs, edit link, last-updated date and pagination out of a built page's content, so they no longer add to its words, its outline or its content links, and count a callout as content. On a Docusaurus or Fumadocs page, where the table of contents sits in `main` beside the page's `article`, the page content is that `article` when it holds the `h1`. A `footer` is layout as the footer of the page, of `main` or of that `article`, where Starlight and Docusaurus put the edit link and pagination; a testimonial's attribution in a `blockquote` and a card's footer stay content. An `aside` is layout when at least half of its words are link text, as in a sidebar or a table of contents, and content otherwise: the text and links of a callout, such as Starlight's asides and the callout block of the starters, now count. A link outside the page content, such as a skip link or the breadcrumbs that Nextra renders around `main`, is a layout link, so it no longer counts toward a link contract or makes a page linked.
- 65552f8: A registry module with an extension Node cannot import, such as `blocks/registry.tsx`, is an input error that exits 2 and says to use a `.ts`, `.mts`, `.js` or `.mjs` file. The message said that a TypeScript registry needs Node 22.18 or later, even on a Node that already runs TypeScript, and the command exited 1.
- 60cde4e: A registry module that does not default-export an array of block definitions is an input error: `validate`, `check`, `context` and the other commands that load it exit 2, as they do when the module is missing. They exited 1, the code `check` uses for a site with errors, and the message named `--registry` even when the registry came from the config.
- 3140615: A finding about a value that another Markdown file has too names that file by its path from the project root, as every other path `check`, `context`, `adopt`, `validate` and Studio print. `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_SEO_PAGE_ID_DUPLICATE`, `CB_SLUG_DUPLICATE`, `CB_KEY_DUPLICATE` and `CB_ALIAS_CONFLICT` named it by its absolute path, in the text output and in `--json`: `title "Bread" also appears in /home/me/site/content/bread.md` is now `title "Bread" also appears in content/bread.md`.

  `scanContentProject` takes `root`, the project root, and names another file by its path from there. `scanContentIntegrity` and `evaluateSeoProject` take `root` as well. Without it, a message names the file by the path it was given.

- 83b896b: Every SEO contract finding about a page has a hint, and the ones about the frontmatter point at line 1 of the Markdown file. `CB_SEO_TYPE_UNKNOWN` is at line 1, and its hint names the page types the SEO config defines. `CB_SEO_PAGE_ID_DUPLICATE` is at line 1, where the key goes. `CB_SEO_SECTION_MISSING` names every heading that counts for the section, and `CB_SEO_BLOCK_REQUIRED` and `CB_SEO_BLOCK_RECOMMENDED` name the block to add. A missing section or block still names the file alone, since the page type does not say where it goes.
- dd26836: `CB_SEO_FRONTMATTER_MISSING` points at line 1 of the Markdown file, as `CB_SEO_TYPE_MISSING` does, and its hint names the field to add to the frontmatter. It named the file alone, with no hint.
- 91acc63: A page with no key and no slug gets an SEO page id from its path from the project root, such as `content/fr/pain.md:fr`, not from its absolute path. Studio's brief showed the absolute path as the Page ID, and `context` showed it in the related pages of a contract when that page has no title. `evaluateSeoProject` builds the id from `root` when it is given, as `scanContentProject` does.
- f49c869: `CB_SEO_TYPE_MISSING` points at line 1 of the Markdown file, as the other frontmatter findings do, and its hint says where a page type comes from: `type` in the frontmatter, a `pages` entry of the SEO config, or a `pageDefaults` entry whose `pathPrefix` holds the file. It named the file alone, with no hint.
- 2935353: Studio gives every path from the project root, as the CLI does. Its SEO brief, in the JSON view, Copy JSON and Download JSON, named the page and its related pages by their absolute paths, such as `/home/me/site/content/fr/pain.md`; they are now `content/fr/pain.md`, ready to paste to an agent. Every response of Studio's API does the same for its files, findings, build folder and page sources, and a document's address in Studio is `/document?path=content/fr/pain.md`. A path outside the project root, such as a build folder passed with `--build ../other/dist`, stays absolute.
- 0d2f492: `contentbit studio` starts only the `@contentbit/studio` of its own version. With another version installed, such as a 1.x Studio left after an upgrade, it exits 2 and prints the install command for the right one; it started that Studio, which showed no built pages. The command it prints when Studio is missing names the version too, so it no longer installs the Studio that `latest` points to.

  `contentbit init` names each package script that runs a command 2.0 removed, such as the `content:doctor` and `content:links` scripts that 1.x `init` wrote, and says to remove it.

- Updated dependencies [e94065e]
- Updated dependencies [3140615]
- Updated dependencies [e94065e]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0
  - @contentbit/blocks@2.0.0

## 2.0.0-next.2

### Patch Changes

- 892b044: `contentbit agents` and `init` write the line about typed blocks for every project that defines blocks, as `check` decides it: its config names a `registry` or sets `genericBlocks: true`. A project that used the generic blocks without a registry got no word about blocks, while `check` reported their findings. The line sends the agent to `contentbit-guide.md` when the project has it, and otherwise to `contentbit instructions`, which prints the guide, where it named `contentbit-guide.md` even when no such file existed. Run `contentbit agents` again to refresh the guidance in such a project.
- 9cd8179: `init --blocks` sets up typed blocks that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There it also writes `blocks/package.json`, which declares ES modules, so Node reads `blocks/registry.ts` and the modules it imports from `blocks/` as the bundlers already did. `check` and `validate` exited 2 on that registry and said to rename it, and the block guide that `init` wrote left out the custom blocks. This holds for the React, Astro and plain Markdown targets.
- 1cc39b2: The check settings take only the codes that `check` reports. They also took the ten frontmatter link codes, such as `CB_LINK_ORPHAN` and `CB_LINK_UNRESOLVED`, which only `validate` reports, since `check` reads links from the built pages. A severity for one of them did nothing, and an ignore entry for one was reported as unused. A config that names one is now a config error, as an unknown code is, and the error says that `check` does not report the code.
- 5836a4c: `init` writes configs that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There the files are `contentbit.config.mts` and `contentbit.seo.config.mts`, and `contentbit.seo.config.mts` is found without a `seo` field. A config, SEO config or registry written with `import` or `export` in such a project used to fail with "Unexpected token 'export'". It now exits 2 and says which file to rename.
- ee98a5b: `check`, `context`, `adopt` and `validate` print every path relative to the project root when they run from another folder too, as they do from the root and in `--json`. Run from a subfolder such as `content/`, a finding at a file outside that folder showed its absolute path, `at /home/me/site/content/bread.md`, and a file inside it showed its path from the subfolder; both are now `at content/bread.md`. The command first says where the project root is, on stderr: `check: paths are relative to the project root, .., not to the current folder.` A build folder that is the project root itself shows as `.`, not as its absolute path. In the text output, only a file outside the project root shows its absolute path.
- d64f5a2: The example page that `init --blocks` writes in a React, Next or TanStack project renders its `callout` and `steps` blocks. Without the styled pack, `blocks/components.tsx` had a component for the custom `quote` block alone, so the callout showed as a plain paragraph without its title, and the steps as one paragraph of numbered lines. It now also has components for `callout` and `steps`, which `Content` and Studio previews use.
- 3140615: A finding about a value that another Markdown file has too names that file by its path from the project root, as every other path `check`, `context`, `adopt`, `validate` and Studio print. `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_SEO_PAGE_ID_DUPLICATE`, `CB_SLUG_DUPLICATE`, `CB_KEY_DUPLICATE` and `CB_ALIAS_CONFLICT` named it by its absolute path, in the text output and in `--json`: `title "Bread" also appears in /home/me/site/content/bread.md` is now `title "Bread" also appears in content/bread.md`.

  `scanContentProject` takes `root`, the project root, and names another file by its path from there. `scanContentIntegrity` and `evaluateSeoProject` take `root` as well. Without it, a message names the file by the path it was given.

- 83b896b: Every SEO contract finding about a page has a hint, and the ones about the frontmatter point at line 1 of the Markdown file. `CB_SEO_TYPE_UNKNOWN` is at line 1, and its hint names the page types the SEO config defines. `CB_SEO_PAGE_ID_DUPLICATE` is at line 1, where the key goes. `CB_SEO_SECTION_MISSING` names every heading that counts for the section, and `CB_SEO_BLOCK_REQUIRED` and `CB_SEO_BLOCK_RECOMMENDED` name the block to add. A missing section or block still names the file alone, since the page type does not say where it goes.
- dd26836: `CB_SEO_FRONTMATTER_MISSING` points at line 1 of the Markdown file, as `CB_SEO_TYPE_MISSING` does, and its hint names the field to add to the frontmatter. It named the file alone, with no hint.
- 91acc63: A page with no key and no slug gets an SEO page id from its path from the project root, such as `content/fr/pain.md:fr`, not from its absolute path. Studio's brief showed the absolute path as the Page ID, and `context` showed it in the related pages of a contract when that page has no title. `evaluateSeoProject` builds the id from `root` when it is given, as `scanContentProject` does.
- 2935353: Studio gives every path from the project root, as the CLI does. Its SEO brief, in the JSON view, Copy JSON and Download JSON, named the page and its related pages by their absolute paths, such as `/home/me/site/content/fr/pain.md`; they are now `content/fr/pain.md`, ready to paste to an agent. Every response of Studio's API does the same for its files, findings, build folder and page sources, and a document's address in Studio is `/document?path=content/fr/pain.md`. A path outside the project root, such as a build folder passed with `--build ../other/dist`, stays absolute.
- Updated dependencies [3140615]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
  - @contentbit/core@2.0.0-next.2
  - @contentbit/blocks@2.0.0-next.2

## 2.0.0-next.1

### Patch Changes

- 5b8e0ba: The example page that `init --blocks` writes in an Astro project renders as an article. Its prose went through the escaped-paragraph fallback, so `# Hello` showed as a paragraph, and its valid `callout` and `steps` blocks showed as invalid-block boxes, since the page passed no component for them. `init` now writes `blocks/markdown.ts`, which renders prose with Astro's own Markdown processor, and installs that processor at the version the project's Astro uses: `@astrojs/markdown-satteri` from Astro 7, `@astrojs/markdown-remark` before it. Without the styled pack, it also writes `blocks/CalloutBlock.astro` and `blocks/StepsBlock.astro` for the example page. `--md none` skips the processor.
- c33efe4: `contentbit context <page>` takes a Markdown file by its name, such as `first-loaf.md`, or by the end of its path, when one file has it. It took a Markdown file only by its path from the current folder, so a file name found nothing unless the frontmatter's `slug` matched it. A name that several files have exits 2 and lists them, and a target that matches nothing suggests a file name too.
- e60de7f: A link to a page marked `noindex` (`CB_LINK_NOINDEX_TARGET`) is an `info` finding. It was a warning, so a site whose footer links to a `noindex` privacy or legal page had a warning on every page and failed `check --strict`. Set `check.severity` in the config to get the warning back.
- 612d890: `check`, `context` and Studio leave a docs theme's table of contents, breadcrumbs, edit link, last-updated date and pagination out of a built page's content, so they no longer add to its words, its outline or its content links, and count a callout as content. On a Docusaurus or Fumadocs page, where the table of contents sits in `main` beside the page's `article`, the page content is that `article` when it holds the `h1`. A `footer` is layout as the footer of the page, of `main` or of that `article`, where Starlight and Docusaurus put the edit link and pagination; a testimonial's attribution in a `blockquote` and a card's footer stay content. An `aside` is layout when at least half of its words are link text, as in a sidebar or a table of contents, and content otherwise: the text and links of a callout, such as Starlight's asides and the callout block of the starters, now count. A link outside the page content, such as a skip link or the breadcrumbs that Nextra renders around `main`, is a layout link, so it no longer counts toward a link contract or makes a page linked.
- 65552f8: A registry module with an extension Node cannot import, such as `blocks/registry.tsx`, is an input error that exits 2 and says to use a `.ts`, `.mts`, `.js` or `.mjs` file. The message said that a TypeScript registry needs Node 22.18 or later, even on a Node that already runs TypeScript, and the command exited 1.
- 60cde4e: A registry module that does not default-export an array of block definitions is an input error: `validate`, `check`, `context` and the other commands that load it exit 2, as they do when the module is missing. They exited 1, the code `check` uses for a site with errors, and the message named `--registry` even when the registry came from the config.
- f49c869: `CB_SEO_TYPE_MISSING` points at line 1 of the Markdown file, as the other frontmatter findings do, and its hint says where a page type comes from: `type` in the frontmatter, a `pages` entry of the SEO config, or a `pageDefaults` entry whose `pathPrefix` holds the file. It named the file alone, with no hint.
- 0d2f492: `contentbit studio` starts only the `@contentbit/studio` of its own version. With another version installed, such as a 1.x Studio left after an upgrade, it exits 2 and prints the install command for the right one; it started that Studio, which showed no built pages. The command it prints when Studio is missing names the version too, so it no longer installs the Studio that `latest` points to.

  `contentbit init` names each package script that runs a command 2.0 removed, such as the `content:doctor` and `content:links` scripts that 1.x `init` wrote, and says to remove it.

- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0-next.1
  - @contentbit/blocks@2.0.0-next.1

## 2.0.0-next.0

### Major Changes

- e94065e: `contentbit check` replaces `contentbit doctor`. It reads the built pages in a site's build folder, and the Markdown files that `content` in the Contentbit config lists, and reports SEO and link problems before you deploy.

  On the built pages, `check` reports a missing or duplicate title, meta description or h1, a canonical URL that is missing or points to another page, another origin or no built page, an image without alt text, JSON-LD that does not parse, and content that renders only in the browser. It checks every internal link, the hreflang alternates and the sitemap. When `links.routes` attaches a Markdown source document to its built page, a finding that the document causes points at its line. `check` then also warns when the page's title or meta description does not contain the frontmatter's, and reports a document whose route has no built page. A problem that the layout causes on several pages is one template finding that names the element. `check` skips drafts and documents dated after today. When the build is older than some Markdown files, it asks for a rebuild and reports their errors as warnings.

  The Contentbit config gains two sections. `site` names the build folder, the public origin, and the frontmatter fields that mark drafts and publication dates. `check` sets the severity of a finding code, or turns the code off, and ignores a code's findings on some pages, files or targets. `content` is optional, so a site without Markdown can have a config. `links.prefixDefaultLocale: false` describes a site that serves its default locale without a locale prefix.

  Breaking changes:

  - `contentbit doctor` exits 2 and names `check`. `doctor --strict-warnings` is `check --strict`. `check` keeps `--strict-seo`, `--watch`, `--json`, `--seo-config`, `--no-seo`, `--key-field`, `--slug-field`, `--locale-field` and `--default-locale`.
  - `check` takes a build folder as its argument, not content globs. It reads Markdown only from `content` in the Contentbit config, not from a `content:doctor` script. Build the site before `check` runs, in CI too. Without a build folder, `check` runs the Markdown checks alone and says so. A build folder that you pass or that `site.build` names must exist and hold an HTML page, or `check` exits 2.
  - `check` has no `--registry` or `--no-generic-blocks`. It reports block findings only when the config names a `registry` or sets `genericBlocks: true`.
  - `check` has no `--link-resolve`, and reports no frontmatter link finding, such as `CB_LINK_ORPHAN`, `CB_LINK_UNRESOLVED` or `CB_KEY_DUPLICATE`. `validate` still reports them.
  - `check` has no `--min-section-words`, and nothing reports `CB_THIN_SECTION` or `CB_BLOCKLESS_DOCUMENT` any more.
  - The Markdown checks no longer report `CB_H1_MISSING`, `CB_INTERNAL_URL_UNRESOLVED` or `CB_MARKDOWN_ANCHOR_UNRESOLVED`, which guessed at the built page. `check` reports `CB_PAGE_H1_MISSING`, `CB_LINK_PAGE_MISSING` and `CB_LINK_ANCHOR_MISSING` from the built pages instead, and the two link findings are errors. A run with no build checks no internal URL or `#anchor` link in Markdown.
  - With a build folder, `check` reports `CB_PAGE_TITLE_DUPLICATE`, `CB_PAGE_DESCRIPTION_DUPLICATE`, `CB_PAGE_H1_MULTIPLE`, `CB_LINK_FILE_MISSING` and `CB_PAGE_IMAGE_ALT_MISSING` from the built pages, in place of the Markdown findings `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_H1_MULTIPLE`, `CB_MARKDOWN_LINK_UNRESOLVED` and `CB_IMAGE_ALT_MISSING`.
  - The SEO config's `requiredLinksTo`, `minOutgoingLinks` and `minIncomingLinks` count content links between built pages. A link in the page's header, nav, aside or footer landmarks does not count, and neither does a frontmatter `linksTo` that the page does not render. A `header` or `footer` inside `main`, an `article` or a `section` is content, so its links count. `CB_PAGE_LINK_REQUIRED`, `CB_PAGE_OUTGOING_LINKS_MIN` and `CB_PAGE_INCOMING_LINKS_MIN` replace `CB_SEO_LINK_REQUIRED`, `CB_SEO_OUTGOING_LINKS_MIN` and `CB_SEO_INCOMING_LINKS_MIN`, and a Markdown file with no built page gets none of them.
  - `check --json` prints a `contentbit.site-check.v1` report. The Markdown findings that `doctor --json` printed in `findings` are in `content.findings`, with the same fields and with paths relative to the project root. The report has no `linkGraph` or `seo` section and no `suggestions` count, and the text report has no repair plan.

- e94065e: `contentbit context` replaces `contentbit links`, `stats`, `snapshot` and `brief`. It prints what an agent needs before it writes or audits a page, read from the built pages.

  `contentbit context <page>` prints the page context: what the built page serves, what its source document declares, the outline of its content with each section's text and word count, every link in and out with its placement, its findings, and its SEO contract. The intro and the sections add up to the page's word count. A link's placement is `layout` in the page's header, nav, aside or footer landmarks and `content` anywhere else. The target is a page path or URL, a Markdown file, or a page key or slug. A key that the SEO config plans before its Markdown file exists prints the planned page's declared facts and the contract of its type. Without a target, `context` prints the site context: every built page with its declared primary keyword and its links in, the primary keywords that several pages declare, the unlinked pages and the template findings. `--json` prints `contentbit.page-context.v1` or `contentbit.site-context.v1`. When the SEO config is invalid, `context` names its problems first.

  Breaking changes:

  - `contentbit links`, `stats`, `snapshot` and `brief` exit 2 and name what replaced them. `context` lists every page's links in and out, gives each page's outline and words, prints the site as JSON with `--json`, and carries a page's SEO brief as its contract.
  - `context` reads the build folder, as `check` does, so build the site first. It takes `--build`, `--origin`, `--seo-config`, `--no-seo` and `--json`. It reads the registry and the link resolver fields from the Contentbit config, in place of `--registry`, `--no-generic-blocks`, `--link-resolve`, `--key-field`, `--slug-field`, `--locale-field` and `--default-locale`. `snapshot --revision`, `stats --no-validate` and `links --out` have no replacement.
  - Nothing writes `.contentbit/link-index.json` any more, and `links --fix` has no replacement. An alias in `linksTo` still resolves to its page, and `validate` still reports a target that no page has.
  - `snapshot` printed a `contentbit.project-snapshot.v1`. `context --json` prints a `contentbit.site-context.v1`, which is a different format.
  - The page context's `contract` is a `contentbit.seo.brief.v2`, where `brief --json` printed a `contentbit.seo.brief.v1`. It has no `findings`, since the page's findings are in `findings` and `contentFindings`. Its `requiredLinksTo` holds the page type's links only, not the frontmatter `linksTo`, and its `relatedPages` are the pages of the same type. `target` and each related page keep `id`, `source`, `path`, `key`, `slug`, `locale`, `title` and `type`.

- e94065e: `contentbit init` and `contentbit adopt` set a project up for `check` and `context` from its build, and the agent guidance teaches the loop they make. Typed Markdown blocks are opt-in.

  `init` installs `contentbit` and writes the Contentbit config, the `content:check` and `content:context` scripts and the agent guidance. It finds the Markdown and the framework's build folder, such as `dist/client` for Astro with the Node or Cloudflare adapter, and writes `site.build`. When a build exists, the config also gets the `links.routes`, `defaultLocale` and `prefixDefaultLocale` that `adopt` proposes. When you run it again, `init` keeps your files and prints the settings that the config lacks. `init` and `agents` write each file to a temporary file next to it and rename it into place, so a run that stops early leaves no file half-written. When the reader of its output stops early, as in `init | head -4`, any command stops quietly and exits 141. `--ci github` writes a GitHub Actions workflow that builds the site and runs `content:check`. `--claude` installs the Claude Code skills and a `CLAUDE.md` that imports `AGENTS.md`, and in a monorepo adds the import to the root `CLAUDE.md` too. `init` and `check` say when a Next.js, TanStack Start or Astro site renders its pages on a server, and how to fix it.

  `adopt` proposes `links.routes` from the build folder, or from `--build <folder>`. For each content directory it keeps the URL pattern under which the most files reach a built page. It also proposes `site.build`, `defaultLocale` and `prefixDefaultLocale`, and `--json` carries the routes as `pageRoutes`.

  `contentbit agents` and `init` write guidance for one loop: check, read the page context, fix the source, rebuild, and check again, with the project's own scripts and package manager. The `contentbit-author` and `contentbit-audit` skills are version 10. The guidance mentions typed blocks only when the config names a `registry`, and `agents --check` reports it as stale when the scripts or the package manager change.

  Breaking changes:

  - `init` installs only `contentbit`. `init --blocks` sets up what 1.x `init` set up by default: the block registry, a renderer, Studio, the block guide and the example content. `--target`, `--md`, `--no-page` and `--no-styled` need `--blocks`.
  - The `content:check` script that `init` writes runs `contentbit check`, not `contentbit validate`. `init` keeps an existing `content:check` script and prints a note, and writes no `content:links` or `content:doctor` script. Remove the scripts that run removed commands.
  - `adopt` has no `--dry-run`, which did nothing, since `adopt` changes no file. It proposes a frontmatter `title` only where one is missing, and no `slug`. `adopt --json` prints a `contentbit.adoption.v2`, where 1.x printed a `contentbit.adoption.v1`. Its finding and proposal paths are relative to the project root, and it has no `dryRun` field.
  - The agent guidance that 1.x installed tells agents to run removed commands. Run `contentbit agents` to replace it. `check` warns with `CB_SKILL_DRIFT` while an installed skill is older than version 10.

- e94065e: Studio shows the site the way `check` and `context` see it. It opens on the built pages: the build, the origin, the counts that `check` gives, and every page with its source file, words, links in by placement and findings. A page opens its page context, template findings have their own view, and a panel shows the check settings and the number of findings they ignore. A document lists the built-page findings that `check` puts at its lines. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and stops where `check` would, with the same message. Without `@contentbit/studio` installed, it exits 2 and prints the install command.

  Breaking changes:

  - The Markdown dashboard moves to `/documents`. It has no link graph, and a document lists no frontmatter links or backlinks, since its built page lists the links in and out.
  - `contentbit studio` has no `--link-resolve` or `--min-section-words`.
  - `startStudio`, `scanProject` and `scanDocument` take `loadSeo`, a function that reads the SEO config, in place of `seoConfig` and `seoConfigPath`, and take no `minSectionWords`. `scanGraph` and the `StudioGraph` type are removed. A `StudioProject` has no `linkGraph`, and a `StudioDocument` has no `linksTo` or `linkedFrom`.

- f8441ba: An unknown option, such as a flag that 2.0 removed, is a usage error and exits 2 in every command. It exited 1, the code `check` uses for a site with errors, so a CI script that kept a removed flag failed as if the site were broken.

  `check <folder> --seo-config <path>` reads the path from the folder you run it in, as every other flag path. With a build folder of another project, it looked for the path inside that project.

  `check` reports `CB_SKILL_DRIFT` on a site without Markdown too, so a project that only checks its built pages learns that its installed agent skills are out of date.

### Patch Changes

- 5c215db: `contentbit agents` leaves `AGENTS.md` alone when its block is already up to date, and prints `unchanged:` for it. It rewrote the file and printed `updated:` on every run.

  `contentbit adopt` proposes `links.resolve` only when the Markdown files call for another mode than the default.

- Updated dependencies [e94065e]
- Updated dependencies [e94065e]
  - @contentbit/core@2.0.0-next.0
  - @contentbit/blocks@2.0.0-next.0

## 1.0.0

### Major Changes

- f8ae48e: Release Contentbit 1.0 under the documented public compatibility contract.
  Init installs Contentbit packages matching the running CLI, and Studio pins its
  TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. The v1 release candidate guide lists
  the changes from 0.7.2 and the known limitations.

### Minor Changes

- 4ef5743: Check internal URLs against the routes a site really serves. `links.routes` in
  `contentbit.config.ts` maps each content directory to a URL pattern such as
  `/docs/{path}` or `/blog/{slug}`, and `links.hostRoutes` lists pages the host
  app serves outside content, such as `/playground`. With routes set, Doctor,
  Studio, and snapshots flag an internal URL only when no page or host route has
  it, check its `#anchor` against that page, and no longer accept a link because
  its last segment matches some page's slug. Sites that route pages by file path
  no longer get a `CB_INTERNAL_URL_UNRESOLVED` warning on every working link.

### Patch Changes

- 3bf64e8: Add provenance-aware page and project discovery for unconfigured Markdown
  libraries, including portable identities and conservative family/locale
  grouping in the read-only adoption report, plus a JSON-safe project snapshot
  interface for remote adapters.
- c04e868: Fix CLI path resolution, project discovery, help, and version:

  - Resolve relative `--registry` and `--seo-config` paths against the current directory, with or without explicit globs. Paths inside the config or a fallback package script still resolve against that file.
  - Report a missing registry module as an input error (exit 2) that names the resolved path, instead of crashing.
  - Stop config and package-script discovery at the nearest `package.json`, so a parent folder's config no longer overrides a nearer package's own content script.
  - Exit 0 from `contentbit help` and `contentbit help <command>`, and add `--version` / `-V`.

- aca73ce: Read files with CRLF line endings or a leading UTF-8 byte order mark the same
  as plain LF files. List and rows blocks no longer fail with `CB_ITEM_SYNTAX` or
  `CB_ROW_SYNTAX` in Windows checkouts, and a byte order mark no longer hides the
  frontmatter. Diagnostics keep the line and column an editor shows. Offsets
  count characters of the text after line endings become LF.

  Frontmatter parsing now follows YAML in three more cases. A dash list may sit at
  its key's own indentation, as PyYAML writes it. A list item such as
  `https://example.com/x` stays a string. A `#` after whitespace starts a comment,
  so `title: "Foo" # draft` reads as `Foo`. Quote a value that must keep a ` #`.

- 512e1d2: Fix false findings and lost pages in parsing, integrity, and SEO checks:

  - A line that starts with inline code such as "`js` here" no longer opens a
    code fence, and a fence line with an info string no longer closes one.
  - Heading anchors match the ids renderers emit (github-slugger), so accented
    anchors and headings with inline code resolve. Heading outline text keeps
    inline code.
  - Links to the site root are no longer reported as unresolved routes.
  - Configured `slugField`, `keyField`, and `localeField` win over the canonical
    names in page facts, and integrity checks such as the missing H1 read page
    identity through page facts.
  - SEO `requiredFrontmatter` treats empty strings and `null` as missing.
  - SEO pages that share an id are both kept, with a `CB_SEO_PAGE_ID_DUPLICATE`
    warning, and localized files with a planned page's key replace that plan.

- 287b8e7: Find did-you-mean hints for unresolved links about a hundred times faster.
  With a broken `linksTo` on every one of 4000 pages, link validation took
  nearly three minutes and now takes under two seconds. A target that many pages
  link to is looked up once. Hints are unchanged: each names the same page as
  before, and unknown block and prop hints use the same search.
- 09c7364: Build the link index in linear time, and only once per content project scan.
  Indexing and validating 4000 pages took seconds and now takes milliseconds,
  including pages linked from every other page and projects with many orphan
  warnings.

  Stop a malformed frontmatter field from dropping a page out of the link index
  and reporting every link to it as unresolved. Links now read `title` and
  `keywords` the way page facts do, so a `keywords` array no longer reports
  `CB_LINK_SHAPE`. A malformed `linksTo` or `aliases` is still reported, but
  the page stays a link target. `parseLinkFrontmatter` returns that page in
  `value` alongside its `errors`.

- 20e31ca: `contentbit links --fix` now rewrites only whole `linksTo` entries that resolve
  through an alias. It no longer replaces an alias inside a longer slug (`guide`
  in `setup-guide`), and it no longer retargets an entry that resolves to another
  page's key. It now fixes files with CRLF line endings and keeps those endings,
  and the link index it writes describes the fixed files. `aliasReplacementsForPage`
  returns only the aliases the page's `linksTo` resolves through.
- 349774a: Avoid guessing content families and locales from absolute machine paths or paths
  outside the project root. Preserve authored facts and keep sibling-content
  snapshot facts stable when a checkout moves.
- 7aa039f: Centralize CLI configuration resolution across content commands so flag precedence,
  project paths, package-script fallbacks, and SEO settings share one implementation.
  Preserve command-specific validation, error ordering, and empty-library behavior.
- 97a7d2a: Stop Studio from serving project files over `/@fs/`: it now serves only its own
  UI and font files, so `--host 0.0.0.0` no longer exposes the project to the
  network, and the CLI warns when `--host` is not a loopback address. Studio
  refreshes and `doctor --watch` reruns now read edited registry, Contentbit
  config, and SEO config modules instead of the first copy loaded.
  `studio --port 0` now listens on a free port chosen by the operating system
  instead of 5173.
- a6bd933: Fix v1 edge cases in validation and first-run workflows:

  - Reject invalid props in wrapped strict schemas instead of marking the document valid.
  - Resolve encoded Markdown links and avoid false broken-link warnings for relative assets.
  - Generate working Next.js example imports with either app directory layout.
  - Allow briefs before the first content file exists and honor explicit SEO config overrides.
  - Load separately installed Studio from the consuming project when using a global or npx CLI.
  - Resolve project path aliases when previewing copied styled components in Studio.
  - Keep snapshot paths and path-derived identities portable for content outside the project root.

- 0872923: Fix two gaps in document validation:

  - Validate and enrich known blocks nested inside an unknown block, and check the links inside it, when unknown blocks are only warnings.
  - Check URL protocols on every link, image, autolink and reference definition the way a CommonMark renderer reads them, so `[x](<javascript:…>)`, `[x]( javascript:…)` and `[r]: javascript:…` are caught, and link syntax inside code is no longer flagged. `CB_URL_PROTOCOL` now points at the link itself instead of the start of the Markdown run.

- Updated dependencies [3bf64e8]
- Updated dependencies [aca73ce]
- Updated dependencies [512e1d2]
- Updated dependencies [287b8e7]
- Updated dependencies [09c7364]
- Updated dependencies [20e31ca]
- Updated dependencies [4ef5743]
- Updated dependencies [349774a]
- Updated dependencies [a6bd933]
- Updated dependencies [f8ae48e]
- Updated dependencies [0872923]
- Updated dependencies [71a48e9]
  - @contentbit/core@1.0.0
  - @contentbit/blocks@1.0.0

## 1.0.0-rc.2

### Minor Changes

- 4ef5743: Check internal URLs against the routes a site really serves. `links.routes` in
  `contentbit.config.ts` maps each content directory to a URL pattern such as
  `/docs/{path}` or `/blog/{slug}`, and `links.hostRoutes` lists pages the host
  app serves outside content, such as `/playground`. With routes set, Doctor,
  Studio, and snapshots flag an internal URL only when no page or host route has
  it, check its `#anchor` against that page, and no longer accept a link because
  its last segment matches some page's slug. Sites that route pages by file path
  no longer get a `CB_INTERNAL_URL_UNRESOLVED` warning on every working link.

### Patch Changes

- 287b8e7: Find did-you-mean hints for unresolved links about a hundred times faster.
  With a broken `linksTo` on every one of 4000 pages, link validation took
  nearly three minutes and now takes under two seconds. A target that many pages
  link to is looked up once. Hints are unchanged: each names the same page as
  before, and unknown block and prop hints use the same search.
- Updated dependencies [287b8e7]
- Updated dependencies [4ef5743]
- Updated dependencies [71a48e9]
  - @contentbit/core@1.0.0-rc.2
  - @contentbit/blocks@1.0.0-rc.2

## 1.0.0-rc.1

### Patch Changes

- c04e868: Fix CLI path resolution, project discovery, help, and version:

  - Resolve relative `--registry` and `--seo-config` paths against the current directory, with or without explicit globs. Paths inside the config or a fallback package script still resolve against that file.
  - Report a missing registry module as an input error (exit 2) that names the resolved path, instead of crashing.
  - Stop config and package-script discovery at the nearest `package.json`, so a parent folder's config no longer overrides a nearer package's own content script.
  - Exit 0 from `contentbit help` and `contentbit help <command>`, and add `--version` / `-V`.

- aca73ce: Read files with CRLF line endings or a leading UTF-8 byte order mark the same
  as plain LF files. List and rows blocks no longer fail with `CB_ITEM_SYNTAX` or
  `CB_ROW_SYNTAX` in Windows checkouts, and a byte order mark no longer hides the
  frontmatter. Diagnostics keep the line and column an editor shows. Offsets
  count characters of the text after line endings become LF.

  Frontmatter parsing now follows YAML in three more cases. A dash list may sit at
  its key's own indentation, as PyYAML writes it. A list item such as
  `https://example.com/x` stays a string. A `#` after whitespace starts a comment,
  so `title: "Foo" # draft` reads as `Foo`. Quote a value that must keep a ` #`.

- 512e1d2: Fix false findings and lost pages in parsing, integrity, and SEO checks:

  - A line that starts with inline code such as "`js` here" no longer opens a
    code fence, and a fence line with an info string no longer closes one.
  - Heading anchors match the ids renderers emit (github-slugger), so accented
    anchors and headings with inline code resolve. Heading outline text keeps
    inline code.
  - Links to the site root are no longer reported as unresolved routes.
  - Configured `slugField`, `keyField`, and `localeField` win over the canonical
    names in page facts, and integrity checks such as the missing H1 read page
    identity through page facts.
  - SEO `requiredFrontmatter` treats empty strings and `null` as missing.
  - SEO pages that share an id are both kept, with a `CB_SEO_PAGE_ID_DUPLICATE`
    warning, and localized files with a planned page's key replace that plan.

- 09c7364: Build the link index in linear time, and only once per content project scan.
  Indexing and validating 4000 pages took seconds and now takes milliseconds,
  including pages linked from every other page and projects with many orphan
  warnings.

  Stop a malformed frontmatter field from dropping a page out of the link index
  and reporting every link to it as unresolved. Links now read `title` and
  `keywords` the way page facts do, so a `keywords` array no longer reports
  `CB_LINK_SHAPE`. A malformed `linksTo` or `aliases` is still reported, but
  the page stays a link target. `parseLinkFrontmatter` returns that page in
  `value` alongside its `errors`.

- 20e31ca: `contentbit links --fix` now rewrites only whole `linksTo` entries that resolve
  through an alias. It no longer replaces an alias inside a longer slug (`guide`
  in `setup-guide`), and it no longer retargets an entry that resolves to another
  page's key. It now fixes files with CRLF line endings and keeps those endings,
  and the link index it writes describes the fixed files. `aliasReplacementsForPage`
  returns only the aliases the page's `linksTo` resolves through.
- 97a7d2a: Stop Studio from serving project files over `/@fs/`: it now serves only its own
  UI and font files, so `--host 0.0.0.0` no longer exposes the project to the
  network, and the CLI warns when `--host` is not a loopback address. Studio
  refreshes and `doctor --watch` reruns now read edited registry, Contentbit
  config, and SEO config modules instead of the first copy loaded.
  `studio --port 0` now listens on a free port chosen by the operating system
  instead of 5173.
- 0872923: Fix two gaps in document validation:

  - Validate and enrich known blocks nested inside an unknown block, and check the links inside it, when unknown blocks are only warnings.
  - Check URL protocols on every link, image, autolink and reference definition the way a CommonMark renderer reads them, so `[x](<javascript:…>)`, `[x]( javascript:…)` and `[r]: javascript:…` are caught, and link syntax inside code is no longer flagged. `CB_URL_PROTOCOL` now points at the link itself instead of the start of the Markdown run.

- Updated dependencies [aca73ce]
- Updated dependencies [512e1d2]
- Updated dependencies [09c7364]
- Updated dependencies [20e31ca]
- Updated dependencies [0872923]
  - @contentbit/core@1.0.0-rc.1
  - @contentbit/blocks@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- Prepare the v1 release candidate with the documented public compatibility contract.
  Initialize projects with Contentbit packages matching the running CLI, including
  prereleases, and pin Studio's TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. See the v1 release candidate guide for
  installation, changes from 0.7.2, known limitations, and promotion criteria.

### Patch Changes

- 3bf64e8: Add provenance-aware page and project discovery for unconfigured Markdown
  libraries, including portable identities and conservative family/locale
  grouping in the read-only adoption report, plus a JSON-safe project snapshot
  interface for remote adapters.
- 349774a: Avoid guessing content families and locales from absolute machine paths or paths
  outside the project root. Preserve authored facts and keep sibling-content
  snapshot facts stable when a checkout moves.
- 7aa039f: Centralize CLI configuration resolution across content commands so flag precedence,
  project paths, package-script fallbacks, and SEO settings share one implementation.
  Preserve command-specific validation, error ordering, and empty-library behavior.
- a6bd933: Fix v1 edge cases in validation and first-run workflows:

  - Reject invalid props in wrapped strict schemas instead of marking the document valid.
  - Resolve encoded Markdown links and avoid false broken-link warnings for relative assets.
  - Generate working Next.js example imports with either app directory layout.
  - Allow briefs before the first content file exists and honor explicit SEO config overrides.
  - Load separately installed Studio from the consuming project when using a global or npx CLI.
  - Resolve project path aliases when previewing copied styled components in Studio.
  - Keep snapshot paths and path-derived identities portable for content outside the project root.

- Updated dependencies [3bf64e8]
- Updated dependencies [349774a]
- Updated dependencies [a6bd933]
- Updated dependencies
  - @contentbit/core@1.0.0-rc.0
  - @contentbit/blocks@1.0.0-rc.0

## 0.7.2

### Patch Changes

- bb24aac: Make Astro initialization build-safe without editing or depending on the host
  project's content collections, and generate starter SEO content with no Doctor
  findings.
  - @contentbit/core@0.7.2
  - @contentbit/blocks@0.7.2

## 0.7.1

### Patch Changes

- 8c65c6d: Generate React renderer wrappers that assert compilation succeeded before
  passing a document to the validated renderer interface.
  - @contentbit/core@0.7.1
  - @contentbit/blocks@0.7.1

## 0.7.0

### Minor Changes

- 71b5fac: Deepen the project and rendering interfaces: add truthful processed/validated
  document types with strict compile helpers, infer block props and data in React
  renderers, discover shared settings from `contentbit.config.ts`, improve CLI
  help and option validation, and install Studio separately from the lightweight
  base CLI.
- 6c7ba9f: Add cross-document content-integrity findings, a read-only `contentbit adopt`
  workflow for existing Markdown libraries, and `contentbit doctor --watch` for
  local editing feedback.

### Patch Changes

- 6fb2631: Improve CLI daily-use ergonomics: no-glob commands can reuse package scripts, prop diagnostics point at the prop key, and `contentbit agents --check` reports integration status without writing files.
- 62747b5: Flag unknown block props with did-you-mean hints, improve agent install output, quote doctor footer globs, and report stale installed Claude Code skills.
- Updated dependencies [71b5fac]
- Updated dependencies [6fb2631]
- Updated dependencies [62747b5]
- Updated dependencies [6c7ba9f]
  - @contentbit/core@0.7.0
  - @contentbit/blocks@0.7.0

## 0.6.1

### Patch Changes

- Bundle internal project-loading utilities so published CLI and Studio packages do not depend on the private `@contentbit/project` workspace package.
- Updated dependencies
  - @contentbit/studio@0.6.1
  - @contentbit/core@0.6.1
  - @contentbit/blocks@0.6.1

## 0.6.0

### Minor Changes

- bbf5f77: Add SEO Brief + Doctor V1 with core SEO contracts, planned-page evaluation, `contentbit brief`, automatic doctor SEO findings, light Studio SEO visibility, shared project loading, and reusable core page-facts/link-graph read models.

### Patch Changes

- Updated dependencies [bbf5f77]
  - @contentbit/core@0.6.0
  - @contentbit/project@0.6.0
  - @contentbit/studio@0.6.0
  - @contentbit/blocks@0.6.0

## 0.5.0

### Minor Changes

- a1c099f: Add `scanContentProject()` to core — a single entry point that runs the per-file
  pipeline (frontmatter → parse → validate → analyze) plus the cross-file link
  graph and returns aggregated findings. The CLI's `validate`, `doctor`, `stats`,
  and `studio` build on it.

  Add `--no-generic-blocks` so a project registry can own generic block names
  without colliding with the built-in pack, and polish CLI output formatting.

- a1c099f: Make the React and Astro renderers headless. Renderers no longer ship built-in
  styled components; callers supply their own components and a host Markdown
  renderer, and unrendered blocks fall back to their raw body (Astro can annotate
  or throw via `onInvalid`).

  Breaking (Astro): `genericAstroRenderers`, `renderBlockShell`,
  `AstroBlockRenderContext`, `AstroBlockRenderer`, `BlockShell`, and
  `RenderBlockOptions` are removed. The renderer now exposes
  `AstroBlockContext` (the `ctx` passed to block components), plus
  `fallbackMarkdown`, `invalidBlockHtml`, and `unrenderableBlockError` for
  fallback handling.

  Core now re-exports `ValidatedDocumentNode` / `ValidatedBlockNode` for renderer
  typing. The generic block pack owns the Astro prose fallback, and validated
  documents are marked so renderers can type-guard them.

### Patch Changes

- 05d5cbd: Internal: centralize CLI content-project loading behind a single
  `loadContentProject` seam. `validate`, `doctor`, and `stats` now share one
  glob → registry-load → read → scan path, and `stats` no longer runs its own
  separate validation pass. No user-facing behavior change.
- Updated dependencies [a1c099f]
- Updated dependencies [a1c099f]
  - @contentbit/core@0.5.0
  - @contentbit/studio@0.5.0
  - @contentbit/blocks@0.5.0

## 0.4.2

### Patch Changes

- Updated dependencies [0bc308d]
  - @contentbit/studio@0.4.2
  - @contentbit/core@0.4.2
  - @contentbit/blocks@0.4.2
  - @contentbit/html@0.4.2

## 0.4.1

### Patch Changes

- 7bdd4b8: Guard publishing so package manifests are packed through pnpm and workspace dependencies are rewritten to publishable semver ranges.
- Updated dependencies [7bdd4b8]
- Updated dependencies [2890b84]
  - @contentbit/blocks@0.4.1
  - @contentbit/core@0.4.1
  - @contentbit/html@0.4.1
  - @contentbit/studio@0.4.1

## 0.4.0

### Minor Changes

- [#14](https://github.com/agonist/contentbit/pull/14) [`a0e8214`](https://github.com/agonist/contentbit/commit/a0e8214b0f3b77f6cc8b11065eeeea5f33a4b7e0) Thanks [@agonist](https://github.com/agonist)! - Add `contentbit doctor`, a read-only audit command that ranks block validation, internal-link diagnostics, thin sections, block-less long documents, and missing image alt text in one repair plan. Use `--json` for agents and CI.

- [#15](https://github.com/agonist/contentbit/pull/15) [`efa6ab2`](https://github.com/agonist/contentbit/commit/efa6ab288cc3ec88090777628247a45ff03701ba) Thanks [@agonist](https://github.com/agonist)! - Add `contentbit studio`, a read-only local TanStack Studio for browsing content health, previews, stats, diagnostics, links, backlinks, keywords, and block usage. `contentbit init` now creates a `studio` script for `pnpm studio`.

### Patch Changes

- Updated dependencies [[`efa6ab2`](https://github.com/agonist/contentbit/commit/efa6ab288cc3ec88090777628247a45ff03701ba)]:
  - @contentbit/studio@0.4.0
  - @contentbit/core@0.4.0
  - @contentbit/blocks@0.4.0
  - @contentbit/html@0.4.0

## 0.3.0

### Minor Changes

- [#5](https://github.com/agonist/contentbit/pull/5) [`3739eea`](https://github.com/agonist/contentbit/commit/3739eea3362c764f703a42bfb57773f827cc721e) Thanks [@agonist](https://github.com/agonist)! - Internal linking: a frontmatter-authored cross-link graph with a generated index, plus locale-aware resolution modes for multilingual content.

  - Author `slug`, `linksTo`, `aliases`, and `keywords` in frontmatter (the parser now reads one level of nested mappings, e.g. `keywords.primary`).
  - `contentbit links <globs>` builds `.contentbit/link-index.json` with derived `linkedFrom` backlinks and alias-resolved `linksTo`, and reports a summary.
  - Link checks run automatically during `contentbit validate` when any file declares a `slug`: dangling links (`CB_LINK_UNRESOLVED`, with a did-you-mean hint), duplicate slugs, alias conflicts, plus self-link and orphan warnings.
  - Configure matching with `--link-resolve`, `--locale-field`, `--slug-field`, `--key-field`, and `--default-locale` for global slug, same-locale slug, same-locale key, or same-locale-key-with-slug-fallback projects.
  - `contentbit links --fix` heals renamed-slug references by rewriting `linksTo` entries that point at a known alias to the current slug (the `aliases` record itself is left intact).
  - `contentbit agents` now teaches installed skills and `AGENTS.md` blocks to use `contentbit links` and the generated index when writing or auditing linked content.
  - New core API: `parseLinkFrontmatter`, `buildLinkIndex`, `validateLinks`, `serializeLinkIndex`, `linkResolverFromOptions`, and `aliasReplacementsForPage`.
  - `@contentbit/astro` now declares Astro 7 peer support.

### Patch Changes

- Updated dependencies [[`3739eea`](https://github.com/agonist/contentbit/commit/3739eea3362c764f703a42bfb57773f827cc721e)]:
  - @contentbit/core@0.3.0
  - @contentbit/blocks@0.3.0
  - @contentbit/html@0.3.0

## 0.2.0

### Minor Changes

- [#3](https://github.com/agonist/contentbit/pull/3) [`233245b`](https://github.com/agonist/contentbit/commit/233245b08e07d488861c9345047cf75888710d40) Thanks [@agonist](https://github.com/agonist)! - Coding-agent integration. New `contentbit agents` command (also run by `init`,
  skip with `--no-agents`) installs Claude Code skills — `contentbit-author`
  (fetch the live authoring guide, write, validate until clean) and
  `contentbit-audit` (rank findings from `stats` JSON) — and manages a fenced
  instruction block in `AGENTS.md` for every other agent. Skills hold no schemas;
  they read everything from the CLI at runtime, so custom blocks are picked up
  automatically. `contentbit stats` now accepts multiple files and globs,
  emitting a JSON array (single files keep the flat object shape).

- [`3c57e88`](https://github.com/agonist/contentbit/commit/3c57e884ab41f7f1a668c06e248dffc48439f80b) Thanks [@agonist](https://github.com/agonist)! - First synchronized release — all packages now share the same version number.

  - New `@contentbit/astro` package: renderer-only Astro integration for contentbit documents.
  - New document stats: `analyzeDocument` in `@contentbit/core` and a `contentbit stats` command in the CLI.

### Patch Changes

- Updated dependencies [[`233245b`](https://github.com/agonist/contentbit/commit/233245b08e07d488861c9345047cf75888710d40), [`3c57e88`](https://github.com/agonist/contentbit/commit/3c57e884ab41f7f1a668c06e248dffc48439f80b)]:
  - @contentbit/core@0.2.0
  - @contentbit/blocks@0.2.0
  - @contentbit/html@0.2.0
