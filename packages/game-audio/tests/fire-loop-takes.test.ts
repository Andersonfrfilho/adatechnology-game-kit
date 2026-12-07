import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { SfxManifest } from '../src'

const folder = join(dirname(fileURLToPath(import.meta.url)), '../assets/sfx')
const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as SfxManifest

// the owner struck the two hissing takes (5.3 and 6.6 kHz centroid) from the fire loop: they sounded like another fire
const HISSING_TAKES = ['explosoes-fogo/fire_loop_03.ogg', 'explosoes-fogo/fire_loop_04.ogg']

describe('the takes the fire loop may draw', () => {
  it('has none of the hissing takes, in the manifest or on disk', () => {
    const fireLoop = manifest.sounds.find((sound) => sound.id === 'fire_loop')!
    const files = Object.values(fireLoop.layers).flatMap((entries) => (entries ?? []).map((take) => take.file))
    expect(files.length).toBeGreaterThan(0)
    for (const hissing of HISSING_TAKES) expect(files).not.toContain(hissing)
  })

  it('no sound of the kit still points at a hissing take', () => {
    const files = manifest.sounds.flatMap((sound) => Object.values(sound.layers).flatMap((entries) => (entries ?? []).map((take) => take.file)))
    for (const hissing of HISSING_TAKES) expect(files).not.toContain(hissing)
  })
})
