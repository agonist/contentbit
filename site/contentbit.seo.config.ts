import { defineSeoConfig } from '@contentbit/core'

export default defineSeoConfig({
  pageTypes: {
    'docs-page': {
      requiredFrontmatter: ['title', 'description'],
    },
    'blog-post': {
      requiredFrontmatter: ['title', 'description', 'date', 'slug', 'keywords.primary'],
      requiredBlocks: ['callout'],
      recommendedBlocks: ['faq'],
      minOutgoingLinks: 1,
    },
  },
  pageDefaults: [
    {
      pathPrefix: 'content/docs/',
      type: 'docs-page',
      intent: 'documentation',
    },
    {
      pathPrefix: 'content/blog/',
      type: 'blog-post',
      intent: 'publication',
    },
  ],
  pages: {
    'content/docs/guides/seo-contracts.mdx': {
      type: 'docs-page',
      key: 'seo-contracts',
      slug: 'docs/guides/seo-contracts',
      title: 'SEO contracts',
      description:
        'Hold every page of a family to one contract, checked on the built pages and handed to agents by contentbit context.',
      intent: 'programmatic SEO structure',
      keywords: {
        primary: 'programmatic SEO contracts',
        secondary: ['SEO page types', 'SEO content contracts', 'programmatic SEO workflow'],
      },
      linksTo: ['docs/guides/check', 'docs/guides/context', 'docs/guides/agents'],
    },
  },
})
