import crowdData from './data/crowd.json'

/**
 * How an undead body looks as the mannequin (owner, 2026-12-21: the horde drawn by the new body; "every zombie is the same clone"): plain data the drawing (`game-characters-three`,
 * `HordeLook`) bakes, one kind of body per entry. A horde is the street's people turned: both sexes, statures and builds of adults, several cuts and colours of hair (and bald), the
 * living skin tones (light to dark) under the pallor of a body whose blood has stopped (greyed, greened, the lids darker), and the clothes they died in, torn (colour regions of the skin:
 * the mannequin has no garments on the GPU yet) in the colours of the game's civilians (`palette` of `data/crowd.json`, `jogo.js` CIVIL_COR). The joint discs take a darker shade of the
 * same skin: a uniform dried-blood red at every joint read as bracelets, not wounds.
 * Declared design values (chosen against the street's light; no source measures an undead), held inside the kit's anthropometry (`tests/mannequin-look.test.ts`): statures between the
 * sex's P5 and P95 (ANSUR II, `variants.statureMm`), builds whose BMI (`bmiOfBuild`) lies between the sex's lowest record and its obese class centre (past it the class tables only extrapolate).
 */
export type UndeadHair = 'none' | 'fade' | 'norwood_3' | 'norwood_6' | 'long_loose' | 'ponytail' | 'bun' | 'bob' | 'afro'

export type UndeadMannequinLook = {
  readonly sex: 'male' | 'female'
  readonly stature: number
  readonly build: number
  readonly hair: UndeadHair
  readonly colors: { readonly body: number; readonly lid: number; readonly joint: number; readonly hair: number }
  readonly clothes: { readonly upper: number; readonly lower: number; readonly torn: number }
}

/** A colour of the civilians' clothes palette. */
const cloth = (index: number): number => crowdData.palette[index % crowdData.palette.length]!

export const UNDEAD_MANNEQUIN_LOOKS: readonly UndeadMannequinLook[] = [
  // light skins under the pallor
  { sex: 'male', stature: 1.76, build: 1, hair: 'fade', colors: { body: 0x8a9078, lid: 0x5e5f50, joint: 0x6a6e5a, hair: 0x2a2018 }, clothes: { upper: cloth(1), lower: cloth(5), torn: 0.2 } },
  { sex: 'female', stature: 1.63, build: 0.95, hair: 'long_loose', colors: { body: 0x9a8f80, lid: 0x66605a, joint: 0x786e62, hair: 0x6a4a2a }, clothes: { upper: cloth(2), lower: cloth(8), torn: 0.2 } },
  { sex: 'male', stature: 1.84, build: 1.17, hair: 'norwood_6', colors: { body: 0x95947e, lid: 0x63604f, joint: 0x72705e, hair: 0x7a7468 }, clothes: { upper: cloth(7), lower: cloth(0), torn: 0.2 } },
  { sex: 'female', stature: 1.56, build: 1.17, hair: 'bun', colors: { body: 0xa09a86, lid: 0x6a6456, joint: 0x7c7666, hair: 0x9a8058 }, clothes: { upper: cloth(3), lower: cloth(8), torn: 0.2 } },
  // brown skins
  { sex: 'male', stature: 1.69, build: 0.9, hair: 'norwood_3', colors: { body: 0x766c58, lid: 0x4e4638, joint: 0x5a5242, hair: 0x18140f }, clothes: { upper: cloth(4), lower: cloth(1), torn: 0.2 } },
  { sex: 'female', stature: 1.7, build: 0.88, hair: 'ponytail', colors: { body: 0x7e705c, lid: 0x52483a, joint: 0x605444, hair: 0x221a12 }, clothes: { upper: cloth(6), lower: cloth(0), torn: 0.2 } },
  { sex: 'male', stature: 1.8, build: 1.1, hair: 'none', colors: { body: 0x6e6a52, lid: 0x48443a, joint: 0x54503e, hair: 0x18140f }, clothes: { upper: cloth(8), lower: cloth(4), torn: 0.2 } },
  // dark skins
  { sex: 'male', stature: 1.72, build: 1.05, hair: 'afro', colors: { body: 0x504a3c, lid: 0x34302a, joint: 0x3e3a30, hair: 0x121010 }, clothes: { upper: cloth(2), lower: cloth(5), torn: 0.2 } },
  { sex: 'female', stature: 1.66, build: 1.05, hair: 'bob', colors: { body: 0x5a5242, lid: 0x3a342c, joint: 0x464034, hair: 0x141210 }, clothes: { upper: cloth(7), lower: cloth(8), torn: 0.2 } },
  { sex: 'female', stature: 1.59, build: 0.92, hair: 'afro', colors: { body: 0x625a48, lid: 0x403a30, joint: 0x4c4638, hair: 0x1a1612 }, clothes: { upper: cloth(1), lower: cloth(3), torn: 0.2 } },
]
