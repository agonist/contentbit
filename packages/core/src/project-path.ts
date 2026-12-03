/** A file's path from the project root, in forward slashes. A file outside the root, or any file
 * when there is no root, keeps its path. */
export function projectRelativePath(path: string, root: string | undefined): string {
  const normalizedPath = normalizePath(path)
  if (!root) return trimRelativePrefix(normalizedPath)
  const normalizedRoot = normalizePath(root).replace(/\/$/, '')
  if (normalizedPath.startsWith(`${normalizedRoot}/`)) {
    return normalizedPath.slice(normalizedRoot.length + 1)
  }
  return trimRelativePrefix(normalizedPath)
}

function normalizePath(path: string): string {
  return path.replaceAll('\\', '/').replace(/\/+/g, '/')
}

function trimRelativePrefix(path: string): string {
  return path.startsWith('./') ? path.slice(2) : path
}
