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
`src/app` consumer, and checks the installed Studio's built pages, document
dashboard and document previews. TanStack previews must use the copied styled
renderers. Each consumer asserts that its installed entry points match the
candidate build. Temporary projects and local servers are removed when the
checks finish.

The Next.js consumer exercises init's actual package installation against a
temporary local registry serving the candidate tarballs. Third-party packages
still resolve from npm. To keep the isolated projects for visual inspection,
run `pnpm test:packed --keep`, open Studio from a retained consumer directory,
and remove the printed temporary directory when finished.

The gate needs registry access for third-party dependencies and permission to
listen on a local port. It never publishes packages.

## Prereleases on `next`

`v2` is in Changesets pre mode with the `next` tag (`.changeset/pre.json`).
Each push to `v2` makes the release workflow open or update a "Version
Packages (next)" pull request into `v2`. Merging it publishes the new
`2.0.0-next.N` versions under `next`, through the full `pnpm check` gate.
Outside `main`, `pnpm release` refuses to publish unless pre mode is on with
the `next` tag, every public package has a `next` prerelease version, and npm
has a stable `latest` of each (`scripts/require-release-tag.mjs`). Never
publish by hand.

contentbit.dev serves the 1.x site until 2.0.0, so the 2.0 docs keep
`contentbit@latest`. Point testers at `contentbit@next` and at the docs in
`site/content/docs` on `v2`.

Before merging the version pull request:

1. Run `pnpm check:packed` on its branch.
2. Read the versions it writes. The six public packages share one
   `2.0.0-next.N` version. `@contentbit/built-site` and `@contentbit/project`
   stay private: the CLI and Studio bundle them.

After it publishes:

1. Check `npm view <package> dist-tags --json` for all six public packages:
   `next` must point to the prerelease and `latest` must still point to 1.x.
2. Try the 2.0 product from the registry on a site that builds to static
   HTML: once with npm in a project new to contentbit, once with pnpm in a
   project on 1.x. When npm says "No matching version" for the new
   prerelease, its cache is stale: pass `--prefer-online`.

   ```bash
   npx contentbit@next init
   npm run build
   npm run content:check
   npm run content:context
   npx contentbit context <page path>
   npm install -D @contentbit/studio@next
   npx contentbit studio --no-open
   ```

   `init` must find the build and attach the Markdown to its pages, and install
   packages at its own version. `check` must name the build, its pages and the
   origin, and point each finding at a Markdown line, a template element or a
   page. Plant a broken link in a Markdown file, a nav link to a missing page
   and a page without a description, rebuild, and see each one reported at its
   Markdown line, at `nav a` and at its Markdown file. `context` must list
   every built page, and `context <page path>` must print the page's outline,
   links and findings. Studio must answer `curl localhost:4377/api/site` with
   the built pages.

   Set the 1.x project up with `pnpm dlx contentbit@1.0.0 init`, then follow
   [Upgrade from 1.x](https://github.com/agonist/contentbit/blob/v2/site/content/docs/guides/upgrade.mdx)
   step by step, with every contentbit package at the same `next` version.
   `contentbit.dev` serves the 1.x docs until 2.0.0, so it has no such page.
   Open `pnpm run studio` and look at the built pages.
3. Record regressions as GitHub issues, including the package version,
   framework, Node version, reproduction, and expected behavior. Add a
   changeset for each fix: the next version pull request prepares the next
   prerelease.

## Release 2.0.0

Promote the last prerelease when it passes all release gates, fresh npm and
pnpm installs from `next` work, and the release-blocking regressions are
fixed. Before you do:

- Confirm that the 2.0.0 entry of `site/content/docs/changelog.mdx`, the
  compatibility page and the upgrade guide describe the final prerelease.

Then:

1. On a branch from `v2`, run `pnpm exec changeset pre exit`, commit, and open
   the pull request into `main`. Exiting pre mode on `v2` itself would make its
   workflow open a stable version pull request that `pnpm release` then
   refuses to publish.
2. Merge it. Cloudflare builds and deploys the 2.0 site from `main`, as the
   Worker that `wrangler.jsonc` describes, with the redirects in
   `site/public/_redirects`. Its install lines say `contentbit@latest`, which
   stays 1.x until step 3, so do step 3 right away.
3. The release workflow on `main` opens a "Version Packages" pull request.
   Review the 2.0.0 versions and changelogs, and merge it to publish to
   `latest`.
4. Check `npm view <package> dist-tags --json`: `latest` must point to 2.0.0
   for all six packages. Repeat the registry check above with
   `contentbit@latest`.
5. Change the GitHub repository description, which still says "Build
   programmatic SEO pages that stay consistent.", to the 2.0 story:

   ```bash
   gh repo edit agonist/contentbit --description "An SEO content check for agents: catch SEO mistakes before you deploy."
   ```

6. On contentbit.dev, `curl -sI` a few of the old doc URLs in
   `site/public/_redirects` and expect a 301 to their new page. Check that
   `/setup.md` and `/docs/guides/check/` return 200.
7. Update the starters, as [After 2.0 is published](#after-20-is-published)
   says.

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

A starter's `check` lints, type-checks and builds it, runs `contentbit check`
on the build, then the smoke checks. They assert the `/blog` and `/blog/{slug}`
demo, contentbit metadata, keyword usage, the links between the demo articles,
the script names, one version for every contentbit package, and the built
pages, which the TanStack starter prerenders to `dist/client`. They are not a
replacement for visual review, but they catch broken demo wiring quickly.

For visual review, run `pnpm studio` in the starter and open
`http://localhost:4377`, then stop the server before continuing.

## After 2.0 is published

The starters pin the prerelease that `pnpm starter:sync` last wrote, such as
`2.0.0-next.0`. Their `content:check` script runs `contentbit check` after the
build, and both have a `content:context` script. The packed checks also run
the candidate's `check` on their build.

After 2.0.0 is published, run `pnpm starter:sync 2.0.0` so the starters
install it with `^2.0.0` ranges, then run the starter gates.

## Content and docs

- Regenerate docs artifacts after docs changes with `pnpm --filter @contentbit/site prebuild`.
- Confirm internal-link docs cover the active locale strategy when changing
  resolver behavior.
- Keep starter article keywords present in the article body, not only in
  frontmatter.
- When changing Astro rendering behavior, confirm the prose path still belongs to
  Astro/Sätteri and contentbit remains the block validation/rendering layer.
