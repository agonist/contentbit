# @contentbit/studio

The local read-only dashboard of [contentbit](https://contentbit.dev), the SEO
content check for agents.

Studio is launched by the `contentbit` CLI, which starts only the Studio of
its own version. Install the same version as `contentbit`:

```bash
pnpm add -D @contentbit/studio
contentbit studio
```

`contentbit.config.ts` supplies the content glob, registry, and build folder.
Explicit globs and flags still override it for one invocation.

`contentbit init --blocks` adds a shorter script:

```bash
pnpm studio
```

Studio reads the site the way `contentbit check` and `contentbit context` do:
the build folder, the Markdown attached to its pages, and the findings of both.
It opens a localhost TanStack Start + shadcn dashboard with:

- every built page with its source file, words, links in, and findings
- each page's context: what it serves, its outline with words, its links in
  and out with placement, its findings, and its contract
- the template findings, each with the pages it affects
- document search, filters, and sortable file table
- block usage and keyword coverage
- document previews, source, stats, outgoing links, backlinks, keywords, and
  findings

A site with no Markdown gets every built-page view, and a project with no build
gets the document views and the command that builds the site.

Studio automatically loads React block components from the registry folder when
it finds `components.tsx`, `components.ts`, `preview.tsx`, `preview.ts`,
`renderers.tsx`, or `renderers.ts`. If you installed the shadcn pack, Studio
also looks for copied `components/content-blocks/content-renderer.tsx` files and
uses their exported `styledComponents`.

Studio is intentionally read-only. It does not edit source files.

CLI options:

```bash
contentbit studio <globs...> \
  --build ./dist \
  --origin https://example.com \
  --registry ./blocks/registry.ts \
  --port 4377 \
  --host 127.0.0.1 \
  --no-generic-blocks \
  --no-open
```

The CLI binds `127.0.0.1` by default, starts at port `4377` and lets Vite choose
the next free port, and opens the browser unless `--no-open` is passed.
`--port 0` picks any free port. The CLI warns when `--host` is not a loopback
address, because Studio is then reachable from your network.
Studio loads the generic block definitions by default; pass `--no-generic-blocks`
when your registry should own the full block set.

Docs: [Content Studio](https://contentbit.dev/docs/guides/studio)
