---
'contentbit': patch
'@contentbit/core': patch
---

A page with no key and no slug gets an SEO page id from its path from the project root, such as `content/fr/pain.md:fr`, not from its absolute path. Studio's brief showed the absolute path as the Page ID, and `context` showed it in the related pages of a contract when that page has no title. `evaluateSeoProject` builds the id from `root` when it is given, as `scanContentProject` does.
