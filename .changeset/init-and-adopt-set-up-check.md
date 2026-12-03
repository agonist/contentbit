---
'contentbit': major
---

`contentbit init` and `contentbit adopt` set a project up for `check` and `context` from its build, and the agent guidance teaches the loop they make. Typed Markdown blocks are opt-in.

`init` installs `contentbit` and writes the Contentbit config, the `content:check` and `content:context` scripts and the agent guidance. It finds the Markdown and the framework's build folder, such as `dist/client` for Astro with the Node or Cloudflare adapter, and writes `site.build`. When a build exists, the config also gets the `links.routes`, `defaultLocale` and `prefixDefaultLocale` that `adopt` proposes. When you run it again, `init` keeps your files and prints the settings that the config lacks. `init` and `agents` write each file to a temporary file next to it and rename it into place, so a run that stops early leaves no file half-written. When the reader of its output stops early, as in `init | head -4`, any command stops quietly and exits 141. `--ci github` writes a GitHub Actions workflow that builds the site and runs `content:check`. `--claude` installs the Claude Code skills and a `CLAUDE.md` that imports `AGENTS.md`, and in a monorepo adds the import to the root `CLAUDE.md` too. `init` and `check` say when a Next.js, TanStack Start or Astro site renders its pages on a server, and how to fix it.

`adopt` proposes `links.routes` from the build folder, or from `--build <folder>`. For each content directory it keeps the URL pattern under which the most files reach a built page. It also proposes `site.build`, `defaultLocale` and `prefixDefaultLocale`, and `--json` carries the routes as `pageRoutes`.

`contentbit agents` and `init` write guidance for one loop: check, read the page context, fix the source, rebuild, and check again, with the project's own scripts and package manager. The `contentbit-author` and `contentbit-audit` skills are version 10. The guidance mentions typed blocks only when the config names a `registry`, and `agents --check` reports it as stale when the scripts or the package manager change.

Breaking changes:

- `init` installs only `contentbit`. `init --blocks` sets up what 1.x `init` set up by default: the block registry, a renderer, Studio, the block guide and the example content. `--target`, `--md`, `--no-page` and `--no-styled` need `--blocks`.
- The `content:check` script that `init` writes runs `contentbit check`, not `contentbit validate`. `init` keeps an existing `content:check` script and prints a note, and writes no `content:links` or `content:doctor` script. Remove the scripts that run removed commands.
- `adopt` has no `--dry-run`, which did nothing, since `adopt` changes no file. It proposes a frontmatter `title` only where one is missing, and no `slug`. `adopt --json` prints a `contentbit.adoption.v2`, where 1.x printed a `contentbit.adoption.v1`. Its finding and proposal paths are relative to the project root, and it has no `dryRun` field.
- The agent guidance that 1.x installed tells agents to run removed commands. Run `contentbit agents` to replace it. `check` warns with `CB_SKILL_DRIFT` while an installed skill is older than version 10.
