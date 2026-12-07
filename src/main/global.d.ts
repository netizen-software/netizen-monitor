import type { NetizenMonitorApi } from '../shared/ipc-contract'

declare global {
  interface Window {
    netizenMonitor: NetizenMonitorApi
  }
}

export {}
