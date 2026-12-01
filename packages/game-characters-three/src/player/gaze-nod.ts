/** How far the neck bends the head forward at most, radians: the cervical spine's flexion range (about 50°, the clinical range of motion of a healthy adult neck). */
export const NECK_FLEXION_MAX = (50 * Math.PI) / 180

/**
 * How far the neck bends the head forward for a view `down` radians below the horizon: a person looking down at their own body bends the neck in step with
 * the look, none of it looking level or up (the eye stays where it is), all of the neck's range looking straight down at the feet. The bend turns the head
 * and the eye about the base of the neck, which brings the eye out past the chest.
 */
export const neckBendFor = (down: number): number => (down <= 0 ? 0 : NECK_FLEXION_MAX * Math.min(1, down / (Math.PI / 2)))
