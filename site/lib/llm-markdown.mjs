import { SETUP_PROMPT } from './setup-prompt.mjs'

export function parseFrontmatter(raw) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n/)
  if (!match) return { meta: {}, body: raw }
  const meta = {}
  for (const line of match[1].split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { meta, body: raw.slice(match[0].length) }
}

/** MDX → plain markdown an LLM can read: Live blocks become fences, tabs unwrap, the setup prompt becomes a quote. */
export function mdxToMarkdown(body) {
  return body
    .replace(/<SetupPrompt\s*\/>/g, `> ${SETUP_PROMPT}`)
    .replace(/<Live>\s*\{`\n?([\s\S]*?)\n?`\}\s*<\/Live>/g, (_, src) => `\`\`\`md\n${src}\n\`\`\``)
    .replace(/<Tabs[^>]*>/g, '')
    .replace(/<\/Tabs>/g, '')
    .replace(/<Tab[^>]*>/g, '')
    .replace(/<\/Tab>/g, '')
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}
