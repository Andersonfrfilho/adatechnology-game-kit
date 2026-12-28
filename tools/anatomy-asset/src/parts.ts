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

/**
 * An organ (spec 027, niveis-musculos-orgaos.md, PR 3): one piece of BodyParts3D, merged from one or more of its files (`files`: the brain's gyri, lobes, cerebellum and brain stem
 * are 36 files of 4.0's PART-OF tree), from 4.0's PART-OF or IS-A tree or from release 3.0 where 4.0 has no closed surface of it (the lungs' lobes and the liver: 4.0 has their
 * vessels and segments, not their surfaces; the heart's wall: 4.0 has the atria's walls and the cavities, not the ventricles'; the jejunum and the ileum: 4.0 cuts them into zones).
 * Organs are not mirrored (`sided` is false): the body's two sides differ (the liver, the spleen, the stomach, the kidneys' heights). `organ` is the ICRP 89 entry its mass is held
 * to (organ-mass.json in game-characters); `measure` the files whose volume is the organ ICRP weighs when the drawn files are only its surface (the brain: every one of its 59
 * files, the white matter and the ventricles included); `triangles` its share of the level's budget (a drawing choice). Its vertices are skinned along the spine's levels of
 * `chain`, like the trunk's muscles (pack.ts), or stay with its one group (the brain with the skull).
 */
export type OrganId =
  | 'brain'
  | 'heart'
  | 'lungs'
  | 'trachea'
  | 'bronchi'
  | 'oesophagus'
  | 'diaphragm'
  | 'liver'
  | 'stomach'
  | 'spleen'
  | 'pancreas'
  | 'kidneys'
  | 'smallIntestine'
  | 'largeIntestine'
  | 'bladder'
  | 'prostate'
  | 'aorta'
  | 'venaCava'
  | 'pulmonaryArteries'
  | 'pulmonaryVeins'
  | 'gallbladder'
  | 'spinalCord'
  | 'uterus'
  | 'ovaries'
  | 'uterineTubes'
  | 'vagina'
/** The muscles BodyParts3D models as closed shells stacked on each other (two or more, each over a tenth of the muscle's volume), made one solid before they are reduced (fuse.ts). */
export const STACKED: ReadonlySet<string> = new Set(['latissimus_dorsi'])

/**
 * Where an organ's meshes come from: BodyParts3D 4.0's PART-OF or IS-A tree, its release 3.0, or the Human Reference Atlas (`hra`: the HuBMAP 3D reference organs, made from the
 * Visible Human Project, CC BY 4.0), for what BodyParts3D, one man, does not have: the uterus, the ovaries, the uterine tubes and the vagina (VH_F_United) and the spinal cord
 * (VH_M_Spinal_Cord). An HRA mesh is first put on the BodyParts3D man (`hra`'s placement, cli.ts): the female organs by the hip bones and the sacrum, the cord by the vertebrae.
 */
export type OrganSource = 'partof' | 'isa' | 'bp3' | 'hra'
/** How an HRA organ is put on the BodyParts3D man: by its pelvis (VH_F_United's hip bones and sacrum) or by its vertebrae (the cord, following the man's own spine). */
export type HraPlacement = { readonly file: 'female' | 'spinal-cord'; readonly by: 'pelvis' | 'vertebrae' }
export type OrganPart = Part & {
  readonly source: OrganSource
  readonly chain: readonly GroupId[]
  readonly organ: OrganId
  readonly files: readonly (readonly [string, string])[]
  readonly concept: string
  readonly triangles: number
  readonly measure?: readonly string[]
  /** An organ of one sex only (the uterus, the prostate): not drawn on the other. */
  readonly sex?: 'male' | 'female'
  /** An HRA organ's file and placement (`source` 'hra'). */
  readonly hra?: HraPlacement
}
const organ = (
  id: string,
  organId: OrganId,
  source: OrganSource,
  files: readonly (readonly [string, string])[],
  concept: string,
  name: string,
  chain: readonly GroupId[],
  triangles: number,
  measure?: readonly string[],
  only?: Pick<OrganPart, 'sex' | 'hra'>,
): OrganPart => ({
  id,
  file: files[0]![0],
  name,
  group: chain[0]!,
  layer: 'organ',
  sided: false,
  source,
  chain,
  organ: organId,
  files,
  concept,
  triangles,
  ...(measure ? { measure } : {}),
  ...only,
})

