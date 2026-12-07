import { execFile } from 'node:child_process'
import { access, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { IpcResult, RepositoryInfo } from '../../shared/ipc-contract'

const execute = promisify(execFile)

const distro = async (): Promise<'arch' | 'ubuntu' | 'fedora' | 'unknown'> => {
  try {
    const osRelease = await readFile('/etc/os-release', 'utf8')
    if (/ID_LIKE=.*(arch|archlinux)|^ID=arch/m.test(osRelease)) return 'arch'
    if (/ID_LIKE=.*(debian|ubuntu)|^ID=(ubuntu|debian)/m.test(osRelease)) return 'ubuntu'
    if (/ID_LIKE=.*(rhel|fedora)|^ID=fedora/m.test(osRelease)) return 'fedora'
  } catch {
    // The release metadata may be unavailable in minimal environments.
  }
  return 'unknown'
}

const shellQuote = (value: string): string => `'${value.replaceAll("'", "'\\''")}'`

export const getRepositories = async (): Promise<IpcResult<RepositoryInfo[]>> => {
  const kind = await distro()
  try {
    if (kind === 'ubuntu') {
      const repositories: RepositoryInfo[] = []
      for (const directory of ['/etc/apt/sources.list.d', '/etc/apt']) {
        const entries = await readdir(directory).catch(() => [])
        for (const name of entries) {
          if (!name.match(/^(sources\.list(?:\.d)?$|.*\.list(?:\.disabled)?$)/)) continue
          const path = join(directory, name)
          const text = await readFile(path, 'utf8').catch(() => '')
          for (const line of text.split('\n').filter((item) => item.trim().startsWith('deb '))) {
            const fields = line.trim().split(/\s+/)
            repositories.push({
              id: path,
              name: name,
              enabled: !name.endsWith('.disabled'),
              url: fields[1] ?? '',
            })
          }
        }
      }
      return { ok: true, value: repositories }
    }
    if (kind === 'fedora') {
      const directory = '/etc/yum.repos.d'
      const entries = await readdir(directory).catch(() => [])
      const repositories: RepositoryInfo[] = []
      for (const name of entries.filter((item) => item.endsWith('.repo'))) {
        const path = join(directory, name)
        const text = await readFile(path, 'utf8')
        const sections = text.split(/^\s*\[([^\]]+)\]\s*$/m)
        for (let index = 1; index < sections.length; index += 2) {
          const section = sections[index]
          const body = sections[index + 1] ?? ''
          const enabledMatch = body.match(/^enabled\s*=\s*(\d+)/m)
          const urlMatch = body.match(/^baseurl\s*=\s*(.+)$/m)
          repositories.push({
            id: `${path}|${section}`,
            name: section,
            enabled: enabledMatch ? enabledMatch[1] === '1' : true,
            url: urlMatch?.[1].trim() ?? '',
          })
        }
      }
      return { ok: true, value: repositories }
    }
    if (kind === 'arch') {
      const text = await readFile('/etc/pacman.conf', 'utf8')
      const repositories: RepositoryInfo[] = []
      for (const match of text.matchAll(/^\s*#?\[([^\]]+)\]\s*$/gm)) {
        const name = match[1]
        if (['options', 'testing'].includes(name)) continue
        const start = match.index ?? 0
        const tail = text.slice(start)
        const bodyMatch = tail.match(/^[^[]*/m)
        const body = bodyMatch?.[0] ?? ''
        const server = body.match(/^\s*Server\s*=\s*(.+)$/m)?.[1].trim() ?? ''
        repositories.push({
          id: name,
          name,
          enabled: !text
            .slice(match.index, match.index + match[0].length)
            .trim()
            .startsWith('#'),
          url: server,
        })
      }
      return { ok: true, value: repositories }
    }
    return { ok: true, value: [] }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Repositories could not be listed.',
    }
  }
}

export const addRepository = async (name: string, url: string): Promise<IpcResult<void>> => {
  if (!name.trim() || !url.trim()) return { ok: false, message: 'Name and URL are required.' }
  const safeName = name.trim().replace(/[^-_a-zA-Z0-9]/g, '-')
  const kind = await distro()
  try {
    if (kind === 'ubuntu') {
      const path = `/etc/apt/sources.list.d/${safeName}.list`
      const script = `printf '%s\\n' ${shellQuote(`deb ${url.trim()}`)} > ${shellQuote(path)} && apt-get update`
      await execute('pkexec', ['bash', '-c', script])
    } else if (kind === 'fedora') {
      const path = `/etc/yum.repos.d/${safeName}.repo`
      const content = `[${safeName}]\nname=${safeName}\nbaseurl=${url.trim()}\nenabled=1\ngpgcheck=1\n`
      await writeFile('/tmp/netizen-monitor.repo', content)
      await execute('pkexec', [
        'bash',
        '-c',
        `install -m 0644 /tmp/netizen-monitor.repo ${shellQuote(path)}; rm -f /tmp/netizen-monitor.repo`,
      ])
      await access(path).catch(() => undefined)
    } else if (kind === 'arch') {
      const script = `printf '\n[%s]\nServer = %s\n' ${shellQuote(safeName)} ${shellQuote(url.trim())} >> /etc/pacman.conf`
      await execute('pkexec', ['bash', '-c', script])
    } else {
      return { ok: false, message: 'This distribution is not supported.' }
    }
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'The repository could not be added.',
    }
  }
}

