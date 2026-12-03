import {
  CONTENT_FINDING_CODES,
  DEFAULT_SEVERITY_BY_CODE,
  SEO_CONTRACT_CODES,
} from '@contentbit/built-site'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import ts from 'typescript'

const PACKAGES = new URL('../../packages/', import.meta.url).pathname
const OUT = new URL('../content/docs/reference/finding-codes.mdx', import.meta.url)

const BUILT_PAGE_GROUPS = [
  {
    prefix: 'CB_PAGE_',
    title: 'Page findings',
    intro:
      'What one built page serves: its title, description, canonical URL, headings, images, structured data, and the contract of its SEO page type.',
  },
  {
    prefix: 'CB_LINK_',
    title: 'Link findings',
    intro: 'Links on the built pages, checked against the pages, ids, and files of the build.',
  },
  {
    prefix: 'CB_SITE_',
    title: 'Site findings',
    intro:
      'What several pages must agree on: hreflang alternates, the sitemap, and the Markdown documents that page routes expect.',
  },
]

const BUILT_PAGE = {
  CB_PAGE_TITLE_MISSING: 'An indexable page has no `<title>`, or an empty one.',
  CB_PAGE_TITLE_DUPLICATE:
    'Two or more indexable pages that are their own canonical have the same title, compared without regard to case.',
  CB_PAGE_DESCRIPTION_MISSING: 'An indexable page has no meta description.',
  CB_PAGE_DESCRIPTION_DUPLICATE:
    'Two or more indexable pages that are their own canonical have the same meta description.',
  CB_PAGE_CANONICAL_MISSING: 'An indexable page has no `<link rel="canonical">`.',
  CB_PAGE_CANONICAL_ELSEWHERE: "An indexable page's canonical URL points to another built page.",
  CB_PAGE_CANONICAL_ORIGIN:
    "An indexable page's canonical URL is on another origin than the site origin.",
  CB_PAGE_CANONICAL_NOT_BUILT:
    "An indexable page's canonical URL points to no built page, redirect, or host route.",
  CB_PAGE_H1_MISSING: 'An indexable page has no h1 heading.',
  CB_PAGE_H1_MULTIPLE: 'An indexable page has more than one h1 heading.',
  CB_PAGE_IMAGE_ALT_MISSING: 'An `<img>` has no `alt` attribute.',
  CB_PAGE_STRUCTURED_DATA_INVALID: 'A JSON-LD block does not parse.',
  CB_PAGE_BROWSER_RENDERED:
    'The HTML has no headings and fewer than 50 characters of text, so the content renders only in the browser.',
  CB_PAGE_TITLE_MISMATCH:
    "Neither the page's `<title>` nor the frontmatter `title` of its source document contains the other.",
  CB_PAGE_DESCRIPTION_MISMATCH:
    "Neither the page's meta description nor the frontmatter `description` of its source document contains the other.",
  CB_PAGE_LINK_REQUIRED:
    "The page's content has no link to a page that its SEO page type names in `requiredLinksTo`, or no built page has that key or slug.",
  CB_PAGE_OUTGOING_LINKS_MIN:
    "The page's content links to fewer other built pages than the `minOutgoingLinks` of its page type.",
  CB_PAGE_INCOMING_LINKS_MIN:
    'Fewer built pages link to the page from their content than the `minIncomingLinks` of its page type.',
  CB_LINK_PAGE_MISSING: 'An internal link points to no built page, redirect, or host route.',
  CB_LINK_ANCHOR_MISSING: "A link's `#fragment` names an id that the target page does not have.",
  CB_LINK_FILE_MISSING:
    'A link to a file, such as a PDF or a `.md` file, points to a file that is not in the build.',
  CB_LINK_NOINDEX_TARGET: 'An indexable page links to a page marked `noindex`.',
  CB_SITE_HREFLANG_NOT_RECIPROCAL:
    'An hreflang alternate points to no built page, or to a page that lists no alternate back to this one.',
  CB_SITE_HREFLANG_X_DEFAULT_MISSING:
    'A page lists two or more hreflang alternates, and none of them is `x-default`.',
  CB_SITE_SITEMAP_URL_NOT_BUILT:
    'The sitemap lists a URL on another origin, or a URL that resolves to no built page.',
  CB_SITE_SITEMAP_PAGE_MISSING:
    'An indexable page that is its own canonical is not in the sitemap.',
  CB_SITE_SITEMAP_NOINDEX: 'The sitemap lists a page marked `noindex`.',
  CB_SITE_SOURCE_NOT_BUILT:
    '`links.routes` gives a published Markdown document a route, and the build has no page, redirect, or host route at that route.',
}

