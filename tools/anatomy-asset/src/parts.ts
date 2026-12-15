/**
 * The pieces of BodyParts3D 4.0 (PART-OF tree, 99 % reduction, https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README_e.html) the mannequin's anatomy levels draw, and
 * the group of the skeleton each one follows. The left piece of a pair is read and the right one is its mirror (the BodyParts3D body is one man and its two sides mirror each other
 * to the millimetre; the kit's bodies are symmetric). `name` is the file's own English name (the FMA preferred name), checked against the file when it is read.
 */
export type Layer = 'bone' | 'cartilage' | 'muscle' | 'organ'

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

/**
 * A muscle: a piece of BodyParts3D 4.0's IS-A tree (`isa`, its left file, the "M" twin of the right one), or of release 3.0 (2011, `bp3`) for the four 4.0 does not have
 * (latissimus dorsi, rectus abdominis, masseter, temporalis; the same body meshed again, brought into 4.0 by the bones both have, align.ts). `chain` is the groups whose bones
 * it springs from, runs over and inserts on: each vertex is placed and skinned between two of them (pack.ts: the two whose bones it lies nearest, or for a muscle of the trunk
 * alone the spine's levels along it, `chain` then in order from one end to the other), so the muscle bends with the joints it crosses instead of riding one of them.
 */
export type MusclePart = Part & { readonly source: 'isa' | 'bp3'; readonly chain: readonly GroupId[] }

/** The phalanges of the four fingers, where the long flexors' and extensor's tendons run to: each tendon goes with the finger it lies on (the superficial flexor's to the middle phalanges). */
const FINGER_GROUPS: readonly GroupId[] = (['index', 'middle', 'ring', 'little'] as const).flatMap((f) => (['Proximal', 'Middle', 'Distal'] as const).map((s): GroupId => `${f}${s}`))
const muscle = (id: string, file: string, name: string, chain: readonly GroupId[], source: 'isa' | 'bp3' = 'isa'): MusclePart => ({
  id,
  file,
  name,
  group: chain[0]!,
  layer: 'muscle',
  sided: /\bleft\b/i.test(name),
  source,
  chain,
})

