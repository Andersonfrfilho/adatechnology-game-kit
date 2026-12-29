import type { Group } from 'three'
import type { AttachmentBuildContext, AttachmentModel, AttachmentModelBuilder } from './types'

const DEFAULT_RANGE = 120
const DEFAULT_COLOR = 0xff0000
const BEAM_WIDTH = 0.0025
const DOT_RADIUS = 0.012
/** Far off the dot is never drawn narrower than this, radians of half angle as seen from the gun: a real one dazzles well past its size, a 12 mm one is under a pixel at 10 m. */
const DOT_ANGLE = 0.003

/**
 * The laser sight: a body with an emitter on its rail, a thin beam along the barrel and a dot where it lands. The host measures how far the beam goes (`raycast`, in metres);
 * with no host the beam reaches the range of the data and there is no dot. Off until it is turned on.
 */
export const buildLaser: AttachmentModelBuilder = ({ kit, attachment, frame, raycast }): AttachmentModel => {
  const { M, box } = kit
  const length = attachment.dims?.length ?? 0.08
  const half = (attachment.dims?.diameter ?? 0.025) / 2
  const group = kit.group()
  const offset = frame.side === 0 ? { y: -(half + 0.004), z: 0 } : { y: 0, z: frame.side * (half + 0.004) }
  box(group, 0.03, 0.012, 0.028, M.dark, 0, frame.side === 0 ? -0.002 : 0, 0)
  box(group, length, half * 2, half * 2, M.dark, 0, offset.y, offset.z)
  return { object: group, ...mountLaser({ kit, attachment, raycast }, group, { x: length / 2, y: offset.y, z: offset.z, radius: half * 0.5 }) }
}

/** The emitter, the beam and the dot of a laser, hung on its body at the end of it. */
export const mountLaser = ({ kit, attachment, raycast }: Pick<AttachmentBuildContext, 'kit' | 'attachment' | 'raycast'>, group: Group, { x, y, z = 0, radius }: { readonly x: number; readonly y: number; readonly z?: number; readonly radius: number }): Omit<AttachmentModel, 'object'> => {
  const { THREE, cylinderX } = kit
  const range = attachment.laser?.range ?? DEFAULT_RANGE
  const color = attachment.laser?.color ?? DEFAULT_COLOR
  const emitter = new THREE.MeshBasicMaterial({ color: 0x551111 })
  cylinderX(group, radius, 0.004, emitter, x + 0.001, y, z, 10)
  const glow = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1, BEAM_WIDTH, BEAM_WIDTH), glow)
  const dot = new THREE.Mesh(new THREE.SphereGeometry(DOT_RADIUS, 10, 8), new THREE.MeshBasicMaterial({ color }))
  const front = x + 0.004
  beam.position.set(front, y, z)
  dot.position.set(front, y, z)
  beam.visible = false
  dot.visible = false
  group.add(beam, dot)
  const origin = new THREE.Vector3()
  const rear = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const scale = new THREE.Vector3()
  let isOn = false
  return {
    setOn(on) {
      isOn = on
      emitter.color.setHex(on ? color : 0x551111)
      beam.visible = on
      if (!on) dot.visible = false
    },
    update() {
      if (!isOn) return
      group.updateWorldMatrix(true, false)
      // from the emitter, along the beam it draws: the dot is put by the distance this measures
      origin.set(front, y, z).applyMatrix4(group.matrixWorld)
      direction.set(1, 0, 0).transformDirection(group.matrixWorld)
      group.getWorldScale(scale)
      // a muzzle pushed into a wall has the lens past its face: from back at the gun's own origin the wall is met before the lens, and nothing shows beyond it
      const back = Math.max(0, group.position.x + front) * scale.x
      rear.copy(origin).addScaledVector(direction, -back)
      const stopped = (raycast?.(rear, direction, back) ?? back) < back
      const hit = stopped ? null : (raycast?.(origin, direction, range) ?? null)
      beam.visible = !stopped
      const reach = (hit ?? range) / Math.max(scale.x, 1e-6)
      beam.scale.x = reach
      beam.position.x = front + reach / 2
      dot.visible = hit !== null
      const size = Math.max(1, ((hit ?? 0) * DOT_ANGLE) / DOT_RADIUS)
      dot.scale.setScalar(size)
      // half of it stands out of what it lands on
      dot.position.x = front + reach - (DOT_RADIUS * size) / 2
    },
    dispose() {
      beam.geometry.dispose()
      dot.geometry.dispose()
      glow.dispose()
      emitter.dispose()
      dot.material.dispose()
    },
  }
}

