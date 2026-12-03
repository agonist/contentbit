---
'contentbit': patch
---

`init --blocks` sets up typed blocks that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There it also writes `blocks/package.json`, which declares ES modules, so Node reads `blocks/registry.ts` and the modules it imports from `blocks/` as the bundlers already did. `check` and `validate` exited 2 on that registry and said to rename it, and the block guide that `init` wrote left out the custom blocks. This holds for the React, Astro and plain Markdown targets.