export const MUSCLES: readonly MusclePart[] = [
  // ---- shoulder and arm
  muscle('deltoid_clavicular', 'FJ1468M', 'Clavicular part of left deltoid', ['girdle', 'humerus']),
  muscle('deltoid_acromial', 'FJ1467M', 'Acromial part of left deltoid', ['girdle', 'humerus']),
  muscle('deltoid_spinal', 'FJ1513M', 'Spinal part of left deltoid', ['girdle', 'humerus']),
  muscle('supraspinatus', 'FJ1506M', 'Left supraspinatus', ['girdle', 'humerus']),
  muscle('infraspinatus', 'FJ1500M', 'Left infraspinatus muscle', ['girdle', 'humerus']),
  muscle('teres_major', 'FJ1507M', 'Left teres major', ['girdle', 'humerus']),
  muscle('coracobrachialis', 'FJ1488M', 'Left coracobrachialis', ['girdle', 'humerus']),
  muscle('biceps_long', 'FJ1478M', 'Long head of left biceps brachii', ['girdle', 'humerus', 'radius']),
  muscle('biceps_short', 'FJ1512M', 'Short head of left biceps brachii', ['girdle', 'humerus', 'radius']),
  muscle('triceps_long', 'FJ1479M', 'Long head of left triceps brachii', ['girdle', 'humerus', 'ulna']),
  muscle('triceps_lateral', 'FJ1477M', 'Lateral head of left triceps brachii', ['humerus', 'ulna']),
  muscle('triceps_medial', 'FJ1480M', 'Medial head of left triceps brachii', ['humerus', 'ulna']),
  muscle('brachialis', 'FJ1486M', 'Left brachialis', ['humerus', 'ulna']),
  muscle('anconeus', 'FJ1485M', 'Left anconeus', ['humerus', 'ulna']),
  // ---- forearm
  muscle('brachioradialis', 'FJ1487M', 'Left brachioradialis', ['humerus', 'radius']),
  muscle('pronator_teres_humeral', 'FJ1474M', 'Humeral head of left pronator teres', ['humerus', 'radius']),
  muscle('pronator_teres_ulnar', 'FJ1516M', 'Ulnar head of left pronator teres', ['ulna', 'radius']),
  muscle('flexor_carpi_radialis', 'FJ1496M', 'Left flexor carpi radialis', ['humerus', 'radius', 'hand']),
  muscle('flexor_carpi_ulnaris_humeral', 'FJ1473M', 'Humeral head of left flexor carpi ulnaris', ['humerus', 'ulna', 'hand']),
  muscle('flexor_carpi_ulnaris_ulnar', 'FJ1518M', 'Ulnar head of left flexor carpi ulnaris', ['ulna', 'hand']),
  muscle('flexor_digitorum_superficialis', 'FJ1475M', 'Left flexor digitorum superficialis', ['humerus', 'ulna', 'radius', 'hand', ...FINGER_GROUPS.filter((g) => !g.endsWith('Distal'))]),
  muscle('flexor_digitorum_profundus', 'FJ1497M', 'Left flexor digitorum profundus', ['ulna', 'hand', ...FINGER_GROUPS]),
  muscle('extensor_carpi_radialis_longus', 'FJ1490M', 'Left extensor carpi radialis longus', ['humerus', 'radius', 'hand']),
  muscle('extensor_carpi_radialis_brevis', 'FJ1489M', 'Left extensor carpi radialis brevis', ['humerus', 'radius', 'hand']),
  muscle('extensor_carpi_ulnaris', 'FJ1472M', 'Left extensor carpi ulnaris', ['humerus', 'ulna', 'hand']),
  muscle('extensor_digitorum', 'FJ1492M', 'Left extensor digitorum', ['humerus', 'radius', 'hand', ...FINGER_GROUPS]),
  // ---- chest, back and neck
  muscle('pectoralis_major_clavicular', 'FJ1447M', 'Clavicular part of left pectoralis major', ['girdle', 'humerus']),
  muscle('pectoralis_major_sternocostal', 'FJ1464M', 'Sternocostal part of left pectoralis major', ['thorax', 'humerus']),
  muscle('pectoralis_major_abdominal', 'FJ1446M', 'Abdominal part of left pectoralis major', ['thorax', 'humerus']),
  muscle('pectoralis_minor', 'FJ1456M', 'Left pectoralis minor', ['thorax', 'girdle']),
  muscle('serratus_anterior', 'FJ1459M', 'Left serratus anterior', ['thorax', 'girdle']),
  muscle('trapezius_descending', 'FJ1521M', 'Descending part of left trapezius', ['skull', 'neck', 'girdle']),
  muscle('trapezius_transverse', 'FJ1554M', 'Transverse part of left trapezius', ['thorax', 'girdle']),
  muscle('trapezius_ascending', 'FJ1520M', 'Ascending part of left trapezius', ['thorax', 'girdle']),
  muscle('rhomboid_major', 'FJ1536M', 'Left rhomboid major', ['thorax', 'girdle']),
  muscle('rhomboid_minor', 'FJ1537M', 'Left rhomboid minor', ['thorax', 'girdle']),
  muscle('levator_scapulae', 'FJ1532M', 'Left levator scapulae', ['neck', 'girdle']),
  muscle('latissimus_dorsi', 'FMA13359', 'left latissimus dorsi', ['pelvis', 'lumbar', 'thorax', 'humerus'], 'bp3'),
  muscle('sternocleidomastoid', 'FJ1573', 'Left sternocleidomastoid', ['thorax', 'girdle', 'neck', 'skull']),
  muscle('splenius_capitis', 'FJ1545M', 'Left splenius capitis', ['thorax', 'neck', 'skull']),
  // ---- the jaw
  muscle('masseter_superficial', 'FMA49002', 'superficial part of left masseter', ['skull', 'mandible'], 'bp3'),
  muscle('masseter_deep', 'FMA49005', 'deep part of left masseter', ['skull', 'mandible'], 'bp3'),
  muscle('temporalis', 'FMA49008', 'left temporalis', ['skull', 'mandible'], 'bp3'),
  // ---- abdomen and spine
  muscle('rectus_abdominis', 'FMA13378', 'left rectus abdominis', ['pelvis', 'lumbar', 'thorax'], 'bp3'),
  muscle('external_oblique', 'FJ1452M', 'Left external oblique', ['pelvis', 'lumbar', 'thorax']),
  muscle('iliocostalis_lumborum', 'FJ1527M', 'Left iliocostalis lumborum', ['pelvis', 'lumbar', 'thorax']),
  muscle('iliocostalis_thoracis', 'FJ1528M', 'Left iliocostalis thoracis', ['lumbar', 'thorax']),
  muscle('longissimus_thoracis', 'FJ1535M', 'Left longissimus thoracis', ['pelvis', 'lumbar', 'thorax']),
  muscle('psoas_major', 'FJ1431M', 'Left psoas major', ['lumbar', 'pelvis', 'femur']),
  muscle('iliacus', 'FJ1422M', 'Left iliacus', ['pelvis', 'femur']),
  // ---- hip and thigh
  muscle('gluteus_maximus', 'FJ1418M', 'Left gluteus maximus', ['pelvis', 'femur']),
  muscle('gluteus_medius', 'FJ1419M', 'Left gluteus medius', ['pelvis', 'femur']),
  muscle('gluteus_minimus', 'FJ1420M', 'Left gluteus minimus', ['pelvis', 'femur']),
  muscle('tensor_fasciae_latae', 'FJ1438M', 'Left tensor fasciae latae', ['pelvis', 'femur']),
  muscle('sartorius', 'FJ1434M', 'Left sartorius', ['pelvis', 'femur', 'shank']),
  muscle('rectus_femoris', 'FJ1433M', 'Left rectus femoris', ['pelvis', 'femur', 'shank']),
  muscle('vastus_lateralis', 'FJ1442M', 'Left vastus lateralis', ['femur', 'shank']),
  muscle('vastus_medialis', 'FJ1443M', 'Left vastus medialis', ['femur', 'shank']),
  muscle('vastus_intermedius', 'FJ1441M', 'Left vastus intermedius', ['femur', 'shank']),
  muscle('adductor_longus', 'FJ1402M', 'Left adductor longus', ['pelvis', 'femur']),
  muscle('adductor_brevis', 'FJ1401M', 'Left adductor brevis', ['pelvis', 'femur']),
  muscle('adductor_magnus', 'FJ1403M', 'Left adductor magnus', ['pelvis', 'femur']),
  muscle('gracilis', 'FJ1421M', 'Left gracilis', ['pelvis', 'femur', 'shank']),
  muscle('biceps_femoris_long', 'FJ1395M', 'Long head of left biceps femoris', ['pelvis', 'femur', 'shank']),
  muscle('biceps_femoris_short', 'FJ1444M', 'Short head of left biceps femoris', ['femur', 'shank']),
  muscle('semitendinosus', 'FJ1436M', 'Left semitendinosus', ['pelvis', 'femur', 'shank']),
  muscle('semimembranosus', 'FJ1435M', 'Left semimembranosus', ['pelvis', 'femur', 'shank']),
  // ---- leg
  muscle('gastrocnemius_medial', 'FJ1397M', 'Medial head of left gastrocnemius', ['femur', 'shank', 'foot']),
  muscle('gastrocnemius_lateral', 'FJ1394M', 'Lateral head of left gastrocnemius', ['femur', 'shank', 'foot']),
  muscle('soleus', 'FJ1437M', 'Left soleus', ['shank', 'foot']),
  muscle('tibialis_anterior', 'FJ1439M', 'Left tibialis anterior', ['shank', 'foot']),
  muscle('fibularis_longus', 'FJ1410M', 'Left fibularis longus', ['shank', 'foot']),
  muscle('extensor_digitorum_longus', 'FJ1406M', 'Left extensor digitorum longus', ['shank', 'foot', 'toes']),
  muscle('flexor_digitorum_longus', 'FJ1414M', 'Left flexor digitorum longus', ['shank', 'foot', 'toes']),
]

