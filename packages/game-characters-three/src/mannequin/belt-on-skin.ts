import type { THREE_NS } from '../three'

/**
 * A belt on the drawn skin, metres: `rise`: the most it rides up over a thigh that comes up under it; `step`: between the heights the skin is read at; `off` and `thick`: how far off the skin it lies and its own
 * thickness; `floor`: the least it is over the floor a body lies on; `climbs`: how much less it goes up one section away.
 */
const ON_SKIN = { rise: 0.06, step: 0.002, off: 0.002, thick: 0.0045, climbs: 0.004, floor: 0.002 } as const
const ROUND = Math.PI * 2

/** Round a closed band, there and back: none lower than the one beside it less `less`. */
const easeRound = (values: Float64Array, less: number): void => {
  const count = values.length
  for (let k = 1; k < count * 2; k++) values[k % count] = Math.max(values[k % count]!, values[(k - 1) % count]! - less)
  for (let k = count * 2 - 2; k >= 0; k--) values[k % count] = Math.max(values[k % count]!, values[(k + 1) % count]! - less)
}

/**
 * A buckled belt is taut and does not stretch: from what pushes it out to the next thing that holds it, it runs straight. For one edge whose sections stood `stood` out, gives how far out each goes from how far it is pushed
 * (`pushes`, in place): the pushed ones are joined to their neighbours on the hull round all of them, and what no such stretch runs over stays where it stood.
 */
const tautRound = (stood: Float64Array): ((pushes: Float64Array) => void) => {
  const count = stood.length, turn = ROUND / count
  const outs = new Float64Array(count), hull = new Int32Array(count + 1)
  /** Twice the area between the centre and two sections. */
  const area = (a: number, b: number): number => outs[a % count]! * outs[b % count]! * Math.sin((b - a) * turn)
  return (pushes) => {
    let first = 0, held = 0
    for (let i = 0; i < count; i++) {
      outs[i] = stood[i]! + pushes[i]!
      if (outs[i]! > outs[first]!) first = i
    }
    for (let i = first; i <= first + count; i++) {
      while (held > 1 && area(hull[held - 2]!, hull[held - 1]!) + area(hull[held - 1]!, i) <= area(hull[held - 2]!, i)) held--
      hull[held++] = i
    }
    for (let k = 1; k < held; k++) {
      const from = hull[k - 1]!, to = hull[k]!, start = outs[from % count]!, end = outs[to % count]!
      if (start === stood[from % count]! && end === stood[to % count]!) continue
      for (let i = from + 1; i < to; i++) pushes[i % count] = area(from, to) / (start * Math.sin((i - from) * turn) + end * Math.sin((to - i) * turn)) - stood[i % count]!
    }
  }
}

/**
 * Lays a belt again on the skin as it is drawn now. It is one stiff strip that goes with the pelvis (`sections`, evenly round its y from +z toward +x, in the frame of `group`: under and over at the low edge, over and under at
 * the high one): it keeps its breadth, whatever the skin under each edge does. Where the skin comes out it is pushed out by it at the height it lies at, and runs taut from there (`tautRound`), and a thigh drawn up under it takes it up, if that is the shorter way out.
 * The floor under a body that lies (`root`: its feet's plane) presses it back into the belly.
 */