const CHECKS_OUT = new URL('../content/docs/guides/checks.mdx', import.meta.url)

const TOPICS = [
  {
    title: 'Titles and descriptions',
    checks: {
      CB_PAGE_TITLE_MISSING: 'A page has no title.',
      CB_PAGE_TITLE_DUPLICATE: 'Two pages have the same title.',
      CB_PAGE_DESCRIPTION_MISSING: 'A page has no meta description.',
      CB_PAGE_DESCRIPTION_DUPLICATE: 'Two pages have the same meta description.',
      CB_PAGE_TITLE_MISMATCH: 'A page serves another title than the one its Markdown declares.',
      CB_PAGE_DESCRIPTION_MISMATCH:
        'A page serves another description than the one its Markdown declares.',
    },
  },
  {
    title: 'Canonical URLs',
    checks: {
      CB_PAGE_CANONICAL_MISSING: 'A page has no canonical URL.',
      CB_PAGE_CANONICAL_NOT_BUILT: 'A canonical URL points to a page that does not exist.',
      CB_PAGE_CANONICAL_ELSEWHERE: 'A canonical URL points to another page of the site.',
      CB_PAGE_CANONICAL_ORIGIN: 'A canonical URL is on another domain than the site.',
    },
  },
  {
    title: 'Headings and content',
    checks: {
      CB_PAGE_H1_MISSING: 'A page has no h1.',
      CB_PAGE_H1_MULTIPLE: 'A page has more than one h1.',
      CB_PAGE_BROWSER_RENDERED:
        'The HTML of a page is almost empty, so its content shows only after JavaScript runs.',
    },
  },
  {
    title: 'Images and structured data',
    checks: {
      CB_PAGE_IMAGE_ALT_MISSING: 'An image has no `alt` attribute.',
      CB_PAGE_STRUCTURED_DATA_INVALID: 'A JSON-LD block is not valid JSON.',
    },
  },
  {
    title: 'Links',
    checks: {
      CB_LINK_PAGE_MISSING: 'A link points to a page that does not exist.',
      CB_LINK_ANCHOR_MISSING: 'A link points to an `#id` that its target page does not have.',
      CB_LINK_FILE_MISSING: 'A link points to a file, such as a PDF, that is not in the build.',
      CB_LINK_NOINDEX_TARGET: 'A link points to a page marked `noindex`.',
    },
  },
  {
    title: 'Sitemap',
    checks: {
      CB_SITE_SITEMAP_URL_NOT_BUILT: 'The sitemap lists a URL that is not a page of the build.',
      CB_SITE_SITEMAP_PAGE_MISSING: 'A page is not in the sitemap.',
      CB_SITE_SITEMAP_NOINDEX: 'The sitemap lists a page marked `noindex`.',
    },
  },
  {
    title: 'Translated pages',
    checks: {
      CB_SITE_HREFLANG_NOT_RECIPROCAL:
        'An hreflang alternate points to a missing page, or to a page that does not point back.',
      CB_SITE_HREFLANG_X_DEFAULT_MISSING: 'A page lists hreflang alternates and no `x-default`.',
    },
  },
  {
    title: 'Markdown and its pages',
    intro:
      'These need [page routes](/docs/guides/adoption), which say which built page each Markdown file becomes.',
    checks: {
      CB_SITE_SOURCE_NOT_BUILT: 'A published Markdown file has no page in the build.',
    },
  },
  {
    title: 'Page types',
    intro:
      'These run only when you define [SEO contracts](/docs/guides/seo-contracts) for your page types.',
    checks: {
      CB_PAGE_LINK_REQUIRED: 'A page lacks a link that its page type requires.',
      CB_PAGE_OUTGOING_LINKS_MIN: 'A page links to fewer pages than its page type asks for.',
      CB_PAGE_INCOMING_LINKS_MIN: 'Fewer pages link to a page than its page type asks for.',
    },
  },
]

