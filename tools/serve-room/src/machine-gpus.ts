/**
 * The GPUs of the machine the room's server runs on (`GET /__room-gpus`), read from Linux's `/sys/class/drm` and the NVIDIA driver's `/proc` folder. The page
 * compares them with the GPU its WebGL context got: drawing on the integrated one while a card sits idle is the first thing to check when the room crawls.
 * Elsewhere (no such folders) the list is empty and the page says nothing.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

export interface MachineGpu {
  readonly vendor: 'nvidia' | 'amd' | 'intel' | 'other'
  readonly name: string
}

/** The reads the scan does, lent by a test. */
export interface GpuFolders {
  list(dir: string): readonly string[]
  read(file: string): string | undefined
}

const VENDORS: Readonly<Record<string, MachineGpu['vendor']>> = { '0x10de': 'nvidia', '0x1002': 'amd', '0x8086': 'intel' }
const DRM = '/sys/class/drm'
const NVIDIA_GPUS = '/proc/driver/nvidia/gpus'
/** `card0`, `card1`: the cards, not their outputs (`card0-eDP-1`). */
const CARD = /^card\d+$/

export const realFolders: GpuFolders = {
  list(dir) {
    try {
      return readdirSync(dir)
    } catch {
      return []
    }
  },
  read(file) {
    try {
      return readFileSync(file, 'utf8')
    } catch {
      return undefined
    }
  },
}

/** The NVIDIA models the driver names (`Model: NVIDIA GeForce RTX 5070 Laptop GPU`), in its folder order. */
const nvidiaModels = (folders: GpuFolders): string[] =>
  folders.list(NVIDIA_GPUS).flatMap((bus) => {
    const model = /^Model:\s*(.+)$/m.exec(folders.read(join(NVIDIA_GPUS, bus, 'information')) ?? '')?.[1]?.trim()
    return model ? [model] : []
  })

const nameOf = (vendor: MachineGpu['vendor'], id: string): string => (vendor === 'amd' ? 'AMD' : vendor === 'intel' ? 'Intel' : id)

export function machineGpus(folders: GpuFolders = realFolders): MachineGpu[] {
  const models = nvidiaModels(folders)
  let nvidiaSeen = 0
  return [...folders.list(DRM)].filter((entry) => CARD.test(entry)).sort().flatMap((card): MachineGpu[] => {
    const id = folders.read(join(DRM, card, 'device', 'vendor'))?.trim().toLowerCase()
    if (!id) return []
    const vendor = VENDORS[id] ?? 'other'
    const name = vendor === 'nvidia' ? (models[nvidiaSeen++] ?? 'NVIDIA') : nameOf(vendor, id)
    return [{ vendor, name }]
  })
}
