// Board-only looks. Each is a fragment body on the engine's PRELUDE, so behaviour is identical.
import { AURORA, PEARL } from "../../src/kd/orb/engine";

const COLS = `
const vec3 LILAC = vec3(0.80, 0.76, 0.96);
const vec3 BLUE = vec3(0.60, 0.70, 0.96);
const vec3 DEEP = vec3(0.36, 0.46, 0.86);
const vec3 MINT = vec3(0.72, 0.92, 0.88);
`;

const MILK = COLS + `
void main(){
  Ball b = ball();
  vec3 c = vec3(1.);
  if (b.l < b.r + 0.02) {
    float t = uDrift*0.16;
    vec2 q = react(b.u*(1. + 0.5*(1. - b.n.z)), b)*1.3 + uSeed*3.;
    vec2 w = vec2(fbm(q + vec2(0., t)), fbm(q + vec2(5.2, 1.3) - t));
    vec2 w2 = vec2(fbm(q + 2.6*w + vec2(1.7, 9.2) + t*1.3), fbm(q + 2.6*w + vec2(8.3, 2.8) - t*0.7));
    float f = fbm(q + (2.8 + 1.5*uBands.x + uThink)*w2);
    c = vec3(0.958, 0.962, 0.972);
    c = mix(c, LILAC, smoothstep(0.4, 0.72, f)*0.85);
    c = mix(c, BLUE, smoothstep(0.5, 0.85, w2.x)*smoothstep(0.35, 0.7, f)*0.7);
    c = mix(c, DEEP, smoothstep(0.66, 0.9, f)*0.45);
    c = mix(c, vec3(1.), (1. - smoothstep(0., 0.03, abs(f - 0.6)))*0.5);
    c = mix(c, irid(f + 0.2*b.u.x), 0.15);
    c += pow(max(dot(b.n, lightDir()), 0.), 40.)*0.4;
    c = mix(c, vec3(1.), b.fres*0.75);
    c -= 0.05*smoothstep(0.3, 1., -b.u.y)*(1. - b.fres);
  }
  gl_FragColor = compose(c, b, vec3(1.));
}`;

const FILM = COLS + `
void main(){
  Ball b = ball();
  vec3 c = vec3(1.);
  if (b.l < b.r + 0.02) {
    float t = uDrift*0.22;
    vec2 q = react(b.u, b);
    float ang = (1.2 + 1.8*uThink)*(1. - length(q))*sin(t*0.7) + t*0.3;
    q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang))*q;
    float th = fbm(q*1.6 + vec2(t, -t*0.6)) + 0.55*(1. - b.n.z) + 0.35*q.y + 0.25*uBands.y;
    vec3 film = 0.5 + 0.5*cos(6.28318*(th*1.6 + vec3(0.0, 0.33, 0.67)));
    film = mix(mix(vec3(0.97), film, 0.3), LILAC, 0.3);
    c = mix(vec3(0.965, 0.97, 0.98), film, 0.45 + 0.45*b.fres);
    c += 0.08*smoothstep(0.6, 1., sin(th*18.))*(0.4 + 0.6*b.fres);
    c += pow(max(dot(b.n, lightDir()), 0.), 60.)*0.6;
    c += 0.12*smoothstep(0.2, 0., length(b.u - vec2(0.42, -0.45)));
    c = mix(c, vec3(1.), b.fres*0.55);
  }
  gl_FragColor = compose(c, b, vec3(0.95, 0.95, 1.));
}`;


