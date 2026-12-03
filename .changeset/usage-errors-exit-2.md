---
'contentbit': major
---

An unknown option, such as a flag that 2.0 removed, is a usage error and exits 2 in every command. It exited 1, the code `check` uses for a site with errors, so a CI script that kept a removed flag failed as if the site were broken.

`check <folder> --seo-config <path>` reads the path from the folder you run it in, as every other flag path. With a build folder of another project, it looked for the path inside that project.

`check` reports `CB_SKILL_DRIFT` on a site without Markdown too, so a project that only checks its built pages learns that its installed agent skills are out of date.
