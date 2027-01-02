import { createTestRoom } from '@adatechnology/game-test-room'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MANNEQUIN_AREA_ID, createMannequinTestModule } from '../src/testing'
import { sweptOver } from './helpers/full-sweep'
import { CHILD_PRESET, MANNEQUIN_ROW } from './helpers/mannequin-row'
import { roomPhysics } from './support/room-physics'

const stubRenderer = (): THREE.WebGLRenderer => {
  const dom = document.createElement('canvas')
  return { domElement: dom, shadowMap: { enabled: false, type: 0 }, setSize: () => undefined, setPixelRatio: () => undefined, render: () => undefined, dispose: () => undefined } as unknown as THREE.WebGLRenderer
}

/** Samples of each sequence the swept boxes are read at (the reach the layout is made of reads 60 a second, 120 at most). */
const SAMPLES = 32

/**
 * Stage and row never share space (the owner saw the walking body pass through a standing one: the stage stood at the origin, inside the middle body of the row), and the
 * whole row plays the sequence in place, so no body's sweep may enter a neighbour's. The box of each body is swept over the whole of every demo sequence (the union of its
 * boxes at every sample), as drawn: the world box of the meshes.
 * Mode: a push (CI) puts one body on the stage (average_m) and plays every 8th sequence (and the walk); the daily run (`tools/gpu/nightly-gpu.mjs`, `CHARACTERS_FULL_SWEEP=1`) puts both bodies
 * on the stage and plays every sequence, same assertions (tests/helpers/full-sweep.ts).
 */
describe('mannequin area: no body enters another over any sequence', () => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const room = createTestRoom({ physics: roomPhysics(), THREE, container, locale: 'pt-BR', catalog: [], renderer: stubRenderer(), ui: false })
  const module = createMannequinTestModule({ locale: 'en', child: CHILD_PRESET })
  room.loadModule(module as never)
  room.openArea(MANNEQUIN_AREA_ID)
  for (let i = 0; i < 4; i++) room.update(1 / 60)

  const sweep = async (sequenceId: string, body: (typeof MANNEQUIN_ROW)[number]['id']): Promise<THREE.Box3[]> => {
    module.setBody(body)
    module.select(sequenceId)
    // a ground clip's keys are solved off the frame: the bodies play it once they are back
    await module.ready()
    const bodies = [module.stage!, ...module.row]
    const swept = bodies.map(() => new THREE.Box3().makeEmpty())
    const box = new THREE.Box3()
    const duration = module.durationOf(sequenceId)
    for (let k = 0; k <= SAMPLES; k++) {
      await new Promise((resolve) => setImmediate(resolve)) // a crawl of the whole row takes minutes on the CI: it must not starve the test runner
      module.seek((k / SAMPLES) * duration)
      bodies.forEach((mannequin, i) => {
        mannequin.root.updateMatrixWorld(true)
        swept[i]!.union(box.setFromObject(mannequin.root))
      })
    }
    return swept
  }

  const SEQUENCES = sweptOver(module.sequenceIds, module.sequenceIds.filter((id, at) => at % 8 === 0 || id === 'walk'))

  // one test per sequence: the whole row is skinned at every sample, twice, and a synchronous test of all of them (63-65 s on CI after the groin's chains and thigh contact,
  // groin.ts, 2026-12-15) held the worker past vitest's 60 s RPC timeout ("Timeout calling onTaskUpdate", an unhandled error that fails the run with every test green)
  it.each(SEQUENCES.map((id) => [id] as const))('the stage body never meets a row body, whichever body is on the stage: %s', async (id) => {
    const meetings: string[] = []
    for (const body of sweptOver([MANNEQUIN_ROW[0]!.id, 'average_m' as const], ['average_m' as const])) {
      const [stage, ...row] = await sweep(id, body)
      row.forEach((rowBox, i) => {
        if (rowBox.intersectsBox(stage!)) meetings.push(`${id} / stage ${body} meets row ${MANNEQUIN_ROW[i]!.id}`)
      })
    }
    expect(meetings).toEqual([])
    // a ground clip's keys for the whole row are awaited now (a belly crawl: 15 to 20 s a body in Node), so the time counts
  }, 600_000)

  it.each(SEQUENCES.map((id) => [id] as const))('no row body meets another: %s', async (id) => {
    const meetings: string[] = []
    const [, ...row] = await sweep(id, 'average_m')
    for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) if (row[i]!.intersectsBox(row[j]!)) meetings.push(`${id}: ${MANNEQUIN_ROW[i]!.id} meets ${MANNEQUIN_ROW[j]!.id}`)
    expect(meetings).toEqual([])
  })

  it('the row plays the stage sequence at the stage time, and stands at rest when it is told to', () => {
    module.select('walk')
    module.seek(0.3)
    const walking = module.row.map((mannequin) => mannequin.nodes.get('hipL')!.quaternion.toArray())
    module.seek(0.55)
    expect(module.row.map((mannequin) => mannequin.nodes.get('hipL')!.quaternion.toArray())).not.toEqual(walking)
    module.setRowPlays(false)
    const rest = module.row.map((mannequin) => mannequin.nodes.get('hipL')!.quaternion.toArray())
    module.seek(0.3)
    expect(module.row.map((mannequin) => mannequin.nodes.get('hipL')!.quaternion.toArray())).toEqual(rest)
    module.setRowPlays(true)
  })
})
