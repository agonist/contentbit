---
'contentbit': patch
---

A link to a page marked `noindex` (`CB_LINK_NOINDEX_TARGET`) is an `info` finding. It was a warning, so a site whose footer links to a `noindex` privacy or legal page had a warning on every page and failed `check --strict`. Set `check.severity` in the config to get the warning back.
