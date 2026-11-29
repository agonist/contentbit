---
'@contentbit/core': minor
'contentbit': minor
---

`links.prefixDefaultLocale: false` describes a site that serves its default locale without a locale prefix, as `/blog/salt/` next to `/fr/blog/salt/`. With `defaultLocale` set, a route's `/{locale}` segment is left out for that locale, so `'/{locale}/blog/{slug}/'` gives both URLs and every locale's Markdown attaches to its built page.
