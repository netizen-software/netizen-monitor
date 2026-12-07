import { ipcMain } from 'electron'
import { IPC_CHANNELS } from '../../shared/ipc-contract'
import type { CleanerSelection } from '../../shared/ipc-contract'
import { getProcesses, getResourceSnapshot } from '../services/resource-service'
import { terminateProcess } from '../services/process-service'
import { getServices, getSystemdStatus, serviceAction } from '../services/service-service'
import { previewCleaner, runCleaner } from '../services/cleaner-service'
import {
  addRepository,
  deleteRepository,
  getRepositories,
  repositoryAction,
} from '../services/repository-service'

export const registerSystemIpc = (): void => {
  ipcMain.handle(IPC_CHANNELS.resources, async () => {
    try {
      return { ok: true, value: await getResourceSnapshot() }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Resources unavailable.',
      }
    }
  })
  ipcMain.handle(IPC_CHANNELS.processes, async () => {
    try {
      return { ok: true, value: await getProcesses() }
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Processes unavailable.',
      }
    }
  })
  ipcMain.handle(IPC_CHANNELS.terminateProcess, (_event, pid: number) => terminateProcess(pid))
  ipcMain.handle(IPC_CHANNELS.systemdStatus, getSystemdStatus)
  ipcMain.handle(IPC_CHANNELS.services, getServices)
  ipcMain.handle(
    IPC_CHANNELS.serviceAction,
    (_event, name: string, action: 'start' | 'stop' | 'enable' | 'disable') =>
      serviceAction(name, action),
  )
  ipcMain.handle(IPC_CHANNELS.cleanerPreview, previewCleaner)
  ipcMain.handle(IPC_CHANNELS.cleanerRun, (_event, selection: CleanerSelection) =>
    runCleaner(selection),
  )
  ipcMain.handle(IPC_CHANNELS.repositories, getRepositories)
  ipcMain.handle(IPC_CHANNELS.repositoryAdd, (_event, name: string, url: string) =>
    addRepository(name, url),
  )
  ipcMain.handle(
    IPC_CHANNELS.repositoryAction,
    (_event, id: string, action: 'enable' | 'disable') => repositoryAction(id, action),
  )
  ipcMain.handle(IPC_CHANNELS.repositoryDelete, (_event, id: string) => deleteRepository(id))
}
