import { describe, expect, it } from "vitest";
import { legacyZoneId } from "@adatechnology/game-vehicles";
import type { VehicleKit } from "@adatechnology/game-vehicles";
import golden from "../fixtures/golden.json";
import doorGlass from "../fixtures/golden-door-glass.json";
import { fleetGroups } from "../../src";
import type { FleetGroupId } from "../../src";
import { digest } from "./digest";
import type { Digest } from "./digest";
import { makeFleetKit, strings } from "./kit";

interface ScenarioGolden extends Digest {
  health: Record<string, number>;
  overall: { health: number; band: number };
}

interface VehicleGolden {
  /** Id of the vehicle in the earlier game. */
  seed: string;
  intact: Digest;
  damaged: Digest;
  modified: Digest;
  /** `[original zone id, pt-BR name]` in the order the zones are built. */
  zones: Array<[string, string]>;
  /** `[part kind, pt-BR label]` in the order the parts are built. */
  parts: Array<[string, string]>;
  scenarios: Record<string, ScenarioGolden>;
}

const ORIGINAL = golden as unknown as Record<string, VehicleGolden>;
/**
 * Owner decision (2026-11-28): the window over a door ends with the door (doorGlassSplits, game-vehicles/src/door-edges.ts). On these models the
 * original drew the rear door's window past the door's edge, and it stood in the air behind the open door; the window is now divided at the edge,
 * the rest a fixed pane under a black bar or the body. Their look and the scenarios' health are the ones recorded after that change
 * (fixtures/golden-door-glass.json, `UPDATE_DOOR_GLASS=1` on tests/door-glass-golden.test.ts), and so are their zones and parts where the fixed pane behind the door is a part of its own.
 *
 * Second round, same review of the open doors (2026-11-28): the door gaps the builders draw are drawn on the door's edge (`seamOnDoorEdge`; they
 * stood up to 9 cm off it and stayed on the body as a dark line by the opening), the cabin's headliner follows a roof that slopes down to the rear
 * glass (it stood through it) and a small fixed pane behind the door is kept. The models it changes are recorded the same way.
 *
 * Third round, the owner's review of the sedan (2026-12-03): the wheel well's lining lies on the arch's wall (it sat 4 cm behind it, and the well
 * showed the body's paint), a strut tower stands on the arch's crown, a crease rises out of the panel instead of lying 2 mm over it, and a parked
 * wiper lies at the foot of the windshield. The models it changes, all of them already in this set, are recorded the same way.
 *
 * Fourth round, same review (2026-12-04): a hood's opening has a dark flange under its gap (`makeHood`), so a look down the gap ends on it and not
 * in the engine bay. The beetle's hood is one: it is recorded the same way.
 */
export const DOOR_GLASS_FIXES: ReadonlySet<string> = new Set([
  "ambulance",
  "beetle",
  "boxy_hatch",
  "cargo_van",
  "classic_six_sedan",
  "compact_hatch",
  "compact_pickup",
  "compact_suv",
  "crossover_pickup",
  "electric_hatch",
  "entry_hatch",
  "family_hatch",
  "fastback_sedan",
  "highway_police_sedan",
  "hybrid_suv",
  "large_suv",
  "midsize_pickup",
  "midsize_sedan",
  "midsize_suv",
  "monster_truck",
  "police_sedan",
  "rideshare_hatch",
  "taxi",
  "turbo_hatch",
  "v8_coupe",
]);
const AFTER_DOOR_GLASS = doorGlass as unknown as Record<
  string,
  Pick<
    VehicleGolden,
    "intact" | "damaged" | "modified" | "scenarios" | "zones" | "parts"
  >
>;
const G: Record<string, VehicleGolden> = Object.fromEntries(
  Object.entries(ORIGINAL).map(([key, g]) => [
    key,
    DOOR_GLASS_FIXES.has(key) && AFTER_DOOR_GLASS[key]
      ? { ...g, ...AFTER_DOOR_GLASS[key] }
      : g,
  ]),
);
export const FLAGS: Record<string, string[]> = {
  front_crash: [],
  left_side_crash: [],
  rollover: ["flipped"],
  abandoned: ["abandoned"],
  burnt: ["burnt"],
};

// Owner decision (2026-11-12 §13 & 2026-11-24 Spec 012 R6): flush parts moved 1-3 mm to remove z-fighting and cabin cushions/headliner/dash moved to real R6 clearances.
// 2026-11-28 (owner): the side of the cars built as a real one: shut lines follow the curve, the character line is a stamped fold with no painted black line, the moulding lies on the panel (the cars with creases draw one object less per line).
// The parts, their materials, the zones and the external dimensions of each vehicle stay the original's; only the interior/flush vertex hashes differ.
const Z_FIGHTING_FIXES: ReadonlySet<string> = new Set([
  "adventure_bike",
  "ambulance",
  "amphibian_turboprop",
  "apc_6x6",
  "armored_car_6x6",
  "armored_truck",
  "attack_helicopter",
  "battle_tank",
  "beetle",
  "box_truck",
  "boxy_hatch",
  "cargo_van",
  "city_bus",
  "classic_six_sedan",
  "commuter_motorcycle",
  "compact_hatch",
  "compact_pickup",
  "compact_suv",
  "crop_duster",
  "crossover_pickup",
  "cruiser",
  "delivery_bike",
  "electric_hatch",
  "entry_hatch",
  "family_hatch",
  "fastback_sedan",
  "fishing_boat",
  "highway_police_bike",
  "highway_police_sedan",
  "hybrid_suv",
  "jet_ski",
  "large_suv",
  "light_4x4",
  "light_attack_turboprop",
  "light_jet",
  "midsize_pickup",
  "midsize_sedan",
  "midsize_suv",
  "monster_truck",
  "naked_bike",
  "piston_helicopter",
  "police_helicopter",
  "police_sedan",
  "quad_bike",
  "regional_turboprop",
  "rescue_dinghy",
  "rescue_helicopter",
  "rideshare_hatch",
  "river_skiff",
  "sailboat",
  "school_bus",
  "scooter",
  "single_engine_plane",
  "speedboat",
  "sport_bike",
  "step_through_scooter",
  "tandem_trainer",
  "tanker_truck",
  "taxi",
  "tractor",
  "trail_bike",
  "trainer_helicopter",
  "troop_truck",
  "turbine_helicopter",
  "turbo_hatch",
  "v8_coupe",
]);

