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

// A reader that closes stdout early, as in `contentbit init | head -4`, stops the CLI the way it
// stops a Unix tool: quietly, with the status 141 that a shell reports for a process SIGPIPE ends.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EPIPE') throw error
  process.exit(141)
})

const code = await run(process.argv.slice(2), {
  stdout: (s: string) => console.log(s),
  stderr: (s: string) => console.error(s),
  writeFile: (path: string, content: string) => writeFile(path, content, 'utf8'),
})
process.exitCode = code
