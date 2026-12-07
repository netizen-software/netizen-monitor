import { kill } from 'node:process'
import type { IpcResult } from '../../shared/ipc-contract'

export const terminateProcess = async (pid: number): Promise<IpcResult<void>> => {
  if (!Number.isInteger(pid) || pid <= 0) {
    return { ok: false, message: 'A valid process ID is required.' }
  }
  try {
    kill(pid, 'SIGTERM')
    return { ok: true, value: undefined }
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'The process could not be terminated.',
    }
  }
}
