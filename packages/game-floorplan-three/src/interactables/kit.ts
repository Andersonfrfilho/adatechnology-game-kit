import { FloorplanInteractables } from '@adatechnology/game-floorplan-interactables';
import type { AdapterOptions, FloorplanAdapter } from '@adatechnology/game-floorplan-interactables';
import type { InteractablesRefs, Kernel, KernelInteractablesKit, Shared, VegetationLibs } from '../kernel-types.js';
import { HOUSE_VEGETATION } from '../vegetation/house-species.js';

export function installInteractablesKit(K: Kernel, shared: Shared): void {
  const { t, THREE, DOC, cfg, Reflector } = K;
  const roomLightMask = (...a: Parameters<Kernel['roomLightMask']>): ReturnType<Kernel['roomLightMask']> => K.roomLightMask(...a); // installed after this module
  // cfg.interactives = { GameInteractables, GameInteractablesHousehold, GameInteractablesThree, adapter (optional: an adapter or a factory with create(); the default is @adatechnology/game-floorplan-interactables), adapterOptions (passed to create()), locale, region, items, effects, effectSink (() => the host's EffectSink: smoke, steam, fire and sparks go through its world), camera, onEvent, onSeat }.
  // Everything is injected by the caller; this package never reads globals.
  const IVK = ((): InteractablesRefs | null => {
    const o = cfg.interactives; if (!o) return null;
    const GI = o.GameInteractables || null, HH = o.GameInteractablesHousehold || null, GT = o.GameInteractablesThree || null, AD = o.adapter || FloorplanInteractables;
    if (!GI || !HH || !GT) { console.warn(t('warn.interactablesIncomplete')); return null; }
    const A = (AD as FloorplanAdapter).plan ? AD as FloorplanAdapter : (AD as { create(options: AdapterOptions): FloorplanAdapter }).create({ ...(o.adapterOptions || {}), GameInteractables: GI, GameInteractablesHousehold: HH, locale: (o.locale || cfg.locale) as string | undefined /* a table of messages passes through as before */, region: o.region, ...(cfg.seedKey ? { seedKey: cfg.seedKey } : {}) });
    return { GI, HH, GT, A, gfx: GT.createThreeAdapter(THREE, { document: DOC, Reflector }), items: o.items !== false, itemModel: o.itemModel || null, effects: o.effects !== false, effectSink: o.effectSink || null, camera: o.camera || null, onEvent: o.onEvent || null, onSeat: o.onSeat || null };
  })();
  // Every plant of the house is a species of the vegetation SDK (CLAUDE.md §3): its own packages, or the ones a game hands in (cfg.vegetation, a species pack of its own).
  const VEG = ((): VegetationLibs => { const l = cfg.vegetation || null, G = l && (l.GameVegetation || (l.buildLot ? l as VegetationLibs['G'] : null)), S = l && (l.GameVegetationSpecies || (l.toSpec ? l as VegetationLibs['S'] : null)); return { G: G && typeof G.buildLot === 'function' ? G : HOUSE_VEGETATION.G, S: S && typeof S.toSpec === 'function' ? S : HOUSE_VEGETATION.S }; })();
  shared.vegMaterials = null;
  const vegMaterials: KernelInteractablesKit['vegMaterials'] = () => shared.vegMaterials || (shared.vegMaterials = (() => { const m = VEG.G.createVegetationMaterials(THREE); for (const k of ['wood', 'foliage', 'flowers', 'fruit', 'spines'] as const) roomLightMask(m[k]); return m; })());
  const defined: KernelInteractablesKit = { IVK, VEG, vegMaterials };
  Object.assign(K, defined);
}
