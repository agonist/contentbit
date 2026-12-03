import { expect, test } from 'vitest'
import { z } from 'zod'

import { markdownBody } from './content-models.js'
import { createBlockRegistry, defineBlock } from './registry.js'
import { scanContentProject } from './project-scan.js'

const callout = defineBlock({
  name: 'callout',
  description: 'Callout.',
  props: z.object({ type: z.enum(['tip', 'note']).default('note') }),
  content: markdownBody({ minLength: 10 }),
  authoring: { useWhen: [], avoidWhen: [], example: '' },
})

const registry = () => createBlockRegistry().add(callout)

test('scanContentProject returns validation, stats, and ranked findings', () => {
  const scan = scanContentProject(
    [
      {
        path: 'a.md',
        source: `---
slug: alpha
linksTo:
  - missing
---

# Tiny

Short.

![](/hero.png)

:::callout{type="surprise"}
Too short.
:::
`,
      },
    ],
    registry(),
  )

  expect(scan.summary).toEqual({ errors: 2, warnings: 1, suggestions: 1 })
  expect(scan.linkGraph).toMatchObject({ pages: 1, links: 1, orphans: 1 })
  expect(scan.files[0].frontmatter).toMatchObject({ slug: 'alpha' })
  expect(scan.files[0].stats.blocks.byName).toEqual({ callout: 1 })
  expect(scan.findings.map((finding) => finding.code)).toEqual([
    'CB_PROPS_INVALID',
    'CB_LINK_UNRESOLVED',
    'CB_LINK_ORPHAN',
    'CB_IMAGE_ALT_MISSING',
  ])
})

test('scanContentProject can omit stats findings for validation-only adapters', () => {
  const scan = scanContentProject(
    [{ path: 'image.md', source: '# Tiny\n\nShort.\n\n![](/hero.png)\n' }],
    registry(),
    { includeStatsFindings: false },
  )

  expect(scan.summary).toEqual({ errors: 0, warnings: 0, suggestions: 0 })
  expect(scan.findings).toEqual([])
  expect(scan.files[0].stats.outline[0]).toMatchObject({ text: 'Tiny' })
})

test('scanContentProject finds page-integrity problems across documents', () => {
  const scan = scanContentProject(
    [
      {
        path: '/content/alpha.md',
        source: `---
slug: alpha
title: Alpha guide
description: The alpha guide.
---

# Alpha

### Skipped level

[Missing page](./missing.md)
[Missing section](#does-not-exist)
`,
      },
      {
        path: '/content/beta.md',
        source: `---
slug: beta
title: Alpha Guide
description: the alpha guide.
---

## Beta

[Missing target section](./alpha.md#also-missing)
`,
      },
    ],
    registry(),
  )

  expect(scan.summary).toEqual({ errors: 0, warnings: 6, suggestions: 0 })
  expect(scan.findings.map((finding) => finding.code)).toEqual(
    expect.arrayContaining([
      'CB_HEADING_LEVEL_SKIPPED',
      'CB_MARKDOWN_LINK_UNRESOLVED',
      'CB_TITLE_DUPLICATE',
      'CB_DESCRIPTION_DUPLICATE',
    ]),
  )
  expect(scan.findings.find((finding) => finding.code === 'CB_TITLE_DUPLICATE')).toMatchObject({
    file: '/content/beta.md',
    line: 1,
    severity: 'warning',
  })
})

test('scanContentProject checks multiple H1s and locale/key parity', () => {
  const scan = scanContentProject(
    [
      {
        path: '/content/en.md',
        source: `---
slug: shared-en
key: shared
locale: en
---

# English

# Another title
`,
      },
      {
        path: '/content/fr.md',
        source: `---
slug: shared-fr
key: shared
locale: fr
---

# Français
`,
      },
      {
        path: '/content/es.md',
        source: `---
slug: shared-es
locale: es
---

# Español
`,
      },
    ],
    registry(),
  )

  expect(scan.findings.map((finding) => finding.code)).toEqual(
    expect.arrayContaining(['CB_H1_MULTIPLE', 'CB_LOCALE_KEY_MISSING', 'CB_LOCALE_KEY_INCOMPLETE']),
  )
})

test('integrity ignores links that do not name a Markdown file', () => {
  const scan = scanContentProject(
    [
      {
        path: '/content/start.md',
        source: '# Start\n\n[PDF](./manual.pdf)\n[Image](../assets/image.png)\n[Page](./other)\n',
      },
      { path: '/content/other.md', source: '---\nslug: other\n---\n\n# Other\n' },
    ],
    registry(),
  )

  expect(scan.findings.filter((finding) => finding.source === 'integrity')).toEqual([])
})