/** The look of a vehicle against the original: bit for bit, except for the vehicles whose flush parts moved, which keep the object and particle counts. */
function expectLook(
  actual: Digest,
  want: Digest,
  key: string,
  label?: string,
): void {
  if (Z_FIGHTING_FIXES.has(key))
    expect({ objects: actual.objects, counts: actual.counts }, label).toEqual({
      objects: want.objects,
      counts: want.counts,
    });
  else
    expect(actual, label).toEqual({
      objects: want.objects,
      hash: want.hash,
      counts: want.counts,
    });
}

const kits: Record<string, VehicleKit> = {};
export function kitFor(locale: string): VehicleKit {
  return (kits[locale] ||= makeFleetKit(locale));
}

/**
 * The digests in `fixtures/golden.json` were produced by the ORIGINAL code (original SDK, game plugin and fleet files, run in Node on the real
 * three.js with a fake canvas document) for every vehicle: the scene graph of each state, the zones and parts with their original ids and
 * pt-BR names, and the health and look after each scenario. Matching them proves the pack renders and breaks every vehicle as it did.
 */
export function describeGolden(
  group: FleetGroupId,
  slice?: { part: number; of: number },
): void {
  const keys = fleetGroups[group];
  const size = slice ? Math.ceil(keys.length / slice.of) : keys.length;
  const mine = slice
    ? keys.slice((slice.part - 1) * size, slice.part * size)
    : keys;
  describe(
    slice ? `golden: ${group} ${slice.part}/${slice.of}` : `golden: ${group}`,
    () => {
      for (const key of mine) {
        const g = G[key];
        describe(key, () => {
          it("has a golden entry", () => {
            expect(g, key).toBeTruthy();
          });

          for (const state of ["intact", "damaged", "modified"] as const) {
            it(`renders the ${state} state exactly like the original`, () => {
              expectLook(
                digest(kitFor("pt-BR").build(key, state)),
                g[state],
                key,
              );
            });
          }

          it("has the zones and the parts of the original, with the original pt-BR names", () => {
            const c = kitFor("pt-BR").build(key, "intact");
            expect(c.zones.map((z) => [legacyZoneId(z), z.name])).toEqual(
              g.zones,
            );
            expect(c.parts.map((p) => [p.kind, p.label])).toEqual(g.parts);
            expect(c.zoneErrors || []).toEqual([]);
          });

          for (const id of Object.keys(FLAGS)) {
            it(`breaks like the original in the ${id} scenario`, () => {
              const kit = kitFor("pt-BR");
              const want = g.scenarios[id];
              const c = kit.build(key, "intact");
              const res = kit.zoneScenario(c, id);
              const health: Record<string, number> = {};
              for (const z of c.zones)
                if (res.health[z.id] != null)
                  health[legacyZoneId(z)] = res.health[z.id];
              expect(health, `${id} health`).toEqual(want.health);
              expect(
                Object.keys(res.flags)
                  .filter((f) => res.flags[f])
                  .sort(),
                `${id} flags`,
              ).toEqual(FLAGS[id]);
              kit.applyZones(c, res);
              expect(kit.zoneOverall(c), `${id} overall`).toMatchObject(
                want.overall,
              );
              expectLook(digest(c), want, key, id);
            });
          }

          it("looks the same in English and leaks no locale key", () => {
            const kit = kitFor("en");
            const c = kit.build(key, "intact");
            expectLook(digest(c), g.intact, key);
            expect(c.zones.map((z) => legacyZoneId(z))).toEqual(
              g.zones.map((z) => z[0]),
            );
            expect(c.parts.map((p) => p.kind)).toEqual(
              g.parts.map((p) => p[0]),
            );
            expect(c.zones).toHaveLength(g.zones.length);
            for (const [where, text] of [
              ...strings(c.zones.map((z) => z.name)),
              ...strings(c.parts.map((p) => p.label)),
              ...strings(c.glass.map((p) => p.userData.glass?.label)),
            ]) {
              expect(text, where).not.toMatch(/fleet\.|\{[a-z]+\}/);
              expect(text.trim(), where).not.toBe("");
            }
          });

          it("looks the same in English when damaged", () => {
            expectLook(
              digest(kitFor("en").build(key, "damaged")),
              g.damaged,
              key,
            );
          });
        });
      }
    },
  );
}
