import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS } from '../shared/ipc-contract'
import type {
  CleanerSelection,
  IpcResult,
  NetizenMonitorApi,
  ProcessInfo,
  RepositoryInfo,
  ResourceSnapshot,
  ServiceInfo,
  SystemdStatus,
  CleanerPreview,
} from '../shared/ipc-contract'

const subscribe = (channel: string, callback: () => void): (() => void) => {
  const listener = (): void => callback()
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: NetizenMonitorApi = {
  getResources: () =>
    ipcRenderer.invoke(IPC_CHANNELS.resources) as Promise<IpcResult<ResourceSnapshot>>,
  getProcesses: () =>
    ipcRenderer.invoke(IPC_CHANNELS.processes) as Promise<IpcResult<ProcessInfo[]>>,
  terminateProcess: (pid) =>
    ipcRenderer.invoke(IPC_CHANNELS.terminateProcess, pid) as Promise<IpcResult<void>>,
  getSystemdStatus: () =>
    ipcRenderer.invoke(IPC_CHANNELS.systemdStatus) as Promise<IpcResult<SystemdStatus>>,
  getServices: () => ipcRenderer.invoke(IPC_CHANNELS.services) as Promise<IpcResult<ServiceInfo[]>>,
  serviceAction: (name, action) =>
    ipcRenderer.invoke(IPC_CHANNELS.serviceAction, name, action) as Promise<IpcResult<void>>,
  previewCleaner: () =>
    ipcRenderer.invoke(IPC_CHANNELS.cleanerPreview) as Promise<IpcResult<CleanerPreview>>,
  runCleaner: (selection: CleanerSelection) =>
    ipcRenderer.invoke(IPC_CHANNELS.cleanerRun, selection) as Promise<IpcResult<void>>,
  getRepositories: () =>
    ipcRenderer.invoke(IPC_CHANNELS.repositories) as Promise<IpcResult<RepositoryInfo[]>>,
  addRepository: (name, url) =>
    ipcRenderer.invoke(IPC_CHANNELS.repositoryAdd, name, url) as Promise<IpcResult<void>>,
  repositoryAction: (id, action) =>
    ipcRenderer.invoke(IPC_CHANNELS.repositoryAction, id, action) as Promise<IpcResult<void>>,
  deleteRepository: (id) =>
    ipcRenderer.invoke(IPC_CHANNELS.repositoryDelete, id) as Promise<IpcResult<void>>,
  onWindowCloseRequested: (callback) => subscribe(IPC_CHANNELS.requestWindowClose, callback),
  allowWindowClose: () => ipcRenderer.send(IPC_CHANNELS.allowWindowClose),
}

contextBridge.exposeInMainWorld('netizenMonitor', api)