/**
 * The bones both BodyParts3D 3.0 and 4.0 have, by region, that bring a 3.0 piece into 4.0 (align.ts): the 3.0 file (FMA id), its English name in the 3.0 parts list, and the
 * 4.0 part (above) it matches. The head's for the jaw muscles, the trunk's for the latissimus and the rectus abdominis.
 */
export const ALIGN_BONES: Readonly<Record<'head' | 'trunk', readonly (readonly [string, string, string])[]>> = {
  head: [
    ['FMA52734', 'frontal bone', 'frontal'],
    ['FMA52735', 'occipital bone', 'occipital'],
    ['FMA52748', 'mandible', 'mandible'],
    ['FMA52739', 'left temporal bone', 'temporal'],
    ['FMA53650', 'left maxilla', 'maxilla'],
  ],
  trunk: [
    ['FMA7487', 'body of sternum', 'sternum_body'],
    ['FMA13323', 'left clavicle', 'clavicle'],
    ['FMA13396', 'left scapula', 'scapula'],
    ['FMA23131', 'left humerus', 'humerus'],
    ['FMA16587', 'left hip bone', 'hip_bone'],
    ['FMA16202', 'sacrum', 'sacrum'],
    ['FMA8093', 'left fifth rib', 'rib5'],
    ['FMA8256', 'left seventh rib', 'rib7'],
    ['FMA8472', 'left tenth rib', 'rib10'],
    ['FMA9945', 'sixth thoracic vertebra', 't6'],
    ['FMA10081', 'twelfth thoracic vertebra', 't12'],
    ['FMA13072', 'first lumbar vertebra', 'l1'],
    ['FMA13076', 'fifth lumbar vertebra', 'l5'],
  ],
}
/** The region whose bones align each 3.0 muscle. */
export const ALIGN_REGION_OF = (chain: readonly GroupId[]): 'head' | 'trunk' => (chain.includes('mandible') ? 'head' : 'trunk')
