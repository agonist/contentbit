---
'@contentbit/core': minor
'contentbit': minor
---

The built-page reader keeps what page context needs. Each link has its `text`, with the alt of the images inside it. Each heading has the `body` of its section and its `words`, counted as the Markdown outline counts them, the heading included. Each page has the `intro` before its first heading. Section text leaves out code blocks and what the layout renders in header, nav, aside and footer, and a heading there does not end a section. `check --json` page facts include these fields. `@contentbit/core` exports `countWords`, the word count the outline uses.
