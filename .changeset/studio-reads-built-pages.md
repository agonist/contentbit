---
'contentbit': major
'@contentbit/studio': major
---

Studio shows the site the way `check` and `context` see it. It opens on the built pages: the build, the origin, the counts that `check` gives, and every page with its source file, words, links in by placement and findings. A page opens its page context, template findings have their own view, and a panel shows the check settings and the number of findings they ignore. A document lists the built-page findings that `check` puts at its lines. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and stops where `check` would, with the same message. Without `@contentbit/studio` installed, it exits 2 and prints the install command.

Breaking changes:

- The Markdown dashboard moves to `/documents`. It has no link graph, and a document lists no frontmatter links or backlinks, since its built page lists the links in and out.
- `contentbit studio` has no `--link-resolve` or `--min-section-words`.
- `startStudio`, `scanProject` and `scanDocument` take `loadSeo`, a function that reads the SEO config, in place of `seoConfig` and `seoConfigPath`, and take no `minSectionWords`. `scanGraph` and the `StudioGraph` type are removed. A `StudioProject` has no `linkGraph`, and a `StudioDocument` has no `linksTo` or `linkedFrom`.
