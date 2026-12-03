---
'contentbit': patch
'@contentbit/core': patch
---

Every SEO contract finding about a page has a hint, and the ones about the frontmatter point at line 1 of the Markdown file. `CB_SEO_TYPE_UNKNOWN` is at line 1, and its hint names the page types the SEO config defines. `CB_SEO_PAGE_ID_DUPLICATE` is at line 1, where the key goes. `CB_SEO_SECTION_MISSING` names every heading that counts for the section, and `CB_SEO_BLOCK_REQUIRED` and `CB_SEO_BLOCK_RECOMMENDED` name the block to add. A missing section or block still names the file alone, since the page type does not say where it goes.