const DUST = COLS + `
float dust(vec2 q, float scale, float seed){
  vec2 g = q*scale, id = floor(g), f = fract(g);
  float m = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y));
    vec2 h = vec2(hash(id + o + seed), hash(id + o + seed + 17.3));
    vec2 pt = o + 0.5 + 0.38*sin(uTime*(0.5 + h)*1.2 + h*6.283);
    float s = 0.08 + 0.1*h.x;
    m += smoothstep(s, 0., length(f - pt))*step(0.35, h.y);
  }
  return m;
}
void main(){
  Ball b = ball();
  float t = uDrift*0.2;
  vec2 q = react(b.p/(0.8*uScale), b);
  float d = length(q);
  float dots = 0.;
  if (d < 1.45) {
    float swirl = t*(1.5 + 2.5*uThink)/(0.4 + d);
    for (int i = 0; i < 3; i++) {
      float fi = float(i), ang = swirl*(1. - 0.25*fi);
      vec2 r = mat2(cos(ang), -sin(ang), sin(ang), cos(ang))*q;
      r *= 1. + 0.15*fi - 0.08*uLevel*sin(d*9. - uPulse*6.283);
      dots += dust(r, 7. + 4.*fi, fi*11.)*(1. - 0.25*fi);
    }
  }
  dots = clamp(dots, 0., 1.);
  vec3 c = mix(vec3(0.82, 0.80, 0.96), vec3(0.58, 0.66, 0.94), smoothstep(-1., 1., -b.u.y + 0.3*b.u.x));
  c = mix(c, vec3(0.95), smoothstep(0.3, 0.8, fbm(q*1.5 + t))*0.6);
  c = mix(c, irid(0.2*b.u.x - 0.3*b.u.y + 0.5), 0.15);
  c = mix(c, vec3(1.), dots);
  c += pow(max(dot(b.n, lightDir()), 0.), 40.)*0.3;
  c = mix(c, vec3(1.), b.fres*0.7);
  vec4 o = compose(c, b, vec3(1.));
  float shed = dots*(1. - b.a)*smoothstep(1.4, 1.02, d)*(0.25 + 0.7*uLevel + 0.6*uThink + 0.4*uInput);
  gl_FragColor = o + vec4(BLUE*shed, shed)*(1. - o.a);
}`;

const SATIN = COLS + `
float silk(vec2 q, float t){
  return sin(q.x*2.2 + q.y*1.1 + t + 1.5*fbm(q*1.2 + t*0.3))
    + 0.6*sin(-q.x*1.4 + q.y*3.1 - t*1.3 + uSeed*6.)
    + 0.35*(1. + uBands.y)*sin(q.x*4.7 - q.y*2.3 + t*1.7);
}
void main(){
  Ball b = ball();
  vec3 c = vec3(1.);
  if (b.l < b.r + 0.02) {
    float t = uDrift*0.2*(1. + 0.6*uThink);
    vec2 q = react(b.u*(1. + 0.4*(1. - b.n.z)), b);
    float h = silk(q, t);
    float hx = silk(q + vec2(0.01, 0.), t) - h, hy = silk(q + vec2(0., 0.01), t) - h;
    float k = 0.5 + 0.5*dot(normalize(vec3(-hx, -hy, 0.035)), normalize(vec3(-0.4, 0.6, 0.7)));
    c = mix(vec3(0.66, 0.64, 0.93), vec3(0.84, 0.87, 0.985), smoothstep(0.1, 0.6, k));
    c = mix(c, vec3(0.985), smoothstep(0.55, 1., k));
    c = mix(c, BLUE, smoothstep(0.7, 1.4, h)*0.35);
    c = mix(c, irid(h*0.2 + 0.5), 0.12);
    c += pow(max(dot(b.n, lightDir()), 0.), 40.)*0.3;
    c = mix(c, vec3(1.), b.fres*0.7);
    c -= 0.05*smoothstep(0.3, 1., -b.u.y)*(1. - b.fres);
  }
  gl_FragColor = compose(c, b, vec3(1.));
}`;

export const VARIANTS = [
  { id: "S1", name: "Pearl ribbon", note: "Today's orb on the new engine. Milky glass with a lilac-blue ribbon of light.", shader: PEARL },
  { id: "S4", name: "Aurora", note: "A glass ball with soft curtains of lilac, blue and mint inside.", shader: AURORA },
];
// Cut in round 1: S2 Milk ink, S3 Soap film, S5 Pearl dust, S6 Satin (shaders below, unused).
void [MILK, FILM, DUST, SATIN];
