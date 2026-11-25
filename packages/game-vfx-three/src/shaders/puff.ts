import { GL_NOISE } from './noise'

/**
 * The puff shader of the Lab (L130-192), its colours kept: the five-band heat ramp of the fire, the soot's floor of albedo and its sky rim, the glow of the blast.
 * What changed is the shape: the Lab drew a faceted, opaque icosahedron per puff, and a blast's smoke read as a grey rock in the air. A puff is a soft card turned
 * to the camera now: a round body lit as the dome it stands for, its edge broken by noise and fading to nothing, and the whole puff thinning as it ages, so the
 * puffs that grow, rise and fade overlap into a cloud.
 */
export const PUFF_VERTEX = `${GL_NOISE}
attribute vec4 aP;attribute vec4 aD;attribute vec3 aC;
varying vec3 vWP;varying vec2 vUv;varying vec4 vD;varying vec3 vC;varying vec3 vRight;varying vec3 vUp;varying vec3 vBack;
void main(){
  float s=aD.z;
  float a=s*6.2831;float c=cos(a),si=sin(a);
  vec2 q=mat2(c,-si,si,c)*position.xy;
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
  vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
  vRight=right;vUp=up;vBack=cross(right,up);
  vUv=position.xy;
  vec3 wp=aP.xyz+(right*q.x+up*q.y)*aP.w*1.25;
  vWP=wp;vD=aD;vC=aC;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.0);
}`

export const PUFF_FRAGMENT = `${GL_NOISE}
uniform vec3 uLight;uniform vec3 uSky;uniform vec3 uGround;uniform vec3 uGlowPos;uniform vec3 uGlowCol;uniform float uGlowI;
varying vec3 vWP;varying vec2 vUv;varying vec4 vD;varying vec3 vC;varying vec3 vRight;varying vec3 vUp;varying vec3 vBack;
vec3 L(vec3 c){return pow(c,vec3(2.2));}
vec3 ramp(float h){
  vec3 c0=L(vec3(.36,.07,.03)),c1=L(vec3(.76,.21,.1)),c2=L(vec3(1.,.54,.16)),c3=L(vec3(1.,.83,.42)),c4=L(vec3(1.,.96,.84));
  if(h<.25)return mix(c0,c1,h/.25);
  if(h<.5)return mix(c1,c2,(h-.25)/.25);
  if(h<.8)return mix(c2,c3,(h-.5)/.3);
  return mix(c3,c4,clamp((h-.8)/.4,0.,1.));
}
void main(){
  float age=vD.x,heat=vD.y,kind=vD.w;
  float r=length(vUv);
  // a billowed edge: the noise pushes the rim in and out round the puff, and the body thins from its middle to its edge
  float n=vn(vec3(vUv*1.7,vD.z*13.0+age*.6));
  float edge=.62+.3*n;
  float body=1.-smoothstep(edge*.35,edge,r);
  if(body<=.003)discard;
  // the dome the card stands for, for its light
  vec2 u=vUv/max(edge,.2);
  vec3 N=normalize(vRight*u.x+vUp*u.y+vBack*sqrt(max(0.,1.-min(dot(u,u),1.))));
  float lam=max(dot(N,uLight),0.);
  float dark=1.-smoothstep(.02,.12,dot(vC,vec3(.2126,.7152,.0722)));
  vec3 alb=max(vC,vec3(.055)*dark);
  vec3 col=alb*(vec3(.5,.56,.7)*(.45+.6*lam)+vec3(.2,.19,.18)+uGround*(.4-.4*N.y));
  col+=dark*(1.-body)*(uSky*.6+alb);
  vec3 tg=uGlowPos-vWP;float dg=length(tg)+.001;
  float gi=uGlowI/(1.+dg*dg*.05)*(.3+.7*max(dot(N,tg/dg),0.));
  col+=uGlowCol*gi*alb*1.6;
  float h=heat*(.72+.56*n)*(1.-.5*r);
  if(h>.05){
    vec3 fc=ramp(clamp(h,0.,1.2))*(1.1+3.1*h);
    col=mix(col,fc,smoothstep(.04,.2,h));
  }
  if(kind>2.5&&kind<3.5){col+=vec3(.02,.025,.03);}
  // thinner as it ages, the fire's core denser than its smoke
  float alpha=body*(1.-smoothstep(.45,1.,age))*mix(.85,1.,smoothstep(.05,.3,h));
  gl_FragColor=vec4(col,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
