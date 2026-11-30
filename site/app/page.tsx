import type { Metadata } from 'next'

import { AgentSession } from '@/components/agent-session'
import { Frame } from '@/components/frame'
import { HeroGlyphs } from '@/components/hero-glyphs'
import { InstallTabs } from '@/components/install-tabs'
import { LandingFooter } from '@/components/landing-footer'
import { SectionHeading } from '@/components/section-heading'
import { SeoCheckDemo } from '@/components/seo-check-demo'
import { SetupChoice } from '@/components/setup-prompt'
import { SiteHeader } from '@/components/site-header'
import { TerminalDemo } from '@/components/terminal-demo'
import { ArrowRight, Blocks, Layers } from 'lucide-react'
import Link from 'next/link'

export const metadata: Metadata = {
  title: { absolute: 'contentbit: catch SEO mistakes before you deploy' },
  alternates: { canonical: '/' },
  description:
    "contentbit checks the pages your build wrote for SEO and link problems before you deploy, and gives your agents each page's context to fix them.",
}

const MORE = [
  {
    icon: Layers,
    title: 'SEO contracts',
    body: 'Hold every page of a family to the same keywords, frontmatter and links.',
    href: '/programmatic-seo',
  },
  {
    icon: Blocks,
    title: 'Typed Markdown blocks',
    body: "Comparisons, FAQs and steps with schemas, so agents can't break them.",
    href: '/blocks',
  },
]

function MoreLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground mt-6 inline-flex items-center gap-2 font-mono text-xs transition-colors"
    >
      {children}
      <ArrowRight className="size-3.5" />
    </Link>
  )
}

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b">
          <HeroGlyphs />
          <div className="relative mx-auto max-w-4xl px-6 pt-20 pb-16 text-center sm:pt-28 sm:pb-20">
            <div className="animate-rise" style={{ animationDelay: '0ms' }}>
              <Link
                href="/docs/guides/check"
                className="bg-background/70 text-muted-foreground hover:text-foreground inline-flex items-center gap-2 border px-3 py-1 font-mono text-xs backdrop-blur transition-colors"
              >
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
                </span>
                Open-source SEO check for built sites
              </Link>
            </div>
            <h1
              className="animate-rise mt-7 text-[2.2rem] leading-[1.05] font-semibold tracking-tighter text-balance sm:text-[4.25rem]"
              style={{ animationDelay: '80ms' }}
            >
              Catch SEO mistakes before you deploy.
              <span className="text-muted-foreground">
                {' '}
                Give your agents the context to fix them.
              </span>
            </h1>
            <p
              className="text-muted-foreground animate-rise mx-auto mt-6 max-w-xl text-base leading-relaxed text-pretty sm:text-lg"
              style={{ animationDelay: '160ms' }}
            >
              contentbit reads the HTML your build wrote, so it reports what readers and crawlers
              get.
            </p>
            <div className="animate-rise mx-auto mt-8 max-w-lg" style={{ animationDelay: '240ms' }}>
              <SetupChoice />
            </div>
            <div
              className="animate-rise mt-5 flex justify-center"
              style={{ animationDelay: '320ms' }}
            >
              <Link
                href="/docs"
                className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 px-5 text-sm font-medium shadow-sm transition-all hover:opacity-90 hover:shadow-md active:scale-95"
              >
                Get started
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <p
              className="animate-rise text-muted-foreground mt-5 font-mono text-[11px] tracking-wide"
              style={{ animationDelay: '400ms' }}
            >
              Astro · Next.js static export · Eleventy · any folder of HTML · MIT licensed
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <SectionHeading
                index="01"
                eyebrow="contentbit check"
                title="Each problem once, at its source"
                body="A broken link in a post points at its Markdown line. A broken link in the layout is reported once, with every page it breaks."
              />
              <MoreLink href="/docs/reference/finding-codes">Every finding code</MoreLink>
            </div>
            <div className="reveal-on-scroll min-w-0">
              <Frame>
                <SeoCheckDemo />
              </Frame>
            </div>
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
            <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
              <SectionHeading
                index="02"
                eyebrow="contentbit context"
                title="Show the agent the page before it edits"
                body="Its outline, its links in and out, and its findings, so the agent fixes the right line."
              />
              <MoreLink href="/docs/guides/context">Give an agent a page's context</MoreLink>
            </div>
            <div className="reveal-on-scroll mt-9">
              <Frame>
                <AgentSession
                  title="agent · bakery"
                  steps={[
                    { kind: 'user', text: 'fix the broken link in the proofing post' },
                    {
                      kind: 'command',
                      command: 'contentbit check',
                      exitCode: 1,
                      output:
                        'error CB_LINK_ANCHOR_MISSING  1 finding on 1 page\n   content/blog/proofing.md:15:44  The link /blog/shaping/#pre-shape points to an id that /blog/shaping/ does not have.',
                    },
                    {
                      kind: 'assistant',
                      text: 'The link names an id the shaping page does not have. Reading the shaping page for its ids.',
                    },
                    {
                      kind: 'command',
                      command: 'contentbit context /blog/shaping/',
                      exitCode: 0,
                      output:
                        '- h1 Shaping a loaf, 30 words\n  - h2 Preshape #preshape, 31 words\n  - h2 Final shape #final-shape, 38 words',
                    },
                    {
                      kind: 'assistant',
                      text: 'The heading id is #preshape. Fixing line 15, rebuilding, and checking again.',
                    },
                    {
                      kind: 'command',
                      command: 'pnpm run build && contentbit check',
                      exitCode: 0,
                      output: 'Errors    0\nWarnings  0',
                    },
                  ]}
                />
              </Frame>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div className="lg:order-2">
              <SectionHeading
                index="03"
                eyebrow="contentbit init"
                title="Start from the build you already have"
                body="One command finds your build, attaches each Markdown file to its page, and adds the check to CI."
              />
              <MoreLink href="/docs">Get started</MoreLink>
            </div>
            <div className="reveal-on-scroll min-w-0 lg:order-1">
              <TerminalDemo
                title="~/bakery"
                lines={[
                  { text: 'npx contentbit@latest init --ci github', type: 'command' },
                  { text: 'found build: dist, 5 pages', delay: 400 },
                  { text: 'links.routes: 3 of 3 Markdown files attach to built pages' },
                  { text: '  content/blog  /blog/{path}' },
                  { text: 'created: contentbit.config.ts' },
                  { text: 'added script: content:check' },
                  { text: 'added script: content:context' },
                  { text: 'created: AGENTS.md (contentbit block)' },
                  { text: 'created: .github/workflows/contentbit.yml', delay: 350 },
                  { text: 'Done. Next steps:', type: 'success' },
                ]}
              />
            </div>
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
            <SectionHeading
              index="04"
              eyebrow="Also in contentbit"
              title="Contracts and typed blocks"
            />
            <div className="mt-8 grid border md:grid-cols-2">
              {MORE.map(({ icon: Icon, title, body, href }, index) => (
                <Link
                  key={href}
                  href={href}
                  className={`hover:bg-accent/50 group flex flex-col p-5 transition-colors sm:p-6 ${index > 0 ? 'border-t md:border-t-0 md:border-l' : ''}`}
                >
                  <Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="mt-4 text-base font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{body}</p>
                  <ArrowRight className="text-muted-foreground group-hover:text-foreground mt-4 size-3.5 transition-colors" />
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:32px_32px] opacity-35 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
          <div className="relative mx-auto max-w-3xl px-6 py-20 text-center sm:py-28">
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Check the site you already build.
            </h2>
            <div className="mx-auto mt-8 max-w-lg">
              <InstallTabs command="contentbit@latest init" />
            </div>
            <div className="mt-6 flex justify-center">
              <Link
                href="/docs"
                className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 px-5 text-sm font-medium"
              >
                Get started
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </>
  )
}
