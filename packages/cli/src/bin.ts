#!/usr/bin/env node
import { writeFile } from 'node:fs/promises'

import { run } from './run.js'

// Node suggests "type": "module" for the project's package.json each time it loads a TypeScript
// config from a project without it. That field is the project's choice, so the CLI keeps quiet.
const emitWarning = process.emitWarning.bind(process)
process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
  const options = rest[0]
  const code =
    typeof options === 'object' && options !== null ? (options as { code?: string }).code : rest[1]
  if (code === 'MODULE_TYPELESS_PACKAGE_JSON') return
  ;(emitWarning as (...args: unknown[]) => void)(warning, ...rest)
}) as typeof process.emitWarning

const code = await run(process.argv.slice(2), {
  stdout: (s: string) => console.log(s),
  stderr: (s: string) => console.error(s),
  writeFile: (path: string, content: string) => writeFile(path, content, 'utf8'),
})
process.exitCode = code
