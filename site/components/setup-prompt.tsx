'use client'

import { CopyButton } from '@/components/copy-button'
import { InstallTabs } from '@/components/install-tabs'
import { SETUP_PROMPT } from '@/lib/setup-prompt.mjs'
import { useSharedChoice } from '@/lib/use-shared-choice'
import { cn } from '@/lib/utils'
import { ArrowUpRight } from 'lucide-react'
import posthog from 'posthog-js'
import { useState } from 'react'

interface Agent {
  id: string
  text: string
  command?: true
  href?: string
}

const AGENTS = [
  { id: 'prompt', text: SETUP_PROMPT },
  { id: 'claude', text: `claude "${SETUP_PROMPT}"`, command: true },
  { id: 'codex', text: `codex "${SETUP_PROMPT}"`, command: true },
  {
    id: 'cursor',
    text: SETUP_PROMPT,
    href: `https://cursor.com/link/prompt?${new URLSearchParams({ text: SETUP_PROMPT })}`,
  },
] as const satisfies readonly Agent[]

type AgentId = (typeof AGENTS)[number]['id']

const AGENT_IDS = AGENTS.map(({ id }) => id)

/** The prompt that hands contentbit's setup to a coding agent, for each agent. */
export function SetupPrompt() {
  const [id, setId] = useSharedChoice<AgentId>('contentbit-agent', AGENT_IDS, 'prompt')
  const agent: Agent = AGENTS.find((a) => a.id === id) ?? AGENTS[0]

  return (
    <div className="not-prose bg-card border text-left shadow-sm">
      <div className="flex items-center border-b">
        {AGENTS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setId(a.id)}
            aria-pressed={a.id === id}
            className={cn(
              'border-r px-3 py-1.5 font-mono text-xs transition-colors',
              a.id === id
                ? 'bg-background text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {a.id}
          </button>
        ))}
      </div>
      <div className="flex items-start gap-2 py-1.5 pr-1.5 pl-4">
        <p className="text-muted-foreground flex-1 py-1 font-mono text-xs leading-relaxed break-words">
          {agent.command && <span className="text-foreground/50 select-none">$ </span>}
          {agent.text}
        </p>
        {agent.href ? (
          <a
            href={agent.href}
            target="_blank"
            rel="noreferrer noopener"
            onClick={() => posthog.capture('setup_prompt_opened', { agent: agent.id })}
            className="text-muted-foreground hover:text-foreground inline-flex h-7 shrink-0 items-center gap-1 px-1.5 font-mono text-xs transition-colors"
          >
            Open
            <ArrowUpRight className="size-3.5" />
          </a>
        ) : (
          <CopyButton
            value={agent.text}
            onCopy={() => posthog.capture('setup_prompt_copied', { agent: agent.id })}
          />
        )}
      </div>
    </div>
  )
}

const MODES = [
  { id: 'command', label: 'Run it yourself' },
  { id: 'agent', label: 'Ask your agent' },
] as const

/** The homepage's setup: the init command, or the prompt for an agent. */
export function SetupChoice() {
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>('command')
  return (
    <div>
      <div className="mb-3 flex justify-center">
        <div className="bg-background/70 inline-flex border p-0.5 text-xs backdrop-blur">
          {MODES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              aria-pressed={id === mode}
              className={cn(
                'px-3 py-1 transition-colors',
                id === mode
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {mode === 'command' ? <InstallTabs command="contentbit@latest init" /> : <SetupPrompt />}
    </div>
  )
}
