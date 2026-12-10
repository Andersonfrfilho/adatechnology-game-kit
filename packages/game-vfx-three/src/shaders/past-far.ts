/**
 * Holds what lies past the far plane (the world's draw distance) just inside it instead of clipping it: a flash, a smoke ball or a tracer in the sky still draws
 * however far it is (the sky dome draws first, without depth, so it lands over the sky and behind anything of the world nearer). Goes right after `gl_Position`.
 */
export const KEEP_PAST_FAR = 'gl_Position.z=min(gl_Position.z,gl_Position.w*0.99999);'
