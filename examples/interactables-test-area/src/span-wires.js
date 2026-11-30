// The wires of the furniture strung between two points (the drop of a service entrance, from the pole's head to the house): each is a span of the kit
// (`createSpanWire` of game-interactables-three) whose upper end goes with the piece of the pole it is fixed on and whose other end stays where the house is.
// When the pole comes down the wire hangs between its head and the house, or snaps past the strength of its conductor's material (`MaterialDef.tension` of
// game-destruction) and hangs from the house.
//
// A wire is followed from the moment its piece is built until it leaves the scene: a piece no longer in the scene is forgotten (CLAUDE.md "Memória").

/** @typedef {import('@adatechnology/game-interactables').ObjectSpec} ObjectSpec */
/** @typedef {NonNullable<ObjectSpec['wires']>[number]} WireSpec */
/** @typedef {import('@adatechnology/game-interactables').Vec3} Vec3 */
/** @typedef {import('@adatechnology/game-interactables-three').ThreeLib} ThreeLib */
/** @typedef {import('@adatechnology/game-interactables-three').SpanWire} SpanWire */
/** @typedef {import('@adatechnology/game-contracts').ModuleHost} ModuleHost */
/** @typedef {{ id: string; density: number; tension?: { elasticGPa: number; ultimateMPa: number } }} WireMaterial */
/** @typedef {{ group: import('three').Object3D; holder: import('three').Object3D; held: import('three').Vector3; fixed: import('three').Vector3; ground: { y: number }; placed: boolean; wire: SpanWire }} Strung */

/**
 * @param {{ createSpanWire: typeof import('@adatechnology/game-interactables-three').createSpanWire; polylineLength: typeof import('@adatechnology/game-interactables').polylineLength; materials: readonly WireMaterial[] }} kit
 */
export function createSpanWires(kit) {
  /** @type {Strung[]} */
  let strung = []
  /** @type {import('three').Vector3 | null} */
  let at = null

  /**
   * Draws the wire between where its ends are now: the held end from the piece it is fixed on, the other where it was strung. Built, the object's frame; once the
   * object is in the scene the wire goes to the scene's frame, its fixed end and the ground under it frozen where the object stood: the house it runs to does not
   * move with the pole (a foot knocked over carries the object's frame with it).
   * @param {Strung} s
   * @param {import('three').Object3D | null} scene
   */
  const follow = (s, scene) => {
    if (!at) return
    s.group.updateWorldMatrix(true, false)
    s.holder.updateWorldMatrix(true, false)
    if (scene && !s.placed) {
      s.group.localToWorld(s.fixed)
      s.ground.y = s.group.getWorldPosition(at).y
      scene.add(s.wire.mesh)
      s.placed = true
    }
    at.copy(s.held)
    s.holder.localToWorld(at)
    if (!s.placed) s.group.worldToLocal(at)
    s.wire.update([at.x, at.y, at.z], [s.fixed.x, s.fixed.y, s.fixed.z])
  }

  return {
    /**
     * Strings `spec` (a wire with a `span`) from the piece `holder` it is fixed on at its highest point to its other end; returns false when its material has no
     * tension (the caller draws it as it was).
     * @param {ThreeLib} THREE
     * @param {{ group: import('three').Object3D; holder: import('three').Object3D; spec: WireSpec; drawn: import('three').Mesh }} params
     */
    hang(THREE, { group, holder, spec, drawn }) {
      const span = spec.span
      const material = span ? kit.materials.find((m) => m.id === span.material) : undefined
      if (!span || !material?.tension || spec.points.length < 2) return false
      at ??= new THREE.Vector3()
      const first = spec.points[0]
      const last = spec.points[spec.points.length - 1]
      const [top, fixed] = first[1] >= last[1] ? [first, last] : [last, first]
      // the ground the object stands on
      const ground = { y: 0 }
      const wire = kit.createSpanWire(THREE, {
        span: { length: kit.polylineLength(spec.points), section: span.section, material: { density: material.density, ...material.tension } },
        radius: spec.radius ?? 0.006,
        material: /** @type {import('three').Material} */ (drawn.material),
        ground: () => ground.y,
      })
      wire.mesh.name = spec.id
      Object.assign(wire.mesh.userData, { destructionIgnore: true, destructionDebris: true })
      group.add(wire.mesh)
      drawn.geometry.dispose()
      group.updateWorldMatrix(true, false)
      holder.updateWorldMatrix(true, false)
      const held = holder.worldToLocal(group.localToWorld(new THREE.Vector3(top[0], top[1], top[2])))
      /** @type {Strung} */
      const s = { group, holder, held, fixed: new THREE.Vector3(fixed[0], fixed[1], fixed[2]), ground, placed: false, wire }
      strung.push(s)
      follow(s, null)
      return true
    },

    /**
     * Follows the wires every frame, in the host's scene.
     * @param {ModuleHost} host
     * @returns {() => void}
     */
    attach(host) {
      const scene = /** @type {import('three').Object3D} */ (host.scene)
      /** @param {import('three').Object3D} o */
      const inScene = (o) => {
        for (let n = /** @type {import('three').Object3D | null} */ (o); n; n = n.parent) if (n === scene) return true
        return false
      }
      /** @param {Strung} s */
      const release = (s) => {
        s.wire.dispose()
        ;/** @type {import('three').Material} */ (s.wire.mesh.material).dispose()
      }
      const off = host.onFrame(() => {
        // what left the scene (cleared, taken away) goes, its wire with it; a piece only built to be measured never was in it
        strung = strung.filter((s) => {
          if (inScene(s.group)) return true
          if (s.placed) release(s)
          return false
        })
        for (const s of strung) follow(s, scene)
      })
      return () => {
        off()
        for (const s of strung) if (s.placed) release(s)
        strung = []
      }
    },
  }
}
