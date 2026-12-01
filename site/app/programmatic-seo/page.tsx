import type { Metadata } from 'next'

import { ContentGraphDemo } from '@/components/content-graph-demo'
import { Frame } from '@/components/frame'
import { InstallTabs } from '@/components/install-tabs'
import { LandingFooter } from '@/components/landing-footer'
import { SectionHeading } from '@/components/section-heading'
import { SeoWorkflowDemo } from '@/components/seo-workflow-demo'
import { SiteHeader } from '@/components/site-header'
import { ArrowRight, BookOpen, Boxes, Check, GitBranch, MapPin, PanelsTopLeft } from 'lucide-react'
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
      'No. Your writers, scripts or agents write them, and contentbit gives them the contract before and checks the built pages after.',
  },
  {
    question: 'Does it work with a CMS?',
    answer:
      'Yes. contentbit check reads the HTML your build writes, so CMS pages get every built-page check, and Markdown in the repository adds contracts.',
  },
  {
    question: 'Does it support multilingual sites?',
    answer:
      "Yes. Translations share a stable key and keep their own slugs, and required links resolve in the page's own locale.",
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
                Write down once what your alternatives, glossary or location pages repeat, and
                contentbit checks every built page against it.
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
            body="A page type is the contract of one page family."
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
              body="contentbit context gives your agent the contract before the page exists, and contentbit check holds the built page to it."
            />
            <div className="reveal-on-scroll mt-9">
              <Frame>
                <SeoWorkflowDemo />
              </Frame>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-10 px-6 py-16 sm:py-20 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="lg:order-2">
            <SectionHeading
              index="03"
              eyebrow="Internal linking"
              title="Count the links readers see"
              body="A link contract counts content links between built pages, so a related-posts list in an aside does not count."
            />
          </div>
          <div className="reveal-on-scroll min-w-0 lg:order-1">
            <Frame>
              <ContentGraphDemo />
            </Frame>
          </div>
        </section>

        <section className="border-y">
          <div className="mx-auto max-w-3xl px-6 py-16 sm:py-20">
            <SectionHeading index="04" eyebrow="Questions" title="Where contentbit fits" />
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
            <h2 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">
              Put a contract around your next page family.
            </h2>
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
