import { describe, expect, it } from 'vitest'
import type { Mesh, Object3D } from 'three'
import { buildVehicleItem, createVehicleDestructible } from '@adatechnology/game-vehicles'
import { makeFleetKit } from './helpers/kit'
import { flyingParticles } from './helpers/particles'

const HITS = ['side_rear_left', 'hood', 'door_front_right', 'roof', 'bumper_front', 'lid', 'fender_front_left', 'bumper_rear', 'door_rear_left']
/* digest of the geometry of the sedan after those panels were torn off and the smoothing finished, taken before the cut and the decals used the box of the panel.
   Retaken when the lamps began to break by their lens (polycarbonate headlights and acrylic taillights come apart in fewer, larger pieces, and a broken
   lens keeps its jagged edge in the bezel): the panels and the body are the same, only the lamps the tear breaks differ. Retaken again when the lamps drawn
   outside the lamp units (the running lamps of the bumper, the fog bulbs) became lamps of their own: the blasts break them too, and their lens pieces fly.
   Retaken when the spokes of a wheel stopped sharing planes (CLAUDE.md §13): the same 826 meshes and panels, only the thickness of the spokes moved. Retaken
   when the heat of a blast became its fireball's: 0.48 kg of TNT (400 kJ) burns 1 m wide for 8 ms, 11.7 kJ/m2 against the 99 kJ/m2 a tyre or plastic needs, so
   the nine blasts no longer set the car's rubber and plastics alight as the old 450 °C over half the radius did. Retaken when a blast on a vehicle became the P-I work
   of its wave on each part (waveWork): 0.48 kg of TNT against a panel crushes it with the contact shock, 0.04 x 0.48 kg x 4.184 MJ/kg x a half = 40 kJ, where the old
   energy / (1 + 4 d^2) x 0.04 gave it 16 kJ: the panels the blasts tear off come apart in more pieces (826 to 875 nodes). Retaken when a door torn off
   took its own skin, window and trim with it (as on its first swing) instead of flying as the flat plate and leaving its dark recess standing in the
   opening: the doors' skins are cut out of the body (875 to 944 nodes). Retaken when a door or lid that comes off became a closed volume (its skin, the
   fold round its edge and its inner panel, door-shell.ts) and an opened lid lines its trunk (a tub and a seal): the same torn parts, closed (944 to 956 nodes). Retaken when the cabins met the R6 table (spec 012, phase 3): the inner trim of the sedan is
   shorter and the dash compact, so its torn doors carry less of it (956 to 940 nodes). Retaken when the flush parts of the
   hood, lamps, grille and trims moved 1 to 3 mm apart (CLAUDE.md §13): the same 940 nodes, only those small offsets differ. Retaken when a part hung on a door
   that reaches past its edges (the cabin's trim panel, drawn per seat row and up to 27 cm longer than the door) became cut at the door's edges, the part over
   the door going with it and the rest staying on the body: the two torn doors leave four pieces of trim behind (940 to 944 nodes). Retaken when a door's
   skin stopped where the side turns in under the car (the rocker stays on the body) and the door gaps were drawn on the door's edges: the sedan's
   gaps moved up to 6 cm, its headliner follows its roof and one piece less is cut off the rocker (944 to 943 nodes). Retaken when the door gaps became
   a thread laid on the curve of the side (a straight bar showed only in dashes) and a torn door's inner panel became the flat plane behind the cabin's
   card, closing only the panel and not the creases on it: the same 943 nodes, other vertices. Retaken when the sedan's side was built as a real one: the
   character lines are a stamped fold with no painted black line under them and the shut lines follow the curve of the skin (943 to 928 nodes). Retaken
   when the gaps became thin threads a little darker than the paint, the hood got its gap on the body and the window rubbers
   thinned (928 to 929 nodes). Retaken when the trunk lid became the leaf its seam draws (the top of the deck and the strip of the rear face between
   the lamps, lid-opening.ts) instead of the box of its damage zone, which took the tops of the fenders with it: the same 929 nodes, the torn lid is
   the drawn one. Retaken when the cabin's furniture stopped going with the doors (cabin-part.ts): the air vents at the ends of the dashboard reach
   into the box of the front doors' zones and were cut and torn off with them (929 to 926 nodes: the three pieces cut from them are gone). Retaken when the tank blast began to lift the body by its wave
   on the floor and its mass (blast-lift.ts) instead of a scripted 1.5 m: the same 926 nodes, the burnt shell settles at another pose. Retaken when
   the fin on the roof got a base laid on the drawn roof (roof-mount.ts: one node more) and the luggage space got a sill at the lip of the
   opening instead of a seal over its middle (trunk-bay.ts: two nodes more): 929 nodes. Retaken in the owner's review of the sedan: the wheel wells'
   lining lies on the arch's wall (four linings as before, lathed instead of cylinders), the two strut towers rise from the arch's crown instead of
   standing inside the wells, the creases rise out of the panel and the wipers lie at the foot of the glass: 929 to 930 nodes, one piece more among
   the pieces the blast cuts and tears (inferred from the count). Retaken when the rear bench kept out of the wheel housings: it narrows to 2 cm short
   of them and its outer places sit on what is left of the cushion (the same 930 nodes, other vertices). Retaken when the tow hitch came out from
   under the rear skirt (hitch-seat.ts) and became a receiver, a swan neck, a collar and a ball instead of a bar and a ball: 930 to 932 nodes. Retaken when a cut that takes every triangle of a mesh stopped leaving that
   mesh, empty, on the car (a shot read it and threw): 932 to 922 nodes, the ten that go drew nothing, and the 922 left are main's bit for bit.
   Retaken with the review of the sedan's front and rear (2026-12-04): the windshield and the rear window sit on the greenhouse shell with one rubber
   ring each instead of four bars, each lamp has a dark rim, each plate a holder and the hood's opening a flange: 922 to 923 nodes. Retaken when a
   blast decided the doors it tears off before its dent (blast-tear.ts): the four doors torn here take their skin off the body before the dent and
   the dent bends the pieces with it, instead of cutting a body already dented; what hangs on each hinge is measured on the undented side: 923 to
   924 nodes. Retaken when the lid it tears off was decided with the doors too, and came off the body before the dent (the dent bends it with the body): 924 to
   923 nodes. Retaken when what a blast shows went to a queue of fixed steps after its frame (consequence-queue.ts): a torn door hangs its skin, scans
   its edges, cuts its strip and flies in the steps after the blast, so the nine blasts fired here without a frame between them all dent the body before
   the first door's edges are read, and the pieces join the scene in another order: 923 to 931 nodes. Draining the queue after each blast instead gives
   the same 922 meshes as the old path, 921 of them bit for bit. Retaken when the door tear became a job that dents first and cuts after (door-tear.ts, 931 to 942
   meshes: the leaves are cut out of the dented body, so their skins, shells and the pieces cut from the body differ) and when a torn leaf's followers were chosen by where they stood before
   the dent (`localBoxBeforeDent`): the lid takes its plate and emblem with it again (13 children, as before the job; 11 with the dent first) and the doors take back the trim and bolts the
   dent had moved, 942 to 944 meshes; 929 of the 942 keep positions, normals and indices bit for bit, the others are the lid's followers and the shells of the two doors that take theirs back.
   Measured and not changed by it: the front doors carry their mirror (4 pieces each) since the job, and the front left fender gets its stain (7 scratches and the stain, 8 meshes)
   because the marks are made in a step after the dent, where the ray of the blow finds a surface (none in the frame of the blast before). Retaken when what a blast does
   was made on the car as the blast found it: the hood it pops open had swung a few degrees, and by the dent's job had flown, when the steps that make its dent and its
   stain ran (`LeafPose`), so both moved with the frame those steps fell in; and a door's edge took a dark far side of the car seen through the opening as its own liner
   (door-edges.ts). 944 meshes, 937 of them keep their geometry bit for bit: the hood's two skins (dented as it stood), the stain on it and the four doors' edge bands; the same with the queue
   in order of arrival or with a part's weight at 500, so the queue's order changes where pieces are, never their shape. Retaken when a door's cut weighed the same with no coordinator as with a worker (`door-tear.ts`): the throws fall in other frames, so the matrices of the
   thrown pieces change; the geometry of the 944 meshes is bit for bit the same (measured without the matrices on the old and the new queue). */
