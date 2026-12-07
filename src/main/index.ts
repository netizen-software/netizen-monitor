import { app, BrowserWindow, ipcMain, Menu } from 'electron'
import { registerSystemIpc } from './ipc/system'
import { closeMainWindow, createMainWindow } from './window'
import { IPC_CHANNELS } from '../shared/ipc-contract'

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) app.quit()

app.on('second-instance', () => {
  const window = BrowserWindow.getAllWindows()[0]
  window?.focus()
})

app.whenReady().then(() => {
  registerSystemIpc()
  ipcMain.on(IPC_CHANNELS.allowWindowClose, closeMainWindow)
  Menu.setApplicationMenu(null)
  createMainWindow()
})

app.on('window-all-closed', () => app.quit())
