import { createIcons, icons } from 'lucide'
import './styles/theme-dark.css'
import type {
  CleanerPreview,
  CleanerSelection,
  ProcessInfo,
  RepositoryInfo,
  ResourceSnapshot,
  ServiceInfo,
} from '../shared/ipc-contract'

const statusMessage = document.querySelector<HTMLElement>('#status-message')
const viewTitle = document.querySelector<HTMLElement>('#view-title')
if (statusMessage === null || viewTitle === null)
  throw new Error('The monitor interface could not be initialized.')

const setStatus = (message: string): void => {
  statusMessage.textContent = message
}

const showResultError = (result: { ok: false; message: string }): void => setStatus(result.message)

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KiB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
  return `${(bytes / 1024 ** 3).toFixed(1)} GiB`
}

const drawHistory = (canvas: HTMLCanvasElement, values: number[], color: string): void => {
  const rect = canvas.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return
  const ratio = window.devicePixelRatio || 1
  canvas.width = Math.round(rect.width * ratio)
  canvas.height = Math.round(rect.height * ratio)
  const context = canvas.getContext('2d')
  if (context === null) return
  context.scale(ratio, ratio)
  context.clearRect(0, 0, rect.width, rect.height)
  context.strokeStyle = '#303632'
  context.lineWidth = 1
  for (let i = 1; i < 4; i += 1) {
    const y = (rect.height / 4) * i
    context.beginPath()
    context.moveTo(0, y)
    context.lineTo(rect.width, y)
    context.stroke()
  }
  if (values.length === 0) return
  context.strokeStyle = color
  context.lineWidth = 2
  context.beginPath()
  values.forEach((value, index) => {
    const x = values.length === 1 ? rect.width : (index / (values.length - 1)) * rect.width
    const y = rect.height - (Math.min(100, Math.max(0, value)) / 100) * rect.height
    if (index === 0) context.moveTo(x, y)
    else context.lineTo(x, y)
  })
  context.stroke()
}

const updateResources = async (): Promise<void> => {
  const result = await window.netizenMonitor.getResources()
  if (!result.ok) {
    showResultError(result)
    return
  }
  const snapshot: ResourceSnapshot = result.value
  const cpuValue = document.querySelector<HTMLElement>('#cpu-value')
  const ramValue = document.querySelector<HTMLElement>('#ram-value')
  const ramDetail = document.querySelector<HTMLElement>('#ram-detail')
  if (cpuValue) cpuValue.textContent = `${snapshot.cpuPercent.toFixed(1)}%`
  if (ramValue) ramValue.textContent = `${snapshot.ramPercent.toFixed(1)}%`
  if (ramDetail)
    ramDetail.textContent = `${formatBytes(snapshot.ramUsedBytes)} / ${formatBytes(snapshot.ramTotalBytes)}`
  const cpuChart = document.querySelector<HTMLCanvasElement>('#cpu-chart')
  const ramChart = document.querySelector<HTMLCanvasElement>('#ram-chart')
  if (cpuChart) drawHistory(cpuChart, snapshot.cpuHistory, '#b8d45c')
  if (ramChart) drawHistory(ramChart, snapshot.ramHistory, '#78a6ad')
}

let selectedPid: number | undefined

const updateProcesses = async (): Promise<void> => {
  const result = await window.netizenMonitor.getProcesses()
  if (!result.ok) {
    showResultError(result)
    return
  }
  const table = document.querySelector<HTMLTableSectionElement>('#process-table')
  if (table === null) return
  table.replaceChildren()
  result.value.forEach((process: ProcessInfo) => {
    const row = document.createElement('tr')
    row.dataset.pid = String(process.pid)
    if (process.pid === selectedPid) row.classList.add('selected')
    row.innerHTML = `<td>${process.pid}</td><td>${process.name}</td><td>${process.state}</td><td>${formatBytes(process.rssBytes)}</td>`
    row.addEventListener('click', () => {
      selectedPid = process.pid
      table.querySelectorAll('tr').forEach((item) => item.classList.remove('selected'))
      row.classList.add('selected')
      const button = document.querySelector<HTMLButtonElement>('#terminate-process')
      if (button) button.disabled = false
    })
    table.append(row)
  })
}

