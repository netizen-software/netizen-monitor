import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { IpcResult, ServiceInfo, SystemdStatus } from '../../shared/ipc-contract'

const execute = promisify(execFile)

export const getSystemdStatus = async (): Promise<IpcResult<SystemdStatus>> => {
  try {
    await execute('systemctl', ['--version'])
    return { ok: true, value: { available: true } }
  } catch {
    return { ok: true, value: { available: false } }
  }
}

export const getServices = async (): Promise<IpcResult<ServiceInfo[]>> => {
  try {
    const status = await getSystemdStatus()
    if (!status.ok || !status.value.available) return { ok: true, value: [] }
    const { stdout } = await execute('systemctl', [
      'list-units',
      '--type=service',
      '--all',
      '--no-legend',
      '--no-pager',
    ])
    const services = stdout
      .split('\n')
      .map((line) => line.trim().split(/\s+/))
      .filter((parts) => parts.length >= 4 && parts[0].endsWith('.service'))
      .map((parts): ServiceInfo => ({
        name: parts[0],
        enabled: 'unknown',
        active: parts[2] as ServiceInfo['active'],
      }))

    await Promise.all(
      services.map(async (service) => {
        try {
          const enabled = await execute('systemctl', ['is-enabled', service.name])
          service.enabled = enabled.stdout.trim() as ServiceInfo['enabled']
        } catch (error) {
          const stdout = (error as { stdout?: string }).stdout
          service.enabled = (stdout?.trim() as ServiceInfo['enabled']) || 'unknown'
        }
      }),
    )
    return { ok: true, value: services }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'System services could not be listed.',
    }
  }
}

export const serviceAction = async (
  name: string,
  action: 'start' | 'stop' | 'enable' | 'disable',
): Promise<IpcResult<void>> => {
  if (!/^[-_.a-zA-Z0-9@]+\.service$/.test(name)) {
    return { ok: false, message: 'A valid systemd service name is required.' }
  }
  try {
    await execute('pkexec', ['systemctl', action, name])
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : `Could not ${action} ${name}.`,
    }
  }
}
