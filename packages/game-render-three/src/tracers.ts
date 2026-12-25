/**
 * The tracers of the shots: a short bright line from where the round left to where it went, gone in 70 ms. A tracer from a muzzle a module draws keeps its start on
 * that muzzle while it lives: the kick of the shot moves the gun after the round left. At most `MAX_TRACERS` at once, reused.
 */
import type * as THREE_NS from 'three'
import { discardObject3D } from '@adatechnology/game-shapes-three'

type Vec3 = readonly [number, number, number]

const MAX_TRACERS = 12
const TRACER_LIFE = 0.07

export type Tracers = {
  /** Draws one from `a` to `b`; `follows`: its start stays on the drawn muzzle while it lives. */
  draw(a: Vec3, b: Vec3, follows: boolean): void
  /** Ages them by `dt` seconds; `muzzle()` is the drawn muzzle now, read only when a live one follows it. */
  update(dt: number, muzzle: () => { readonly position: Vec3 } | null): void
  dispose(): void
}

export function createTracers(THREE: typeof THREE_NS, scene: THREE_NS.Object3D): Tracers {
  const tracers: Array<{ line: THREE_NS.Line; life: number; follows: boolean }> = []
  const material = new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.9 })
  return {
    draw(a, b, follows) {
      let tr = tracers.find((x) => x.life <= 0)
      if (!tr) {
        if (tracers.length >= MAX_TRACERS) return
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(6, 3))
        const line = new THREE.Line(g, material)
        line.frustumCulled = false
        scene.add(line)
        tr = { line, life: 0, follows: false }
        tracers.push(tr)
      }
      const attr = tr.line.geometry.getAttribute('position') as THREE_NS.BufferAttribute
      attr.setXYZ(0, a[0], a[1], a[2])
      attr.setXYZ(1, b[0], b[1], b[2])
      attr.needsUpdate = true
      tr.line.visible = true
      tr.life = TRACER_LIFE
      tr.follows = follows
    },
    update(dt, muzzle) {
      const drawn = tracers.some((tr) => tr.life > 0 && tr.follows) ? muzzle() : null
      for (const tr of tracers) {
        if (tr.life <= 0) continue
        tr.life -= dt
        if (tr.life <= 0) tr.line.visible = false
        else if (tr.follows && drawn) {
          const attr = tr.line.geometry.getAttribute('position') as THREE_NS.BufferAttribute
          attr.setXYZ(0, drawn.position[0], drawn.position[1], drawn.position[2])
          attr.needsUpdate = true
        }
      }
    },
    dispose() {
      discardObject3D(tracers.map((tr) => tr.line))
      tracers.length = 0
    },
  }
}
