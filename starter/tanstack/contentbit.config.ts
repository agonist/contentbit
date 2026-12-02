export default {
  content: 'content/**/*.md',
  registry: './blocks/registry.ts',
  links: {
    routes: {
      content: '/blog/{slug}',
    },
  },
  site: {
    build: 'dist/client',
  },
}
