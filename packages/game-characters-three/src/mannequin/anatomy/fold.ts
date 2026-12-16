/**
 * What the anatomy takes of the lower trunk's skinning (mannequin.ts, `skinLower`): the skin over the pelvis does not blend its two joints, it folds (sectors turned, compressed and
 * stretched about the hips' side axis), and a muscle under it that blended them linearly instead came out through the fold (the tensor fasciae latae and the gluteus medius 25 mm with the
 * hip flexed to 110 degrees). The muscles hand their points over and the skinning moves them with the same stages as the skin's own vertices: one fold, not two.
 */
export type LowerFold = {
  /**
   * Registers the points (rest positions in the root's frame, x y z each) whose `wanted` flag is set. Those the fold covers (from two hips-to-crotch drops under the crotch up to the lower trunk's top) are moved each frame
   * the fold is `active`, as the skin's vertices there are: `slot` gives each point's place in `out` (-1 if the fold does not cover it), and `out` their posed positions in the pelvis
   * node's frame (the pelvis joint's turn and position take them to the root's).
   */
  attach(points: Float32Array, wanted: Uint8Array): LowerFoldPoints
}
export type LowerFoldPoints = {
  readonly slot: Int32Array
  readonly out: Float32Array
  setActive(active: boolean): void
}
