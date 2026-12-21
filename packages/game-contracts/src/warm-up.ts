/**
 * Throwaway meshes that use every kind of material a renderer makes later on demand (a hole decal, a stream of liquid, a puff of smoke). A host adds `group` to its scene for
 * ONE render, so that the shader programs are built then and not in the middle of play (the first shot or leak stalls the frame otherwise), and calls `dispose` afterwards.
 * `group` is the three.js `Object3D`: `unknown` here because the contracts do not depend on three.js.
 */
export interface WarmUpProbes {
  readonly group: unknown
  dispose(): void
}

/**
 * The `userData` key under which an object of the scene says what it will draw only later, with materials it makes on demand (the shell and the bricks of a wall
 * cut by a shot, made at the first hit): a function that returns its `WarmUpProbes`, or null when it has none now. A host's warm-up of the scene finds it on any
 * object under the scene, draws its group with the scene and calls `dispose`, so every host that draws the object links those programs, not only one that
 * knows to register them. The materials stay with the host's warm-up (their programs stay linked): the warm-up keeps at most one material per shader program, so what a
 * kept material holds on to (a texture, a closure) lives as long as the warm-up; a material that is not kept is disposed by the warm-up.
 */
export const WARM_UP_PROBES_KEY = 'warmUpProbes'

/** What an object keeps under `userData[WARM_UP_PROBES_KEY]`. */
export type WarmUpProbesSource = (() => WarmUpProbes | null) & {
  /**
   * Which programs the probes link, known without building them: sources of one scene with the same key (two equal houses) link the same programs, so the warm-up builds
   * only the first of them. Null when it has no probes now. Without `key` every source is built.
   */
  readonly key?: () => string | null
}
