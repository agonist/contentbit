---
'contentbit': major
'@contentbit/core': major
---

`contentbit context` replaces `contentbit links`, `stats`, `snapshot` and `brief`. Running one of them exits 2 and names what replaced it: `context` lists every page's links in and out, gives each page's outline and words, prints the site as JSON with `--json`, and carries a page's SEO brief as its contract. Nothing writes `.contentbit/link-index.json` any more, and `links --fix` has no replacement: an alias in `linksTo` still resolves to its page, and `validate` still reports a target that no page has. `contentbit init` writes a `content:context` script in place of `content:links`. The agent instructions and the `contentbit-author` and `contentbit-audit` skills, now versions 8 and 9, send agents to `context` before they write or audit a page. Run `contentbit agents` to refresh them.

For a Markdown file with a built page, `contentbit check` counts the SEO config's `requiredLinksTo`, `minOutgoingLinks` and `minIncomingLinks` on the built pages: content links between built pages, not links in the header, nav, aside or footer. It reports `CB_PAGE_LINK_REQUIRED`, `CB_PAGE_OUTGOING_LINKS_MIN` and `CB_PAGE_INCOMING_LINKS_MIN`, warnings that `--strict-seo` fails on, in place of `CB_SEO_LINK_REQUIRED`, `CB_SEO_OUTGOING_LINKS_MIN` and `CB_SEO_INCOMING_LINKS_MIN`. A required link names a page by key, then by slug, in the page's own locale when it has one. A file with no built page, and a run with no build folder, keep the Markdown findings, which count frontmatter `linksTo`.

`@contentbit/core` no longer exports `buildLinkIndex`, `validateLinks`, `serializeLinkIndex`, `aliasReplacementsForPage` or `linkGraphSummary`, or the `SerializedLinkIndex` and `LinkAliasEntry` types, and a `LinkIndex` has no `aliases` or `aliasEntries`. `scanContentProject` still returns the link index and its diagnostics. The SEO brief's link acceptance checks now say what the document must link to, not which frontmatter field lists it.
