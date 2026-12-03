# @contentbit/core

The config, SEO contracts and typed Markdown blocks of
[contentbit](https://contentbit.dev), the SEO content check for agents.

`contentbit.config.ts` and `contentbit.seo.config.ts` import their helpers from
here:

```ts
import { defineContentConfig } from '@contentbit/core'

export default defineContentConfig({
  content: 'content/**/*.md',
  site: { build: 'dist' },
})
```

Typed Markdown blocks are opt-in. Core parses and validates them against a
registry, with `file:line:col` diagnostics:

```ts
import { assertValidDocument, compileDocument, createBlockRegistry } from '@contentbit/core'
import { genericBlocks } from '@contentbit/blocks'

const registry = createBlockRegistry().use(genericBlocks())
const document = assertValidDocument(compileDocument(markdown, registry), 'article.md')
```

Docs: [configuration](https://contentbit.dev/docs/reference/configuration) ·
[SEO contracts](https://contentbit.dev/docs/guides/seo-contracts) ·
[typed blocks](https://contentbit.dev/docs/guides/typed-blocks)
