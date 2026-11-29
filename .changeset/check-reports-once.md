---
'contentbit': major
---

`contentbit check` reports each problem once. For a Markdown file with a built page, the built page reports duplicate titles and descriptions, several h1 headings and links to missing `.md` files, so `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_H1_MULTIPLE` and `CB_MARKDOWN_LINK_UNRESOLVED` no longer appear for that file in `content.findings`. A Markdown file with no built page keeps them, and so does a run with no build folder. `CB_PAGE_H1_MULTIPLE` names the page's second h1 as its `target`, and points at its line when the Markdown writes it as a `#` heading.
