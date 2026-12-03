---
name: contentbit-author
description: |
  Write, edit or fix a page of this site, and fix what `contentbit check`
  reports: broken links and anchors, titles, descriptions, headings, SEO
  contracts. Use for any change to the site's content, or to the links in
  its layout.
version: 10
---

# Writing and fixing pages with contentbit

contentbit checks the pages that this site's build writes for SEO and link problems, and points each finding at a Markdown line, a template element or a page. Run the commands below from the folder that holds the contentbit config.

1. **Check.** Run `pnpm run content:check`. It reads the built pages. When it finds no build folder, or says that the content changed after the build, rebuild with `pnpm run build` and run it again.
2. **Read the context** of a page before you edit it: `pnpm run content:context <page>`, where `<page>` is its path, URL, Markdown file, key or slug. It prints what the page serves, its outline with heading ids, its links in and out, its findings, and the contract of its SEO page type. When the page has a contract, meet each of its acceptance checks. For a new page, run `pnpm run content:context` alone. It lists the site's pages with their primary keywords. Link to related pages, and choose a primary keyword that no other page of the same locale declares. When the SEO config plans the new page, `pnpm run content:context <key>` prints its contract before the file exists.
3. **Fix the source** of each error and warning:
   - A finding at `file:line` comes from that Markdown file. Fix it there.
   - A finding on an element across pages, such as `nav a on 6 pages`, comes from the layout or a shared component. Fix it once, in that template.
   - A finding on a page path alone has no Markdown file. Fix the template or the data that renders that page.
   - A link to a missing page or id gets a target that exists, or goes. Write a new page only when you are asked to.
   - A finding that is there on purpose, such as a page short by design or a link to a path another app serves, stays as it is. Report it with the `check.ignore` entry you propose and its reason, and add the entry only when you are asked to.
4. **Rebuild and check again.** Rebuild with `pnpm run build`, then run `pnpm run content:check`. Repeat until no error or warning that you can fix remains, and report the ones left. Info findings are suggestions, so leave them unless you are asked to act on them.

Write links as ordinary Markdown links to the page's URL, with `#id` for a heading. The context of the target page lists its heading ids. A contract's link minimums count the links in a page's content, not the links in the header, nav, aside or footer.

This project defines typed blocks (`:::name{props}`). Read `contentbit-guide.md` before you write or change one.
