import { createFileRoute, Link } from '@tanstack/react-router'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'

import { NoBuild, Panel, plural, severityTone, StudioNav } from '../components/studio'
import { Button } from '../components/ui/button'
import { fetchSite } from '../lib/api'
import type { SiteFinding, StudioSite } from '../server/site'

export const Route = createFileRoute('/templates')({
  component: TemplateFindings,
})

function TemplateFindings() {
  const [site, setSite] = useState<StudioSite | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  async function refresh() {
    setRefreshing(true)
    setError(null)
    try {
      setSite(await fetchSite())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const findings = site?.kind === 'built' ? site.context.templateFindings : []

  return (
    <main className="min-h-svh bg-background text-foreground">
      <section className="border-b bg-muted/30">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-6">
          <StudioNav />
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs uppercase text-muted-foreground">contentbit studio</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight">Template findings</h1>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                Findings the layout or a shared component renders rather than one page&apos;s
                content, each reported once with every built page it affects.
              </p>
            </div>
            <Button onClick={refresh} disabled={refreshing} className="w-fit gap-2">
              <RefreshCw className={refreshing ? 'size-4 animate-spin' : 'size-4'} />
              Refresh
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-5">
        {error && (
          <Panel title="Error" icon={<AlertTriangle className="size-4" />}>
            <p className="text-sm text-destructive">{error}</p>
          </Panel>
        )}
        {!site && !error && (
          <div className="border p-4 text-sm text-muted-foreground">Reading the site...</div>
        )}
        {site?.kind === 'unbuilt' && <NoBuild {...site} />}
        {site?.kind === 'built' && findings.length === 0 && (
          <div className="border p-4 text-sm text-muted-foreground">
            No template findings: no finding repeats across pages from the layout.
          </div>
        )}
        {findings.map((finding, index) => (
          <TemplateFinding key={`${finding.code}-${index}`} finding={finding} />
        ))}
      </section>
    </main>
  )
}

function TemplateFinding({ finding }: { finding: SiteFinding }) {
  if (finding.origin.kind !== 'template') return null
  const { element, pages } = finding.origin
  const targets = new Map<string, string[]>()
  for (const { page, target } of finding.occurrences ?? []) {
    if (target !== undefined) targets.set(page, [...(targets.get(page) ?? []), target])
  }
  return (
    <section className="border bg-background">
      <div className="flex flex-col gap-1 border-b bg-muted/40 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <h2 className="text-sm font-semibold">
          <span className={severityTone(finding.severity)}>{finding.severity}</span> {finding.code}
        </h2>
        <span className="text-xs text-muted-foreground">
          {element !== undefined && <span className="mr-2 font-mono">{element}</span>}
          on {plural(pages.length, 'page')}
        </span>
      </div>
      <div className="space-y-3 p-4 text-sm">
        <p className="break-words">{finding.message}</p>
        {finding.hint && <p className="text-xs text-muted-foreground">{finding.hint}</p>}
        <ul className="grid max-h-72 gap-1 overflow-auto md:grid-cols-2">
          {pages.map((path) => (
            <li key={path} className="min-w-0">
              <Link
                to="/page"
                search={{ path }}
                className="break-all font-mono text-xs hover:underline"
              >
                {path}
              </Link>
              {targets.has(path) && (
                <span className="ml-2 break-all font-mono text-xs text-muted-foreground">
                  {targets.get(path)?.join(', ')}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
