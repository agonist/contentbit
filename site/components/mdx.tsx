import type { MDXComponents } from 'mdx/types'

import defaultMdxComponents from 'fumadocs-ui/mdx'
import { Tab, Tabs } from 'fumadocs-ui/components/tabs'

import { AgentSession } from './agent-session'
import { Live } from './live'
import { SetupPrompt } from './setup-prompt'
import { TerminalDemo } from './terminal-demo'

export function getMDXComponents(components?: MDXComponents) {
  return {
    ...defaultMdxComponents,
    AgentSession,
    Live,
    SetupPrompt,
    Tab,
    Tabs,
    TerminalDemo,
    ...components,
  } satisfies MDXComponents
}

export const useMDXComponents = getMDXComponents