const MARKDOWN_CHECKS = {
  CB_HEADING_LEVEL_SKIPPED: 'A heading skips a level, such as an h4 right under an h2.',
  CB_LOCALE_KEY_MISSING: 'A translated page has no key to pair it with its other languages.',
  CB_LOCALE_KEY_INCOMPLETE: "A page is missing in one of the site's languages.",
}

const MARKDOWN_ORDER = [
  'Content integrity',
  'Content suggestions',
  'SEO contract findings',
  'Check settings',
  'Agent guidance',
  'Block validation',
  'Frontmatter links',
]

const MARKDOWN_GROUPS = [
  {
    title: 'Block validation',
    intro:
      '`validate` reports these for the directive blocks of a Markdown file. `check`, `context`, and Studio report them in a project that defines blocks: its config names a `registry` or sets `genericBlocks: true`.',
    codes: {
      CB_UNCLOSED_BLOCK: 'A block is still open at the end of the document.',
      CB_UNMATCHED_CLOSE: 'A closing `:::` fence has no open block.',
      CB_FENCE_MISMATCH:
        'A closing fence has another number of colons than the fence that opened the block.',
      CB_CHILD_OUTSIDE_BLOCK:
        'A `::child` line sits outside a container block, so it stays plain text.',
      CB_PROPS_SYNTAX:
        "A block's `{...}` props do not parse: a `}` is missing, a string is not closed, or a value is missing or invalid.",
      CB_URL_PROTOCOL:
        'A link or image URL uses a protocol other than `http:`, `https:`, or `mailto:`.',
      CB_UNKNOWN_BLOCK: 'The registry has no block with this name.',
      CB_UNKNOWN_PROP: 'A block has a prop that its schema does not declare.',
      CB_PROPS_INVALID: "A prop value fails the block's schema.",
      CB_NESTING_DEPTH: 'Blocks are nested more than 4 levels deep.',
      CB_CHILD_ONLY: 'A child block, such as `tab` or `faq-item`, is used outside its container.',
      CB_BODY_EMPTY: 'A block that needs a body has none.',
      CB_BODY_LENGTH: "A block's body is shorter or longer than its content model allows.",
      CB_ROW_SYNTAX: 'A line in a block of rows does not start with `- `, so the block ignores it.',
      CB_ROW_COLUMNS: 'A row has fewer or more `|` cells than the block has columns.',
      CB_ROW_COUNT: 'A block of rows has fewer or more rows than it allows.',
      CB_ITEM_SYNTAX:
        'A line in a list block does not use the list marker the block expects, so the block ignores it.',
      CB_ITEM_COUNT: 'A list block has fewer or more items than it allows.',
      CB_UNEXPECTED_CONTENT:
        'A container block holds loose text between its children, and the block ignores it.',
      CB_CHILD_NOT_ALLOWED: 'A container block holds a child block it does not accept.',
      CB_CHILD_MISSING: 'A container block lacks a child block it requires.',
      CB_CHILD_COUNT: 'A container block has fewer or more children than it allows.',
    },
  },
  {
    title: 'Frontmatter links',
    intro:
      '`validate` reports these for the `slug`, `key`, `linksTo`, and `aliases` frontmatter, when at least one file declares a slug. `check`, `context`, and Studio read links from the built pages instead, so the check settings do not take these codes.',
    codes: {
      CB_LINK_SHAPE: 'The link frontmatter of a file does not match its schema.',
      CB_SLUG_DUPLICATE: 'Two files declare the same slug in the same locale.',
      CB_KEY_MISSING:
        'With `links.resolve` set to `same-locale-key`, a file with a slug has no key.',
      CB_KEY_DUPLICATE: 'Two files declare the same key in the same locale.',
      CB_ALIAS_CONFLICT:
        "Two files declare the same alias, or an alias matches a page's slug or key.",
      CB_LINK_SELF: 'A `linksTo` target is the page itself.',
      CB_LINK_CROSS_LOCALE: 'A `linksTo` target resolves to a page in another locale.',
      CB_LINK_LOCALE_MISSING:
        "A `linksTo` target exists in another locale, and not in the page's own locale.",
      CB_LINK_UNRESOLVED: "A `linksTo` target matches no page's slug, key, or alias.",
      CB_LINK_ORPHAN: 'No other page names this page in its `linksTo`.',
    },
  },
  {
    title: 'Content integrity',
    intro:
      '`check` and Studio report these across the Markdown files. With a build, `check` reports four of them from the built pages instead, with the code the table names.',
    codes: {
      CB_TITLE_DUPLICATE:
        'Two files have the same frontmatter title. With a build: `CB_PAGE_TITLE_DUPLICATE`.',
      CB_DESCRIPTION_DUPLICATE:
        'Two files have the same frontmatter description. With a build: `CB_PAGE_DESCRIPTION_DUPLICATE`.',
      CB_H1_MULTIPLE: 'A file has more than one `#` heading. With a build: `CB_PAGE_H1_MULTIPLE`.',
      CB_HEADING_LEVEL_SKIPPED:
        'A heading is more than one level deeper than the heading before it.',
      CB_LOCALE_KEY_MISSING:
        'In a project with two or more locales, a localized page with a slug has no key.',
      CB_LOCALE_KEY_INCOMPLETE:
        'A key that localized pages share has no page in one or more of the locales.',
      CB_MARKDOWN_LINK_UNRESOLVED:
        'A relative link to a `.md` or `.mdx` file matches no scanned file. With a build: `CB_LINK_FILE_MISSING`.',
    },
  },
  {
    title: 'Content suggestions',
    intro: '`check` and Studio report these as suggestions. They never change the exit code.',
    codes: {
      CB_IMAGE_ALT_MISSING:
        'A Markdown image has no alt text. With a build: `CB_PAGE_IMAGE_ALT_MISSING`.',
    },
  },
  {
    title: 'SEO contract findings',
    intro:
      '`check` and Studio report these when the project has an SEO config. The links that a page type asks for are counted on the built pages, and reported with the `CB_PAGE_` codes.',
    codes: {
      CB_SEO_CONFIG_INVALID:
        'The SEO config does not match its schema. No other SEO finding is reported.',
      CB_SEO_PAGE_ID_DUPLICATE:
        'Two pages, written or planned, have the same SEO page id: the key, or the slug when there is no key.',
      CB_SEO_TYPE_MISSING:
        'A page gets no SEO page type from its frontmatter, a `pages` entry, or `pageDefaults`.',
      CB_SEO_TYPE_UNKNOWN: "A page's type is not in `pageTypes`.",
      CB_SEO_FRONTMATTER_MISSING: 'A field that `requiredFrontmatter` names is missing or empty.',
      CB_SEO_SECTION_MISSING: 'The outline has none of the headings of a `requiredSections` entry.',
      CB_SEO_BLOCK_REQUIRED: 'The page does not use a block that `requiredBlocks` names.',
      CB_SEO_BLOCK_RECOMMENDED: 'The page does not use a block that `recommendedBlocks` names.',
    },
  },
  {
    title: 'Agent guidance',
    intro:
      '`check` and Studio report this for the Claude Code skills that `contentbit agents` installs.',
    codes: {
      CB_SKILL_DRIFT:
        'An installed `contentbit-author` or `contentbit-audit` skill has another version than the one the CLI ships. Run `contentbit agents` to refresh it.',
    },
  },
  {
    title: 'Check settings',
    intro:
      '`check` and Studio report this for the `check` field of `contentbit.config.ts`. Only `check.severity` can turn it off.',
    codes: {
      CB_CONFIG_IGNORE_UNUSED:
        'An entry of `check.ignore` matches no finding. An entry for built-page codes only is not judged without a build, and an entry for other codes only, without Markdown.',
    },
  },
]

