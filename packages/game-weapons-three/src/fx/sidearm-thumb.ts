import type * as THREE_NS from 'three'

/**
 * How the support hand comes to a small part of a handgun with its thumb while the other hand holds the gun, the gun in a right hand: the way its fingers point, the way its back faces and
 * where the middle of its palm is from the end of the thumb, metres, in the gun's frame. Each was searched for over every handgun it serves with the arm coming to it frame by frame from the grip (`createArmIk`) and the gun before the chest,
 * where both cameras have it for this: the wrist inside its range, the thumb at most 3 mm short, nothing of the hand inside the gun or the other hand, no finger before the muzzle or over the sights.
 */
const POSES = {
  /** The hammer of a pistol, behind its slide. */
  hammer: { fingers: [0.132, 0.931, -0.341], back: [-0.901, -0.03, -0.433], palm: [-0.035, -0.068, -0.095] },
  /** The spur of a revolver's hammer. */
  spur: { fingers: [0.198, 0.854, -0.481], back: [-0.896, -0.041, -0.442], palm: [-0.039, -0.087, -0.067] },
  /** A lever at the back of the gun, on the hand's own side; on the far one, the thumb hooked over the back of the slide; one ahead, by the trigger. */
  near: { fingers: [0.935, 0.335, 0.113], back: [-0.082, 0.516, -0.852], palm: [0.009, -0.056, -0.09] },
  across: { fingers: [0.83, 0.088, 0.551], back: [-0.338, 0.865, 0.371], palm: [-0.043, 0.078, -0.044] },
  ahead: { fingers: [0.159, 0.964, -0.212], back: [-0.975, 0.12, -0.184], palm: [-0.053, -0.055, -0.093] },
  /** The switch of a light under the barrel, ahead of the trigger guard. */
  rail: { fingers: [0.159, 0.964, -0.212], back: [-0.975, 0.12, -0.184], palm: [-0.053, -0.055, -0.093] },
} as const satisfies Record<string, { readonly fingers: Triple; readonly back: Triple; readonly palm: Triple }>
type Triple = readonly [number, number, number]
export type ThumbHold = { readonly offset: THREE_NS.Vector3; readonly quaternion: THREE_NS.Quaternion }

/** The support hand's hold for its thumb to end at `at`, in the model's frame; `side`: the hand that holds the gun. */
export const thumbHoldOf = (THREE: typeof THREE_NS, at: THREE_NS.Vector3, pose: keyof typeof POSES, side: 'R' | 'L'): ThumbHold => {
  const { fingers, back, palm } = POSES[pose]
  const placed = ([x, y, z]: Triple): THREE_NS.Vector3 => new THREE.Vector3(x, y, side === 'R' ? z : -z)
  const x = placed(fingers).normalize()
  const up = placed(back)
  const y = up.addScaledVector(x, -up.dot(x)).normalize()
  return { offset: placed(palm).add(at), quaternion: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y))) }
}
