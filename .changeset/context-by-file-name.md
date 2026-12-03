---
'contentbit': patch
---

`contentbit context <page>` takes a Markdown file by its name, such as `first-loaf.md`, or by the end of its path, when one file has it. It took a Markdown file only by its path from the current folder, so a file name found nothing unless the frontmatter's `slug` matched it. A name that several files have exits 2 and lists them, and a target that matches nothing suggests a file name too.
