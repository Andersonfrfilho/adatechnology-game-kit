import type { Object3D } from 'three'

/**
 * The meshes the vehicle holds as live particles still in flight (the sparks of a fire): they are reemitted by the clock and die in under a second, so which ones are alive at
 * the frame a digest is taken says nothing about the car's pieces. A particle that came to rest (a shard of glass, a scrap of plastic) stays where it fell and is counted.
 */
export function flyingParticles(vehicle: object): Set<Object3D> {
  const { particles } = vehicle as { particles?: ReadonlyArray<{ m: Object3D; rest: boolean }> }
  return new Set((particles ?? []).filter((particle) => !particle.rest).map((particle) => particle.m))
}
