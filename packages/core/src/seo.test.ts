import { assert, expect, test } from 'vitest'
import { z } from 'zod'

import { analyzeDocument } from './analyze.js'
import { markdownBody } from './content-models.js'
import { createSeoBrief, defineSeoConfig, evaluateSeoProject, parseSeoConfig } from './seo.js'
import { createBlockRegistry, defineBlock } from './registry.js'
import { scanContentProject } from './project-scan.js'

const comparison = defineBlock({
  name: 'comparison',
  description: 'Comparison.',
  props: z.object({}),
  content: markdownBody(),
  authoring: { useWhen: [], avoidWhen: [], example: '' },
})

const faq = defineBlock({
  name: 'faq',
  description: 'FAQ.',
  props: z.object({}),
  content: markdownBody(),
  authoring: { useWhen: [], avoidWhen: [], example: '' },
})

const registry = () => createBlockRegistry().add(comparison).add(faq)

const seoConfig = defineSeoConfig({
  pageTypes: {
    alternative: {
      requiredFrontmatter: ['type', 'intent', 'keywords.primary'],
      requiredSections: [
        { id: 'overview', headings: ['Overview', 'Summary'] },
        { id: 'alternatives', headings: ['Best alternatives', 'Top alternatives'] },
        { id: 'comparison', headings: ['Comparison', 'Feature comparison'] },
      ],
      requiredBlocks: ['comparison'],
      recommendedBlocks: ['faq'],
      requiredLinksTo: ['seo-tools-comparison'],
      minOutgoingLinks: 2,
      minIncomingLinks: 1,
    },
  },
  pages: {
    'ahrefs-alternatives': {
      type: 'alternative',
      key: 'ahrefs-alternatives',
      slug: 'ahrefs-alternatives',
      title: 'Planned title',
      intent: 'commercial',
      keywords: { primary: 'ahrefs alternatives' },
      linksTo: ['seo-tools-comparison'],
    },
    'semrush-alternatives': {
      type: 'alternative',
      key: 'semrush-alternatives',
      slug: 'semrush-alternatives',
      title: 'Semrush Alternatives',
      intent: 'commercial',
      keywords: { primary: 'semrush alternatives' },
      linksTo: ['seo-tools-comparison'],
    },
  },
})

test('parseSeoConfig reports invalid config as SEO errors', () => {
  const parsed = parseSeoConfig({ pageTypes: { alternative: { minOutgoingLinks: -1 } } }, 'seo.ts')

  assert(!parsed.ok)
  expect(parsed.findings[0]).toMatchObject({
    severity: 'error',
    source: 'seo',
    code: 'CB_SEO_CONFIG_INVALID',
    file: 'seo.ts',
  })
})

test('scanContentProject folds SEO findings into the repair plan, and leaves links to the built pages', () => {
  const scan = scanContentProject(
    [
      {
        path: 'ahrefs.md',
        source: `---
key: ahrefs-alternatives
slug: ahrefs-alternatives
title: Actual title
type: alternative
intent: commercial
keywords:
  primary: ahrefs alternatives
linksTo:
  - seo-tools-comparison
---

# Actual title

## Overview

Useful overview text.

## Feature comparison

:::comparison
Feature details.
:::
`,
      },
      {
        path: 'comparison.md',
        source: `---
key: seo-tools-comparison
slug: seo-tools-comparison
linksTo:
  - ahrefs-alternatives
---

# SEO tools comparison
`,
      },
    ],
    registry(),
    { seoConfig },
  )

  expect(scan.seo?.pages.find((page) => page.id === 'ahrefs-alternatives')).toMatchObject({
    source: 'existing',
    title: 'Actual title',
  })
  expect(
    scan.findings
      .filter((finding) => finding.source === 'seo')
      .map((finding) => [finding.file, finding.code]),
  ).toEqual([
    ['ahrefs.md', 'CB_SEO_SECTION_MISSING'],
    ['comparison.md', 'CB_SEO_TYPE_MISSING'],
    ['ahrefs.md', 'CB_SEO_BLOCK_RECOMMENDED'],
  ])
})

