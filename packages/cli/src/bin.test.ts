import { execFileSync, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url))

/** Runs the built CLI with its stdout a pipe that is already closed, as in `init | head -4`. */
function runWithClosedStdout(
  args: string[],
  cwd: string,
): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.destroy()
    let stderr = ''
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (stderr += chunk))
    child.on('error', reject)
    child.on('close', (code) => resolve({ code, stderr }))
  })
}

test('the CLI exits quietly when its stdout closes, as a cut pipe stops a Unix tool', async () => {
  if (!existsSync(bin)) {
    execFileSync('pnpm', ['build'], { cwd: fileURLToPath(new URL('..', import.meta.url)) })
  }
  const dir = await mkdtemp(join(tmpdir(), 'cb-bin-'))
  await writeFile(join(dir, 'package.json'), '{ "name": "x" }\n', 'utf8')

  const { code, stderr } = await runWithClosedStdout(['init', '-y', '--no-install'], dir)

  expect(stderr).toBe('')
  expect(code).toBe(141)
  expect(JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))).toMatchObject({ name: 'x' })
})
