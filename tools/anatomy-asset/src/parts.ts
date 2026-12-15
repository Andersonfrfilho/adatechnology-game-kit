/**
 * The pieces of BodyParts3D 4.0 (PART-OF tree, 99 % reduction, https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html) the mannequin's anatomy levels draw, and
 * the group of the skeleton each one follows. The left piece of a pair is read and the right one is its mirror (the BodyParts3D body is one man and its two sides mirror each other
 * to the millimetre; the kit's bodies are symmetric). `name` is the file's own English name (the FMA preferred name), checked against the file when it is read.
 */
export type Layer = 'bone' | 'cartilage'

/**
 * A group is a set of pieces that move with one joint of the skeleton and are registered together (anatomy/register.ts in game-characters-three): its frame comes from landmarks
 * measured on these meshes (landmarks.ts) and from the joints of each body.
 */
export type GroupId =
  | 'pelvis'
  | 'lumbar'
  | 'thorax'
  | 'neck'
  | 'skull'
  | 'mandible'
  | 'girdle'
  | 'humerus'
  | 'ulna'
  | 'radius'
  | 'hand'
  | 'thumbMetacarpal'
  | 'thumbProximal'
  | 'thumbDistal'
  | `${'index' | 'middle' | 'ring' | 'little'}${'Proximal' | 'Middle' | 'Distal'}`
  | 'femur'
  | 'shank'
  | 'foot'
  | 'toes'

export type Part = {
  readonly id: string
  readonly file: string
  readonly name: string
  readonly group: GroupId
  readonly layer: Layer
  /** A left piece, drawn on both sides (the right one mirrored). */
  readonly sided: boolean
}

const part = (id: string, file: string, name: string, group: GroupId, layer: Layer = 'bone'): Part => ({ id, file, name, group, layer, sided: /\bleft\b/i.test(name) })

const ORDINAL = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'] as const

const RIB_FILES = ['FJ3228', 'FJ3229', 'FJ3230', 'FJ3231', 'FJ3232', 'FJ3233', 'FJ3234', 'FJ3235', 'FJ3236', 'FJ3225', 'FJ3226', 'FJ3227'] as const
const COSTAL_CARTILAGE_FILES = ['FJ3239', 'FJ3242', 'FJ3245', 'FJ3248', 'FJ3251', 'FJ3254', 'FJ3255'] as const
const THORACIC_FILES = ['FJ3158', 'FJ3160', 'FJ3163', 'FJ3166', 'FJ3169', 'FJ3171', 'FJ3173', 'FJ3174', 'FJ3175', 'FJ3154', 'FJ3155', 'FJ3156'] as const
const LUMBAR_FILES = ['FJ3157', 'FJ3159', 'FJ3162', 'FJ3165', 'FJ3168'] as const
/** The intervertebral discs, by the vertebra above them (the file names the disc after it: "of fifth lumbar vertebra" is L5-S1); FJ3211, unnamed in the file, lies between T12 and L1. */
const DISCS: readonly (readonly [string, string, string, GroupId])[] = [
  ['disc_c2', 'FJ3202', 'Intervertebral disk of axis', 'neck'],
  ['disc_c3', 'FJ3213', 'Intervertebral disk of third cervical vertebra', 'neck'],
  ['disc_c4', 'FJ3218', 'Intervertebral disk of fourth cervical vertebra', 'neck'],
  ['disc_c5', 'FJ3219', 'Intervertebral disk of fifth cervical vertebra', 'neck'],
  ['disc_c6', 'FJ3220', 'Intervertebral disk of sixth cervical vertebra', 'neck'],
  ['disc_c7', 'FJ3221', 'Intervertebral disk of seventh cervical vertebra', 'thorax'],
  ['disc_t1', 'FJ3222', 'Intervertebral disk of first thoracic vertebra', 'thorax'],
  ['disc_t2', 'FJ3223', 'Intervertebral disk of second thoracic vertebra', 'thorax'],
  ['disc_t3', 'FJ3224', 'Intervertebral disk of third thoracic vertebra', 'thorax'],
  ['disc_t4', 'FJ3203', 'Intervertebral disk of fourth thoracic vertebra', 'thorax'],
  ['disc_t5', 'FJ3204', 'Intervertebral disk of fifth thoracic vertebra', 'thorax'],
  ['disc_t6', 'FJ3205', 'Intervertebral disk of sixth thoracic vertebra', 'thorax'],
  ['disc_t7', 'FJ3206', 'Intervertebral disk of seventh thoracic vertebra', 'thorax'],
  ['disc_t8', 'FJ3207', 'Intervertebral disk of eighth thoracic vertebra', 'thorax'],
  ['disc_t9', 'FJ3208', 'Intervertebral disk of ninth thoracic vertebra', 'thorax'],
  ['disc_t10', 'FJ3209', 'Intervertebral disk of tenth thoracic vertebra', 'thorax'],
  ['disc_t11', 'FJ3210', 'Intervertebral disk of eleventh thoracic vertebra', 'thorax'],
  ['disc_t12', 'FJ3211', 'Intervertebral disk', 'lumbar'],
  ['disc_l1', 'FJ3212', 'Intervertebral disk of first lumbar vertebra', 'lumbar'],
  ['disc_l2', 'FJ3214', 'Intervertebral disk of second lumbar vertebra', 'lumbar'],
  ['disc_l3', 'FJ3215', 'Intervertebral disk of third lumbar vertebra', 'lumbar'],
  ['disc_l4', 'FJ3216', 'Intervertebral disk of fourth lumbar vertebra', 'lumbar'],
  ['disc_l5', 'FJ3217', 'Intervertebral disk of fifth lumbar vertebra', 'pelvis'],
]
const FINGERS = [
  ['index', 'FJ3313', 'FJ3296', 'FJ3183'],
  ['middle', 'FJ3316', 'FJ3299', 'FJ3186'],
  ['ring', 'FJ3317', 'FJ3291', 'FJ3187'],
  ['little', 'FJ3314', 'FJ3297', 'FJ3184'],
] as const
const FINGER_NAME = { index: 'index finger', middle: 'middle finger', ring: 'ring finger', little: 'little finger' } as const
const TOES = [
  ['big', 'FJ3329', null, 'FJ3182'],
  ['second', 'FJ3328', 'FJ3293', 'FJ3179'],
  ['third', 'FJ3311', 'FJ3294', 'FJ3180'],
  ['fourth', 'FJ3312', 'FJ3295', 'FJ3181'],
  ['little', 'FJ3315', 'FJ3298', 'FJ3185'],
] as const
const METACARPALS = [
  ['second', 'FJ3243'],
  ['third', 'FJ3246'],
  ['fourth', 'FJ3249'],
  ['fifth', 'FJ3252'],
] as const
const METATARSALS = [
  ['first', 'FJ3241'],
  ['second', 'FJ3244'],
  ['third', 'FJ3247'],
  ['fourth', 'FJ3250'],
  ['fifth', 'FJ3253'],
] as const

