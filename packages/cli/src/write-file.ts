import { chmod, mkdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

let temps = 0

/**
 * Writes a file so that it holds its old content or the new one, never part of either, even when
 * the process dies midway: the content goes to a temporary file next to it, renamed over it once
 * written. Through a symlink, the target gets the content and the link stays. The mode is kept.
 */
export async function writeFileAtomic(path: string, content: string): Promise<void> {
  const target = await realpath(path).catch(() => path)
  const mode = await stat(target).then(
    (stats) => stats.mode & 0o7777,
    () => undefined,
  )
  await mkdir(dirname(target), { recursive: true })
  const temp = join(dirname(target), `.${basename(target)}.${process.pid}.${temps++}.tmp`)
  try {
    await writeFile(temp, content, { encoding: 'utf8', flush: true })
    if (mode !== undefined) await chmod(temp, mode)
    await rename(temp, target)
  } catch (error) {
    await rm(temp, { force: true })
    throw error
  }
}
