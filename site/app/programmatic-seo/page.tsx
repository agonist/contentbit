import type { Metadata } from 'next'

import { ContentGraphDemo } from '@/components/content-graph-demo'
import { Frame } from '@/components/frame'
import { InstallTabs } from '@/components/install-tabs'
import { LandingFooter } from '@/components/landing-footer'
import { SectionHeading } from '@/components/section-heading'
import { SeoWorkflowDemo } from '@/components/seo-workflow-demo'
import { SiteHeader } from '@/components/site-header'
import {
  ArrowRight,
  BookOpen,
  Boxes,
  Check,
  GitBranch,
  Languages,
  ListChecks,
  MapPin,
  Network,
  PanelsTopLeft,
  Search,
  Sparkles,
} from 'lucide-react'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'Programmatic SEO checks for page families',
  description:
    'Hold every page of a family to one SEO contract, check each built page against it, and give agents the contract before they write the next page.',
  alternates: { canonical: '/programmatic-seo' },
}

const PAGE_FAMILIES = [
  {
    icon: PanelsTopLeft,
    name: 'Alternative pages',
    example: '/alternatives/[product]',
    requirements: 'comparison · pros-cons · FAQ',
  },
  {
    icon: BookOpen,
    name: 'Glossary libraries',
    example: '/glossary/[term]',
    requirements: 'definition · examples · related terms',
  },
  {
    icon: MapPin,
    name: 'Location pages',
    example: '/locations/[city]',
    requirements: 'local facts · services · nearby pages',
  },
  {
    icon: Boxes,
    name: 'Integration directories',
    example: '/integrations/[tool]',
    requirements: 'use cases · setup · related integrations',
  },
]

const FAQS = [
  {
    question: 'Does contentbit generate the pages?',
    answer:
      'No. Your writers, scripts, or coding agents write the pages. contentbit gives them the contract and the page context before they write, and checks the built pages after.',
  },
  {
    question: 'Does it work with a CMS?',
    answer:
      'Yes. contentbit check reads the HTML your build writes, so a site whose content lives in a CMS gets every built-page check. Markdown in the repository adds source lines, frontmatter comparisons, and contracts for each file.',
  },
  {
    question: 'Can every page family have its own requirements?',
    answer:
      'Yes. Each page type can require its own frontmatter, sections, blocks, and links. Path defaults give existing folders their type, and planned pages carry their contract before the file exists.',
  },
  {
    question: 'Does it support multilingual sites?',
    answer:
      'Yes. Translations share a stable key and keep their own slugs, so links and required links resolve in the right locale. check also reports hreflang alternates that do not link back.',
  },
]

const ACCEPTANCE = [
  ['Frontmatter includes', 'keywords.primary'],
  ['Document links to', 'bread-basics'],
  ['Links to other pages', 'at least 2'],
  ['Pages that link to it', 'at least 1'],
]