export const repositoryAction = async (
  id: string,
  action: 'enable' | 'disable',
): Promise<IpcResult<void>> => {
  const kind = await distro()
  try {
    if (kind === 'ubuntu') {
      const path = id
      const target = action === 'enable' ? path.replace(/\.disabled$/, '') : `${path}.disabled`
      await execute('pkexec', ['bash', '-c', `mv ${shellQuote(path)} ${shellQuote(target)}`])
    } else if (kind === 'fedora') {
      const separator = id.lastIndexOf('|')
      const path = id.slice(0, separator)
      const name = id.slice(separator + 1)
      const enabled = action === 'enable' ? '1' : '0'
      await execute('pkexec', [
        'bash',
        '-c',
        `sed -i '/^\\[${name}\\]/,/^\\[/ s/^enabled=.*/enabled=${enabled}/' ${shellQuote(path)}`,
      ])
    } else if (kind === 'arch') {
      await execute('pkexec', [
        'sed',
        '-i',
        action === 'enable' ? `s/^#\\[${id}\\]/[${id}]/` : `s/^\\[${id}\\]/#[${id}]/`,
        '/etc/pacman.conf',
      ])
    } else {
      return { ok: false, message: 'This distribution is not supported.' }
    }
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : `Could not ${action} the repository.`,
    }
  }
}

export const deleteRepository = async (id: string): Promise<IpcResult<void>> => {
  const kind = await distro()
  try {
    if (kind === 'ubuntu') {
      await execute('pkexec', ['rm', '-f', id.replace(/\.disabled$/, '')])
    } else if (kind === 'fedora') {
      const separator = id.lastIndexOf('|')
      await execute('pkexec', ['rm', '-f', id.slice(0, separator)])
    } else if (kind === 'arch') {
      const script = `awk -v name=${shellQuote(id)} 'BEGIN { skip=0 } /^\\[/ { skip=($0 == "[" name "]") } skip { next } { print }' /etc/pacman.conf > /tmp/pacman.conf.netizen && install -m 0644 /tmp/pacman.conf.netizen /etc/pacman.conf && rm -f /tmp/pacman.conf.netizen`
      await execute('pkexec', ['bash', '-c', script])
    } else {
      return { ok: false, message: 'This distribution is not supported.' }
    }
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'The repository could not be deleted.',
    }
  }
}
