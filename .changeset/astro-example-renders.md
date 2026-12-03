---
'contentbit': patch
---

The example page that `init --blocks` writes in an Astro project renders as an article. Its prose went through the escaped-paragraph fallback, so `# Hello` showed as a paragraph, and its valid `callout` and `steps` blocks showed as invalid-block boxes, since the page passed no component for them. `init` now writes `blocks/markdown.ts`, which renders prose with Astro's own Markdown processor, and installs that processor at the version the project's Astro uses: `@astrojs/markdown-satteri` from Astro 7, `@astrojs/markdown-remark` before it. Without the styled pack, it also writes `blocks/CalloutBlock.astro` and `blocks/StepsBlock.astro` for the example page. `--md none` skips the processor.