export const beltOnSkin = (THREE: typeof THREE_NS, root: THREE_NS.Object3D, group: THREE_NS.Object3D, sections: readonly (readonly THREE_NS.Vector3[])[], skins: readonly THREE_NS.Mesh[]): (() => void) => {
  const { rise, step, off, thick } = ON_SKIN
  const count = sections.length
  const stood = sections.map((section) => section.map((corner) => corner.clone()))
  const lies = Float64Array.from(stood, ([under]) => Math.hypot(under!.x, under!.z))
  const low = stood[0]![0]!.y, tall = Math.round((stood[0]![3]!.y - low) / step), risen = Math.round(rise / step)
  // half a step under each edge and half over it: the skin is read between the corners of its triangles
  const bottom = low - step / 2, rows = tall + risen + 2
  // at each section and height, how far out the skin outside of the belt's place is next left, and next met
  const leaves = new Float64Array(count * rows), meets = new Float64Array(count * rows)
  const bodies = skins.map((mesh) => {
    const position = mesh.geometry.getAttribute('position'), index = mesh.geometry.index
    return { mesh, at: new Float32Array(position.count * 3), corners: index ? Uint32Array.from(index.array) : Uint32Array.from({ length: position.count }, (_, i) => i) }
  })
  const toRoot = new THREE.Matrix4(), up = new THREE.Vector3()
  const toGroup = new THREE.Matrix4(), point = new THREE.Vector3()
  const cut = [0, 0, 0, 0]
  /** Marks where the skin's cut at a height, from one point of the plane to the other with its outside on the right, crosses the ways out of the sections. */
  const mark = (row: number): void => {
    const [ax, az, bx, bz] = cut as [number, number, number, number]
    const from = Math.atan2(ax, az)
    let turn = Math.atan2(bx, bz) - from
    if (turn > Math.PI) turn -= ROUND
    if (turn < -Math.PI) turn += ROUND
    const into = turn < 0 ? leaves : meets
    const last = Math.floor((Math.max(from, from + turn) / ROUND) * count), across = ax * bz - az * bx
    for (let column = Math.ceil((Math.min(from, from + turn) / ROUND) * count); column <= last; column++) {
      const angle = (column / count) * ROUND, along = Math.sin(angle) * (bz - az) - Math.cos(angle) * (bx - ax)
      if (Math.abs(along) < 1e-12) continue
      const section = (column + count) % count, cell = row * count + section, far = across / along
      if (far > lies[section]! - off && far < into[cell]!) into[cell] = far
    }
  }
  const readSkin = (): void => {
    leaves.fill(Infinity)
    meets.fill(Infinity)
    for (const { mesh, at, corners } of bodies) {
      const position = mesh.geometry.getAttribute('position')
      mesh.updateWorldMatrix(true, false)
      toGroup.copy(group.matrixWorld).invert().multiply(mesh.matrixWorld)
      for (let i = 0; i < position.count; i++) point.fromBufferAttribute(position, i).applyMatrix4(toGroup).toArray(at, i * 3)
      for (let t = 0; t < corners.length; t += 3) {
        const a = at[corners[t]! * 3 + 1]!, b = at[corners[t + 1]! * 3 + 1]!, c = at[corners[t + 2]! * 3 + 1]!
        const highest = Math.max(a, b, c)
        for (let row = Math.max(0, Math.ceil((Math.min(a, b, c) - bottom) / step)); row < rows && bottom + row * step < highest; row++) {
          const y = bottom + row * step
          for (let k = 0; k < 3; k++) {
            const p = corners[t + k]! * 3, q = corners[t + ((k + 1) % 3)]! * 3, isUp = at[p + 1]! <= y
            if (isUp === at[q + 1]! <= y) continue
            const share = (y - at[p + 1]!) / (at[q + 1]! - at[p + 1]!), end = isUp ? 0 : 2
            cut[end] = at[p]! + (at[q]! - at[p]!) * share
            cut[end + 1] = at[p + 2]! + (at[q + 2]! - at[p + 2]!) * share
          }
          mark(row)
        }
      }
    }
  }
  /** How far out a section has to go to be off the skin at a height: none where it lies clear of it. */
  const need = (section: number, row: number): number => {
    const left = leaves[row * count + section]!, met = meets[row * count + section]!, own = lies[section]!
    return left < Infinity && (left < met || met < own + thick) ? left + off - own : 0
  }
  /** How far out the two edges of a section go, `up` steps over where it was fitted, for all of its breadth to be off the skin. */
  const edges = [0, 0]
  const fit = (section: number, up: number): void => {
    const under = Math.max(need(section, up), need(section, up + 1)), over = Math.max(need(section, up + tall), need(section, up + tall + 1))
    let more = 0
    for (let k = 1; k < tall; k++) more = Math.max(more, need(section, up + k) - under - ((over - under) * k) / tall)
    edges[0] = under + more
    edges[1] = over + more
  }
  const ups = new Float64Array(count), lows = new Float64Array(count), highs = new Float64Array(count)
  const tautLow = tautRound(lies), tautHigh = tautRound(Float64Array.from(stood, (section) => Math.hypot(section[3]!.x, section[3]!.z)))
  return () => {
    readSkin()
    for (let i = 0; i < count; i++) {
      let least = Infinity
      for (let up = 0; up <= risen && up * step < least; up++) {
        fit(i, up)
        const cost = up * step + Math.max(edges[0]!, edges[1]!)
        if (cost >= least) continue
        least = cost
        ups[i] = up * step
      }
    }
    easeRound(ups, ON_SKIN.climbs)
    for (let i = 0; i < count; i++) {
      fit(i, Math.round(ups[i]! / step))
      lows[i] = edges[0]!
      highs[i] = edges[1]!
    }
    tautLow(lows)
    tautHigh(highs)
    for (let i = 0; i < count; i++) for (let k = 0; k < 4; k++) {
      const { x, y, z } = stood[i]![k]!, out = 1 + (k === 0 || k === 1 ? lows[i]! : highs[i]!) / Math.hypot(x, z)
      sections[i]![k]!.set(x * out, y + ups[i]!, z * out)
    }
    toRoot.copy(root.matrixWorld).invert().multiply(group.matrixWorld)
    // the way up from the floor, in the belt's frame
    up.set(toRoot.elements[1]!, toRoot.elements[5]!, toRoot.elements[9]!)
    for (const section of sections) {
      let sunk = 0
      for (const corner of section) sunk = Math.max(sunk, ON_SKIN.floor - corner.dot(up) - toRoot.elements[13]!)
      if (sunk > 0) for (const corner of section) corner.addScaledVector(up, sunk)
    }
  }
}