export default function ProgrammaticSeoPage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="relative overflow-hidden border-b">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:28px_28px] opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent_92%)]" />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-6 py-20 sm:py-28 lg:grid-cols-[1fr_0.72fr] lg:items-center">
            <div>
              <p className="animate-rise font-mono text-xs tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
                Programmatic SEO for codebases
              </p>
              <h1
                className="animate-rise mt-5 text-[2.8rem] leading-[1.02] font-semibold tracking-tighter text-balance sm:text-[4.25rem]"
                style={{ animationDelay: '80ms' }}
              >
                Hold every page in a family to one contract.
              </h1>
              <p
                className="text-muted-foreground animate-rise mt-6 max-w-2xl text-base leading-relaxed text-pretty sm:text-lg"
                style={{ animationDelay: '160ms' }}
              >
                Write the structure your alternatives, glossary, or location pages repeat as a page
                type. contentbit checks each built page against it, and gives the contract to your
                agents before they write the next page.
              </p>
              <div
                className="animate-rise mt-8 flex flex-col items-start gap-3 sm:flex-row"
                style={{ animationDelay: '240ms' }}
              >
                <Link
                  href="/docs/guides/seo-contracts"
                  className="bg-primary text-primary-foreground inline-flex h-10 items-center gap-2 px-5 text-sm font-medium shadow-sm"
                >
                  Read the SEO contracts guide
                  <ArrowRight className="size-3.5" />
                </Link>
                <Link
                  href="/docs"
                  className="bg-background hover:bg-accent inline-flex h-10 items-center border px-5 text-sm font-medium shadow-sm transition-colors"
                >
                  Get started
                </Link>
              </div>
            </div>

            <div
              className="animate-rise bg-background/90 border shadow-xl backdrop-blur"
              style={{ animationDelay: '240ms' }}
            >
              <div className="text-muted-foreground flex items-center border-b px-4 py-3 font-mono text-[11px]">
                page type · technique
                <span className="ml-auto text-emerald-600 dark:text-emerald-400">contract</span>
              </div>
              <div className="p-5">
                <p className="text-muted-foreground font-mono text-[10px] tracking-widest uppercase">
                  contract for
                </p>
                <p className="mt-2 text-4xl font-semibold tracking-tight">every post</p>
                <div className="mt-6 space-y-3 text-sm">
                  {ACCEPTANCE.map(([label, value]) => (
                    <div key={label} className="flex items-center border-t pt-3">
                      <span className="text-muted-foreground">{label}</span>
                      <span className="ml-auto font-mono text-xs">{value}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="text-muted-foreground flex items-center gap-2 border-t px-5 py-3 font-mono text-[11px]">
                <GitBranch className="size-3.5" />
                stored with the code, reviewed in git
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <SectionHeading
            index="01"
            eyebrow="Page families"
            title="Write down what should repeat"
            body="A page type is the contract of one page family. Start with the search formats that already matter to your business."
          />
          <div className="mt-9 grid border sm:grid-cols-2 lg:grid-cols-4">
            {PAGE_FAMILIES.map(({ icon: Icon, name, example, requirements }, index) => (
              <div
                key={name}
                className={`group p-5 transition-colors hover:bg-muted/30 ${index > 0 ? 'border-t sm:border-l sm:border-t-0' : ''} ${index === 2 ? 'sm:border-t lg:border-t-0' : ''}`}
              >
                <Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="mt-8 text-sm font-semibold">{name}</h2>
                <code className="text-muted-foreground mt-2 block font-mono text-[11px]">
                  {example}
                </code>
                <p className="text-muted-foreground mt-5 border-t pt-3 text-xs leading-relaxed">
                  {requirements}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
            <SectionHeading
              index="02"
              eyebrow="The loop"
              title="Plan the page. Hand over the contract. Check the build."
              body="contentbit context prints the contract before the page exists. contentbit check holds the built page to it after every build, and fails CI when it breaks."
            />
            <div className="reveal-on-scroll mt-9">
              <Frame>
                <SeoWorkflowDemo />
              </Frame>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:items-center">
            <div>
              <SectionHeading
                index="03"
                eyebrow="For agents"
                title="Give the agent the contract, not a vague prompt"
                body="contentbit context gives an agent the page it writes: the contract of its type, the findings that break it, and every page it can link to."
              />
            </div>
            <div className="grid gap-3 font-mono text-xs sm:grid-cols-2">
              {[
                [Search, 'the primary keyword each page declares'],
                [ListChecks, 'the acceptance checks of the page type'],
                [Network, 'the links in and out of every page'],
                [Sparkles, 'the authoring guide for typed blocks'],
              ].map(([Icon, text]) => (
                <div key={text as string} className="flex items-center gap-3 border px-4 py-3">
                  <Icon className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  {text as string}
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div className="reveal-on-scroll">
              <Frame>
                <ContentGraphDemo />
              </Frame>
            </div>
            <div>
              <SectionHeading
                index="04"
                eyebrow="Internal linking"
                title="Count the links readers see"
                body="A link contract counts content links between built pages. A related-posts list in an aside does not count, so each page links to its hub from the text. contentbit context lists the pages that no content link reaches."
              />
              <div className="mt-6 flex items-start gap-3 border-t pt-5 text-sm">
                <Languages className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <p className="font-medium">Built for sites in several languages</p>
                  <p className="text-muted-foreground mt-1 leading-relaxed">
                    Translations share a stable key and keep their own slugs, and required links
                    resolve in the page's own locale.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
          <SectionHeading
            index="05"
            eyebrow="Fits the codebase"
            title="Contracts your team can review in git"
            body="No hosted editor and no account. The SEO config and the Markdown stay versioned next to the application that publishes them."
            align="center"
          />
          <div className="mt-10 grid border md:grid-cols-3">
            {[
              [
                '01',
                'Configuration',
                'Page types, path defaults, and planned pages live in contentbit.seo.config.ts.',
              ],
              [
                '02',
                'Studio',
                'Browse each built page with its context, its contract, and its findings, locally.',
              ],
              [
                '03',
                'Automation',
                'A strict check fails CI on a broken contract, and the JSON report gives scripts every finding.',
              ],
            ].map(([index, title, body], itemIndex) => (
              <div
                key={title}
                className={`p-6 ${itemIndex > 0 ? 'border-t md:border-t-0 md:border-l' : ''}`}
              >
                <span className="font-mono text-[10px] tracking-widest text-emerald-600 dark:text-emerald-400">
                  {index}
                </span>
                <h3 className="mt-6 text-base font-semibold">{title}</h3>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-3xl px-6 py-16 sm:py-20">
            <SectionHeading
              index="06"
              eyebrow="Questions"
              title="Where contentbit fits"
              body="contentbit sits between the plan for a page family, the writer or agent, and the build that publishes it."
            />
            <div className="mt-8 border-t">
              {FAQS.map(({ question, answer }) => (
                <details key={question} className="group border-b">
                  <summary className="flex cursor-pointer list-none items-center gap-4 py-5 text-sm font-medium marker:hidden">
                    {question}
                    <span className="text-muted-foreground ml-auto font-mono text-lg font-normal transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="text-muted-foreground max-w-2xl pb-5 text-sm leading-relaxed">
                    {answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,color-mix(in_oklab,var(--color-foreground)_6%,transparent),transparent_62%)]" />
          <div className="relative mx-auto max-w-3xl px-6 py-20 text-center sm:py-28">
            <p className="font-mono text-xs tracking-widest text-emerald-600 uppercase dark:text-emerald-400">
              One command, one page family
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Put a contract around your next page family.
            </h2>
            <p className="text-muted-foreground mx-auto mt-4 max-w-xl text-sm leading-relaxed sm:text-base">
              One command writes the config and a starter SEO config. Adapt the page types to the
              families your site publishes.
            </p>
            <div className="mx-auto mt-8 max-w-lg">
              <InstallTabs command="contentbit@latest init --seo" />
            </div>
            <p className="text-muted-foreground mt-5 flex items-center justify-center gap-2 font-mono text-[11px]">
              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
              open source · checks the built pages · no hosted account
            </p>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  )
}