test('createSeoBrief works for planned pages', () => {
  const evaluation = evaluateSeoProject({
    config: seoConfig,
    files: [],
  })
  const brief = createSeoBrief(evaluation, 'semrush-alternatives')

  expect(brief).toMatchObject({
    schemaVersion: 'contentbit.seo.brief.v2',
    target: {
      id: 'semrush-alternatives',
      source: 'planned',
      type: 'alternative',
    },
  })
  expect(brief.requiredSections.map((section) => section.id)).toEqual([
    'overview',
    'alternatives',
    'comparison',
  ])
  expect(brief.acceptanceChecks).toContain('Create the Markdown source file for this planned page.')
})

test('a brief asks for the links of the page type, and relates the pages of that type', () => {
  const evaluation = evaluateSeoProject({
    config: defineSeoConfig({
      pageTypes: { guide: { requiredLinksTo: ['basics'] }, note: {} },
      pages: { planned: { type: 'guide', title: 'Planned', linksTo: ['elsewhere'] } },
    }),
    files: [
      {
        path: 'content/proofing.md',
        frontmatter: {
          slug: 'proofing',
          type: 'guide',
          title: 'Proofing',
          keywords: { primary: 'proofing' },
          linksTo: ['shaping'],
          reviewer: 'Anna',
        },
        stats: analyzeDocument('# Proofing\n'),
      },
      {
        path: 'content/shaping.md',
        frontmatter: { slug: 'shaping', type: 'note', title: 'Shaping', linksTo: ['shaping'] },
        stats: analyzeDocument('# Shaping\n'),
      },
    ],
  })

  const brief = createSeoBrief(evaluation, 'proofing')
  expect(brief.target).toEqual({
    id: 'proofing',
    source: 'existing',
    path: 'content/proofing.md',
    slug: 'proofing',
    title: 'Proofing',
    type: 'guide',
  })
  expect(brief.requiredLinksTo).toEqual(['basics'])
  expect(brief.relatedPages).toEqual([
    { id: 'planned', source: 'planned', key: 'planned', title: 'Planned', type: 'guide' },
  ])
})

test('acceptance checks count one linked page in the singular', () => {
  const linkChecks = (minLinks: number) => {
    const evaluation = evaluateSeoProject({
      config: defineSeoConfig({
        pageTypes: { guide: { minOutgoingLinks: minLinks, minIncomingLinks: minLinks } },
        pages: { planned: { type: 'guide' } },
      }),
      files: [],
    })
    return createSeoBrief(evaluation, 'planned').acceptanceChecks.slice(0, 2)
  }

  expect(linkChecks(1)).toEqual([
    'Document links to at least 1 other page.',
    'At least 1 other page links to the document.',
  ])
  expect(linkChecks(2)).toEqual([
    'Document links to at least 2 other pages.',
    'At least 2 other pages link to the document.',
  ])
})

test('createSeoBrief resolves keys before slugs across the whole inventory', () => {
  const evaluation = evaluateSeoProject({
    config: defineSeoConfig({
      pages: {
        'slug-match': {
          key: 'aaa',
          slug: 'target',
          title: 'Slug Match',
        },
        'key-match': {
          key: 'target',
          slug: 'other',
          title: 'Key Match',
        },
      },
    }),
    files: [],
  })

  const brief = createSeoBrief(evaluation, 'target')

  expect(brief.target).toMatchObject({
    key: 'target',
    slug: 'other',
    title: 'Key Match',
  })
})

test('existing seoKeywords populate SEO pages', () => {
  const scan = scanContentProject(
    [
      {
        path: 'oil.md',
        source: `---
key: blog/cooking-oil-smoke-points
slug: cooking-oil-smoke-points
type: guide
seoKeywords:
  primary: cooking oil smoke points
  secondary:
    - oil smoke point chart
  lsi:
    - avocado oil smoke point
---

# Cooking Oil Smoke Points

## Overview

Useful overview text.
`,
      },
    ],
    registry(),
    {
      seoConfig: defineSeoConfig({
        pageTypes: {
          guide: {
            requiredFrontmatter: ['seoKeywords.primary'],
            requiredSections: ['Overview'],
          },
        },
      }),
    },
  )

  expect(scan.seo?.pages[0].keywords).toEqual({
    primary: 'cooking oil smoke points',
    secondary: ['oil smoke point chart'],
    lsi: ['avocado oil smoke point'],
  })
})

