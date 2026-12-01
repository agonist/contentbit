# @contentbit/blocks

The generic typed Markdown blocks of [contentbit](https://contentbit.dev), the
SEO content check for agents: `callout`, `steps`, `key-metrics`, `quick-ref`,
`comparison`, `pros-cons`, `tabs`, and `faq`. Typed blocks are opt-in.

```ts
import { createBlockRegistry } from '@contentbit/core'
import { genericBlocks } from '@contentbit/blocks'

const registry = createBlockRegistry().use(genericBlocks())
```

Each block ships its schema, content model, authoring guidance, and a plain-Markdown fallback renderer.

Reference: [contentbit.dev/blocks](https://contentbit.dev/blocks) ·
[typed blocks](https://contentbit.dev/docs/guides/typed-blocks)