/** The brain's surface: the gyri and lobes of the cortex (the insula, under the opercula, left out), the cerebellum, the pons, the medulla and the midbrain (two halves each). */
const BRAIN_SURFACE: readonly (readonly [string, string])[] = [
  ['FJ1732', 'Left angular gyrus'], ['FJ1733', 'Right angular gyrus'], ['FJ1739', 'Left cingulate gyrus'], ['FJ1740', 'Right cingulate gyrus'],
  ['FJ1744', 'Left inferior frontal gyrus'], ['FJ1745', 'Right inferior frontal gyrus'], ['FJ1746', 'Left inferior temporal gyrus'], ['FJ1747', 'Right inferior temporal gyrus'],
  ['FJ1783', 'Left fusiform gyrus'], ['FJ1784', 'Right fusiform gyrus'], ['FJ1785', 'Left parahippocampal gyrus'], ['FJ1786', 'Right parahippocampal gyrus'],
  ['FJ1787', 'Left middle frontal gyrus'], ['FJ1788', 'Right middle frontal gyrus'], ['FJ1789', 'Left middle temporal gyrus'], ['FJ1790', 'Right middle temporal gyrus'],
  ['FJ1791', 'Left occipital lobe'], ['FJ1792', 'Right occipital lobe'], ['FJ1797', 'Left postcentral gyrus'], ['FJ1798', 'Right postcentral gyrus'],
  ['FJ1800', 'Left precentral gyrus'], ['FJ1801', 'Right precentral gyrus'], ['FJ1833', 'Left superior frontal gyrus'], ['FJ1834', 'Right superior frontal gyrus'],
  ['FJ1835', 'Left superior parietal lobule'], ['FJ1836', 'Right superior parietal lobule'], ['FJ1841', 'Left supramarginal gyrus'], ['FJ1842', 'Right supramarginal gyrus'],
  ['FJ1781', 'Cerebellum'], ['FJ1830', 'Cerebellum'], ['FJ1775', 'Pons'], ['FJ1822', 'Pons'], ['FJ1769', 'Medulla oblongata'], ['FJ1831', 'Medulla oblongata'],
  ['FJ1770', 'Midbrain'], ['FJ1817', 'Midbrain'],
]

/** Every file of the brain (FMA50801) in 4.0's PART-OF element list (partof_element_parts.txt), the white matter, the deep nuclei and the ventricles with the cortex: the brain ICRP 89 weighs. */
const BRAIN_ALL: readonly string[] = [
  'FJ1730', 'FJ1731', 'FJ1732', 'FJ1733', 'FJ1738', 'FJ1739', 'FJ1740', 'FJ1743', 'FJ1744', 'FJ1745', 'FJ1746', 'FJ1747', 'FJ1748', 'FJ1749', 'FJ1750',
  'FJ1751', 'FJ1758', 'FJ1759', 'FJ1760', 'FJ1762', 'FJ1767', 'FJ1769', 'FJ1770', 'FJ1775', 'FJ1779', 'FJ1780', 'FJ1781', 'FJ1783', 'FJ1784', 'FJ1785',
  'FJ1786', 'FJ1787', 'FJ1788', 'FJ1789', 'FJ1790', 'FJ1791', 'FJ1792', 'FJ1795', 'FJ1797', 'FJ1798', 'FJ1800', 'FJ1801', 'FJ1806', 'FJ1807', 'FJ1808',
  'FJ1810', 'FJ1814', 'FJ1817', 'FJ1822', 'FJ1826', 'FJ1828', 'FJ1830', 'FJ1831', 'FJ1833', 'FJ1834', 'FJ1835', 'FJ1836', 'FJ1841', 'FJ1842',
]

/**
 * The organs ICRP 89 does not weigh as BodyParts3D draws them: the diaphragm is not in its table; the trachea's and the main bronchi's meshes enclose the airway, and ICRP weighs
 * their wall. They are registered by the bones alone.
 */
export const UNWEIGHED: ReadonlySet<OrganId> = new Set(['diaphragm', 'trachea', 'bronchi', 'aorta', 'venaCava', 'pulmonaryArteries', 'pulmonaryVeins', 'gallbladder', 'spinalCord', 'uterineTubes', 'vagina'])
/*
 * Also unweighed, by what the source draws: the great vessels are walls about the blood, ICRP 89 weighs the blood and not the wall; the gallbladder is weighed by ICRP 89 (its wall
 * and its bile) but organ-mass.json has no cell of it yet, so it keeps the bones' registration until one is read; the spinal cord, the uterine tubes and the vagina of the HRA are
 * open surfaces (their ends and their ostia are open), which enclose no volume to hold to a mass.
 */
const FEMALE_PELVIS: HraPlacement = { file: 'female', by: 'pelvis' }
const FEMALE = { sex: 'female', hra: FEMALE_PELVIS } as const

const CHEST: readonly GroupId[] = ['thorax']
const UPPER_ABDOMEN: readonly GroupId[] = ['lumbar', 'thorax']
const ABDOMEN: readonly GroupId[] = ['pelvis', 'lumbar', 'thorax']