test('SEO page facts honor configured identity fields and keyword aliases', () => {
  const scan = scanContentProject(
    [
      {
        path: 'fr/oil.md',
        source: `---
lang: fr
pathSlug: points-de-fumee-huiles
canonicalKey: blog/cooking-oil-smoke-points
type: guide
seoKeywords:
  primary: points de fumee des huiles
linksTo:
  - blog/how-to-season-cast-iron
---

# Points de fumee des huiles

## Overview

Useful overview text.
`,
      },
      {
        path: 'fr/cast-iron.md',
        source: `---
lang: fr
pathSlug: culotter-fonte
canonicalKey: blog/how-to-season-cast-iron
type: guide
seoKeywords:
  primary: culotter une poele en fonte
linksTo:
  - blog/cooking-oil-smoke-points
---

# Culotter une poele en fonte

## Overview

Useful overview text.
`,
      },
    ],
    registry(),
    {
      linkOptions: {
        resolve: 'same-locale-key',
        localeField: 'lang',
        slugField: 'pathSlug',
        keyField: 'canonicalKey',
      },
      seoConfig: defineSeoConfig({
        pageTypes: {
          guide: {
            requiredFrontmatter: ['key', 'slug', 'keywords.primary'],
            requiredSections: ['Overview'],
            minOutgoingLinks: 1,
            minIncomingLinks: 1,
          },
        },
      }),
    },
  )

  expect(scan.seo?.pages.find((page) => page.path === 'fr/oil.md')).toMatchObject({
    key: 'blog/cooking-oil-smoke-points',
    slug: 'points-de-fumee-huiles',
    locale: 'fr',
    keywords: { primary: 'points de fumee des huiles' },
  })
  expect(scan.seo?.findings).toEqual([])
})

test('SEO pages keep localized copies with the same stable key', () => {
  const scan = scanContentProject(
    [
      {
        path: 'content/blog/oil/en.md',
        source: `---
locale: en
slug: cooking-oil-smoke-points
key: blog/cooking-oil-smoke-points
type: guide
seoKeywords:
  primary: cooking oil smoke points
linksTo:
  - blog/butter-vs-oil
---

# Cooking Oil Smoke Points

## Overview

Useful overview text.
`,
      },
      {
        path: 'content/blog/oil/fr.md',
        source: `---
locale: fr
slug: points-de-fumee-huiles
key: blog/cooking-oil-smoke-points
type: guide
seoKeywords:
  primary: points de fumee huiles
linksTo:
  - blog/butter-vs-oil
---

# Points de fumee des huiles

## Overview

Useful overview text.
`,
      },
    ],
    registry(),
    {
      seoConfig: defineSeoConfig({
        pageTypes: {
          guide: {
            requiredFrontmatter: ['seoKeywords.primary'],
            requiredSections: ['Overview'],
            minOutgoingLinks: 1,
          },
        },
      }),
    },
  )

  expect(scan.seo?.pages).toHaveLength(2)
  expect(scan.seo?.pages.map((page) => page.id).toSorted()).toEqual([
    'blog/cooking-oil-smoke-points:en',
    'blog/cooking-oil-smoke-points:fr',
  ])
  expect(scan.seo?.pages.map((page) => page.key)).toEqual([
    'blog/cooking-oil-smoke-points',
    'blog/cooking-oil-smoke-points',
  ])
})

test('relative path config entries merge with absolute scanned file paths', () => {
  const scan = scanContentProject(
    [
      {
        path: '/repo/site/content/docs/guides/check.mdx',
        source: `---
title: Check a site
description: Repair plan.
---

# Check a site

## Overview

Useful overview text.
`,
      },
    ],
    registry(),
    {
      seoConfig: defineSeoConfig({
        pageTypes: {
          guide: {
            requiredFrontmatter: ['type', 'title', 'description', 'slug', 'keywords.primary'],
            requiredSections: ['Overview'],
          },
        },
        pages: {
          'content/docs/guides/check.mdx': {
            type: 'guide',
            key: 'check',
            slug: 'docs/guides/check',
            intent: 'informational',
            keywords: { primary: 'contentbit check' },
          },
        },
      }),
    },
  )

  expect(scan.seo?.pages).toHaveLength(1)
  expect(scan.seo?.pages[0]).toMatchObject({
    id: 'check',
    source: 'existing',
    key: 'check',
    slug: 'docs/guides/check',
    type: 'guide',
    title: 'Check a site',
  })
  expect(scan.seo?.findings).toEqual([])
})

