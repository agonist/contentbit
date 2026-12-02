---
'contentbit': patch
---

`check`, `context` and Studio leave a docs theme's table of contents, breadcrumbs, edit link, last-updated date and pagination out of a built page's content, so they no longer add to its words, its outline or its content links. On a Docusaurus or Fumadocs page, where the table of contents sits in `main` beside the page's `article`, the page content is that `article` when it holds the `h1`. A `footer` is layout wherever it sits, as Starlight and Docusaurus put the edit link and pagination in a `footer` inside `main` or the `article`. A link outside the page content, such as a skip link or the breadcrumbs that Nextra renders around `main`, is a layout link, so it no longer counts toward a link contract or makes a page linked.
