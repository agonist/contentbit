---
'contentbit': major
---

`contentbit context` replaces `contentbit links`, `stats`, `snapshot` and `brief`. It prints what an agent needs before it writes or audits a page, read from the built pages.

`contentbit context <page>` prints the page context: what the built page serves, what its source document declares, the outline of its content with each section's text and word count, every link in and out with its placement, its findings, and its SEO contract. The intro and the sections add up to the page's word count. A link's placement is `content` in the page content outside its header, nav, aside and footer landmarks, and `layout` anywhere else. The target is a page path or URL, a Markdown file, or a page key or slug. A key that the SEO config plans before its Markdown file exists prints the planned page's declared facts and the contract of its type. Without a target, `context` prints the site context: every built page with its declared primary keyword and its links in, the primary keywords that several pages declare, the unlinked pages and the template findings. `--json` prints `contentbit.page-context.v1` or `contentbit.site-context.v1`. When the SEO config is invalid, `context` names its problems first.

Breaking changes:

- `contentbit links`, `stats`, `snapshot` and `brief` exit 2 and name what replaced them. `context` lists every page's links in and out, gives each page's outline and words, prints the site as JSON with `--json`, and carries a page's SEO brief as its contract.
- `context` reads the build folder, as `check` does, so build the site first. It takes `--build`, `--origin`, `--seo-config`, `--no-seo` and `--json`. It reads the registry and the link resolver fields from the Contentbit config, in place of `--registry`, `--no-generic-blocks`, `--link-resolve`, `--key-field`, `--slug-field`, `--locale-field` and `--default-locale`. `snapshot --revision`, `stats --no-validate` and `links --out` have no replacement.
- Nothing writes `.contentbit/link-index.json` any more, and `links --fix` has no replacement. An alias in `linksTo` still resolves to its page, and `validate` still reports a target that no page has.
- `snapshot` printed a `contentbit.project-snapshot.v1`. `context --json` prints a `contentbit.site-context.v1`, which is a different format.
- The page context's `contract` is a `contentbit.seo.brief.v2`, where `brief --json` printed a `contentbit.seo.brief.v1`. It has no `findings`, since the page's findings are in `findings` and `contentFindings`. Its `requiredLinksTo` holds the page type's links only, not the frontmatter `linksTo`, and its `relatedPages` are the pages of the same type. `target` and each related page keep `id`, `source`, `path`, `key`, `slug`, `locale`, `title` and `type`.