test('path defaults classify existing pages without repeating frontmatter facts', () => {
  const scan = scanContentProject(
    [
      {
        path: '/repo/site/content/blog/launch.md',
        source: `---
title: Launch post
description: Ship note.
slug: launch
linksTo:
  - docs
keywords:
  primary: launch post
---

# Launch post

:::callout{type="tip"}
Ship it.
:::
`,
      },
    ],
    registry(),
    {
      seoConfig: defineSeoConfig({
        pageTypes: {
          'blog-post': {
            requiredFrontmatter: ['title', 'description', 'slug', 'keywords.primary'],
            requiredBlocks: ['callout'],
            minOutgoingLinks: 1,
          },
        },
        pageDefaults: [
          {
            pathPrefix: 'content/blog/',
            type: 'blog-post',
            intent: 'publication',
          },
        ],
        pages: {},
      }),
    },
  )

  expect(scan.seo?.pages).toHaveLength(1)
  expect(scan.seo?.pages[0]).toMatchObject({
    id: 'launch',
    source: 'existing',
    slug: 'launch',
    title: 'Launch post',
    type: 'blog-post',
    intent: 'publication',
    keywords: { primary: 'launch post' },
    linksTo: ['docs'],
  })
  expect(scan.seo?.findings).toEqual([])
})

test('a page with no type is reported at the top of its file, with where a type comes from', () => {
  const evaluation = evaluateSeoProject({
    config: defineSeoConfig({ pageTypes: { guide: {} } }),
    files: [
      {
        path: 'content/proofing.md',
        frontmatter: { slug: 'proofing' },
        stats: analyzeDocument('# Proofing\n'),
      },
    ],
  })

  expect(evaluation.findings).toEqual([
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_TYPE_MISSING',
      file: 'content/proofing.md',
      line: 1,
      column: 1,
      message: 'page is missing an SEO page type',
      hint: 'Set type in the frontmatter, or give the page a type in the SEO config, with a pages entry or a pageDefaults entry whose pathPrefix holds the file.',
      pageId: 'proofing',
    },
  ])
})

test('missing required frontmatter is reported at the top of its file, with the field to add', () => {
  const evaluation = evaluateSeoProject({
    config: defineSeoConfig({
      pageTypes: { guide: { requiredFrontmatter: ['author', 'keywords.primary'] } },
    }),
    files: [
      {
        path: 'content/proofing.md',
        frontmatter: { slug: 'proofing', type: 'guide' },
        stats: analyzeDocument('# Proofing\n'),
      },
    ],
  })

  expect(evaluation.findings).toEqual([
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_FRONTMATTER_MISSING',
      file: 'content/proofing.md',
      line: 1,
      column: 1,
      message: 'required frontmatter "author" is missing',
      hint: 'Add author to the frontmatter, with a value that is not empty.',
      pageId: 'proofing',
    },
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_FRONTMATTER_MISSING',
      file: 'content/proofing.md',
      line: 1,
      column: 1,
      message: 'required frontmatter "keywords.primary" is missing',
      hint: 'Add keywords.primary to the frontmatter, with a value that is not empty.',
      pageId: 'proofing',
    },
  ])
})

test('a page type the SEO config does not define is reported at the top of its file, with the types it defines', () => {
  const news = {
    path: 'content/news.md',
    frontmatter: { slug: 'news', type: 'news' },
    stats: analyzeDocument('# News\n'),
  }
  const unknownType = (pageTypes: Record<string, object>) =>
    evaluateSeoProject({ config: { pageTypes }, files: [news] }).findings

  expect(unknownType({ guide: {}, recipe: {} })).toEqual([
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_TYPE_UNKNOWN',
      file: 'content/news.md',
      line: 1,
      column: 1,
      message: 'page type "news" is not defined in SEO config',
      hint: 'Set type in the frontmatter to a page type the SEO config defines (guide or recipe), or add news to its pageTypes.',
      pageId: 'news',
    },
  ])
  expect(unknownType({}).map(({ hint }) => hint)).toEqual([
    'The SEO config defines no page types. Add news to its pageTypes.',
  ])
})

