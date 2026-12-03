---
name: contentbit-audit
description: |
  Audit this site's pages for SEO and link problems with contentbit, and rank
  the fixes without changing files. Use when asked to audit or review the
  site, its content or its SEO.
version: 10
---

# Auditing a site with contentbit

contentbit checks the pages that this site's build writes, and points each finding at a Markdown line, a template element or a page. Run the commands below from the folder that holds the contentbit config.

## Gather

1. Run `pnpm run content:check`. It reads the built pages. When it says there is no build, or that the content changed after the build, rebuild with `pnpm run build` and run it again.
2. Run `pnpm run content:context` for the site. It lists every built page with its primary keyword and its links in, the primary keywords that several pages of one locale declare, the unlinked pages, and the template findings.
3. Run `pnpm run content:context <page>` for each page you report on, with its path, URL, Markdown file, key or slug. It prints what the page serves, its outline, its links in and out, its findings, and the contract of its SEO page type.

## Rank

1. Errors: links to missing pages or ids, and Markdown files with no built page.
2. Template findings. A finding on an element across pages comes from the layout or a shared component, so one fix clears every page it lists.
3. Warnings on what search engines read: titles, descriptions, canonicals, hreflang, the sitemap and headings.
4. Unlinked pages, and primary keywords that several pages declare.
5. Contract findings: missing sections, frontmatter and links.

## Report

Report the findings in that order. For each one, name where to fix it (the Markdown file and line, the template, or the page) and the fix. Leave every file as it is during the audit, and offer the fixes as a follow-up with the contentbit-author skill.