export const ORGANS: readonly OrganPart[] = [
  // the head: the whole brain is measured, its surface drawn
  organ('brain', 'brain', 'partof', BRAIN_SURFACE, 'FMA50801', 'Brain', ['skull'], 7000, BRAIN_ALL),
  // the chest
  organ('heart', 'heart', 'bp3', [['FMA7274', 'wall of heart']], 'FMA7274', 'wall of heart', CHEST, 3000),
  organ('lung_right_upper', 'lungs', 'bp3', [['FMA7333', 'upper lobe of right lung']], 'FMA7333', 'upper lobe of right lung', CHEST, 1300),
  organ('lung_right_middle', 'lungs', 'bp3', [['FMA7383', 'middle lobe of lung']], 'FMA7383', 'middle lobe of right lung', CHEST, 900),
  organ('lung_right_lower', 'lungs', 'bp3', [['FMA7337', 'lower lobe of right lung']], 'FMA7337', 'lower lobe of right lung', CHEST, 1300),
  organ('lung_left_upper', 'lungs', 'bp3', [['FMA7370', 'upper lobe of left lung']], 'FMA7370', 'upper lobe of left lung', CHEST, 1300),
  organ('lung_left_lower', 'lungs', 'bp3', [['FMA7371', 'lower lobe of left lung']], 'FMA7371', 'lower lobe of left lung', CHEST, 1300),
  organ('trachea', 'trachea', 'partof', [['FJ2541', 'Trachea']], 'FMA7394', 'Trachea', ['thorax', 'neck'], 500),
  organ('bronchus_right', 'bronchi', 'partof', [['FJ2539', 'Right main bronchus proper']], 'FMA68418', 'Right main bronchus proper', CHEST, 300),
  organ('bronchus_left', 'bronchi', 'partof', [['FJ2450', 'Left main bronchus']], 'FMA7396', 'Left main bronchus', CHEST, 300),
  organ('oesophagus', 'oesophagus', 'partof', [['FJ2563', 'Esophagus']], 'FMA7131', 'Esophagus', ['lumbar', 'thorax', 'neck'], 500),
  organ('diaphragm', 'diaphragm', 'partof', [['FJ3131', 'Diaphragm']], 'FMA13295', 'Diaphragm', UPPER_ABDOMEN, 2500),
  // the abdomen
  organ('liver', 'liver', 'bp3', [['FMA7197', 'liver']], 'FMA7197', 'liver', UPPER_ABDOMEN, 2500),
  organ('stomach', 'stomach', 'partof', [['FJ2564', 'Stomach']], 'FMA7148', 'Stomach', UPPER_ABDOMEN, 1500),
  organ('spleen', 'spleen', 'isa', [['FJ2561', 'Spleen']], 'FMA7196', 'Spleen', UPPER_ABDOMEN, 600),
  organ('pancreas', 'pancreas', 'partof', [['FJ1895', 'Pancreas']], 'FMA7198', 'Pancreas', UPPER_ABDOMEN, 800),
  organ('kidney_left', 'kidneys', 'partof', [['FJ3145', 'Left kidney']], 'FMA7205', 'Left kidney', UPPER_ABDOMEN, 800),
  organ('kidney_right', 'kidneys', 'partof', [['FJ3147', 'Right kidney']], 'FMA7204', 'Right kidney', UPPER_ABDOMEN, 800),
  organ('duodenum', 'smallIntestine', 'partof', [['FJ2573', 'Duodenum']], 'FMA7206', 'Duodenum', UPPER_ABDOMEN, 600),
  organ('jejunum', 'smallIntestine', 'bp3', [['FMA7207', 'jejunum']], 'FMA7207', 'jejunum', ABDOMEN, 2500),
  organ('ileum', 'smallIntestine', 'bp3', [['FMA7208', 'ileum']], 'FMA7208', 'ileum', ABDOMEN, 2500),
  organ('colon_ascending', 'largeIntestine', 'partof', [['FJ2566', 'Ascending colon']], 'FMA14545', 'Ascending colon', ABDOMEN, 1000),
  organ('colon_transverse', 'largeIntestine', 'partof', [['FJ2572', 'Transverse colon']], 'FMA14546', 'Transverse colon', ABDOMEN, 1000),
  organ('colon_descending', 'largeIntestine', 'partof', [['FJ2567', 'Descending colon']], 'FMA14547', 'Descending colon', ABDOMEN, 1000),
  organ('rectum', 'largeIntestine', 'partof', [['FJ2571', 'Rectum']], 'FMA14544', 'Rectum', ['pelvis', 'lumbar'], 600),
  // the pelvis (BodyParts3D is one man: no uterus or ovaries in it, 4.0 or 3.0)
  organ('bladder', 'bladder', 'partof', [['FJ3149', 'Urinary bladder']], 'FMA15900', 'Urinary bladder', ['pelvis'], 400),
  organ('prostate', 'prostate', 'partof', [['FJ3139', 'Prostate']], 'FMA9600', 'Prostate', ['pelvis'], 300, undefined, { sex: 'male' }),
  // the great vessels and the gallbladder, BodyParts3D 4.0 (the GPT session's selection)
  organ('aorta', 'aorta', 'partof', [['FJ3413', 'Ascending aorta'], ['FJ3411', 'Arch of aorta'], ['FJ1931', 'Descending thoracic aorta'], ['FJ1932', 'Abdominal aorta']], 'FMA3734', 'Aorta', ['thorax', 'lumbar'], 1200),
  organ('vena_cava', 'venaCava', 'partof', [['FJ3645', 'Superior vena cava'], ['FJ3441', 'Inferior vena cava'], ['FJ3659', 'Inferior vena cava']], 'FMA4720', 'Venae cavae', ['thorax', 'lumbar'], 700),
  organ('pulmonary_arteries', 'pulmonaryArteries', 'partof', [['FJ2966', 'Pulmonary trunk'], ['FJ2924', 'Left pulmonary artery'], ['FJ3019', 'Right pulmonary artery']], 'FMA8612', 'Pulmonary trunk and arteries', CHEST, 500),
  organ('pulmonary_veins', 'pulmonaryVeins', 'partof', [['FJ2933', 'Left superior pulmonary vein'], ['FJ2955', 'Left inferior pulmonary vein'], ['FJ3020', 'Right superior pulmonary vein'], ['FJ3040', 'Right inferior pulmonary vein']], 'FMA49911', 'Pulmonary veins', CHEST, 400),
  organ('gallbladder', 'gallbladder', 'partof', [['FJ2817', 'Gallbladder']], 'FMA7202', 'Gallbladder', UPPER_ABDOMEN, 300),
  // the spinal cord, C1 to the conus, HRA (VH_M_Spinal_Cord): its 31 segments are one piece
  organ('spinal_cord', 'spinalCord', 'hra', [['VH_M_*', 'spinal cord segments']], 'FMA7647', 'Spinal cord', ['lumbar', 'thorax', 'neck'], 1200, undefined, { hra: { file: 'spinal-cord', by: 'vertebrae' } }),
  // the female pelvis, HRA (VH_F_United): the uterus by its two walls (closed surfaces, the corpus; the cervix is open in the source), the ovaries, the tubes and the vagina
  organ('uterus', 'uterus', 'hra', [['VH_F_anterior_wall_of_uterus', 'Anterior wall of uterus'], ['VH_F_posterior_wall_of_uterus', 'Posterior wall of uterus']], 'FMA17558', 'Uterus', ['pelvis'], 800, undefined, FEMALE),
  organ('ovary_left', 'ovaries', 'hra', [['VH_F_left_ovary', 'Left ovary']], 'FMA7214', 'Left ovary', ['pelvis'], 200, undefined, FEMALE),
  organ('ovary_right', 'ovaries', 'hra', [['VH_F_right_ovary', 'Right ovary']], 'FMA7213', 'Right ovary', ['pelvis'], 200, undefined, FEMALE),
  organ('uterine_tubes', 'uterineTubes', 'hra', [['VH_F_ampulla_of_uterine_tube_L', 'Ampulla of left uterine tube'], ['VH_F_isthmus_of_fallopian_tube_L', 'Isthmus of left uterine tube'], ['VH_F_ampulla_of_uterine_tube_R', 'Ampulla of right uterine tube'], ['VH_F_isthmus_of_fallopian_tube_R', 'Isthmus of right uterine tube']], 'FMA18245', 'Uterine tubes', ['pelvis'], 600, undefined, FEMALE),
  organ('vagina', 'vagina', 'hra', [['VH_F_vagina', 'vagina']], 'FMA19949', 'Vagina', ['pelvis'], 400, undefined, FEMALE),
]

/** The axial bones both 3.0 and 4.0 have, that bring 3.0's organs into 4.0: the ribs, the sternum, the spine and the pelvis, without the limbs and the shoulder girdle. */
export const ALIGN_ORGAN_BONES: readonly (readonly [string, string, string])[] = ALIGN_BONES.trunk.filter(([, , part]) => !/^(clavicle|scapula|humerus)$/.test(part))

/**
 * The organs above the level does not draw yet: the kit has no colour, no place in the organ ledger and no reviewed print of them. The generator measures the ones it draws only.
 */
const NOT_DRAWN: ReadonlySet<string> = new Set(['aorta', 'vena_cava', 'pulmonary_arteries', 'pulmonary_veins', 'gallbladder', 'spinal_cord', 'uterus', 'ovary_left', 'ovary_right', 'uterine_tubes', 'vagina'])
export const DRAWN_ORGANS: readonly OrganPart[] = ORGANS.filter((part) => !NOT_DRAWN.has(part.id))
