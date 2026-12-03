---
'contentbit': patch
---

The example page that `init --blocks` writes in a React, Next or TanStack project renders its `callout` and `steps` blocks. Without the styled pack, `blocks/components.tsx` had a component for the custom `quote` block alone, so the callout showed as a plain paragraph without its title, and the steps as one paragraph of numbered lines. It now also has components for `callout` and `steps`, which `Content` and Studio previews use.
