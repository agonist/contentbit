---
'contentbit': patch
'@contentbit/core': patch
---

A finding about a value that another Markdown file has too names that file by its path from the project root, as every other path `check`, `context`, `adopt`, `validate` and Studio print. `CB_TITLE_DUPLICATE`, `CB_DESCRIPTION_DUPLICATE`, `CB_SEO_PAGE_ID_DUPLICATE`, `CB_SLUG_DUPLICATE`, `CB_KEY_DUPLICATE` and `CB_ALIAS_CONFLICT` named it by its absolute path, in the text output and in `--json`: `title "Bread" also appears in /home/me/site/content/bread.md` is now `title "Bread" also appears in content/bread.md`.

`scanContentProject` takes `root`, the project root, and names another file by its path from there. `scanContentIntegrity` and `evaluateSeoProject` take `root` as well. Without it, a message names the file by the path it was given.