let selectedService: string | undefined

const updateServices = async (): Promise<void> => {
  const status = await window.netizenMonitor.getSystemdStatus()
  if (!status.ok) {
    showResultError(status)
    return
  }
  const unavailable = document.querySelector<HTMLElement>('#systemd-unavailable')
  const controls = document.querySelector<HTMLElement>('#service-controls')
  if (!status.value.available) {
    if (unavailable) unavailable.hidden = false
    if (controls) controls.hidden = true
    return
  }
  if (unavailable) unavailable.hidden = true
  if (controls) controls.hidden = false
  const result = await window.netizenMonitor.getServices()
  if (!result.ok) {
    showResultError(result)
    return
  }
  const table = document.querySelector<HTMLTableSectionElement>('#service-table')
  if (table === null) return
  table.replaceChildren()
  result.value.forEach((service: ServiceInfo) => {
    const row = document.createElement('tr')
    row.dataset.name = service.name
    if (service.name === selectedService) row.classList.add('selected')
    row.innerHTML = `<td>${service.name}</td><td>${service.active}</td><td>${service.enabled}</td>`
    row.addEventListener('click', () => {
      selectedService = service.name
      table.querySelectorAll('tr').forEach((item) => item.classList.remove('selected'))
      row.classList.add('selected')
      document.querySelectorAll<HTMLButtonElement>('[data-service-action]').forEach((button) => {
        button.disabled = false
      })
    })
    table.append(row)
  })
}

const updateCleaner = async (): Promise<void> => {
  const result = await window.netizenMonitor.previewCleaner()
  if (!result.ok) {
    showResultError(result)
    return
  }
  const preview: CleanerPreview = result.value
  const values: Record<keyof CleanerSelection, number> = {
    packageArchives: preview.packageArchivesBytes,
    crashReports: preview.crashReportsBytes,
    rotatedLogs: preview.rotatedLogsBytes,
    applicationCaches: preview.applicationCachesBytes,
    desktopTrash: preview.desktopTrashBytes,
  }
  Object.entries(values).forEach(([key, bytes]) => {
    const size = document.querySelector<HTMLElement>(`#${key}-size`)
    if (size) size.textContent = formatBytes(bytes)
  })
}

let selectedRepository: string | undefined

const updateRepositories = async (): Promise<void> => {
  const result = await window.netizenMonitor.getRepositories()
  if (!result.ok) {
    showResultError(result)
    return
  }
  const table = document.querySelector<HTMLTableSectionElement>('#repository-table')
  if (table === null) return
  table.replaceChildren()
  result.value.forEach((repository: RepositoryInfo) => {
    const row = document.createElement('tr')
    row.dataset.id = repository.id
    if (repository.id === selectedRepository) row.classList.add('selected')
    row.innerHTML = `<td>${repository.name}</td><td>${repository.url}</td><td>${repository.enabled ? 'Enabled' : 'Disabled'}</td>`
    row.addEventListener('click', () => {
      selectedRepository = repository.id
      table.querySelectorAll('tr').forEach((item) => item.classList.remove('selected'))
      row.classList.add('selected')
      document.querySelectorAll<HTMLButtonElement>('[data-repository-action]').forEach((button) => {
        button.disabled = false
      })
    })
    table.append(row)
  })
}

const switchView = (name: string): void => {
  document.querySelectorAll<HTMLElement>('.view').forEach((view) => view.classList.remove('active'))
  document
    .querySelectorAll<HTMLButtonElement>('.nav-button')
    .forEach((button) => button.classList.remove('active'))
  document.querySelector<HTMLElement>(`#view-${name}`)?.classList.add('active')
  document.querySelector<HTMLButtonElement>(`[data-view="${name}"]`)?.classList.add('active')
  viewTitle.textContent = name[0].toUpperCase() + name.slice(1)
}

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((button) => {
  button.addEventListener('click', () => switchView(button.dataset.view ?? 'resources'))
})