async function sourceFiles(dir) {
  const entries = await readdir(dir, { recursive: true })
  return entries
    .filter((entry) => entry.endsWith('.ts') && !/\.(test|d)\.ts$/.test(entry))
    .map((entry) => path.join(dir, entry))
}

const SEVERITIES = new Set(['error', 'warning', 'info'])

const find = (node, match) =>
  ts.forEachChild(node, (child) => (match(child) ? child : find(child, match)))

function literalSeverity(expression, file) {
  if (expression === undefined) return undefined
  if (ts.isStringLiteralLike(expression)) {
    return SEVERITIES.has(expression.text) ? expression.text : undefined
  }
  // An option such as `opts.unknownBlocks` counts at its default: `options.unknownBlocks ?? 'error'`.
  if (ts.isPropertyAccessExpression(expression)) {
    const option = find(
      file,
      (node) =>
        ts.isPropertyAssignment(node) &&
        node.name.getText(file) === expression.name.text &&
        ts.isBinaryExpression(node.initializer) &&
        node.initializer.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken,
    )
    return option && literalSeverity(option.initializer.right, file)
  }
  return undefined
}

function objectSeverity(object, file) {
  const property = object.properties.find(
    (node) => ts.isPropertyAssignment(node) && node.name.getText(file) === 'severity',
  )
  return property && literalSeverity(property.initializer, file)
}

