<p align="center">
  <a href="https://www.npmjs.com/package/contentbit"><img src="https://img.shields.io/npm/v/contentbit?label=contentbit&color=10b981" alt="contentbit npm version" /></a>
  <a href="https://www.npmjs.com/package/contentbit"><img src="https://img.shields.io/npm/dm/contentbit?label=downloads&color=0f766e" alt="contentbit monthly downloads" /></a>
  <a href="https://github.com/agonist/contentbit/actions/workflows/ci.yml"><img src="https://github.com/agonist/contentbit/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D22.18-339933" alt="Node >=22.18" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
</p>

# contentbit

**An SEO content check for agents.**

`contentbit check` reads the HTML your build wrote and reports SEO and link
problems before you deploy, each one pointed at a Markdown line, a shared
template element, or a page. `contentbit context` gives an agent a page's
context, or the whole site's, before it writes or fixes anything.

It works on any site that builds to static HTML: Astro, a Next.js static
export, Eleventy, or any folder of HTML.

## Quick start

From the root of the site:

```bash
npx contentbit@latest init    # finds the build and attaches Markdown to its pages
npm run build
npm run content:check         # SEO and link problems on the built pages
npm run content:context       # the site's pages and links, for an agent
```

```text
Built-page findings
  error CB_LINK_PAGE_MISSING  nav a on 5 pages: / (/about/), /blog/ (/about/), /blog/baking/ (/about/) and 2 more
  error CB_LINK_ANCHOR_MISSING  1 finding on 1 page
     content/blog/proofing.md:16:53  The link /blog/shaping/#pre-shape points to an id that /blog/shaping/ does not have.
```

`check` exits 1 on errors, so the same script fails a CI job. `init --ci github`
writes the workflow. [Get started](https://contentbit.dev/docs) walks through
it on a small blog.

## What else it does

- `contentbit adopt` proposes page routes from an existing build, changing no file.
- SEO contracts give each page type the links and sections it needs, and
  `contentbit context <page>` prints them for the agent.
- `contentbit studio` browses the built pages, their context and their findings
  locally.
- Typed Markdown blocks, such as `:::comparison` or `:::faq`, are opt-in. They
  validate against a schema and render through React, Astro, or plain Markdown.

## Packages

| Package                                                                  | Purpose                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| [`contentbit`](https://www.npmjs.com/package/contentbit)                 | The CLI: `init`, `adopt`, `check`, `context`    |
| [`@contentbit/core`](https://www.npmjs.com/package/@contentbit/core)     | Config, SEO contracts, and typed Markdown blocks |
| [`@contentbit/studio`](https://www.npmjs.com/package/@contentbit/studio) | The local read-only dashboard                   |
| [`@contentbit/blocks`](https://www.npmjs.com/package/@contentbit/blocks) | Generic typed blocks                            |
| [`@contentbit/react`](https://www.npmjs.com/package/@contentbit/react)   | React renderer for typed blocks                 |
| [`@contentbit/astro`](https://www.npmjs.com/package/@contentbit/astro)   | Astro renderer for typed blocks                 |

## Docs

[contentbit.dev/docs](https://contentbit.dev/docs): guides, the CLI reference,
every finding code, and the [upgrade guide from 1.x](https://contentbit.dev/docs/guides/upgrade).
For agents: [llms.txt](https://contentbit.dev/llms.txt).

## Development

```bash
pnpm install
pnpm -r build
pnpm -r test
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the repo layout and the release
process.

## License

[MIT](./LICENSE)
