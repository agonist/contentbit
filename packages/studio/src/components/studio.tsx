import type { ContentProjectFinding } from '@contentbit/core'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import type { ContentFinding, SiteFinding } from '../server/site'

const NAV_LINK = 'px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground'
const NAV_ACTIVE = 'bg-foreground px-2.5 py-1.5 text-xs font-medium text-background'

export function StudioNav() {
  const props = { activeProps: { className: NAV_ACTIVE }, inactiveProps: { className: NAV_LINK } }
  return (
    <nav className="flex w-fit items-center gap-1 border bg-background p-1">
      <Link
        to="/"
        search={{ q: '' }}
        activeOptions={{ exact: true, includeSearch: false }}
        {...props}
      >
        Pages
      </Link>
      <Link to="/templates" {...props}>
        Template findings
      </Link>
      <Link
        to="/documents"
        search={{ q: '', status: 'all', sort: 'status', dir: 'asc' }}
        activeOptions={{ includeSearch: false }}
        {...props}
      >
        Documents
      </Link>
    </nav>
  )
}

export function Panel({
  title,
  icon,
  children,
}: {
  title: string
  icon?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="border bg-background">
      <div className="flex items-center gap-2 border-b bg-muted/40 px-4 py-3">
        {icon}
        <h2 className="text-sm font-semibold">{title}</h2>
      </div>
      <div className="p-4">{children}</div>
    </section>
  )
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className="inline-flex border bg-background px-2 py-0.5 text-xs">{children}</span>
}

export function Metric({
  label,
  value,
  tone,
}: {
  label: string
  value: number | string
  tone?: 'bad' | 'warn' | 'ok'
}) {
  const color =
    tone === 'bad'
      ? 'text-destructive'
      : tone === 'warn'
        ? 'text-amber-600'
        : tone === 'ok'
          ? 'text-emerald-600'
          : 'text-foreground'
  return (
    <div className="bg-background p-4">
      <div className="mb-3 text-xs uppercase text-muted-foreground">{label}</div>
      <div className={`font-mono text-3xl font-semibold ${color}`}>{value}</div>
    </div>
  )
}

export function relativeTo(root: string, file: string): string {
  const separator = file[root.length]
  const inside = file.startsWith(root) && (separator === '/' || separator === '\\')
  return inside ? file.slice(root.length + 1) : file
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

export function severityTone(severity: string): string {
  return severity === 'error'
    ? 'text-destructive'
    : severity === 'warning'
      ? 'text-amber-700'
      : 'text-blue-700'
}

export function SiteFindingItem({
  finding,
  root,
  showPage = false,
}: {
  finding: SiteFinding
  root: string
  showPage?: boolean
}) {
  const { origin } = finding
  return (
    <li className="border bg-muted/30 p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <span className={`font-medium ${severityTone(finding.severity)}`}>{finding.code}</span>
        {origin.kind === 'template' ? (
          <Link to="/templates" className="text-xs text-muted-foreground hover:text-foreground">
            template, {plural(origin.pages.length, 'page')}
          </Link>
        ) : origin.kind === 'source' ? (
          <span className="break-all font-mono text-xs text-muted-foreground">
            {relativeTo(root, origin.file)}:{origin.line}
          </span>
        ) : showPage ? (
          <span className="break-all font-mono text-xs text-muted-foreground">{origin.page}</span>
        ) : null}
      </div>
      <p className="mt-1 break-words">{finding.message}</p>
      {finding.hint && <p className="mt-2 text-xs text-muted-foreground">{finding.hint}</p>}
    </li>
  )
}

export function ContentFindingItem({ finding }: { finding: ContentProjectFinding }) {
  return (
    <li className="border bg-muted/30 p-3 text-sm">
      <div className="flex items-start justify-between gap-3">
        <span className={`font-medium ${severityTone(finding.severity)}`}>{finding.code}</span>
        {finding.line !== undefined && (
          <span className="font-mono text-xs text-muted-foreground">:{finding.line}</span>
        )}
      </div>
      <p className="mt-1 break-words">{finding.message}</p>
      {finding.hint && <p className="mt-2 text-xs text-muted-foreground">{finding.hint}</p>}
    </li>
  )
}

export function AgentGuidanceFindings({
  root,
  findings,
}: {
  root: string
  findings: ContentFinding[]
}) {
  return (
    <ul className="space-y-3">
      {findings.map((finding, index) => (
        <li key={`${finding.code}-${index}`} className="border bg-muted/30 p-3 text-sm">
          <span className={`font-medium ${severityTone(finding.severity)}`}>{finding.code}</span>
          <p className="break-all font-mono text-xs text-muted-foreground">
            {relativeTo(root, finding.file)}
            {finding.line !== undefined && `:${finding.line}`}
          </p>
          <p className="mt-1 break-words">{finding.message}</p>
          {finding.hint && <p className="mt-2 text-xs text-muted-foreground">{finding.hint}</p>}
        </li>
      ))}
    </ul>
  )
}

export function NoBuild({
  root,
  searched,
  buildCommand,
  markdownFiles,
}: {
  root: string
  searched: string[]
  buildCommand: string
  markdownFiles: number
}) {
  const folders = searched.map((folder) => relativeTo(root, folder))
  return (
    <Panel title="No build folder">
      <div className="space-y-3 text-sm">
        <p>
          Studio looked for an <code className="font-mono">index.html</code> in{' '}
          {folders.slice(0, -1).join(', ')} and {folders.at(-1)} and found none. Built pages, page
          context and template findings need the site&apos;s build.
        </p>
        <p>
          Build the site with <code className="font-mono">{buildCommand}</code> and press Refresh,
          or start Studio on another folder with{' '}
          <code className="font-mono">contentbit studio --build &lt;folder&gt;</code>.
        </p>
        {markdownFiles > 0 && (
          <p>
            <Link
              to="/documents"
              search={{ q: '', status: 'all', sort: 'status', dir: 'asc' }}
              className="font-medium underline underline-offset-4"
            >
              {plural(markdownFiles, 'Markdown document')}
            </Link>{' '}
            can be browsed meanwhile.
          </p>
        )}
      </div>
    </Panel>
  )
}
