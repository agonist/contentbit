---
'contentbit': minor
---

`contentbit init` sets a project up for `check`. It finds the build folder where the framework writes it, or where `check` detects one, and writes `site.build` only when `check` would not find that folder by itself, such as Eleventy's `_site`. When a build already exists, the new config gets the `links.routes`, `defaultLocale` and `prefixDefaultLocale` that `adopt` proposes for the Markdown in `content/`. With no build, it gets no routes, and the next steps say to build the site and run `contentbit adopt`. `--ci github` writes `.github/workflows/contentbit.yml`, which installs with the project's package manager, runs the `build` script and then `content:check`. It never overwrites a workflow file and prints the steps instead. The next steps now run in order: build, `check`, then `context`. In a project whose `content/` already holds Markdown, `init` adds no example content or example page, and the Astro example page now has a title and a description.
