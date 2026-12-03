---
'contentbit': patch
---

`contentbit agents` leaves `AGENTS.md` alone when its block is already up to date, and prints `unchanged:` for it. It rewrote the file and printed `updated:` on every run.

`contentbit adopt` proposes `links.resolve` only when the Markdown files call for another mode than the default.
