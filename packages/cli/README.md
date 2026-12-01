# contentbit

An SEO content check for agents. `contentbit check` reads the HTML your build
wrote and reports SEO and link problems before you deploy, each one pointed at
a Markdown line, a shared template element, or a page. `contentbit context`
gives an agent a page's context, or the whole site's.

```bash
npx contentbit@latest init    # finds the build and attaches Markdown to its pages
npm run build
contentbit check              # exits 1 on errors, so it can fail CI
contentbit context            # every built page, its keyword and its links in
contentbit context /blog/my-post/
```

| Command | What it does |
| --- | --- |
| `init` | Set a project up for `check` and `context`. `--ci github` writes the CI workflow. |
| `adopt` | Propose page routes from an existing build, changing no file. |
| `check` | Report SEO and link problems on the built pages and the Markdown. `--json` for agents and CI. |
| `context` | Print what a built page or the site serves, says and links. |
| `studio` | Browse the built pages, their context and findings locally (needs `@contentbit/studio`). |
| `validate`, `render`, `instructions`, `docs` | Work with typed Markdown blocks, which are opt-in. |
| `agents` | Install or refresh the coding-agent guidance. |

Settings live in `contentbit.config.ts`. Requires Node 22.18 or later.

Docs: [contentbit.dev/docs](https://contentbit.dev/docs) ·
[CLI reference](https://contentbit.dev/docs/reference/cli) ·
[Upgrade from 1.x](https://contentbit.dev/docs/guides/upgrade)
