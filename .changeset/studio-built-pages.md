---
'contentbit': minor
'@contentbit/studio': minor
---

Studio shows the site the way `check` and `context` see it, read through the same loader. It opens on the built pages: the build, the origin, the error and warning counts `check` gives, and every page with its source file, words, links in by placement and findings, with the unlinked pages and the primary keywords several pages declare. A page opens its context, as `contentbit context <page>` prints it: what it serves, what its source declares, its outline with each section's words, its links in and out with placement, its findings, its Markdown findings and its contract. Template findings have their own view, each with every page it affects. The Markdown dashboard moves to `/documents`; its findings now leave out what a built page reports, as `check` does, and a document links to its built page. `contentbit studio` takes `--build` and `--origin`, starts on a build with no Markdown, and without a build says how to make one. It reads the site once before it starts, so it stops where `check` would, with the same message.
