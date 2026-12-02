---
'contentbit': patch
---

A registry module that does not default-export an array of block definitions is an input error: `validate`, `check`, `context` and the other commands that load it exit 2, as they do when the module is missing. They exited 1, the code `check` uses for a site with errors, and the message named `--registry` even when the registry came from the config.
