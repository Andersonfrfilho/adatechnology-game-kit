/** How far the neck bends the head forward at most, radians: the cervical spine's flexion range (about 50°, the clinical range of motion of a healthy adult neck). */
export const NECK_FLEXION_MAX = (50 * Math.PI) / 180

/**
 * How far the neck bends the head forward for a view `down` radians below the horizon: a person looking down at their own body bends the neck in step with
 * the look, none of it looking level or up (the eye stays where it is), all of the neck's range looking straight down at the feet. The bend turns the head
 * and the eye about the base of the neck, which brings the eye out past the chest.
 */
export const neckBendFor = (down: number): number => (down <= 0 ? 0 : NECK_FLEXION_MAX * Math.min(1, down / (Math.PI / 2)))

/** How far the back bends forward at most to look at the feet, radians (a person looking straight down bows the spine some 20 degrees on top of the neck). */
export const TRUNK_FLEXION_MAX = (20 * Math.PI) / 180
/** The view below which the back stays straight, radians below the horizon: a look at what is in the hands or on a table is the neck's alone. */
export const TRUNK_BOW_FROM = 0.8

/**
 * How far the trunk bows for a view `down` radians below the horizon: none until the view drops toward the feet, then in step with it. It brings the eye out past the
 * belly, so the thighs and the feet show past it instead of hiding behind the chest.
 */
export const trunkBowFor = (down: number): number => (down <= TRUNK_BOW_FROM ? 0 : TRUNK_FLEXION_MAX * Math.min(1, (down - TRUNK_BOW_FROM) / (Math.PI / 2 - TRUNK_BOW_FROM)))
