import { BLOOD, BLOOD_AGES } from '@adatechnology/game-contracts'
/** The colour and style pools of the Bestiário v17 builder, in the order its random stream picks from them. */
export const SKIN_TONES = [0xf1c9a5, 0xe0ac80, 0xc68c62, 0xa8714a, 0x8a5a3a, 0x5e3b26] as const
export const TOP_COLORS = [0x4a6f96, 0x8e3b3b, 0x5d4a3a, 0x4f7a43, 0x6b6f78, 0x3f5f3a, 0x5a4a6e, 0x8a6a3a, 0xb8b2a2, 0x2c2c30, 0x9a4a2a, 0x2f5d63, 0xc9a94a, 0x7a2e4a, 0xd8d4c8, 0x3a4a6a] as const
export const PANTS_COLORS = [0x2c3340, 0x1f2228, 0x4a4030, 0x5a5f66, 0x3a4a6a, 0x6a5a40, 0x2a3a2a] as const
export const SLEEVES = ['short', 'short', 'long', 'tank'] as const
export const HAIR_STYLES_FEMALE = ['long', 'long', 'bun', 'short', 'afro', 'bald'] as const
export const HAIR_STYLES_MALE = ['short', 'short', 'buzz', 'bald', 'afro', 'long'] as const
export const CAP_COLORS = [0x8e3b3b, 0x2c2c30, 0x3a4a6a, 0xc9a94a] as const
export const BAG_COLORS = [0x3a4a3a, 0x5a2a24, 0x2c3340] as const
export const HAIR_COLORS = [0x1a1410, 0x2a1e16, 0x3b2c20, 0x6a4a2a, 0xb08a50, 0x7a2a1a] as const
export const SHOE_COLORS = [0x1d1f22, 0x3a2a1a, 0xb8b4a8, 0x4a1a1a] as const
/** Uniform bodies (the crowd's baked variants): skin by decay, shirt by type index. */
export const DECAY_SKIN = [0xcdbba8, 0x94a084, 0x7b744a, 0x8c7c5e] as const
export const UNIFORM_SHIRTS = [0x4a6f96, 0x8e3b3b, 0x5d4a3a, 0x4f7a43, 0x6b6f78, 0x3f5f3a, 0x5a4a6e, 0x8a6a3a] as const
export const UNIFORM_PANTS = 0x2c3340
export const UNIFORM_SHOES = 0x1d1f22
export const SKIN_DECAY_BLEND = [0.45, 0.65, 0.8, 0.88] as const
export const GRAY = 0x4a4a46
export const RED = 0x7a120c
export const BLOOD_COLORS = BLOOD_AGES.map((age) => BLOOD[age].thin)
export const OLD_HAIR = 0x8a8780