const terminateButton = document.querySelector<HTMLButtonElement>('#terminate-process')
terminateButton?.addEventListener('click', async () => {
  if (selectedPid === undefined || !window.confirm(`Terminate process ${selectedPid}?`)) return
  const result = await window.netizenMonitor.terminateProcess(selectedPid)
  if (!result.ok) showResultError(result)
  else setStatus(`Termination request sent to PID ${selectedPid}`)
  await updateProcesses()
})

document.querySelectorAll<HTMLButtonElement>('[data-service-action]').forEach((button) => {
  button.addEventListener('click', async () => {
    if (selectedService === undefined) return
    const action = button.dataset.serviceAction as 'start' | 'stop' | 'enable' | 'disable'
    const result = await window.netizenMonitor.serviceAction(selectedService, action)
    if (!result.ok) showResultError(result)
    else
      setStatus(
        `${action[0].toUpperCase() + action.slice(1)} request completed for ${selectedService}`,
      )
    await updateServices()
  })
})

const runCleaner = document.querySelector<HTMLButtonElement>('#run-cleaner')
runCleaner?.addEventListener('click', async () => {
  const selection: CleanerSelection = {
    packageArchives:
      document.querySelector<HTMLInputElement>('input[data-cleaner="packageArchives"]')?.checked ??
      false,
    crashReports:
      document.querySelector<HTMLInputElement>('input[data-cleaner="crashReports"]')?.checked ??
      false,
    rotatedLogs:
      document.querySelector<HTMLInputElement>('input[data-cleaner="rotatedLogs"]')?.checked ??
      false,
    applicationCaches:
      document.querySelector<HTMLInputElement>('input[data-cleaner="applicationCaches"]')
        ?.checked ?? false,
    desktopTrash:
      document.querySelector<HTMLInputElement>('input[data-cleaner="desktopTrash"]')?.checked ??
      false,
  }
  const result = await window.netizenMonitor.runCleaner(selection)
  if (!result.ok) showResultError(result)
  else setStatus('Selected cleanup completed')
  await updateCleaner()
})

const repositoryForm = document.querySelector<HTMLFormElement>('#repository-form')
repositoryForm?.addEventListener('submit', async (event) => {
  event.preventDefault()
  const name = document.querySelector<HTMLInputElement>('#repository-name')?.value.trim() ?? ''
  const url = document.querySelector<HTMLInputElement>('#repository-url')?.value.trim() ?? ''
  const result = await window.netizenMonitor.addRepository(name, url)
  if (!result.ok) showResultError(result)
  else {
    setStatus(`Repository ${name || 'added'} successfully`)
    repositoryForm.reset()
  }
  await updateRepositories()
})

document.querySelectorAll<HTMLButtonElement>('[data-repository-action]').forEach((button) => {
  button.addEventListener('click', async () => {
    if (selectedRepository === undefined) return
    const action = button.dataset.repositoryAction as 'enable' | 'disable' | 'delete'
    if (action === 'delete' && !window.confirm('Delete this repository?')) return
    const result =
      action === 'delete'
        ? await window.netizenMonitor.deleteRepository(selectedRepository)
        : await window.netizenMonitor.repositoryAction(selectedRepository, action)
    if (!result.ok) showResultError(result)
    else setStatus(`Repository ${action} completed`)
    await updateRepositories()
  })
})

window.netizenMonitor.onWindowCloseRequested(() => window.netizenMonitor.allowWindowClose())
createIcons({ icons })
void updateResources()
void updateProcesses()
void updateServices()
void updateCleaner()
void updateRepositories()
setInterval(() => void updateResources(), 2000)
setInterval(() => void updateProcesses(), 5000)