const GOLDEN_DIGEST = '944:267866348'

function digestOf(root: Object3D, particles: ReadonlySet<Object3D>): string {
  let h = 2166136261
  const mix = (v: number) => {
    h = Math.imul(h ^ v, 16777619) >>> 0
  }
  let meshes = 0
  root.traverse((obj) => {
    const o = obj as Mesh
    if (!o.isMesh || !o.geometry || particles.has(o)) return
    meshes++
    mix(o.visible ? 1 : 0)
    for (const name of Object.keys(o.geometry.attributes).sort()) {
      const arr = o.geometry.attributes[name].array
      const bits = new Uint32Array(arr.buffer, arr.byteOffset, arr.length)
      for (let i = 0; i < bits.length; i++) mix(bits[i] as number)
    }
    const index = o.geometry.index
    if (index) for (let i = 0; i < index.array.length; i++) mix(index.array[i])
    for (const e of o.matrixWorld.elements) mix(Math.round(e * 1e5))
  })
  return `${meshes}:${h}`
}

describe('panels torn off the sedan', () => {
  it('end with the same geometry as before the cut and the decals used the box of the panel', () => {
    const kit = makeFleetKit('en')
    const item = buildVehicleItem(kit, 'midsize_sedan')
    const d = createVehicleDestructible(kit, item.vehicle, { id: 'sedan', frame: item.root })
    for (const part of HITS) d.hit({ type: 'explosive', point: d.partWorldCenter(part), energy: 400000, radius: 3 })
    for (let frame = 0; frame < 600; frame++) d.update!(1 / 60)
    const first = digestOf(item.root, flyingParticles(item.vehicle))
    console.log('DIGEST', first)
    expect(first).toBe(GOLDEN_DIGEST)
  })
})
