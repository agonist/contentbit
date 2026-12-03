---
'contentbit': patch
---

`init` writes configs that load in a project whose `package.json` sets `"type": "commonjs"`, which is what `npm init` writes. There the files are `contentbit.config.mts` and `contentbit.seo.config.mts`, and `contentbit.seo.config.mts` is found without a `seo` field. A config, SEO config or registry written with `import` or `export` in such a project used to fail with "Unexpected token 'export'". It now exits 2 and says which file to rename.
