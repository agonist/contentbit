import { Check, CircleAlert, CircleX, ShieldCheck } from 'lucide-react'

/*
 * The report of `contentbit check` on a small Astro blog, one finding of each
 * origin: a template finding, a source finding, and a page finding.
 */
const FINDINGS = [
  {
    severity: 'error',
    code: 'CB_LINK_PAGE_MISSING',
    at: 'nav a on 5 pages',
    message: '/ (/about/), /blog/ (/about/), /blog/baking/ (/about/) and 2 more',
    origin: 'template finding · fix the layout once',
  },
  {
    severity: 'error',
    code: 'CB_LINK_ANCHOR_MISSING',
    at: 'content/blog/proofing.md:15:44',
    message: 'The link /blog/shaping/#pre-shape points to an id that /blog/shaping/ does not have.',
    origin: 'source finding · fix the Markdown line',
  },
  {
    severity: 'warning',
    code: 'CB_PAGE_DESCRIPTION_MISSING',
    at: '/blog/',
    message: 'The page has no meta description.',
    origin: 'page finding · a listing page with no source',
  },
] as const

const READS = [
  'Titles, descriptions, and canonical URLs',
  'Links, anchors, and linked files',
  'hreflang alternates and the sitemap',
  'h1 headings, JSON-LD, and image alt text',
]

export function SeoCheckDemo() {
  return (
    <div className="bg-card overflow-hidden border shadow-sm">
      <div className="text-muted-foreground flex h-10 items-center gap-1.5 border-b px-4 font-mono text-[11px]">
        <span className="size-1.5 rounded-full bg-red-400/80" />
        <span className="size-1.5 rounded-full bg-amber-400/80" />
        <span className="size-1.5 rounded-full bg-emerald-400/80" />
        <span className="ml-2 truncate">$ contentbit check</span>
        <span className="text-destructive ml-auto shrink-0">exit 1</span>
      </div>
      <div className="grid md:grid-cols-[1.45fr_1fr]">
        <div className="min-w-0 space-y-4 p-5 font-mono text-xs md:border-r">
          <p className="text-muted-foreground">Build dist, 5 pages · Markdown 3 files</p>
          {FINDINGS.map(({ severity, code, at, message, origin }) => {
            const Icon = severity === 'error' ? CircleX : CircleAlert
            return (
              <div key={code} className="border-t pt-4">
                <div
                  className={`flex items-center gap-2 ${severity === 'error' ? 'text-destructive' : 'text-amber-600 dark:text-amber-400'}`}
                >
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{code}</span>
                </div>
                <p className="text-foreground mt-1.5 pl-5.5 break-words">{at}</p>
                <p className="text-muted-foreground mt-1 pl-5.5 leading-relaxed break-words">
                  {message}
                </p>
                <p className="mt-1.5 pl-5.5 text-[10px] tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
                  {origin}
                </p>
              </div>
            )
          })}
          <div className="border-t pt-4">
            <p>Errors 2 · Warnings 1</p>
          </div>
        </div>
        <div className="bg-muted/30 space-y-4 border-t p-5 md:border-t-0">
          <p className="text-muted-foreground font-mono text-[10px] tracking-widest uppercase">
            read from the built pages
          </p>
          <ul className="space-y-2.5 text-sm">
            {READS.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {item}
              </li>
            ))}
          </ul>
          <div className="text-muted-foreground flex items-center gap-2 border-t pt-4 font-mono text-[11px]">
            <ShieldCheck className="size-3.5" />
            local · agent loop · CI
          </div>
        </div>
      </div>
    </div>
  )
}
