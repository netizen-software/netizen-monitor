import { execFile } from 'node:child_process'
import { readdir, stat, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { CleanerPreview, CleanerSelection, IpcResult } from '../../shared/ipc-contract'

const execute = promisify(execFile)

const directorySize = async (path: string, recursive = true): Promise<number> => {
  try {
    const entries = await readdir(path, { withFileTypes: true })
    let size = 0
    for (const entry of entries) {
      const entryPath = join(path, entry.name)
      if (entry.isDirectory() && recursive) size += await directorySize(entryPath)
      else if (entry.isFile()) size += (await stat(entryPath)).size
    }
    return size
  } catch {
    return 0
  }
}

const globDirectorySize = async (path: string, pattern: RegExp): Promise<number> => {
  try {
    const entries = await readdir(path, { withFileTypes: true })
    let size = 0
    for (const entry of entries) {
      if (pattern.test(entry.name)) {
        const entryPath = join(path, entry.name)
        size += entry.isDirectory() ? await directorySize(entryPath) : (await stat(entryPath)).size
      }
    }
    return size
  } catch {
    return 0
  }
}

export const previewCleaner = async (): Promise<IpcResult<CleanerPreview>> => {
  const home = homedir()
  const distroArchives = await Promise.all([
    globDirectorySize('/var/cache/apt/archives', /\.deb$/),
    globDirectorySize('/var/cache/pacman/pkg', /\.pkg\.tar/),
  ])
  const [crashes, logs, caches, trash] = await Promise.all([
    directorySize('/var/crash'),
    globDirectorySize('/var/log', /\.(gz|[0-9]+)$/),
    directorySize(join(home, '.cache')),
    directorySize(join(home, '.local/share/Trash')),
  ])
  return {
    ok: true,
    value: {
      packageArchivesBytes: distroArchives.reduce((sum, size) => sum + size, 0),
      crashReportsBytes: crashes,
      rotatedLogsBytes: logs,
      applicationCachesBytes: caches,
      desktopTrashBytes: trash,
    },
  }
}

const removeUserDirectory = async (path: string): Promise<void> => {
  await rm(path, { recursive: true, force: true })
  await readdir(path).catch(async () => undefined)
}

export const runCleaner = async (selection: CleanerSelection): Promise<IpcResult<void>> => {
  try {
    const privileged: string[] = []
    if (selection.packageArchives) {
      privileged.push(
        'rm -rf /var/cache/apt/archives/*.deb /var/cache/pacman/pkg/*.pkg.tar.zst /var/cache/pacman/pkg/*.pkg.tar.xz',
      )
    }
    if (selection.crashReports) {
      privileged.push('rm -rf /var/crash/* /var/lib/systemd/coredump/*')
    }
    if (selection.rotatedLogs) {
      privileged.push("find /var/log -type f -name '*.gz' -delete")
    }
    if (privileged.length > 0) await execute('pkexec', ['bash', '-c', privileged.join('; ')])

    if (selection.applicationCaches) await removeUserDirectory(join(homedir(), '.cache'))
    if (selection.desktopTrash) await removeUserDirectory(join(homedir(), '.local/share/Trash'))
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'The selected items could not be cleaned.',
    }
  }
}
