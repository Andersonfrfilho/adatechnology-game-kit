import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ROOM_GPUS_PATH, createRoomServer, machineGpus } from '../src/index'
import type { GpuFolders } from '../src/index'

/** The folders of a laptop with an NVIDIA card (card0) and an Intel GPU (card1), as Linux shows them. */
const laptop = (): GpuFolders => {
  const dirs: Record<string, string[]> = {
    '/sys/class/drm': ['card0', 'card0-HDMI-A-1', 'card1', 'card1-eDP-1', 'renderD128', 'version'],
    '/proc/driver/nvidia/gpus': ['0000:01:00.0'],
  }
  const files: Record<string, string> = {
    '/sys/class/drm/card0/device/vendor': '0x10de\n',
    '/sys/class/drm/card1/device/vendor': '0x8086\n',
    '/proc/driver/nvidia/gpus/0000:01:00.0/information': 'Model: \t\t NVIDIA GeForce RTX 5070 Laptop GPU\nIRQ: 200\n',
  }
  return { list: (dir) => dirs[dir] ?? [], read: (file) => files[file] }
}

const LAPTOP_GPUS = [{ vendor: 'nvidia', name: 'NVIDIA GeForce RTX 5070 Laptop GPU' }, { vendor: 'intel', name: 'Intel' }]

describe('the GPUs of the machine (machineGpus)', () => {
  it('lists the cards with their vendor and the NVIDIA model the driver names, not their outputs', () => {
    expect(machineGpus(laptop())).toEqual(LAPTOP_GPUS)
  })

  it('is empty where there is no such folder (not Linux)', () => {
    expect(machineGpus({ list: () => [], read: () => undefined })).toEqual([])
  })

  it('answers them on /__room-gpus', async () => {
    const server = createRoomServer({ root: mkdtempSync(join(tmpdir(), 'room-gpus-')), gpus: () => machineGpus(laptop()) })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    const response = await fetch(`http://127.0.0.1:${port}${ROOM_GPUS_PATH}`)
    const body: unknown = await response.json()
    server.close()
    expect(body).toEqual({ gpus: LAPTOP_GPUS })
  })
})