test('a missing section or block is reported at its file, with what to add', () => {
  const evaluation = evaluateSeoProject({
    config: defineSeoConfig({
      pageTypes: {
        recipe: {
          requiredSections: ['Ingredients', { id: 'faq', headings: ['FAQ', 'Questions'] }],
          requiredBlocks: ['steps'],
          recommendedBlocks: ['tip'],
        },
      },
    }),
    files: [
      {
        path: 'content/bread.md',
        frontmatter: { slug: 'bread', type: 'recipe' },
        stats: analyzeDocument('# Bread\n\n## Method\n\nMix and bake.\n'),
      },
    ],
  })

  expect(evaluation.findings).toEqual([
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_BLOCK_REQUIRED',
      file: 'content/bread.md',
      message: 'required block "steps" is missing',
      hint: 'Add a :::steps block to the page. contentbit instructions shows how to write it.',
      pageId: 'bread',
    },
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_SECTION_MISSING',
      file: 'content/bread.md',
      message: 'required section "Ingredients" is missing',
      hint: 'Add a section with the heading "Ingredients", at any level.',
      pageId: 'bread',
    },
    {
      severity: 'warning',
      source: 'seo',
      code: 'CB_SEO_SECTION_MISSING',
      file: 'content/bread.md',
      message: 'required section "FAQ" is missing',
      hint: 'Add a section with the heading "FAQ" or "Questions", at any level.',
      pageId: 'bread',
    },
    {
      severity: 'info',
      source: 'seo',
      code: 'CB_SEO_BLOCK_RECOMMENDED',
      file: 'content/bread.md',
      message: 'recommended block "tip" is missing',
      hint: 'Add a :::tip block to the page if it fits. contentbit instructions shows how to write it.',
      pageId: 'bread',
    },
  ])
})

test('blank required frontmatter counts as missing, as in page facts', () => {
  const evaluation = evaluateSeoProject({
    config: {
      pageTypes: { guide: { requiredFrontmatter: ['title', 'description', 'intent'] } },
    },
    files: [
      {
        path: 'a.md',
        frontmatter: { type: 'guide', title: '  ', description: null, intent: 'learn' },
        stats: analyzeDocument('# A\n'),
      },
    ],
  })

  expect(evaluation.findings.map((finding) => finding.message)).toEqual([
    'required frontmatter "title" is missing',
    'required frontmatter "description" is missing',
  ])
})

test('pages that share an SEO id are both kept and reported', () => {
  const evaluation = evaluateSeoProject({
    config: { pageTypes: { guide: {} } },
    files: [
      {
        path: 'a.md',
        frontmatter: { key: 'contact', slug: 'contact-us', type: 'guide' },
        stats: analyzeDocument('# A\n'),
      },
      {
        path: 'b.md',
        frontmatter: { slug: 'contact', type: 'guide' },
        stats: analyzeDocument('# B\n'),
      },
    ],
  })

  expect(evaluation.pages.map((page) => [page.path, page.key, page.slug])).toEqual([
    ['a.md', 'contact', 'contact-us'],
    ['b.md', undefined, 'contact'],
  ])
  expect(evaluation.findings).toMatchObject([
    {
      code: 'CB_SEO_PAGE_ID_DUPLICATE',
      severity: 'warning',
      file: 'b.md',
      line: 1,
      column: 1,
      pageId: 'contact',
      message: expect.stringContaining('a.md'),
    },
  ])
})

test('localized files claim the planned page that shares their key', () => {
  const evaluation = evaluateSeoProject({
    config: {
      pageTypes: { guide: {} },
      pages: { pricing: { type: 'guide', title: 'Pricing' } },
    },
    files: [
      {
        path: 'en/pricing.md',
        frontmatter: { key: 'pricing', slug: 'plans', locale: 'en' },
        stats: analyzeDocument('# Plans\n'),
      },
      {
        path: 'fr/pricing.md',
        frontmatter: { key: 'pricing', slug: 'tarifs', locale: 'fr' },
        stats: analyzeDocument('# Tarifs\n'),
      },
    ],
  })

  expect(evaluation.pages.map((page) => [page.id, page.source, page.type])).toEqual([
    ['pricing:en', 'existing', 'guide'],
    ['pricing:fr', 'existing', 'guide'],
  ])
  const brief = createSeoBrief(evaluation, 'pricing')
  expect(brief.target).toMatchObject({ id: 'pricing:en', source: 'existing' })
  expect(brief.acceptanceChecks).not.toContain(
    'Create the Markdown source file for this planned page.',
  )
})
