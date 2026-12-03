# @contentbit/studio

## 2.0.0

### Major Changes

- e94065e: Studio shows the site the way `check` and `context` see it. It opens on the built pages: the build, the origin, the counts that `check` gives, and every page with its source file, words, links in by placement and findings. A page opens its page context, template findings have their own view, and a panel shows the check settings and the number of findings they ignore. A document lists the built-page findings that `check` puts at its lines. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and stops where `check` would, with the same message. Without `@contentbit/studio` installed, it exits 2 and prints the install command.

  Breaking changes:

  - The Markdown dashboard moves to `/documents`. It has no link graph, and a document lists no frontmatter links or backlinks, since its built page lists the links in and out.
  - `contentbit studio` has no `--link-resolve` or `--min-section-words`.
  - `startStudio`, `scanProject` and `scanDocument` take `loadSeo`, a function that reads the SEO config, in place of `seoConfig` and `seoConfigPath`, and take no `minSectionWords`. `scanGraph` and the `StudioGraph` type are removed. A `StudioProject` has no `linkGraph`, and a `StudioDocument` has no `linksTo` or `linkedFrom`.

### Patch Changes

- 2935353: Studio gives every path from the project root, as the CLI does. Its SEO brief, in the JSON view, Copy JSON and Download JSON, named the page and its related pages by their absolute paths, such as `/home/me/site/content/fr/pain.md`; they are now `content/fr/pain.md`, ready to paste to an agent. Every response of Studio's API does the same for its files, findings, build folder and page sources, and a document's address in Studio is `/document?path=content/fr/pain.md`. A path outside the project root, such as a build folder passed with `--build ../other/dist`, stays absolute.
- 5df9e49: Studio pins `@tanstack/react-start` 1.168.60, `@tanstack/react-router` 1.170.41 and `@tanstack/router-plugin` 1.168.42. That TanStack Start release fixes GHSA-qx66-fv34-fjm8, an unauthenticated reflected XSS in TanStack Start server-function responses. With 1.168.27, a fresh install of Studio ended with 6 critical findings from `npm audit`, all from that advisory. It now reports none.
- Updated dependencies [e94065e]
- Updated dependencies [3140615]
- Updated dependencies [e94065e]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0
  - @contentbit/react@2.0.0
  - @contentbit/blocks@2.0.0

## 2.0.0-next.2

### Patch Changes

- 2935353: Studio gives every path from the project root, as the CLI does. Its SEO brief, in the JSON view, Copy JSON and Download JSON, named the page and its related pages by their absolute paths, such as `/home/me/site/content/fr/pain.md`; they are now `content/fr/pain.md`, ready to paste to an agent. Every response of Studio's API does the same for its files, findings, build folder and page sources, and a document's address in Studio is `/document?path=content/fr/pain.md`. A path outside the project root, such as a build folder passed with `--build ../other/dist`, stays absolute.
- Updated dependencies [3140615]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
  - @contentbit/core@2.0.0-next.2
  - @contentbit/blocks@2.0.0-next.2
  - @contentbit/react@2.0.0-next.2

## 2.0.0-next.1

### Patch Changes

- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0-next.1
  - @contentbit/blocks@2.0.0-next.1
  - @contentbit/react@2.0.0-next.1

## 2.0.0-next.0

### Major Changes

- e94065e: Studio shows the site the way `check` and `context` see it. It opens on the built pages: the build, the origin, the counts that `check` gives, and every page with its source file, words, links in by placement and findings. A page opens its page context, template findings have their own view, and a panel shows the check settings and the number of findings they ignore. A document lists the built-page findings that `check` puts at its lines. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and stops where `check` would, with the same message. Without `@contentbit/studio` installed, it exits 2 and prints the install command.

  Breaking changes:

  - The Markdown dashboard moves to `/documents`. It has no link graph, and a document lists no frontmatter links or backlinks, since its built page lists the links in and out.
  - `contentbit studio` has no `--link-resolve` or `--min-section-words`.
  - `startStudio`, `scanProject` and `scanDocument` take `loadSeo`, a function that reads the SEO config, in place of `seoConfig` and `seoConfigPath`, and take no `minSectionWords`. `scanGraph` and the `StudioGraph` type are removed. A `StudioProject` has no `linkGraph`, and a `StudioDocument` has no `linksTo` or `linkedFrom`.

### Patch Changes

- Updated dependencies [e94065e]
- Updated dependencies [e94065e]
  - @contentbit/core@2.0.0-next.0
  - @contentbit/react@2.0.0-next.0
  - @contentbit/blocks@2.0.0-next.0

## 1.0.0

### Major Changes

- f8ae48e: Release Contentbit 1.0 under the documented public compatibility contract.
  Init installs Contentbit packages matching the running CLI, and Studio pins its
  TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. The v1 release candidate guide lists
  the changes from 0.7.2 and the known limitations.

### Patch Changes

- 349774a: Avoid guessing content families and locales from absolute machine paths or paths
  outside the project root. Preserve authored facts and keep sibling-content
  snapshot facts stable when a checkout moves.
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
  - @contentbit/react@1.0.0

## 1.0.0-rc.2

### Patch Changes

- Updated dependencies [287b8e7]
- Updated dependencies [4ef5743]
- Updated dependencies [71a48e9]
  - @contentbit/core@1.0.0-rc.2
  - @contentbit/blocks@1.0.0-rc.2
  - @contentbit/react@1.0.0-rc.2

