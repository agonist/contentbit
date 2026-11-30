# Release checklist

The gates to run before publishing contentbit packages and starters. CI runs
the same core gates, but doing them locally catches release drift before a PR
waits on Actions.

## Package gates

```bash
pnpm check
```

`check` is the authoritative package gate. It verifies synchronized package and
standalone-starter manifest/lockfile versions, lint and formatting, builds,
tests, packed package manifests, both complete starter gates, and isolated
consumer checks using newly packed artifacts.

After publishing a new package version, update the standalone consumers and
their lockfiles before changing starter code:

```bash
pnpm starter:sync <published-version>
```

This is deliberately post-publication: release PRs cannot install the package
version they are preparing to publish. Starter synchronization accepts
published prerelease versions and pins them exactly; stable versions retain
their `^x.y.z` ranges.

Before a major release, review the
[compatibility promise](https://contentbit.dev/docs/reference/compatibility)
and write upgrade notes for the intentional changes, as
[Upgrade from 1.x](https://contentbit.dev/docs/guides/upgrade) does for 2.0.

## Candidate package gates

To build the publishable packages and test their tarballs independently:

```bash
pnpm check:packed
```

After an existing full build, use `pnpm test:packed` to skip rebuilding. CI runs
this after `pnpm check:packages`. The gate copies the standalone Astro and
TanStack projects into an OS temporary directory, preserves their lockfiles as
the dependency baseline, and overrides every Contentbit dependency with a fresh
tarball. Only those temporary lockfiles change.

It runs both complete starter checks, initializes and builds a fresh Next.js
`src/app` consumer, and checks the installed Studio dashboard, graph, and document
previews. TanStack previews must use the copied styled renderers. Each consumer
asserts that its installed entry points match the candidate build. Temporary
projects and local servers are removed when the checks finish.

The Next.js consumer exercises init's actual package installation against a
temporary local registry serving the candidate tarballs. Third-party packages
still resolve from npm. To keep the isolated projects for visual inspection,
run `pnpm test:packed --keep`, open Studio from a retained consumer directory,
and remove the printed temporary directory when finished.

The gate needs registry access for third-party dependencies and permission to
listen on a local port. It never publishes packages.

## Release candidates

Prerelease state lives in `.changeset/pre.json` with the `rc` tag. The normal
release workflow runs `pnpm release`, including the full `pnpm check` gate,
before Changesets publishes. Never publish a candidate with `--tag latest`.

After a candidate is published:

1. Check `npm view <package> dist-tags --json` for all six public packages:
   `rc` must point to the candidate and `latest` must still point to the stable
   version. Verify each candidate's declared Contentbit dependencies match.
2. Install the candidate in a new project with npm, and upgrade an existing
   project with pnpm. Validate, build, and visually inspect Studio and the
   rendered example. These registry checks complement the prepublication
   tarball tests.

   ```bash
   npx contentbit@<candidate> init --seo
   pnpm add --save-exact @contentbit/core@<candidate> @contentbit/blocks@<candidate> @contentbit/react@<candidate>
   pnpm add --save-exact --save-dev contentbit@<candidate> @contentbit/studio@<candidate>
   ```

   For Astro, replace `@contentbit/react` with `@contentbit/astro` at the same
   version.
3. To update the repository's standalone consumers, run
   `pnpm starter:sync <candidate>` and `pnpm check:starters`. Commit both
   manifests and lockfiles together.
4. Record regressions as GitHub issues, including the package version,
   framework, Node version, reproduction, and expected behavior. Add a
   changeset for each fix and run `pnpm version:packages` to prepare the next
   candidate.

Promote a candidate only when it passes all release gates, fresh npm and pnpm
installs select matching packages, manual preview checks pass, and reported
release-blocking regressions are resolved. Confirm the compatibility page and
the upgrade notes describe the final candidate.

To promote, exit prerelease mode with `pnpm exec changeset pre exit`, then run
`pnpm version:packages`. Review the resulting stable versions and changelogs,
rerun `pnpm check`, and publish through the normal release workflow. Verify
`latest` points to the new version, then run `pnpm starter:sync <version>` and
the starter gates.

## Starter gates

Run each starter from its own directory because each is intentionally standalone:

```bash
cd starter/astro
pnpm install --frozen-lockfile
pnpm check
```

```bash
cd starter/tanstack
pnpm install --frozen-lockfile
pnpm check
```

The smoke checks assert the `/blog` and `/blog/{slug}` demo, contentbit metadata,
keyword usage, generated backlinks, first-run script names, contentbit dependency
versions, and starter build output. They are not a replacement for visual
review, but they catch broken demo wiring quickly.

For visual review, run `pnpm studio` in the starter and open
`http://localhost:4377`, then stop the server before continuing.

## After 2.0 is published

The starters install the published CLI, which has no `check` or `context`
command before 2.0. Their `check` script runs `validate` without `check`, and
the Astro starter's `content:context` script waits for 2.0. The packed checks
run the candidate's `check` on their build.

After 2.0 is published, run `pnpm starter:sync <version>`, then add
`contentbit check` after the build to both starters and to
`scripts/starter-smoke.mjs`. The TanStack starter renders on the server, so its
build has no HTML pages for `check` or `context` to read.

## Content and docs

- Regenerate docs artifacts after docs changes with `pnpm --filter @contentbit/site prebuild`.
- Confirm internal-link docs cover the active locale strategy when changing
  resolver behavior.
- Keep starter article keywords present in the article body, not only in
  frontmatter.
- When changing Astro rendering behavior, confirm the prose path still belongs to
  Astro/Sätteri and contentbit remains the block validation/rendering layer.
