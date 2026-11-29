---
'@contentbit/core': minor
'contentbit': minor
---

The built-page reader keeps what page context needs. Each link has its `text`: its visible text with the alt of the images inside it, or its `aria-label` when that is empty. Each heading has the `body` of its section and its `words`: core's `countWords` over the heading and its body. Unlike the Markdown outline, they count inline code and URLs shown as link text. Each page has the `intro` before its first heading. Section text leaves out code blocks and what the layout renders in header, nav, aside and footer, and a heading there does not end a section. `check --json` page facts include these fields. `@contentbit/core` exports `countWords`, the word count the outline uses.
