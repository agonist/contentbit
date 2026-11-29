import {
  ArrowRight,
  Check,
  CircleAlert,
  FileText,
  GitBranch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'

/*
 * One SEO contract on a small Astro blog: the page type in the SEO config, the
 * contract `contentbit context` prints for a planned page, and the findings
 * `contentbit check --strict-seo` gives a page that breaks it.
 */
const CONTRACT = [
  ['pageTypes: {', 'text-muted-foreground'],
  ['  technique: {', 'text-foreground'],
  ['    requiredFrontmatter: [', 'text-muted-foreground'],
  ["      'keywords.primary',", 'text-emerald-600 dark:text-emerald-400'],
  ['    ],', 'text-muted-foreground'],
  ["    requiredLinksTo: ['bread-basics'],", 'text-emerald-600 dark:text-emerald-400'],
  ['    minOutgoingLinks: 2,', 'text-foreground'],
  ['    minIncomingLinks: 1,', 'text-foreground'],
  ['  },', 'text-muted-foreground'],
  ['}', 'text-muted-foreground'],
] as const

const ACCEPTANCE = [
  'Frontmatter includes keywords.primary.',
  'Document links to bread-basics.',
  'Document links to at least 2 other pages.',
]

const FINDINGS = [
  [
    'CB_PAGE_LINK_REQUIRED',
    'requires a link to "bread-basics", and this page\'s content has none.',
  ],
  [
    'CB_PAGE_OUTGOING_LINKS_MIN',
    'links to 0 other pages, and page type "technique" asks for at least 2.',
  ],
] as const

function WindowBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-muted-foreground flex h-10 items-center gap-1.5 border-b px-4 font-mono text-[11px]">
      <span className="size-1.5 rounded-full bg-red-400/80" />
      <span className="size-1.5 rounded-full bg-amber-400/80" />
      <span className="size-1.5 rounded-full bg-emerald-400/80" />
      <span className="ml-2 truncate">{children}</span>
    </div>
  )
}

export function SeoWorkflowDemo() {
  return (
    <div className="bg-card overflow-hidden border shadow-sm">
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3 font-mono text-[11px] sm:px-5">
        <span className="text-foreground font-medium">contentbit.seo.config.ts</span>
        <span className="hidden text-border sm:inline">/</span>
        <span>2 page types</span>
        <span>1 planned page</span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
          <span className="size-1.5 rounded-full bg-current" />
          contracts loaded
        </span>
      </div>

      <div className="grid lg:grid-cols-[1fr_3rem_1fr_3rem_1fr]">
        <div className="min-w-0">
          <WindowBar>contentbit.seo.config.ts</WindowBar>
          <pre className="overflow-x-auto p-5 font-mono text-xs leading-6">
            <code>
              {CONTRACT.map(([line, className]) => (
                <span key={line} className={`block ${className}`}>
                  {line}
                </span>
              ))}
            </code>
          </pre>
          <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-3 font-mono text-[11px]">
            <FileText className="size-3.5" />
            one contract for every technique post
          </div>
        </div>

        <div className="bg-muted/30 hidden items-center justify-center border-x lg:flex">
          <ArrowRight className="text-muted-foreground size-4" />
        </div>

        <div className="min-w-0 border-t lg:border-t-0">
          <WindowBar>contentbit context scoring</WindowBar>
          <div className="space-y-4 p-5 text-xs">
            <div>
              <p className="text-muted-foreground font-mono text-[10px] tracking-widest uppercase">
                planned page
              </p>
              <p className="mt-1.5 font-medium">Scoring a loaf</p>
              <p className="text-muted-foreground mt-0.5">technique · no Markdown file yet</p>
            </div>
            <div>
              <p className="text-muted-foreground font-mono text-[10px] tracking-widest uppercase">
                acceptance checks
              </p>
              <ul className="mt-2 space-y-1.5">
                {ACCEPTANCE.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-3 font-mono text-[11px]">
            <Sparkles className="size-3.5" />
            the brief an agent writes to
          </div>
        </div>

        <div className="bg-muted/30 hidden items-center justify-center border-x lg:flex">
          <ArrowRight className="text-muted-foreground size-4" />
        </div>

        <div className="min-w-0 border-t lg:border-t-0">
          <WindowBar>contentbit check --strict-seo</WindowBar>
          <div className="space-y-4 p-5 font-mono text-xs">
            <div className="flex items-center justify-between border-b pb-3">
              <span className="text-muted-foreground">/blog/baking/</span>
              <span className="text-destructive">exit 1</span>
            </div>
            {FINDINGS.map(([code, message]) => (
              <div key={code}>
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <CircleAlert className="size-3.5 shrink-0" />
                  <span className="truncate">{code}</span>
                </div>
                <p className="text-muted-foreground mt-1 pl-5.5 leading-relaxed">{message}</p>
              </div>
            ))}
          </div>
          <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-3 font-mono text-[11px]">
            <ShieldCheck className="size-3.5" />
            counted on the built page
          </div>
        </div>
      </div>

      <div className="bg-muted/30 text-muted-foreground grid grid-cols-2 border-t font-mono text-[10px] tracking-wider uppercase sm:grid-cols-4">
        {[
          [FileText, 'plan'],
          [Sparkles, 'context'],
          [ShieldCheck, 'check'],
          [GitBranch, 'deploy'],
        ].map(([Icon, label], index) => (
          <div
            key={label as string}
            className={`flex items-center justify-center gap-2 px-4 py-3 ${index > 0 ? 'border-l' : ''} ${index > 1 ? 'border-t sm:border-t-0' : ''}`}
          >
            <Icon className="size-3.5" />
            {label as string}
          </div>
        ))}
      </div>
    </div>
  )
}
