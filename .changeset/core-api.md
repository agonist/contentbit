---
'@contentbit/core': major
---

`@contentbit/core` drops the link index API that `contentbit links` used and the Markdown checks that guessed at the built page, and gains the types of the new Contentbit config sections.

`ContentbitConfig` gains `site`, a `ContentbitSiteConfig`, and `check`, a `ContentbitCheckConfig` built from `CheckSeverity` and `CheckIgnoreEntry`. Its `content` is optional. The link options take `prefixDefaultLocale`. Core exports `normalizeRoute` and `contentPageUrlResolver`, which read `links.routes` as `check` does, and `countWords` and `closest`. `scanContentProject` takes `isUnpublished`, and `createSeoBrief` takes one of the evaluation's pages as well as a key or slug.

Breaking changes:

- `@contentbit/core` no longer exports `buildLinkIndex`, `validateLinks`, `serializeLinkIndex`, `aliasReplacementsForPage`, `linkGraphSummary` or `DEFAULT_MIN_SECTION_WORDS`, or the `SerializedLinkIndex` and `LinkAliasEntry` types. A `LinkIndex` has no `aliases` or `aliasEntries`. `scanContentProject` still returns the link index and its diagnostics.
- `scanContentProject` takes no `minSectionWords` and reports no `CB_THIN_SECTION` or `CB_BLOCKLESS_DOCUMENT`. `scanContentIntegrity` and `scanContentProject` report no `CB_H1_MISSING`, `CB_INTERNAL_URL_UNRESOLVED` or `CB_MARKDOWN_ANCHOR_UNRESOLVED`.
- `evaluateSeoProject` takes no `linkIndex` and reports no `CB_SEO_LINK_REQUIRED`, `CB_SEO_OUTGOING_LINKS_MIN` or `CB_SEO_INCOMING_LINKS_MIN`. An `SeoPage` has no `linkedFrom`.
- An `SeoBrief` is a `contentbit.seo.brief.v2`. It has no `findings`, its `target` and `relatedPages` are `SeoBriefPage`s, and its `requiredLinksTo` holds the page type's links only. `formatSeoBriefMarkdown` prints no intent or keywords.