function callSeverity(call, file) {
  const argument = call.arguments.map((node) => literalSeverity(node, file)).find(Boolean)
  if (argument) return argument
  const helper = find(
    file,
    (node) => ts.isFunctionDeclaration(node) && node.name?.text === call.expression.getText(file),
  )
  if (!helper) return undefined
  const parameter = helper.parameters.find((node) => node.name.getText(file) === 'severity')
  if (parameter) return literalSeverity(parameter.initializer, file)
  const finding = find(
    helper.body,
    (node) => ts.isObjectLiteralExpression(node) && objectSeverity(node, file),
  )
  return finding && objectSeverity(finding, file)
}

function unreadable(code, file) {
  const { line } = file.getLineAndCharacterOfPosition(code.getStart(file))
  const at = `${path.relative(PACKAGES, file.fileName)}:${line + 1}`
  throw new Error(`gen-finding-codes: cannot read the severity of ${code.text} at ${at}.`)
}

/** The severity of the finding that a code literal builds, or undefined where it builds none. */
function findingSeverity(code, file) {
  const { parent } = code
  if (ts.isCallExpression(parent)) return callSeverity(parent, file) ?? unreadable(code, file)
  if (ts.isPropertyAssignment(parent) && parent.name.getText(file) === 'code') {
    return objectSeverity(parent.parent, file) ?? unreadable(code, file)
  }
  return undefined
}

/** Every code in the core, project and CLI sources but the built-page codes, with the severities of the findings that report it. */
async function markdownSeverities() {
  const files = [
    ...(await sourceFiles(path.join(PACKAGES, 'core/src'))),
    ...(await sourceFiles(path.join(PACKAGES, 'project/src'))),
    ...(await sourceFiles(path.join(PACKAGES, 'cli/src'))),
  ]
  const severities = new Map()
  for (const fileName of files) {
    const text = await readFile(fileName, 'utf8')
    const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true)
    const visit = (node) => {
      if (
        ts.isStringLiteralLike(node) &&
        /^CB_[A-Z0-9_]+$/.test(node.text) &&
        !(node.text in DEFAULT_SEVERITY_BY_CODE)
      ) {
        if (!severities.has(node.text)) severities.set(node.text, new Set())
        const severity = findingSeverity(node, file)
        if (severity) severities.get(node.text).add(severity)
      }
      ts.forEachChild(node, visit)
    }
    visit(file)
  }
  return severities
}

function assertSameCodes(
  label,
  actual,
  documented,
  where = 'the tables in site/scripts/gen-finding-codes.mjs',
) {
  const missing = [...actual].filter((code) => !documented.has(code))
  const extra = [...documented].filter((code) => !actual.has(code))
  if (missing.length === 0 && extra.length === 0) return
  const lines = [`gen-finding-codes: the ${label} codes and their list differ.`]
  if (missing.length > 0) lines.push(`  Not listed: ${missing.join(', ')}`)
  if (extra.length > 0) lines.push(`  No such code: ${extra.join(', ')}`)
  lines.push(`  Update ${where}.`)
  throw new Error(lines.join('\n'))
}

