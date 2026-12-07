# Netizen Monitor

Netizen Monitor is a Linux system monitor and management tool built with TypeScript and Electron.

## Features

- Live CPU and RAM usage graphs from `/proc`
- Running process list with PID, state, and resident memory
- Process termination requests
- Systemd service listing and authorization-based start, stop, enable, and disable actions
- Selective cleanup of package archives, crash reports, rotated logs, application caches, and desktop trash
- Repository listing and authorization-based add, enable, disable, and delete actions

## Requirements

- **Arch Linux:** `base-devel`, `git`, `nodejs`, `npm`, `fuse2`, `systemd`
- **Ubuntu:** `build-essential`, `git`, `nodejs`, `npm`, `libfuse2`, `systemd`
- **Fedora:** `gcc-c++`, `make`, `git`, `nodejs`, `npm`, `fuse`, `fuse-libs`, `systemd`
- GNOME running on Wayland

## Building

```sh
npm install && npm run build
```

## Running

```sh
./build/Netizen-Monitor-0.1.0.AppImage
```
