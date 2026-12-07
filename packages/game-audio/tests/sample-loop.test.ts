import { createAudioRecorder } from '@adatechnology/golden-tool'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CROSSFADE_STEPS, LIBRARY_BANK, SOUND_SPEED, createAudioEngine, dopplerRate, equalPowerIn, loopCrossfade } from '../src'
import type { SampleSound } from '../src'

// three 0.5 s takes, crossed in 0.1 s; while the files load the library's crowd rumble loop stands in
const FIRE: SampleSound = {
  id: 'test_fire',
  bus: 'ambience',
  close: [{ url: 'fire1.ogg' }, { url: 'fire2.ogg' }, { url: 'fire3.ogg' }],
  loop: { crossfade: 0.1 },
  fallback: 'crowd_rumble',
  sources: ['sdk: test'],
}

const engineWithLoop = (sound: SampleSound = FIRE) => {
  const recorder = createAudioRecorder()
  const context = recorder.context as unknown as AudioContext
  Object.assign(context, {
    createWaveShaper: () => context.createGain(),
    decodeAudioData: (_bytes: ArrayBuffer, done: (buffer: AudioBuffer) => void) => {
      const buffer = context.createBuffer(1, 24000, 48000)
      done(buffer)
      return Promise.resolve(buffer)
    },
  })
  const engine = createAudioEngine({
    banks: [LIBRARY_BANK, { id: 'files', samples: [sound] }],
    createContext: () => context,
    samples: { loader: async () => new ArrayBuffer(8) },
  })
  return { engine, recorder }
}

type Entry = { readonly op: string; readonly node?: string; readonly param?: string; readonly kind?: string; readonly prop?: string; readonly value?: unknown; readonly args?: readonly unknown[]; readonly method?: string }
const entriesOf = (recorder: ReturnType<typeof createAudioRecorder>): Entry[] => recorder.trace().entries as unknown as Entry[]
// the buffer sources of the files (the fallback loop plays a noise buffer of its own, created before the files load)
const fileStarts = (entries: Entry[], buffers: ReadonlySet<unknown>) => {
  const bufferOf = new Map(entries.filter((entry) => entry.op === 'set' && entry.prop === 'buffer').map((entry) => [entry.node, entry.value]))
  return entries
    .filter((entry) => entry.op === 'start' && buffers.has(bufferOf.get(entry.node)))
    .map((entry) => ({ node: entry.node as string, at: entry.args?.[0] as number, buffer: bufferOf.get(entry.node) }))
}

afterEach(() => {
  vi.useRealTimers()
})

describe('looping sample sounds', () => {
  it('reads the crossfade and draws equal-power ramps', () => {
    expect(loopCrossfade(FIRE)).toBe(0.1)
    expect(loopCrossfade({ ...FIRE, loop: true })).toBe(0.25)
    expect(loopCrossfade({ ...FIRE, loop: undefined })).toBeUndefined()
    // equal power: the two gains squared add to 1 all along the crossfade
    for (let step = 0; step <= 10; step++) expect(equalPowerIn(step / 10) ** 2 + equalPowerIn(1 - step / 10) ** 2).toBeCloseTo(1)
  })

  it('plays the recipe loop while the files load, then chains its take into itself with a crossfade', async () => {
    vi.useFakeTimers()
    const { engine, recorder } = engineWithLoop()
    const loop = engine.loop('test_fire')
    loop.set({ volume: 0.6 })
    // the fallback: the library's crowd rumble loop is running
    expect(engine.stats().loops).toBe(1)
    await vi.waitFor(() => expect(engine.sampleStatus('test_fire')).toBe('ready'))
    const buffers = new Set(entriesOf(recorder).filter((entry) => entry.op === 'createBuffer' && (entry as { length?: number }).length === 24000).map((entry) => (entry as { buffer?: string }).buffer))
    expect(buffers.size).toBe(3)
    // the files took over: three takes scheduled as the clock runs, each 0.1 s before the last one ends
    for (let tick = 1; tick <= 12; tick++) {
      recorder.setTime(tick * 0.1)
      vi.advanceTimersByTime(100)
    }
    const starts = fileStarts(entriesOf(recorder), buffers)
    expect(starts.length).toBeGreaterThanOrEqual(3)
    const first = starts[0]?.at ?? 0
    starts.forEach((start, index) => expect(start.at).toBeCloseTo(first + index * 0.4, 5))
    // the takes are different recordings: one continuous sound keeps the one it started with, it never changes character midway
    for (const start of starts) expect(start.buffer).toBe(starts[0]?.buffer)
    // each take after the first comes in on an equal-power ramp and every take goes out on one
    const ramps = entriesOf(recorder).filter((entry) => entry.op === 'param' && entry.method === 'linearRampToValueAtTime')
    expect(ramps.length).toBeGreaterThanOrEqual(CROSSFADE_STEPS * (2 * starts.length - 1))
    // the fallback was faded out and stopped
    vi.advanceTimersByTime(1000)
    expect(engine.stats().loops).toBe(1)
    loop.stop()
    expect(engine.stats().loops).toBe(0)
    const before = fileStarts(entriesOf(recorder), buffers).length
    recorder.setTime(5)
    vi.advanceTimersByTime(5000)
    expect(fileStarts(entriesOf(recorder), buffers).length).toBe(before)
  })

  it('each loop of the same id draws its own take: two fires do not sound alike', async () => {
    const { engine, recorder } = engineWithLoop()
    await engine.loadSamples(['test_fire'])
    const loops = Array.from({ length: 6 }, () => engine.loop('test_fire', { volume: 0.5 }))
    const buffers = new Set(entriesOf(recorder).filter((entry) => entry.op === 'createBuffer' && (entry as { length?: number }).length === 24000).map((entry) => (entry as { buffer?: string }).buffer))
    const firsts = fileStarts(entriesOf(recorder), buffers).filter((start) => start.at === 0)
    expect(firsts).toHaveLength(6)
    expect(new Set(firsts.map((start) => start.buffer)).size).toBeGreaterThan(1)
    for (const loop of loops) loop.stop()
  })

  it('the files play at the sound\'s own gain, the volume of the handle on top', async () => {
    const { engine, recorder } = engineWithLoop({ ...FIRE, gain: 3 })
    await engine.loadSamples(['test_fire'])
    const loop = engine.loop('test_fire', { volume: 0.5 })
    loop.set({ volume: 0.2 })
    const params = entriesOf(recorder).filter((entry) => entry.op === 'param')
    expect(params.some((entry) => entry.method === 'setValueAtTime' && entry.args?.[0] === 1.5)).toBe(true)
    expect(params.some((entry) => entry.method === 'setTargetAtTime' && Math.abs((entry.args?.[0] as number) - 0.6) < 1e-9)).toBe(true)
    loop.stop()
  })

  it('a single take loops on itself', async () => {
    const { engine, recorder } = engineWithLoop({ ...FIRE, close: [{ url: 'fire1.ogg' }] })
    await engine.loadSamples(['test_fire'])
    const loop = engine.loop('test_fire', { volume: 0.5 })
    const loops = entriesOf(recorder).filter((entry) => entry.op === 'set' && entry.prop === 'loop' && entry.value === true)
    expect(loops.length).toBe(1)
    loop.stop()
  })

  it('a sample without loop still plays the recipe loop of its id', () => {
    const { engine } = engineWithLoop({ ...FIRE, id: 'crowd_rumble', loop: undefined })
    const loop = engine.loop('crowd_rumble')
    loop.set({ volume: 0.5 })
    expect(engine.stats().loops).toBe(1)
    loop.stop()
  })
})