export const BONES: readonly Part[] = [
  // head
  part('frontal', 'FJ3200', 'Frontal bone', 'skull'),
  part('parietal', 'FJ3274', 'Left parietal bone', 'skull'),
  part('occipital', 'FJ3309', 'Occipital bone', 'skull'),
  part('temporal', 'FJ3281', 'Left temporal bone', 'skull'),
  part('sphenoid', 'FJ3394', 'Sphenoid bone', 'skull'),
  part('ethmoid', 'FJ3199', 'Ethmoid', 'skull'),
  part('vomer', 'FJ3395', 'Vomer', 'skull'),
  part('maxilla', 'FJ3269', 'Left maxilla', 'skull'),
  part('zygomatic', 'FJ3287', 'Left zygomatic bone', 'skull'),
  part('nasal', 'FJ3272', 'Left nasal bone', 'skull'),
  part('lacrimal', 'FJ3265', 'Left lacrimal bone', 'skull'),
  part('palatine', 'FJ3273', 'Left palatine bone', 'skull'),
  part('inferior_nasal_concha', 'FJ3263', 'Left inferior nasal concha', 'skull'),
  part('mandible', 'FJ3289', 'Mandible', 'mandible'),
  part('hyoid', 'FJ3201', 'Hyoid bone', 'neck'),
  // spine
  part('atlas', 'FJ3176', 'Atlas', 'neck'),
  part('axis', 'FJ3177', 'Axis', 'neck'),
  ...(['third', 'fourth', 'fifth', 'sixth', 'seventh'] as const).map((n, k) => part(`c${k + 3}`, ['FJ3161', 'FJ3164', 'FJ3167', 'FJ3170', 'FJ3172'][k]!, `${n[0]!.toUpperCase()}${n.slice(1)} cervical vertebra`, 'neck')),
  ...THORACIC_FILES.map((file, k) => part(`t${k + 1}`, file, `${ORDINAL[k]![0]!.toUpperCase()}${ORDINAL[k]!.slice(1)} thoracic vertebra`, 'thorax')),
  ...LUMBAR_FILES.map((file, k) => part(`l${k + 1}`, file, `${ORDINAL[k]![0]!.toUpperCase()}${ORDINAL[k]!.slice(1)} lumbar vertebra`, 'lumbar')),
  ...DISCS.map(([id, file, name, group]) => part(id, file, name, group, 'cartilage')),
  part('sacrum', 'FJ3393', 'Sacrum', 'pelvis'),
  // thorax
  ...RIB_FILES.map((file, k) => part(`rib${k + 1}`, file, `Left ${ORDINAL[k]} rib`, 'thorax')),
  ...COSTAL_CARTILAGE_FILES.map((file, k) => part(`costal_cartilage${k + 1}`, file, `Left ${ORDINAL[k]} costal cartilage`, 'thorax', 'cartilage')),
  part('manubrium', 'FJ3290', 'Manubrium', 'thorax'),
  part('sternum_body', 'FJ3178', 'Body of sternum', 'thorax'),
  part('xiphoid', 'FJ3153', 'Xiphoid process', 'thorax'),
  // pelvis and shoulder girdle
  part('hip_bone', 'FJ3288', 'Left hip bone', 'pelvis'),
  part('clavicle', 'FJ3237', 'Left clavicle', 'girdle'),
  part('scapula', 'FJ3279', 'Left scapula', 'girdle'),
  // arm and hand
  part('humerus', 'FJ3262', 'Left humerus', 'humerus'),
  part('ulna', 'FJ3286', 'Left ulna', 'ulna'),
  part('radius', 'FJ3277', 'Left radius', 'radius'),
  part('scaphoid', 'FJ3278', 'Left scaphoid', 'hand'),
  part('lunate', 'FJ3268', 'Left lunate', 'hand'),
  part('triquetral', 'FJ3285', 'Left triquetral', 'hand'),
  part('pisiform', 'FJ3276', 'Left pisiform', 'hand'),
  part('trapezium', 'FJ3283', 'Left trapezium', 'hand'),
  part('trapezoid', 'FJ3284', 'Left trapezoid', 'hand'),
  part('capitate', 'FJ3257', 'Left capitate', 'hand'),
  part('hamate', 'FJ3261', 'Left hamate', 'hand'),
  ...METACARPALS.map(([n, file]) => part(`metacarpal_${n}`, file, `Left ${n} metacarpal bone`, 'hand')),
  part('metacarpal_first', 'FJ3240', 'Left first metacarpal bone', 'thumbMetacarpal'),
  part('thumb_proximal', 'FJ3318', 'Proximal phalanx of left thumb', 'thumbProximal'),
  part('thumb_distal', 'FJ3188', 'Distal phalanx of left thumb', 'thumbDistal'),
  ...FINGERS.flatMap(([finger, proximal, middle, distal]) => [
    part(`${finger}_proximal`, proximal, `Proximal phalanx of left ${FINGER_NAME[finger]}`, `${finger}Proximal`),
    part(`${finger}_middle`, middle, `Middle phalanx of left ${FINGER_NAME[finger]}`, `${finger}Middle`),
    part(`${finger}_distal`, distal, `Distal phalanx of left ${FINGER_NAME[finger]}`, `${finger}Distal`),
  ]),
  // leg and foot
  part('femur', 'FJ3259', 'Left femur', 'femur'),
  part('patella', 'FJ3275', 'Left patella', 'shank'),
  part('tibia', 'FJ3282', 'Left tibia', 'shank'),
  part('fibula', 'FJ3260', 'Left fibula', 'shank'),
  part('talus', 'FJ3280', 'Left talus', 'foot'),
  part('calcaneus', 'FJ3256', 'Left calcaneus', 'foot'),
  part('navicular', 'FJ3307', 'Navicular bone of left foot', 'foot'),
  part('cuboid', 'FJ3258', 'Left cuboid bone', 'foot'),
  part('medial_cuneiform', 'FJ3271', 'Left medial cuneiform bone', 'foot'),
  part('intermediate_cuneiform', 'FJ3264', 'Left intermediate cuneiform bone', 'foot'),
  part('lateral_cuneiform', 'FJ3267', 'Left lateral cuneiform bone', 'foot'),
  ...METATARSALS.map(([n, file]) => part(`metatarsal_${n}`, file, `Left ${n} metatarsal bone`, 'foot')),
  ...TOES.flatMap(([toe, proximal, middle, distal]) => {
    const name = toe === 'big' ? 'big toe' : `${toe} toe`
    return [
      part(`toe_${toe}_proximal`, proximal, `Proximal phalanx of left ${name}`, 'toes'),
      ...(middle ? [part(`toe_${toe}_middle`, middle, `Middle phalanx of left ${name}`, 'toes')] : []),
      part(`toe_${toe}_distal`, distal, `Distal phalanx of left ${name}`, 'toes'),
    ]
  }),
]

/** The skin of BodyParts3D: never drawn, read only to measure the body the pieces were made in (the trunk, neck and head profiles the registration scales by). */
export const SKIN = { file: 'FJ2810', name: 'Skin' } as const