test('integrity decodes URL-encoded Markdown filenames before resolving them', () => {
  const scan = scanContentProject(
    [
      {
        path: '/content/start.md',
        source: '# Start\n\n[Other](./other%20page.md#details)\n[Missing](./missing%20page.md)\n',
      },
      { path: '/content/other page.md', source: '# Other\n\n## Details\n' },
    ],
    registry(),
  )

  expect(scan.findings.filter((finding) => finding.source === 'integrity')).toMatchObject([
    { code: 'CB_MARKDOWN_LINK_UNRESOLVED', line: 4 },
  ])
})

test('integrity reads page identity through configured field names', () => {
  const scan = scanContentProject(
    [
      { path: '/content/en.md', source: '---\npermalink: start\nlocale: en\n---\n\n# Start\n' },
      { path: '/content/fr.md', source: '---\nlocale: fr\n---\n\n# Départ\n' },
    ],
    registry(),
    { linkOptions: { slugField: 'permalink' }, includeStatsFindings: false },
  )

  expect(scan.findings.filter((finding) => finding.source === 'integrity')).toMatchObject([
    { code: 'CB_LOCALE_KEY_MISSING', file: '/content/en.md' },
  ])
})

test('integrity leaves h1s, internal URLs and anchors to the built pages', () => {
  const scan = scanContentProject(
    [
      {
        path: '/content/start.md',
        source:
          '---\nslug: start\n---\n\nNo heading here.\n\n[Contact](/contact)\n[Section](#missing)\n[Other section](./other.md#missing)\n',
      },
      { path: '/content/other.md', source: '# Other\n' },
    ],
    registry(),
    { linkOptions: { routes: { '/content': '/{path}' } } },
  )

  expect(scan.findings.filter((finding) => finding.source === 'integrity')).toEqual([])
})

test('an unpublished document is read but never checked, and the checks across documents leave it out', () => {
  const scan = scanContentProject(
    [
      {
        path: 'en/salt.md',
        source: '---\nslug: salt\nkey: salt\nlocale: en\ntitle: Salt\n---\n\n# Salt\n',
      },
      {
        path: 'fr/sel.md',
        source: '---\nslug: sel\nkey: salt\nlocale: fr\ntitle: Sel\n---\n\n# Sel\n',
      },
      {
        path: 'de/salz.md',
        source:
          '---\nslug: salz\nkey: rye\nlocale: de\ntitle: Salt\ndraft: true\n---\n\n# Salz\n\n#### Skipped\n\n![](/rye.png)\n',
      },
    ],
    registry(),
    { isUnpublished: ({ frontmatter }) => frontmatter.draft === true },
  )

  expect(scan.findings.filter(({ file }) => file === 'de/salz.md')).toEqual([])
  expect(scan.files[2].findings).toEqual([])
  expect(scan.files[2].stats.outline.map(({ text }) => text)).toEqual(['Salz', 'Skipped'])
  expect(scan.findings.filter(({ source }) => source !== 'links')).toEqual([])
})

test('a finding names another file by its path from the project root', () => {
  const page =
    '---\ntitle: Bread\ndescription: Flour and water.\nslug: bread\nkey: bread\naliases: [loaf]\n---\n\n# Bread\n'
  const scan = scanContentProject(
    [
      { path: '/site/content/a.md', source: page },
      { path: '/site/content/b.md', source: page },
    ],
    registry(),
    { root: '/site', seoConfig: { pageTypes: {} } },
  )

  const at = (code: string, message: string) =>
    expect.objectContaining({ code, file: '/site/content/b.md', message })
  expect(scan.findings).toEqual(
    expect.arrayContaining([
      at('CB_SLUG_DUPLICATE', 'slug "bread" also used by content/a.md'),
      at('CB_KEY_DUPLICATE', 'key "bread" also used by content/a.md'),
      at('CB_ALIAS_CONFLICT', 'alias "loaf" already declared by content/a.md'),
      at('CB_TITLE_DUPLICATE', 'title "Bread" also appears in content/a.md'),
      at('CB_DESCRIPTION_DUPLICATE', 'description "Flour and water." also appears in content/a.md'),
      at('CB_SEO_PAGE_ID_DUPLICATE', 'SEO page id "bread" is also used by content/a.md'),
    ]),
  )
  for (const { message, hint } of scan.findings) {
    expect(`${message} ${hint ?? ''}`).not.toContain('/site')
  }
})

test('a page with no key and no slug has an SEO page id from its path from the project root', () => {
  const scan = scanContentProject(
    [
      { path: '/site/content/bread.md', source: '# Bread\n' },
      { path: '/site/content/fr/pain.md', source: '---\nlocale: fr\n---\n\n# Pain\n' },
    ],
    registry(),
    { root: '/site', seoConfig: { pageTypes: {} } },
  )

  expect(scan.seo?.pages.map(({ id }) => id)).toEqual(['content/bread.md', 'content/fr/pain.md:fr'])
})
