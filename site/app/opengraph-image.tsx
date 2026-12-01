import { Grid } from '@/components/og/grid'
import { ImageResponse } from 'next/og'

export const dynamic = 'force-static'
export const alt = 'contentbit: catch SEO mistakes before you deploy'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function Image() {
  return new ImageResponse(
    <Grid
      title="Catch SEO mistakes before you deploy."
      description="Checks for your built pages. Page context for your agents."
      brand="contentbit"
      accent="#10b981"
    />,
    size,
  )
}
