---
'contentbit': patch
'@contentbit/core': patch
---

`CB_SEO_TYPE_MISSING` points at line 1 of the Markdown file, as the other frontmatter findings do, and its hint says where a page type comes from: `type` in the frontmatter, a `pages` entry of the SEO config, or a `pageDefaults` entry whose `pathPrefix` holds the file. It named the file alone, with no hint.
