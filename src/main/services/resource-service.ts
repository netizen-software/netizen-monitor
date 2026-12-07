import { readFile, readdir } from 'node:fs/promises'
import type { ProcessInfo, ResourceSnapshot } from '../../shared/ipc-contract'

interface CpuTotals {
  idle: number
  total: number
}

let previousCpu: CpuTotals | undefined
let cpuHistory: number[] = []
let ramHistory: number[] = []

const readCpuTotals = async (): Promise<CpuTotals> => {
  const stat = await readFile('/proc/stat', 'utf8')
  const line = stat.split('\n').find((entry) => entry.startsWith('cpu '))
  if (line === undefined) throw new Error('/proc/stat did not contain aggregate CPU data.')
  const values = line.trim().split(/\s+/).slice(1).map(Number)
  const idle = (values[3] ?? 0) + (values[4] ?? 0)
  return { idle, total: values.reduce((sum, value) => sum + value, 0) }
}

const readMemory = async (): Promise<{ used: number; total: number }> => {
  const meminfo = await readFile('/proc/meminfo', 'utf8')
  const value = (key: string): number => {
    const match = meminfo.match(new RegExp(`^${key}:\\s+(\\d+)`, 'm'))
    return match ? Number(match[1]) * 1024 : 0
  }
  const total = value('MemTotal')
  const available = value('MemAvailable')
  return { used: Math.max(0, total - available), total }
}

export const getResourceSnapshot = async (): Promise<ResourceSnapshot> => {
  const cpu = await readCpuTotals()
  let cpuPercent = 0
  if (previousCpu !== undefined) {
    const totalDelta = cpu.total - previousCpu.total
    const idleDelta = cpu.idle - previousCpu.idle
    cpuPercent = totalDelta > 0 ? ((totalDelta - idleDelta) / totalDelta) * 100 : 0
  }
  previousCpu = cpu

  const memory = await readMemory()
  const ramPercent = memory.total > 0 ? (memory.used / memory.total) * 100 : 0
  cpuHistory = [...cpuHistory, cpuPercent].slice(-60)
  ramHistory = [...ramHistory, ramPercent].slice(-60)

  return {
    cpuPercent,
    ramPercent,
    ramUsedBytes: memory.used,
    ramTotalBytes: memory.total,
    cpuHistory,
    ramHistory,
  }
}

const readProcess = async (pid: number): Promise<ProcessInfo | undefined> => {
  try {
    const [stat, status] = await Promise.all([
      readFile(`/proc/${pid}/stat`, 'utf8'),
      readFile(`/proc/${pid}/status`, 'utf8'),
    ])
    const nameMatch = stat.match(/^\d+\s+\((.*)\)\s+(\S+)/)
    const stateMatch = status.match(/^State:\s+(\S+)/m)
    const rssMatch = status.match(/^VmRSS:\s+(\d+)\s+kB/m)
    if (nameMatch === null) return undefined
    return {
      pid,
      name: nameMatch[1],
      state: stateMatch?.[1] ?? nameMatch[2],
      rssBytes: (rssMatch ? Number(rssMatch[1]) : 0) * 1024,
    }
  } catch {
    return undefined
  }
}

export const getProcesses = async (): Promise<ProcessInfo[]> => {
  const entries = await readdir('/proc', { withFileTypes: true })
  const pids = entries
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
    .map((entry) => Number(entry.name))
  const processes = await Promise.all(pids.map(readProcess))
  return processes
    .filter((process): process is ProcessInfo => process !== undefined)
    .sort((left, right) => right.rssBytes - left.rssBytes)
}
