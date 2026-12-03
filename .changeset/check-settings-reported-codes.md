---
'contentbit': patch
---

The check settings take only the codes that `check` reports. They also took the ten frontmatter link codes, such as `CB_LINK_ORPHAN` and `CB_LINK_UNRESOLVED`, which only `validate` reports, since `check` reads links from the built pages. A severity for one of them did nothing, and an ignore entry for one was reported as unused. A config that names one is now a config error, as an unknown code is, and the error says that `check` does not report the code.
