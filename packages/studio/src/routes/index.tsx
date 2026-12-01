import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  KeyRound,
  Link2Off,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import {
  FileFindings,
  Metric,
  NoBuild,
  Panel,
  plural,
  relativeTo,
  severityTone,
  SiteFindingItem,
  StudioNav,
} from '../components/studio'
import { Button } from '../components/ui/button'
import { fetchSite } from '../lib/api'
import type { FindingCounts, StudioSite } from '../server/site'

interface SiteSearch {
  q: string
}

const ORIGIN_SOURCES = {
  flag: 'from --origin',
  config: 'from site.origin',
  canonicals: 'inferred from canonicals',
} as const

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): SiteSearch => ({
    q: typeof search.q === 'string' ? search.q : '',
  }),
  component: SiteView,
})

function SiteView() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: '/' })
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

  const pages = useMemo(() => {
    if (site?.kind !== 'built') return []
    const query = search.q.toLowerCase().trim()
    return site.context.pages.filter((page) =>
      [page.path, page.title, page.source && relativeTo(site.root, page.source), page.type]
        .concat(page.primaryKeyword)
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [site, search.q])

  const built = site?.kind === 'built' ? site : undefined
  const attached = built?.context.pages.filter(({ source }) => source !== undefined).length ?? 0

  return (
    <main className="min-h-svh bg-background text-foreground">
      <section className="border-b bg-muted/30">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-6">
          <StudioNav />
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="font-mono text-xs uppercase text-muted-foreground">contentbit studio</p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight">Built pages</h1>
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                The pages the build serves, as contentbit check and contentbit context read them.
              </p>
            </div>
            <Button onClick={refresh} disabled={refreshing} className="w-fit gap-2">
              <RefreshCw className={refreshing ? 'size-4 animate-spin' : 'size-4'} />
              Refresh
            </Button>
          </div>

          {built && (
            <>
              <dl className="grid gap-x-6 gap-y-1 text-sm md:grid-cols-[auto_1fr]">
                <dt className="text-muted-foreground">Build</dt>
                <dd className="font-mono">
                  {relativeTo(built.root, built.context.build)},{' '}
                  {plural(built.context.pages.length, 'page')}
                </dd>
                <dt className="text-muted-foreground">Origin</dt>
                <dd className="font-mono">
                  {built.context.origin
                    ? `${built.context.origin.url} (${ORIGIN_SOURCES[built.context.origin.source]})`
                    : 'unknown'}
                </dd>
                <dt className="text-muted-foreground">Markdown</dt>
                <dd>
                  {built.markdownFiles === 0
                    ? 'none'
                    : `${plural(built.markdownFiles, 'file')}, ${attached} with a built page`}
                </dd>
                {built.summary.ignored > 0 && (
                  <>
                    <dt className="text-muted-foreground">Ignored</dt>
                    <dd>{`${plural(built.summary.ignored, 'finding')}, by check.severity and check.ignore`}</dd>
                  </>
                )}
              </dl>
              <div className="grid gap-px overflow-hidden rounded-sm border bg-border md:grid-cols-4">
                <Metric label="pages" value={built.summary.pages} />
                <Metric
                  label="errors"
                  value={built.summary.errors}
                  tone={built.summary.errors > 0 ? 'bad' : 'ok'}
                />
                <Metric
                  label="warnings"
                  value={built.summary.warnings}
                  tone={built.summary.warnings > 0 ? 'warn' : 'ok'}
                />
                <Metric label="template findings" value={built.context.templateFindings.length} />
              </div>
            </>
          )}
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          {error && (
            <Panel title="Error" icon={<AlertTriangle className="size-4" />}>
              <p className="text-sm text-destructive">{error}</p>
            </Panel>
          )}
          {!site && !error && (
            <div className="border p-4 text-sm text-muted-foreground">Reading the site...</div>
          )}
          {site?.kind === 'unbuilt' && <NoBuild {...site} />}
          {built && built.staleSources.length > 0 && (
            <Panel title="Stale build" icon={<AlertTriangle className="size-4" />}>
              <p className="text-sm">
                {plural(built.staleSources.length, 'Markdown file')} changed after the build, so its
                pages may not show them yet. Rebuild the site and press Refresh.
              </p>
            </Panel>
          )}
          {built && (
            <>
              <label className="relative flex min-w-0 items-center">
                <Search className="pointer-events-none absolute left-3 size-4 text-muted-foreground" />
                <input
                  value={search.q}
                  onChange={(event) =>
                    void navigate({ to: '/', search: { q: event.target.value } })
                  }
                  placeholder="Search path, title, source, type, keyword..."
                  className="h-10 w-full border bg-background pl-9 pr-3 text-sm outline-none transition-colors focus:border-foreground"
                />
              </label>
              <div className="overflow-hidden border">
                <div className="grid grid-cols-[1.4fr_1fr_0.4fr_0.6fr_0.7fr_2rem] gap-px border-b bg-border text-xs font-medium uppercase text-muted-foreground">
                  {['Page', 'Source', 'Words', 'Links in', 'Findings', ''].map((label) => (
                    <div key={label} className="bg-muted/50 px-3 py-2">
                      {label}
                    </div>
                  ))}
                </div>
                <div className="divide-y">
                  {pages.map((page) => (
                    <Link
                      key={page.path}
                      to="/page"
                      search={{ path: page.path }}
                      className="grid grid-cols-[1.4fr_1fr_0.4fr_0.6fr_0.7fr_2rem] gap-px bg-border text-sm transition-colors hover:bg-foreground/20"
                    >
                      <div className="min-w-0 bg-background px-3 py-3">
                        <p className="truncate font-mono text-xs">{page.path}</p>
                        <p className="truncate text-muted-foreground">{page.title ?? 'No title'}</p>
                      </div>
                      <div className="min-w-0 bg-background px-3 py-3 font-mono text-xs text-muted-foreground">
                        <p className="truncate">
                          {page.source ? relativeTo(built.root, page.source) : 'none'}
                        </p>
                        {page.type && <p className="truncate">{page.type}</p>}
                      </div>
                      <div className="bg-background px-3 py-3 font-mono text-xs">{page.words}</div>
                      <div className="bg-background px-3 py-3 text-xs">
                        {page.linksIn.content} content
                        <span className="block text-muted-foreground">
                          {page.linksIn.layout} layout
                        </span>
                      </div>
                      <div className="bg-background px-3 py-3 text-xs">
                        <FindingCount counts={built.findingCountsByPage[page.path]} />
                      </div>
                      <div className="flex items-center justify-center bg-background px-2 py-3">
                        <ArrowRight className="size-4 text-muted-foreground" />
                      </div>
                    </Link>
                  ))}
                  {pages.length === 0 && (
                    <div className="p-4 text-sm text-muted-foreground">
                      No built page matches the search.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {built && (
          <aside className="flex flex-col gap-4">
            <Panel title="Template findings" icon={<AlertTriangle className="size-4" />}>
              {built.context.templateFindings.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {built.context.templateFindings.slice(0, 5).map((finding, index) => (
                    <li key={`${finding.code}-${index}`} className="border bg-muted/30 px-2 py-1.5">
                      <span className={`font-medium ${severityTone(finding.severity)}`}>
                        {finding.code}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {finding.origin.kind === 'template' &&
                          `on ${plural(finding.origin.pages.length, 'page')}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Link
                to="/templates"
                className="mt-3 inline-block text-sm font-medium underline underline-offset-4"
              >
                All template findings
              </Link>
            </Panel>

            {built.unbuiltFindings.length > 0 && (
              <Panel title="Not on a built page" icon={<AlertTriangle className="size-4" />}>
                <p className="mb-2 text-xs text-muted-foreground">
                  Findings about a URL the build has no page for.
                </p>
                <ul className="space-y-2">
                  {built.unbuiltFindings.map((finding, index) => (
                    <SiteFindingItem
                      key={`${finding.code}-${index}`}
                      finding={finding}
                      root={built.root}
                      showPage
                    />
                  ))}
                </ul>
              </Panel>
            )}

            {built.configFindings.length > 0 && (
              <Panel title="Check settings" icon={<SlidersHorizontal className="size-4" />}>
                <FileFindings root={built.root} findings={built.configFindings} />
              </Panel>
            )}

            {built.agentGuidanceFindings.length > 0 && (
              <Panel title="Agent guidance" icon={<Bot className="size-4" />}>
                <FileFindings root={built.root} findings={built.agentGuidanceFindings} />
              </Panel>
            )}

            <Panel title="Unlinked pages" icon={<Link2Off className="size-4" />}>
              <p className="mb-2 text-xs text-muted-foreground">
                Indexable pages, other than the home page, that no content link on another page
                points to.
              </p>
              {built.context.unlinked.length === 0 ? (
                <p className="text-sm text-muted-foreground">None.</p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-auto text-sm">
                  {built.context.unlinked.map((path) => (
                    <li key={path}>
                      <Link
                        to="/page"
                        search={{ path }}
                        className="break-all font-mono text-xs hover:underline"
                      >
                        {path}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel title="Primary keywords" icon={<KeyRound className="size-4" />}>
              <CompetingKeywords keywords={built.context.keywords} />
            </Panel>
          </aside>
        )}
      </section>
    </main>
  )
}

function FindingCount({ counts }: { counts?: FindingCounts }) {
  if (!counts) return <span className="text-emerald-700">none</span>
  return (
    <>
      {counts.errors > 0 && (
        <span className="block text-destructive">{plural(counts.errors, 'error')}</span>
      )}
      {counts.warnings > 0 && (
        <span className="block text-amber-700">{plural(counts.warnings, 'warning')}</span>
      )}
    </>
  )
}

function CompetingKeywords({
  keywords,
}: {
  keywords: Extract<StudioSite, { kind: 'built' }>['context']['keywords']
}) {
  const competing = keywords.filter(({ pages }) => pages.length > 1)
  if (keywords.length === 0) {
    return <p className="text-sm text-muted-foreground">No page declares a primary keyword.</p>
  }
  if (competing.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {plural(keywords.length, 'primary keyword')}, each declared by one page.
      </p>
    )
  }
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs text-muted-foreground">
        {plural(keywords.length, 'primary keyword')}, {competing.length} declared by more than one
        page:
      </p>
      <ul className="max-h-64 space-y-2 overflow-auto">
        {competing.map(({ keyword, locale, pages }) => (
          <li key={`${locale ?? ''}-${keyword}`} className="border bg-muted/30 px-2 py-1.5">
            <p className="font-medium">
              {keyword}
              {locale && <span className="ml-1 text-xs text-muted-foreground">({locale})</span>}
            </p>
            {pages.map((path) => (
              <Link
                key={path}
                to="/page"
                search={{ path }}
                className="block break-all font-mono text-xs text-muted-foreground hover:underline"
              >
                {path}
              </Link>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
