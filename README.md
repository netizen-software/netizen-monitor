# Netizen Monitor

Netizen Monitor is a Linux system monitor and management tool built with TypeScript and Electron.

<img width="612" alt="Screenshot From 2026-12-06 23-34-57" src="https://github.com/user-attachments/assets/0ddd4a9d-a869-40c9-a14b-997b9a0d5fd1" />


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
