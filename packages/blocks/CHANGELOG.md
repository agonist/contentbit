# @contentbit/blocks

## 2.0.0

### Major Changes

- e94065e: This package has no changes of its own. Contentbit packages share one version, so move it to 2.0 with the other Contentbit packages.

### Patch Changes

- Updated dependencies [e94065e]
- Updated dependencies [3140615]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0

## 2.0.0-next.2

### Patch Changes

- Updated dependencies [3140615]
- Updated dependencies [83b896b]
- Updated dependencies [dd26836]
- Updated dependencies [91acc63]
  - @contentbit/core@2.0.0-next.2

## 2.0.0-next.1

### Patch Changes

- Updated dependencies [f49c869]
  - @contentbit/core@2.0.0-next.1

## 2.0.0-next.0

### Major Changes

- e94065e: This package has no changes of its own. Contentbit packages share one version, so move it to 2.0 with the other Contentbit packages.

### Patch Changes

- Updated dependencies [e94065e]
  - @contentbit/core@2.0.0-next.0

## 1.0.0

### Major Changes

- f8ae48e: Release Contentbit 1.0 under the documented public compatibility contract.
  Init installs Contentbit packages matching the running CLI, and Studio pins its
  TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. The v1 release candidate guide lists
  the changes from 0.7.2 and the known limitations.

### Patch Changes

- 71a48e9: Use the project's zod instead of installing a separate copy. `@contentbit/core`
  and `@contentbit/blocks` now declare zod `^4.0.0` as a peer dependency. Before,
  a project whose zod resolved to a different version than Contentbit's own copy
  got a TypeScript error on every block schema in its registry, such as
  "missing the following properties from type 'ZodType': validate,
  validateAsync". Projects created with `contentbit init` already depend on zod.
  Other projects that define blocks should add zod 4 to their own dependencies.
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

## 1.0.0-rc.2

### Patch Changes

- 71a48e9: Use the project's zod instead of installing a separate copy. `@contentbit/core`
  and `@contentbit/blocks` now declare zod `^4.0.0` as a peer dependency. Before,
  a project whose zod resolved to a different version than Contentbit's own copy
  got a TypeScript error on every block schema in its registry, such as
  "missing the following properties from type 'ZodType': validate,
  validateAsync". Projects created with `contentbit init` already depend on zod.
  Other projects that define blocks should add zod 4 to their own dependencies.
- Updated dependencies [287b8e7]
- Updated dependencies [4ef5743]
- Updated dependencies [71a48e9]
  - @contentbit/core@1.0.0-rc.2

## 1.0.0-rc.1

### Patch Changes

- Updated dependencies [aca73ce]
- Updated dependencies [512e1d2]
- Updated dependencies [09c7364]
- Updated dependencies [20e31ca]
- Updated dependencies [0872923]
  - @contentbit/core@1.0.0-rc.1

## 1.0.0-rc.0

### Major Changes

- Prepare the v1 release candidate with the documented public compatibility contract.
  Initialize projects with Contentbit packages matching the running CLI, including
  prereleases, and pin Studio's TanStack dependencies to the tested versions.

  Upgrade all Contentbit packages together. See the v1 release candidate guide for
  installation, changes from 0.7.2, known limitations, and promotion criteria.

### Patch Changes

- Updated dependencies [3bf64e8]
- Updated dependencies [349774a]
- Updated dependencies [a6bd933]
- Updated dependencies
  - @contentbit/core@1.0.0-rc.0

## 0.7.2

### Patch Changes

- @contentbit/core@0.7.2

## 0.7.1

### Patch Changes

- @contentbit/core@0.7.1

## 0.7.0

### Minor Changes

- 71b5fac: Deepen the project and rendering interfaces: add truthful processed/validated
  document types with strict compile helpers, infer block props and data in React
  renderers, discover shared settings from `contentbit.config.ts`, improve CLI
  help and option validation, and install Studio separately from the lightweight
  base CLI.

### Patch Changes

- Updated dependencies [71b5fac]
- Updated dependencies [6fb2631]
- Updated dependencies [62747b5]
- Updated dependencies [6c7ba9f]
  - @contentbit/core@0.7.0

## 0.6.1

### Patch Changes

- @contentbit/core@0.6.1

## 0.6.0

### Patch Changes

- Updated dependencies [bbf5f77]
  - @contentbit/core@0.6.0

## 0.5.0

### Minor Changes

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

## 0.4.2

### Patch Changes

- @contentbit/core@0.4.2

## 0.4.1

### Patch Changes

- 7bdd4b8: Guard publishing so package manifests are packed through pnpm and workspace dependencies are rewritten to publishable semver ranges.
- Updated dependencies [7bdd4b8]
  - @contentbit/core@0.4.1

## 0.4.0

### Patch Changes

- Updated dependencies []:
  - @contentbit/core@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [[`3739eea`](https://github.com/agonist/contentbit/commit/3739eea3362c764f703a42bfb57773f827cc721e)]:
  - @contentbit/core@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [[`233245b`](https://github.com/agonist/contentbit/commit/233245b08e07d488861c9345047cf75888710d40), [`3c57e88`](https://github.com/agonist/contentbit/commit/3c57e884ab41f7f1a668c06e248dffc48439f80b)]:
  - @contentbit/core@0.2.0
