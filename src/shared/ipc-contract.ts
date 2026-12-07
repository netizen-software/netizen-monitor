export const IPC_CHANNELS = {
  resources: 'monitor:resources',
  processes: 'monitor:processes',
  terminateProcess: 'monitor:terminate-process',
  systemdStatus: 'services:status',
  services: 'services:list',
  serviceAction: 'services:action',
  cleanerPreview: 'cleaner:preview',
  cleanerRun: 'cleaner:run',
  repositories: 'repositories:list',
  repositoryAdd: 'repositories:add',
  repositoryAction: 'repositories:action',
  repositoryDelete: 'repositories:delete',
  requestWindowClose: 'window:request-close',
  allowWindowClose: 'window:allow-close',
} as const

export type IpcResult<T> = { ok: true; value: T } | { ok: false; message: string }

export interface ResourceSnapshot {
  cpuPercent: number
  ramPercent: number
  ramUsedBytes: number
  ramTotalBytes: number
  cpuHistory: number[]
  ramHistory: number[]
}

export interface ProcessInfo {
  pid: number
  name: string
  state: string
  rssBytes: number
}

export interface ServiceInfo {
  name: string
  enabled: 'enabled' | 'disabled' | 'static' | 'indirect' | 'masked' | 'unknown'
  active: 'active' | 'inactive' | 'failed' | 'activating' | 'deactivating' | 'unknown'
}

export interface SystemdStatus {
  available: boolean
}

export interface CleanerSelection {
  packageArchives: boolean
  crashReports: boolean
  rotatedLogs: boolean
  applicationCaches: boolean
  desktopTrash: boolean
}

export interface CleanerPreview {
  packageArchivesBytes: number
  crashReportsBytes: number
  rotatedLogsBytes: number
  applicationCachesBytes: number
  desktopTrashBytes: number
}

export interface RepositoryInfo {
  id: string
  name: string
  enabled: boolean
  url: string
}

export interface NetizenMonitorApi {
  getResources: () => Promise<IpcResult<ResourceSnapshot>>
  getProcesses: () => Promise<IpcResult<ProcessInfo[]>>
  terminateProcess: (pid: number) => Promise<IpcResult<void>>
  getSystemdStatus: () => Promise<IpcResult<SystemdStatus>>
  getServices: () => Promise<IpcResult<ServiceInfo[]>>
  serviceAction: (
    name: string,
    action: 'start' | 'stop' | 'enable' | 'disable',
  ) => Promise<IpcResult<void>>
  previewCleaner: () => Promise<IpcResult<CleanerPreview>>
  runCleaner: (selection: CleanerSelection) => Promise<IpcResult<void>>
  getRepositories: () => Promise<IpcResult<RepositoryInfo[]>>
  addRepository: (name: string, url: string) => Promise<IpcResult<void>>
  repositoryAction: (id: string, action: 'enable' | 'disable') => Promise<IpcResult<void>>
  deleteRepository: (id: string) => Promise<IpcResult<void>>
  onWindowCloseRequested: (callback: () => void) => () => void
  allowWindowClose: () => void
}
