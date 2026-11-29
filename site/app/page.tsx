import type { Metadata } from 'next'

import { AgentSession } from '@/components/agent-session'
import { BlockShowcase } from '@/components/block-showcase'
import { Frame } from '@/components/frame'
import { HeroGlyphs } from '@/components/hero-glyphs'
import { InstallTabs } from '@/components/install-tabs'
import { LandingFooter } from '@/components/landing-footer'
import { SectionHeading } from '@/components/section-heading'
import { SeoCheckDemo } from '@/components/seo-check-demo'
import { SeoWorkflowDemo } from '@/components/seo-workflow-demo'
import { SiteHeader } from '@/components/site-header'
import { TerminalDemo } from '@/components/terminal-demo'
import { ArrowRight, Blocks, Bot, Check, Layers, ShieldCheck, Wand2 } from 'lucide-react'
import Link from 'next/link'

export const metadata: Metadata = {
  title: { absolute: 'contentbit: catch SEO mistakes before you deploy' },
  alternates: { canonical: '/' },
  description:
    "contentbit checks the pages your build wrote for SEO and link problems before you deploy, and gives your agents each page's context to fix them.",
}

const COMMANDS = [
  {
    icon: ShieldCheck,
    label: 'For CI',
    command: 'contentbit check',
    title: 'Fail the pull request, not the deploy',
    body: 'Reads the build folder and the Markdown, and exits 1 on an error. Each finding points at a Markdown line, a layout element, or a page.',
    href: '/docs/guides/check',
    link: 'Check a site',
  },
  {
    icon: Bot,
    label: 'For agents',
    command: 'contentbit context',
    title: 'Show the agent the page it edits',
    body: 'Prints what a page serves, what each section says, and every link in and out. Without a page, it prints the whole site.',
    href: '/docs/guides/context',
    link: "Give an agent a page's context",
  },
  {
    icon: Wand2,
    label: 'To start',
    command: 'contentbit init',
    title: 'Set up from the build you have',
    body: 'Writes the config with the page routes it finds in your build, the scripts, and the agent instructions. adopt proposes the routes later.',
    href: '/docs',
    link: 'Get started',
  },
]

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
              className="text-muted-foreground animate-rise mx-auto mt-6 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg"
              style={{ animationDelay: '160ms' }}
            >
              contentbit reads the pages your build wrote. It reports broken links and anchors,
              missing titles, wrong canonicals, and hreflang gaps, and points each one at the
              Markdown line or the layout element that causes it.
            </p>
            <div
              className="animate-rise mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row"
              style={{ animationDelay: '240ms' }}
            >
              <Link
                href="/docs"
                className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 px-5 text-sm font-medium shadow-sm transition-all hover:opacity-90 hover:shadow-md active:scale-95"
              >
                Get started
                <ArrowRight className="size-3.5" />
              </Link>
              <Link
                href="/docs/guides/check"
                className="bg-background/80 hover:bg-accent hover:text-accent-foreground inline-flex h-10 items-center border px-5 text-sm font-medium shadow-sm backdrop-blur transition-all active:scale-95"
              >
                See what check reads
              </Link>
            </div>
            <div className="animate-rise mx-auto mt-9 max-w-lg" style={{ animationDelay: '320ms' }}>
              <InstallTabs command="contentbit@latest init" />
            </div>
            <p
              className="animate-rise text-muted-foreground mt-5 font-mono text-[11px] tracking-wide"
              style={{ animationDelay: '400ms' }}
            >
              Astro · Next.js static export · Eleventy · any folder of HTML · MIT licensed
            </p>
          </div>
        </section>

        <section className="border-b">
          <div className="mx-auto max-w-6xl px-6 py-12 sm:py-16">
            <div className="grid gap-6 lg:grid-cols-[0.65fr_1.35fr] lg:items-end">
              <div>
                <p className="font-mono text-[10px] tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
                  Three commands
                </p>
                <h2 className="mt-3 text-2xl font-semibold tracking-tight text-balance">
                  One check, the context to fix it, and one command to start.
                </h2>
              </div>
              <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed lg:justify-self-end">
                The same commands run in your terminal, in an agent loop, and in CI. They read the
                build folder, so they work with any framework that writes HTML.
              </p>
            </div>
            <div className="mt-8 grid border md:grid-cols-3">
              {COMMANDS.map(({ icon: Icon, label, command, title, body, href, link }, index) => (
                <div
                  key={command}
                  className={`flex flex-col p-5 sm:p-6 ${index > 0 ? 'border-t md:border-t-0 md:border-l' : ''}`}
                >
                  <Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <p className="text-muted-foreground mt-5 font-mono text-[10px] tracking-widest uppercase">
                    {label}
                  </p>
                  <h3 className="mt-2 text-base font-semibold">{title}</h3>
                  <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{body}</p>
                  <code className="bg-muted mt-5 block overflow-x-auto px-3 py-2.5 font-mono text-[11px]">
                    {command}
                  </code>
                  <Link
                    href={href}
                    className="text-muted-foreground hover:text-foreground mt-5 inline-flex items-center gap-2 font-mono text-xs transition-colors"
                  >
                    {link}
                    <ArrowRight className="size-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <SectionHeading
                index="01"
                eyebrow="The check"
                title="Read what the build serves, not what the Markdown guesses"
                body="Readers and crawlers receive the title the layout composes, the ids the heading plugin adds, and the links in the nav. contentbit check reads those from the HTML, so a finding is a problem a reader would meet."
              />
              <ul className="mt-6 space-y-3 text-sm">
                {[
                  'A broken link in a post points at its Markdown line',
                  'A broken link in the layout is reported once, with every page',
                  'Stable codes and JSON output for agents and CI',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/docs/reference/finding-codes"
                className="text-muted-foreground hover:text-foreground mt-6 inline-flex items-center gap-2 font-mono text-xs transition-colors"
              >
                Every finding code
                <ArrowRight className="size-3.5" />
              </Link>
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
                eyebrow="For agents"
                title="Give the agent the page before it edits"
                body="contentbit context prints a built page as an agent needs it: what it serves, its outline with each section's text, its links in and out, and its findings. The agent fixes the link, rebuilds, and runs the check again."
              />
              <Link
                href="/docs/guides/agents"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 font-mono text-xs transition-colors"
              >
                Agent skills guide
                <ArrowRight className="size-3.5" />
              </Link>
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
            <div className="lg:order-2">
              <SectionHeading
                index="03"
                eyebrow="Setup"
                title="Start from the build you already have"
                body="init finds your build folder, attaches each Markdown file to the page it becomes, and writes the scripts, the agent instructions, and a CI job that runs the check after the build."
              />
              <div className="mt-6 space-y-4 border-l pl-5">
                <div>
                  <h3 className="text-sm font-semibold">Set up a site that already runs</h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                    contentbit adopt proposes the page routes from a build and reports the health of
                    the Markdown, without changing a file.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold">Fail the pull request in CI</h3>
                  <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                    check exits 1 on an error. Add{' '}
                    <code className="font-mono text-xs">--strict-seo</code> or{' '}
                    <code className="font-mono text-xs">--strict</code> to fail on warnings too.
                  </p>
                </div>
              </div>
              <Link
                href="/docs/guides/ci"
                className="text-muted-foreground hover:text-foreground mt-6 inline-flex items-center gap-2 font-mono text-xs transition-colors"
              >
                Run check in CI
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
            <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
              <SectionHeading
                index="04"
                eyebrow="SEO contracts"
                title="Hold every page of a family to one contract"
                body="Write the structure a page family repeats as a page type. context gives it to the agent before the page exists, and check counts its links on the built page."
              />
              <Link
                href="/docs/guides/seo-contracts"
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 font-mono text-xs transition-colors"
              >
                SEO contracts guide
                <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="reveal-on-scroll mt-9">
              <Frame>
                <SeoWorkflowDemo />
              </Frame>
            </div>
            <div className="mt-6 flex items-center gap-2 font-mono text-xs">
              <Layers className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              <Link
                href="/programmatic-seo"
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                Contracts for programmatic SEO page families <span aria-hidden>→</span>
              </Link>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="flex items-end justify-between gap-4">
            <SectionHeading
              index="05"
              eyebrow="Typed Markdown blocks"
              title="Markdown your agents can't break"
              body="Comparisons, FAQs, steps, and other blocks are typed directives with schemas. Agents read the authoring guide the registry generates, and validate reports a wrong prop with its line before the page builds."
            />
            <Link
              href="/blocks"
              className="text-muted-foreground hover:text-foreground hidden shrink-0 text-sm transition-colors sm:block"
            >
              Explore all blocks →
            </Link>
          </div>
          <div className="reveal-on-scroll mt-9">
            <BlockShowcase />
          </div>
          <div className="mt-6 flex items-center gap-2 font-mono text-xs">
            <Blocks className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            <Link
              href="/docs/guides/renderers"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              Render blocks in React, Astro, or Markdown <span aria-hidden>→</span>
            </Link>
          </div>
        </section>

        <section className="relative overflow-hidden border-t">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:32px_32px] opacity-35 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
          <div className="relative mx-auto max-w-3xl px-6 py-20 text-center sm:py-28">
            <p className="font-mono text-xs tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
              Before the next deploy
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Check the site you already build.
            </h2>
            <p className="text-muted-foreground mx-auto mt-4 max-w-xl text-sm leading-relaxed sm:text-base">
              One command writes the config, the scripts, and the agent instructions. Build the
              site, then run the check.
            </p>
            <div className="mx-auto mt-8 max-w-lg">
              <InstallTabs command="contentbit@latest init" />
            </div>
            <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/docs"
                className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 px-5 text-sm font-medium"
              >
                Get started
                <ArrowRight className="size-3.5" />
              </Link>
              <Link
                href="/playground"
                className="hover:bg-accent inline-flex h-10 items-center px-5 text-sm font-medium transition-colors"
              >
                Try the block playground
              </Link>
            </div>
          </div>
        </section>
      </main>

      <LandingFooter />
    </>
  )
}
