---
'contentbit': patch
---

`check`, `context`, `adopt` and `validate` print every path relative to the project root when they run from another folder too, as they do from the root and in `--json`. Run from a subfolder such as `content/`, a finding at a file outside that folder showed its absolute path, `at /home/me/site/content/bread.md`, and a file inside it showed its path from the subfolder; both are now `at content/bread.md`. The command first says where the project root is, on stderr: `check: paths are relative to the project root, .., not to the current folder.` A build folder that is the project root itself shows as `.`, not as its absolute path. In the text output, only a file outside the project root shows its absolute path.
