import type { ModuleHost } from '@adatechnology/game-contracts'

import { mannequinOfRoot } from '../mannequin/mannequin'
import type { Mannequin } from '../mannequin/mannequin'
import type { MannequinShotHit } from '../mannequin/shot-ray'
import type { THREE_NS, Three } from '../three'

/** The bench's button that shoots a 9 mm round, and its key. */
export const SHOOT_9MM = 'shoot_9mm'
export const SHOOT_KEY = 'Period'
/** 9 x 19 mm bullet diameter, metres (C.I.P.: 9.02 mm; SAAMI: 0.355 in). */
const CALIBRE_9MM = 0.00901
/** A body this near the player on the floor plan is the player's own: the ray from the camera leaves it out. */
const OWN_BODY_RADIUS = 0.35
/** The knock every press makes, hit or miss, and the puff where it struck or, on a miss, this far along the ray (metres). */
const SHOT_SOUND = 'impact_wood'
const IMPACT_EFFECT = 'weapon_smoke_puff'
/** The puff of that recipe: rise (m/s), size (m), seconds and opacity. */
const PUFF = { vx: 0, vy: 0.3, vz: 0, radius: 0.08, life: 0.8, opacity: 0.8 }
const MISS_PUFF = 6

const SAID = {
  'pt-BR': { hit: '9 mm: acertou', miss: '9 mm: errou. Aponte o mouse para um manequim (ou prenda o mouse clicando e mire no centro).' },
  en: { hit: '9 mm: hit', miss: '9 mm: missed. Point the mouse at a mannequin (or lock the mouse with a click and aim with the centre).' },
} as const

type Pointer = { x: number; y: number } | null
type KeyTarget = {
  addEventListener?: (type: string, listener: (event: Event) => void) => void
  removeEventListener?: (type: string, listener: (event: Event) => void) => void
}

/**
 * The area's way to shoot: a ray from the camera through the crosshair (the button, or the key with the pointer locked) or through the mouse (the key with the pointer free) at every
 * shown mannequin of the scene, the nearest one taking the entry and exit holes.
 */
export const createMannequinShooter = ({ host }: { readonly host: () => ModuleHost | null }) => {
  let pointer: Pointer = null

  /** What the player hears and sees of a press: without it a miss looks like a dead key. */
  const answer = (lent: ModuleHost, point: [number, number, number], hit: boolean): void => {
    lent.audio?.play({ sound: SHOT_SOUND, urgent: true })
    lent.effects?.play({ effect: IMPACT_EFFECT, point, values: PUFF })
    lent.log(SAID[lent.locale === 'en' ? 'en' : 'pt-BR'][hit ? 'hit' : 'miss'])
  }

  /** `at`: normalised device coordinates; the middle of the view without it. */
  const shoot = (at: Pointer = null): MannequinShotHit | null => {
    const lent = host()
    if (!lent) return null
    const THREE = lent.THREE as Three
    const camera = lent.camera as THREE_NS.Camera
    camera.updateMatrixWorld(true)
    const origin = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld)
    const direction = new THREE.Vector3(at?.x ?? 0, at?.y ?? 0, 0.5).unproject(camera).sub(origin).normalize()
    const [px, , pz] = lent.player().position
    const hips = new THREE.Vector3()
    let nearest: { body: Mannequin; hit: MannequinShotHit } | null = null
    ;(lent.scene as THREE_NS.Object3D).traverse((object) => {
      const body = mannequinOfRoot(object)
      if (!body) return
      body.root.updateWorldMatrix(true, true)
      body.nodes.get('pelvis')!.getWorldPosition(hips)
      if (Math.hypot(hips.x - px, hips.z - pz) < OWN_BODY_RADIUS) return
      const hit = body.shot.ray({ origin: [origin.x, origin.y, origin.z], direction: [direction.x, direction.y, direction.z], maxDistance: nearest?.hit.distance ?? 100 })
      if (hit) nearest = { body, hit }
    })
    const found = nearest as { body: Mannequin; hit: MannequinShotHit } | null
    found?.body.holes.addShot({ hit: found.hit, calibre: CALIBRE_9MM })
    answer(lent, found?.hit.point ?? (origin.addScaledVector(direction, MISS_PUFF).toArray() as [number, number, number]), Boolean(found))
    return found?.hit ?? null
  }

  /** Listens to the key and the mouse of the page; returns what stops it. */
  const listen = (): (() => void) => {
    const target = globalThis as unknown as KeyTarget & { document?: { pointerLockElement?: unknown }; innerWidth?: number; innerHeight?: number }
    if (!target.addEventListener || !target.removeEventListener) return () => {}
    const moved = (event: Event): void => {
      const { clientX, clientY, target: over } = event as MouseEvent
      const canvas = over as HTMLCanvasElement | null
      if (canvas?.tagName !== 'CANVAS') return void (pointer = null)
      const box = canvas.getBoundingClientRect()
      pointer = { x: ((clientX - box.left) / box.width) * 2 - 1, y: 1 - ((clientY - box.top) / box.height) * 2 }
    }
    const pressed = (event: Event): void => {
      const { code, repeat, ctrlKey, metaKey, altKey, target: over } = event as KeyboardEvent
      if (code !== SHOOT_KEY || repeat || ctrlKey || metaKey || altKey) return
      if (/^(INPUT|TEXTAREA|SELECT)$/.test((over as { tagName?: string } | null)?.tagName ?? '')) return
      shoot(target.document?.pointerLockElement ? null : pointer)
    }
    target.addEventListener('mousemove', moved)
    target.addEventListener('keydown', pressed)
    return () => {
      target.removeEventListener!('mousemove', moved)
      target.removeEventListener!('keydown', pressed)
    }
  }

  return { shoot, listen }
}
