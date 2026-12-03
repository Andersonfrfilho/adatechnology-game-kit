// @vitest-environment happy-dom
import { describe, it, vi } from 'vitest'
import inspector from 'node:inspector'
import { writeFileSync } from 'node:fs'
import { roomWithVehicles } from './vehicles-room'
import { VEHICLES_AREA_ID } from '../src'

vi.setConfig({ testTimeout: 600_000 })

describe('scratch', () => {
  it('car blast cost', async () => {
    const { room } = roomWithVehicles('pt-BR', 'sedan')
    room.openArea(VEHICLES_AREA_ID)
    room.clear()
    room.spawn('sedan', [0, 0, -4], 0)
    for (let i = 0; i < 120; i++) room.update(1 / 60)
    room.blastAt('molotov', [0.6, 0.5, -4])
    let exploded = false
    room.on('event', (e: any) => { if (e?.type === 'explode') exploded = true })
    let f = 0
    while (!exploded && f < 3000) { room.update(1 / 60); f++ }
    const w: any = room.world; const orig = w.raycastInto.bind(w); let rays = 0
    let withPass = 0; const passes = new Set<number>(); w.raycastInto = (...a: any[]) => { rays++; if (a[4]?.pass) { withPass++; passes.add(a[4].pass) } return orig(...a) }; (globalThis as any).__dbg = () => ({ withPass, passes: passes.size })
    const session = new inspector.Session(); session.connect()
    await new Promise<void>((r) => session.post('Profiler.enable', () => session.post('Profiler.setSamplingInterval', { interval: 200 }, () => session.post('Profiler.start', () => r()))))
    const times: number[] = []
    for (let i = 0; i < 180; i++) { const s = performance.now(); room.update(1 / 60); times.push(performance.now() - s) }
    const prof: any = await new Promise((r) => session.post('Profiler.stop', (_e, p) => r(p.profile)))
    writeFileSync(process.env.PROF_OUT ?? '/tmp/claude-1000/prof2.json', JSON.stringify(prof))
    const sorted = [...times].sort((a, b) => a - b)
    console.log('RESULT frames', times.length, 'mean', (times.reduce((a, b) => a + b, 0) / times.length).toFixed(2), 'p50', sorted[90]!.toFixed(2), 'p95', sorted[171]!.toFixed(2), 'max', sorted[179]!.toFixed(1), 'rays', rays, JSON.stringify((globalThis as any).__dbg()))
    room.dispose()
  })
})