## 1.0.0-rc.1

### Patch Changes

- 97a7d2a: Stop Studio from serving project files over `/@fs/`: it now serves only its own
  UI and font files, so `--host 0.0.0.0` no longer exposes the project to the
  network, and the CLI warns when `--host` is not a loopback address. Studio
  refreshes and `doctor --watch` reruns now read edited registry, Contentbit
  config, and SEO config modules instead of the first copy loaded.
  `studio --port 0` now listens on a free port chosen by the operating system
  instead of 5173.
- Updated dependencies [aca73ce]
- Updated dependencies [512e1d2]
- Updated dependencies [09c7364]
- Updated dependencies [20e31ca]
- Updated dependencies [0872923]
  - @contentbit/core@1.0.0-rc.1
  - @contentbit/blocks@1.0.0-rc.1
  - @contentbit/react@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- Prepare the v1 release candidate with the documented public compatibility contract.
  Initialize projects with Contentbit packages matching the running CLI, including
  prereleases, and pin Studio's TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. See the v1 release candidate guide for
  installation, changes from 0.7.2, known limitations, and promotion criteria.

### Patch Changes

- 349774a: Avoid guessing content families and locales from absolute machine paths or paths
  outside the project root. Preserve authored facts and keep sibling-content
  snapshot facts stable when a checkout moves.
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
  - @contentbit/react@1.0.0-rc.0

## 0.7.2

### Patch Changes

- @contentbit/core@0.7.2
- @contentbit/blocks@0.7.2
- @contentbit/react@0.7.2

## 0.7.1

### Patch Changes

- @contentbit/core@0.7.1
- @contentbit/blocks@0.7.1
- @contentbit/react@0.7.1

## 0.7.0

### Patch Changes

- 71b5fac: Deepen the project and rendering interfaces: add truthful processed/validated
  document types with strict compile helpers, infer block props and data in React
  renderers, discover shared settings from `contentbit.config.ts`, improve CLI
  help and option validation, and install Studio separately from the lightweight
  base CLI.
- 6c7ba9f: Add cross-document content-integrity findings, a read-only `contentbit adopt`
  workflow for existing Markdown libraries, and `contentbit doctor --watch` for
  local editing feedback.
- Updated dependencies [71b5fac]
- Updated dependencies [6fb2631]
- Updated dependencies [62747b5]
- Updated dependencies [6c7ba9f]
  - @contentbit/core@0.7.0
  - @contentbit/blocks@0.7.0
  - @contentbit/react@0.7.0

## 0.6.1

### Patch Changes

- Bundle internal project-loading utilities so published CLI and Studio packages do not depend on the private `@contentbit/project` workspace package.
  - @contentbit/core@0.6.1
  - @contentbit/blocks@0.6.1
  - @contentbit/react@0.6.1

## 0.6.0

### Minor Changes

- bbf5f77: Add SEO Brief + Doctor V1 with core SEO contracts, planned-page evaluation, `contentbit brief`, automatic doctor SEO findings, light Studio SEO visibility, shared project loading, and reusable core page-facts/link-graph read models.

### Patch Changes

- Updated dependencies [bbf5f77]
  - @contentbit/core@0.6.0
  - @contentbit/project@0.6.0
  - @contentbit/blocks@0.6.0
  - @contentbit/react@0.6.0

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

- Updated dependencies [a1c099f]
- Updated dependencies [a1c099f]
  - @contentbit/core@0.5.0
  - @contentbit/react@0.5.0
  - @contentbit/blocks@0.5.0

## 0.4.2

### Patch Changes

- 0bc308d: Resolve Studio's internal source alias explicitly so the published dashboard can load its routes from installed packages.
  - @contentbit/core@0.4.2
  - @contentbit/blocks@0.4.2
  - @contentbit/html@0.4.2
  - @contentbit/react@0.4.2

## 0.4.1

### Patch Changes

- 7bdd4b8: Guard publishing so package manifests are packed through pnpm and workspace dependencies are rewritten to publishable semver ranges.
- 2890b84: Allow Studio to serve dependency assets hoisted to its workspace root, so monorepo sites can load packaged fonts and other Vite-served files while running the local dashboard. The served file scope is bounded to the Studio package, its workspace root, and the consuming project's working directory.
- Updated dependencies [7bdd4b8]
  - @contentbit/blocks@0.4.1
  - @contentbit/core@0.4.1
  - @contentbit/html@0.4.1
  - @contentbit/react@0.4.1

## 0.4.0

### Minor Changes

- [#15](https://github.com/agonist/contentbit/pull/15) [`efa6ab2`](https://github.com/agonist/contentbit/commit/efa6ab288cc3ec88090777628247a45ff03701ba) Thanks [@agonist](https://github.com/agonist)! - Add `contentbit studio`, a read-only local TanStack Studio for browsing content health, previews, stats, diagnostics, links, backlinks, keywords, and block usage. `contentbit init` now creates a `studio` script for `pnpm studio`.

### Patch Changes

- Updated dependencies []:
  - @contentbit/core@0.4.0
  - @contentbit/blocks@0.4.0
  - @contentbit/html@0.4.0
  - @contentbit/react@0.4.0