// a loop that rides a moving source (a rocket's motor going past): its pitch follows the Doppler shift and the distance muffles it
describe('a moving loop', () => {
  it('the Doppler rate is above 1 coming closer, below 1 going away, 1 across the line of sight', () => {
    const listener: [number, number, number] = [0, 0, 0]
    const coming = dopplerRate({ source: [0, 0, -100], sourceVelocity: [0, 0, 120], listener })
    const going = dopplerRate({ source: [0, 0, -100], sourceVelocity: [0, 0, -120], listener })
    expect(coming).toBeCloseTo(SOUND_SPEED / (SOUND_SPEED - 120), 9)
    expect(going).toBeCloseTo(SOUND_SPEED / (SOUND_SPEED + 120), 9)
    expect(dopplerRate({ source: [0, 0, -100], sourceVelocity: [120, 0, 0], listener })).toBeCloseTo(1, 9)
    // the listener walking towards it raises it too; near the speed of sound it stays within the range
    expect(dopplerRate({ source: [0, 0, -100], sourceVelocity: [0, 0, 0], listener, listenerVelocity: [0, 0, -5] })).toBeGreaterThan(1)
    expect(dopplerRate({ source: [0, 0, -100], sourceVelocity: [0, 0, 340], listener })).toBe(2)
  })

  it('plays its takes at the Doppler rate of the source against the listener, and muffles with the distance', async () => {
    const { engine, recorder } = engineWithLoop()
    await engine.loadSamples(['test_fire'])
    engine.setListener({ position: [0, 0, 0], yaw: 0 })
    const loop = engine.loop('test_fire')
    loop.set({ volume: 0.5, position: [0, 0, -50], velocity: [0, 0, 120] })
    const entries = entriesOf(recorder)
    const rates = entries.filter((entry) => entry.op === 'param' && entry.param === 'playbackRate' && entry.method === 'value').map((entry) => entry.args?.[0] as number)
    expect(rates.length).toBeGreaterThan(0)
    for (const rate of rates) expect(rate).toBeCloseTo(SOUND_SPEED / (SOUND_SPEED - 120), 6)
    const lowpass = entries.find((entry) => entry.op === 'set' && entry.prop === 'type' && entry.value === 'lowpass')
    expect(lowpass).toBeDefined()
    // gone past: it now moves away, and the takes glide down below 1
    const before = entriesOf(recorder).length
    loop.set({ position: [0, 0, 50], velocity: [0, 0, 120] })
    const glides = entriesOf(recorder).slice(before).filter((entry) => entry.op === 'param' && entry.param === 'playbackRate' && entry.method === 'setTargetAtTime').map((entry) => entry.args?.[0] as number)
    expect(glides.some((value) => Math.abs(value - SOUND_SPEED / (SOUND_SPEED + 120)) < 1e-6)).toBe(true)
    loop.stop()
  })

  it('a loop without a velocity keeps the pitch of its files', async () => {
    const { engine, recorder } = engineWithLoop()
    await engine.loadSamples(['test_fire'])
    const loop = engine.loop('test_fire')
    loop.set({ volume: 0.5, position: [0, 0, -50] })
    const rates = entriesOf(recorder).filter((entry) => entry.op === 'param' && entry.param === 'playbackRate' && entry.method === 'value').map((entry) => entry.args?.[0] as number)
    expect(rates.length).toBeGreaterThan(0)
    for (const rate of rates) expect(rate).toBe(1)
    loop.stop()
  })
})