const builtPageCodes = Object.keys(DEFAULT_SEVERITY_BY_CODE)
assertSameCodes('built-page', new Set(builtPageCodes), new Set(Object.keys(BUILT_PAGE)))
const ungrouped = builtPageCodes.filter(
  (code) => !BUILT_PAGE_GROUPS.some(({ prefix }) => code.startsWith(prefix)),
)
if (ungrouped.length > 0) {
  throw new Error(`gen-finding-codes: no group for ${ungrouped.join(', ')}`)
}
assertSameCodes(
  'built-page',
  new Set(builtPageCodes),
  new Set(TOPICS.flatMap(({ checks }) => Object.keys(checks))),
  'TOPICS in site/scripts/gen-finding-codes.mjs',
)
const unordered = MARKDOWN_GROUPS.filter(({ title }) => !MARKDOWN_ORDER.includes(title))
if (unordered.length > 0) {
  throw new Error(
    `gen-finding-codes: no place in MARKDOWN_ORDER for ${unordered.map(({ title }) => title).join(', ')}`,
  )
}
const markdownSeverity = await markdownSeverities()
assertSameCodes(
  'Markdown',
  new Set(markdownSeverity.keys()),
  new Set(MARKDOWN_GROUPS.flatMap(({ codes }) => Object.keys(codes))),
)
// The config's check settings accept only the codes check reports, so the CLI keeps their list.
// check reads links from the built pages, and reports no frontmatter link code.
const frontmatterLinkCodes = new Set(
  Object.keys(MARKDOWN_GROUPS.find(({ title }) => title === 'Frontmatter links').codes),
)
assertSameCodes(
  'checked Markdown',
  new Set([...markdownSeverity.keys()].filter((code) => !frontmatterLinkCodes.has(code))),
  new Set(CONTENT_FINDING_CODES),
  'CONTENT_FINDING_CODES in packages/built-site/src/site-check.ts',
)
const unclear = [...markdownSeverity].filter(([, severities]) => severities.size !== 1)
if (unclear.length > 0) {
  const found = unclear.map(
    ([code, severities]) => `${code} (${[...severities].join(', ') || 'none'})`,
  )
  throw new Error(`gen-finding-codes: no single severity for ${found.join(', ')}`)
}

// GFM ends a cell at every `|` that a backslash does not escape, even inside a code span.
const cellCount = (row) => row.replace(/\\./g, '').split('|').length - 2

const table = (rows) => {
  const lines = rows.map(
    ([code, severity, when]) =>
      `| ${[`\`${code}\``, severity, when].map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`,
  )
  const broken = lines.filter((line) => cellCount(line) !== 3)
  if (broken.length > 0) {
    throw new Error(`gen-finding-codes: rows without 3 cells:\n${broken.join('\n')}`)
  }
  return ['| Code | Severity | Reported when |', '| --- | --- | --- |', ...lines].join('\n')
}

const builtPageSections = BUILT_PAGE_GROUPS.map(({ prefix, title, intro }) => {
  const rows = builtPageCodes
    .filter((code) => code.startsWith(prefix))
    .map((code) => [code, DEFAULT_SEVERITY_BY_CODE[code], BUILT_PAGE[code]])
  return `### ${title}\n\n${intro}\n\n${table(rows)}`
})

const markdownSections = MARKDOWN_ORDER.map((title) =>
  MARKDOWN_GROUPS.find((group) => group.title === title),
).map(({ title, intro, codes }) => {
  const rows = Object.entries(codes).map(([code, when]) => [
    code,
    ...markdownSeverity.get(code),
    when,
  ])
  return `### ${title}\n\n${intro}\n\n${table(rows)}`
})

const strictSeoCodes = [...SEO_CONTRACT_CODES].map((code) => `\`${code}\``)

