import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ArrowLeft,
  FileCode2,
  Link2,
  ListTree,
  RefreshCw,
  Target,
  Globe,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'

import {
  Badge,
  ContentFindingItem,
  Panel,
  plural,
  relativeTo,
  SiteFindingItem,
  StudioNav,
} from '../components/studio'
import { Button } from '../components/ui/button'
import { fetchPage } from '../lib/api'
import type { LinkOutTarget, PageContext, StudioPage } from '../server/site'

interface PageSearch {
  path: string
}

export const Route = createFileRoute('/page')({
  validateSearch: (search: Record<string, unknown>): PageSearch => ({
    path: typeof search.path === 'string' ? search.path : '',
  }),
  component: PageView,
})

function PageView() {
  const search = Route.useSearch()
  const [page, setPage] = useState<StudioPage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  async function refresh() {
    if (!search.path) {
      setError('Missing page path.')
      return
    }
    setRefreshing(true)
    setError(null)
    try {
      setPage(await fetchPage(search.path))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [search.path])

  const context = page?.context.page === search.path ? page.context : undefined
  const root = page?.root ?? ''

  return (
    <main className="min-h-svh bg-background text-foreground">
      <header className="border-b bg-muted/30">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-5">
          <StudioNav />
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Button asChild variant="outline" className="w-fit gap-2">
              <Link to="/" search={{ q: '' }}>
                <ArrowLeft className="size-4" />
                Pages
              </Link>
            </Button>
            <Button onClick={refresh} disabled={refreshing} className="w-fit gap-2">
              <RefreshCw className={refreshing ? 'size-4 animate-spin' : 'size-4'} />
              Refresh
            </Button>
          </div>
          <div>
            <p className="font-mono text-xs uppercase text-muted-foreground">page context</p>
            <h1 className="mt-1 break-all font-mono text-2xl font-semibold tracking-tight">
              {search.path || 'Built page'}
            </h1>
            {context && (
              <>
                {context.url && (
                  <a
                    href={context.url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block break-all text-sm text-muted-foreground hover:underline"
                  >
                    {context.url}
                  </a>
                )}
                <p className="mt-1 text-sm">
                  Source:{' '}
                  {context.source ? (
                    <Link
                      to="/document"
                      search={{ path: context.source.file }}
                      className="font-mono underline underline-offset-4"
                    >
                      {relativeTo(root, context.source.file)}
                    </Link>
                  ) : (
                    <span className="text-muted-foreground">none</span>
                  )}
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <Badge>{plural(context.words, 'word')}</Badge>
                  <Badge>{plural(context.linksIn.length, 'link')} in</Badge>
                  <Badge>{plural(context.linksOut.length, 'link')} out</Badge>
                  <Badge>{plural(context.findings.length, 'finding')}</Badge>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl gap-5 px-5 py-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          {error && (
            <Panel title="Error" icon={<AlertTriangle className="size-4" />}>
              <p className="text-sm text-destructive">{error}</p>
            </Panel>
          )}
          {!context && !error && (
            <Panel title="Loading" icon={<RefreshCw className="size-4" />}>
              <p className="text-sm">Reading the page...</p>
            </Panel>
          )}
          {context && (
            <>
              <Panel title="Served" icon={<Globe className="size-4" />}>
                <Facts
                  rows={[
                    ['Title', context.served.title],
                    ['Description', context.served.description],
                    ['Canonical', context.served.canonical],
                    ['Lang', context.served.lang],
                    [
                      'Robots',
                      `${context.served.robots.noindex ? 'noindex' : 'index'}, ${context.served.robots.nofollow ? 'nofollow' : 'follow'}`,
                    ],
                    [
                      'Hreflang',
                      context.served.alternates
                        .map(({ hreflang, href }) => `${hreflang} ${href}`)
                        .join(', ') || undefined,
                    ],
                    ['Structured data', context.served.structuredData.join(', ') || undefined],
                  ]}
                />
              </Panel>

              {context.declared && (
                <Panel title="Declared" icon={<FileCode2 className="size-4" />}>
                  <Facts
                    rows={[
                      ['Title', context.declared.title],
                      ['Description', context.declared.description],
                      ['Type', context.declared.type],
                      ['Intent', context.declared.intent],
                      ['Primary keyword', context.declared.keywords?.primary],
                      ['Secondary keywords', context.declared.keywords?.secondary?.join(', ')],
                      ['LSI keywords', context.declared.keywords?.lsi?.join(', ')],
                    ]}
                  />
                </Panel>
              )}

              <Panel
                title={`Outline, ${plural(context.words, 'word')}`}
                icon={<ListTree className="size-4" />}
              >
                <Outline context={context} />
              </Panel>

              <Panel title="Links out" icon={<Link2 className="size-4" />}>
                <LinksOut context={context} />
              </Panel>

              <Panel title="Links in" icon={<Link2 className="size-4" />}>
                <LinksIn context={context} />
              </Panel>
            </>
          )}
        </div>

        {context && (
          <aside className="space-y-5">
            <Panel title="Findings" icon={<AlertTriangle className="size-4" />}>
              {context.findings.length > 0 ? (
                <ul className="space-y-3">
                  {context.findings.map((finding, index) => (
                    <SiteFindingItem
                      key={`${finding.code}-${index}`}
                      finding={finding}
                      root={root}
                    />
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">No findings on this page.</p>
              )}
            </Panel>

            {context.source && (
              <Panel title="Markdown findings" icon={<FileCode2 className="size-4" />}>
                {context.contentFindings.length > 0 ? (
                  <ul className="space-y-3">
                    {context.contentFindings.map((finding, index) => (
                      <ContentFindingItem key={`${finding.code}-${index}`} finding={finding} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">No findings in its source.</p>
                )}
              </Panel>
            )}

            {context.contract && (
              <Panel title="Contract" icon={<Target className="size-4" />}>
                <Contract contract={context.contract} />
              </Panel>
            )}
          </aside>
        )}
      </section>
    </main>
  )
}

function Facts({ rows }: { rows: Array<[string, string | undefined]> }) {
  return (
    <dl className="grid gap-x-4 gap-y-2 text-sm md:grid-cols-[10rem_1fr]">
      {rows.map(([label, value]) => (
        <Row key={label} label={label}>
          {value ?? <span className="text-muted-foreground">none</span>}
        </Row>
      ))}
    </dl>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-xs uppercase text-muted-foreground md:pt-0.5">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  )
}

function Outline({ context }: { context: PageContext }) {
  return (
    <div className="space-y-3 text-sm">
      {context.intro && (
        <p className="line-clamp-3 text-muted-foreground">
          <span className="mr-2 font-mono text-xs uppercase">intro</span>
          {context.intro}
        </p>
      )}
      {context.outline.length === 0 && <p className="text-muted-foreground">No headings.</p>}
      <ul className="space-y-2">
        {context.outline.map((heading, index) => (
          <li
            key={`${heading.text}-${index}`}
            style={{ paddingLeft: `${(heading.level - 1) * 1.25}rem` }}
          >
            <p>
              <span className="mr-2 font-mono text-xs text-muted-foreground">h{heading.level}</span>
              <span className="font-medium">{heading.text}</span>
              {heading.id && (
                <span className="ml-2 font-mono text-xs text-muted-foreground">#{heading.id}</span>
              )}
              <span className="ml-2 text-xs text-muted-foreground">
                {plural(heading.words, 'word')}
              </span>
            </p>
            {heading.body && (
              <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{heading.body}</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

function LinksOut({ context }: { context: PageContext }) {
  if (context.linksOut.length === 0) {
    return <p className="text-sm text-muted-foreground">No links.</p>
  }
  return (
    <LinkTable headers={['Text', 'Target', 'Placement']}>
      {context.linksOut.map(({ href, text, placement, target }, index) => (
        <tr key={`${href}-${index}`} className="border-t align-top">
          <td className="py-1.5 pr-3 break-words">{text || <Muted>no text</Muted>}</td>
          <td className="py-1.5 pr-3 font-mono text-xs break-all">
            <LinkTarget href={href} target={target} />
          </td>
          <td className="py-1.5 text-xs text-muted-foreground">{placement}</td>
        </tr>
      ))}
    </LinkTable>
  )
}

function LinksIn({ context }: { context: PageContext }) {
  if (context.linksIn.length === 0) {
    return <p className="text-sm text-muted-foreground">No built page links here.</p>
  }
  return (
    <LinkTable headers={['From', 'Text', 'Placement']}>
      {context.linksIn.map(({ from, text, anchor, placement }, index) => (
        <tr key={`${from}-${index}`} className="border-t align-top">
          <td className="py-1.5 pr-3 font-mono text-xs break-all">
            <Link to="/page" search={{ path: from }} className="hover:underline">
              {from}
            </Link>
          </td>
          <td className="py-1.5 pr-3 break-words">
            {text || <Muted>no text</Muted>}
            {anchor !== undefined && (
              <span className="ml-1 font-mono text-xs text-muted-foreground">#{anchor}</span>
            )}
          </td>
          <td className="py-1.5 text-xs text-muted-foreground">{placement}</td>
        </tr>
      ))}
    </LinkTable>
  )
}

function LinkTable({ headers, children }: { headers: string[]; children: ReactNode }) {
  return (
    <div className="max-h-[32rem] overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase text-muted-foreground">
          <tr>
            {headers.map((header) => (
              <th key={header} className="pb-2 pr-3 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

function LinkTarget({ href, target }: { href: string; target: LinkOutTarget }) {
  if (target.kind === 'page') {
    return (
      <Link to="/page" search={{ path: target.page }} className="hover:underline">
        {target.page}
        {target.anchor !== undefined && `#${target.anchor}`}
      </Link>
    )
  }
  const label =
    target.kind === 'file'
      ? target.exists
        ? 'a file in the build'
        : 'a file missing from the build'
      : target.kind === 'missing'
        ? 'no built page'
        : target.kind === 'host-route'
          ? 'a host route'
          : target.kind
  return (
    <>
      {href}
      <span
        className={`ml-2 font-sans ${target.kind === 'missing' || (target.kind === 'file' && !target.exists) ? 'text-destructive' : 'text-muted-foreground'}`}
      >
        {label}
      </span>
    </>
  )
}

function Contract({ contract }: { contract: NonNullable<PageContext['contract']> }) {
  const typeLinks = contract.contract?.requiredLinksTo ?? []
  const plannedLinks = contract.requiredLinksTo.filter((link) => !typeLinks.includes(link))
  return (
    <div className="space-y-3 text-sm">
      <p>
        Page type: <span className="font-medium">{contract.target.type ?? 'none'}</span>
      </p>
      <div>
        <p className="mb-1 text-xs uppercase text-muted-foreground">Acceptance checks</p>
        {contract.acceptanceChecks.length === 0 ? (
          <p className="text-muted-foreground">None.</p>
        ) : (
          <ul className="space-y-1">
            {contract.acceptanceChecks.map((check) => (
              <li key={check} className="border bg-muted/40 px-2 py-1.5">
                {check}
              </li>
            ))}
          </ul>
        )}
      </div>
      {plannedLinks.length > 0 && <p>Planned links: {plannedLinks.join(', ')}.</p>}
      {contract.recommendedBlocks.length > 0 && (
        <p>Recommended blocks: {contract.recommendedBlocks.join(', ')}.</p>
      )}
    </div>
  )
}

function Muted({ children }: { children: ReactNode }) {
  return <span className="text-muted-foreground">{children}</span>
}
