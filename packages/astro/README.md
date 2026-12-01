# @contentbit/astro

Astro renderer for documents written with the typed Markdown blocks of
[contentbit](https://contentbit.dev), the SEO content check for agents:
`.astro` components with per-block overrides. Typed blocks are opt-in.

Load content with Astro's built-in `glob()` loader, then parse and validate
with `@contentbit/core`:

```ts
// src/content.config.ts
import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'

export const collections = {
  articles: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './content' }),
  }),
}
```

```astro
---
import { genericBlocks } from '@contentbit/blocks'
import { assertValidDocument, compileDocument, createBlockRegistry } from '@contentbit/core'
import { ContentBlocks } from '@contentbit/astro/components'
import { getEntry } from 'astro:content'
import MyCallout from '../components/MyCallout.astro'

const entry = await getEntry('articles', 'example')
if (!entry?.body) throw new Error('Entry "example" not found.')

const registry = createBlockRegistry().use(genericBlocks())
const document = assertValidDocument(compileDocument(entry.body, registry), entry.id)
---

<ContentBlocks document={document} components={{ callout: MyCallout }} />
```

For static pages `assertValidDocument` throws formatted diagnostics, so invalid
content fails the build. In CI, run `contentbit check` after the build: it
checks the built pages and reports invalid blocks with `file:line:col`.

Render blocks with your own Astro components via
`components={{ callout: MyCallout }}`. Components receive the block's validated
props as component props, reserved `node` and `ctx` props, and the block's
nested content via `<slot />`. `node.data` holds the parsed content; use
`ctx.renderMarkdown(...)` for any Markdown strings inside that data so your
component stays on the host app's prose pipeline.

The default prose pipeline is only a tiny escaped-paragraph fallback. Contentbit
does not bring a Markdown engine into your Astro app: pass your own
`renderMarkdown` when your site already has a Markdown pipeline, including
Astro's async Sätteri renderer in Astro 7.

Pre-made block UI is distributed through the shadcn registry, where files are
copied into your app as editable `.astro` source:
`pnpm dlx shadcn@latest add @contentbit/astro-pack`.

Docs: [render documents](https://contentbit.dev/docs/guides/renderers) ·
[Astro guide](https://contentbit.dev/docs/guides/astro)
