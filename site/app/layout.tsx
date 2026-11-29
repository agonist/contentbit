import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { SITE_URL } from '@/lib/site'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import { RootProvider } from 'fumadocs-ui/provider/next'

import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'contentbit: catch SEO mistakes before you deploy',
    template: '%s · contentbit',
  },
  description:
    "contentbit checks the pages your build wrote for SEO and link problems before you deploy, and gives your agents each page's context to fix them.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${GeistSans.variable} ${GeistMono.variable} font-sans antialiased`}>
        {/* RootProvider bundles next-themes (class attribute), so the site's
            ThemeToggle keeps working; static search suits the static export. */}
        <RootProvider search={{ options: { type: 'static' } }}>{children}</RootProvider>
      </body>
    </html>
  )
}
