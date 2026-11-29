---
'contentbit': minor
'@contentbit/core': minor
---

`contentbit context` gives an agent the context of a built page before it writes or audits one. It prints what the page serves, what its source document declares, its intro, and each heading with its section text and word count. It lists every link from another page with its text and its placement, `content` or `layout`, and every link out with where it resolves. It adds the page's findings and Markdown findings, and the SEO contract when the SEO config gives the page a type. The target is a page path or URL, a Markdown file, or a page key or slug. Without a target, `context` prints the site: every built page with its declared primary keyword and its links in, the primary keywords that several pages declare, the indexable pages that no content link reaches, and the template findings. `--json` prints `contentbit.page-context.v1` or `contentbit.site-context.v1`.

`check --json` no longer carries the rendered page facts: each entry of `pages` keeps `path`, `file` and `source`, and `context --json` carries the facts. Built pages count their words: `words` is the intro plus every content heading and its section. `@contentbit/core` exports `closest`, the did-you-mean match its hints use. `createSeoBrief` also takes one of the evaluation's SEO pages, so a caller that holds the page gets its brief even when another page shares its slug.
