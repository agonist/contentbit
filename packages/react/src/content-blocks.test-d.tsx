import { defineBlock, markdownBody } from '@contentbit/core'
import { expectTypeOf, test } from 'vitest'
import { z } from 'zod'

import { defineBlockComponent, defineBlockComponents } from './content-blocks.js'

const quote = defineBlock({
  name: 'quote',
  description: 'A quote.',
  props: z.object({ author: z.string() }),
  content: markdownBody(),
  authoring: { useWhen: ['testing'], avoidWhen: [], example: '' },
})

test('a block component reads the props and data of its definition', () => {
  defineBlockComponent(quote, ({ node }) => {
    expectTypeOf(node.props.author).toEqualTypeOf<string>()
    expectTypeOf(node.data.markdown).toEqualTypeOf<string>()
    return <blockquote />
  })
})

test('component keys must match registered block names', () => {
  const Quote = defineBlockComponent(quote, () => <blockquote />)
  expectTypeOf(defineBlockComponents([quote] as const, { quote: Quote })).toHaveProperty('quote')
  defineBlockComponents([quote] as const, {
    // @ts-expect-error component keys must match registered block names
    typo: Quote,
  })
})
