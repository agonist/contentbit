---
'contentbit': patch
---

`contentbit studio` starts only the `@contentbit/studio` of its own version. With another version installed, such as a 1.x Studio left after an upgrade, it exits 2 and prints the install command for the right one; it started that Studio, which showed no built pages. The command it prints when Studio is missing names the version too, so it no longer installs the Studio that `latest` points to.

`contentbit init` names each package script that runs a command 2.0 removed, such as the `content:doctor` and `content:links` scripts that 1.x `init` wrote, and says to remove it.
