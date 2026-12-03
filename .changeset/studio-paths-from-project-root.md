---
'contentbit': patch
'@contentbit/studio': patch
---

Studio gives every path from the project root, as the CLI does. Its SEO brief, in the JSON view, Copy JSON and Download JSON, named the page and its related pages by their absolute paths, such as `/home/me/site/content/fr/pain.md`; they are now `content/fr/pain.md`, ready to paste to an agent. Every response of Studio's API does the same for its files, findings, build folder and page sources, and a document's address in Studio is `/document?path=content/fr/pain.md`. A path outside the project root, such as a build folder passed with `--build ../other/dist`, stays absolute.