const page = `---
title: Finding codes
description: Every code that contentbit check, validate, and Studio report, with its severity and what makes contentbit report it.
---

{/* GENERATED FILE — do not edit. Run scripts/gen-finding-codes.mjs */}

Every finding has a stable code. \`check --json\` and \`validate\` print it, and
an agent or a CI script can match on it. For the same list in plain words,
read [What check looks for](/docs/guides/checks).

## Severities

| Severity | Effect on the exit code |
| --- | --- |
| \`error\` | \`check\` and \`validate\` exit 1. |
| \`warning\` | \`check --strict\` and \`validate --strict-warnings\` exit 1. |
| \`info\` | None. \`check\` prints it and leaves it out of the counts. |

These are the defaults. [Ignore a finding](/docs/guides/ignore) shows how to
change one in the config.

## Built-page findings

\`check\` and Studio read these from the build folder, and
\`contentbit context <page>\` lists the ones of its page.

${builtPageSections.join('\n\n')}

### How built-page findings are counted

- **Template findings.** A page finding that the same layout element gives on
  two or more pages is reported once, with every page it affects. A finding
  with no element, such as a sitemap finding, is reported on each page.
- **Layout titles.** When the layout renders one title or description in place
  of each document's own, the mismatch is one template finding, and those pages
  report no duplicate of it.
- **Stale builds.** When a Markdown document changed after the build, every
  built-page error at that document or on its page is a warning, since a
  rebuild may clear it.
- **\`--strict-seo\`.** \`check --strict-seo\` also exits 1 on the warnings of an
  SEO page type: ${strictSeoCodes.join(', ')}, and the \`CB_SEO_\` warnings.

## Markdown findings

These come from the Markdown files that \`content\` in \`contentbit.config.ts\`
lists. \`check\` prints them after the built-page findings. The last two
groups concern only projects that use typed blocks or \`validate\`.

${markdownSections.join('\n\n')}
`

const checkTable = (rows) =>
  ['| What check reports | Severity | Code |', '| --- | --- | --- |']
    .concat(rows.map(([code, severity, text]) => `| ${text} | ${severity} | \`${code}\` |`))
    .join('\n')

const topicSections = TOPICS.map(({ title, intro, checks }) => {
  const rows = Object.entries(checks).map(([code, text]) => [
    code,
    DEFAULT_SEVERITY_BY_CODE[code],
    text,
  ])
  return [`## ${title}`, ...(intro ? [intro] : []), checkTable(rows)].join('\n\n')
})

const markdownCheckRows = Object.entries(MARKDOWN_CHECKS).map(([code, text]) => {
  if (!markdownSeverity.has(code)) {
    throw new Error(`gen-finding-codes: MARKDOWN_CHECKS names ${code}, which no source reports.`)
  }
  return [code, ...markdownSeverity.get(code), text]
})

const checksPage = `---
title: What check looks for
description: The ${builtPageCodes.length} problems contentbit check reports on a site's built pages, grouped by topic, with what fails a build and what only warns.
---

{/* GENERATED FILE — do not edit. Run scripts/gen-finding-codes.mjs */}

\`contentbit check\` reads the HTML your build wrote and reports
${builtPageCodes.length} kinds of problem on the built pages. An error fails
the command, and so fails a CI job. A warning does not, unless you run
\`check --strict\`.

Most checks skip a page marked \`noindex\`, since a search engine does not
index it.

${topicSections.join('\n\n')}

## Markdown

\`check\` also reads the Markdown files your config lists, for what the built
pages cannot show:

${checkTable(markdownCheckRows)}

## Where each finding points

Every finding names the place to fix it: a line of a Markdown file, an element
of the layout that repeats the problem on several pages, or a page.
[Check a site](/docs/guides/check#read-the-report) shows each one in a report.

## Next steps

- [Ignore a finding](/docs/guides/ignore) when one is there on purpose, or change its severity.
- [Finding codes](/docs/reference/finding-codes) gives the exact condition of every code. It also
  lists the codes this page leaves out: SEO contracts, typed blocks, the check settings, the
  installed agent skills, and \`validate\`.
`

await writeFile(CHECKS_OUT, checksPage, 'utf8')

await writeFile(OUT, page, 'utf8')
const markdownCount = MARKDOWN_GROUPS.reduce((sum, { codes }) => sum + Object.keys(codes).length, 0)
console.log(
  `generated reference/finding-codes.mdx (${builtPageCodes.length} built-page and ${markdownCount} Markdown codes)`,
)
