/*!
 * Voice orb by UV · https://github.com/imuvrays1/voice-orb
 * Copyright (c) 2026 UV · MIT License (see LICENSE). Keep this notice in copies.
 */

// The Kaido orb engine, framework-free. Adapted from Voice orb by UV: eased state targets,
// a drift clock instead of raw time, one shared WebGL context drawing every orb into its own
// canvas, drawing only on-screen and moving orbs, reduced motion, context loss. Added for Kaido:
// touch (the blob leans toward the finger, a tap sends a ripple) and the living outline.

import type { Bands, LevelSource } from "./audio";

export type OrbState = "idle" | "listening" | "thinking" | "talking";

export interface OrbOptions {
  /** A fragment shader body built on PRELUDE (see PEARL). */
  shader: string;
  state: OrbState;
  /** Read while listening (the user's mic) and talking (the agent's voice). */
  voice: LevelSource | null;
  /** Lean toward the pointer and ripple on tap. Blocks scrolling that starts on the orb. */
  touch: boolean;
  seed: number;
}

export interface OrbHandle {
  set(o: Partial<OrbOptions>): void;
  destroy(): void;
}

// Each state is a set of targets the orb eases toward, so a change of state is a transition, never a cut.
// speed: drift rate. think: rim highlight and swirl. scale: ball size in its frame.
const TARGETS: Record<OrbState, { speed: number; think: number; scale: number }> = {
  idle: { speed: 1, think: 0, scale: 1 },
  listening: { speed: 1.4, think: 0, scale: 0.98 },
  thinking: { speed: 2.6, think: 1, scale: 0.95 },
  talking: { speed: 2.2, think: 0, scale: 0.95 },
};
const EASE = 4;
const ATTACK = 24;
const RELEASE = 7;

/* Shared GLSL (ES 1.00): uniforms, noise, the living outline, touch and voice reactions, compose. */
export const PRELUDE = `
precision highp float;
uniform vec2 uRes;
uniform float uTime, uDrift, uPulse, uLevel, uInput, uThink, uScale, uSeed;
uniform vec4 uBands;   // bass, low mid, high mid, treble 0..1
uniform vec3 uPtr;     // pointer in orb space (-1..1), z presence 0..1
uniform vec3 uTap;     // last tap in orb space, z seconds since it
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=mat2(.8,.6,-.6,.8)*p*2.03+17.1; a*=.5; } return v; }
vec3 irid(float t){ return 0.78 + 0.22*cos(6.28318*(t + vec3(0.0, 0.33, 0.67))); }
float tapRing(vec2 p){ float d=length(p-uTap.xy)-uTap.z*1.5; return exp(-d*d*90.)*exp(-uTap.z*2.4); }
// The outline: a slow wobble that grows when thinking, talking and listening, a lean toward the pointer, the tap's ring.
float orbRadius(vec2 p){
  float a = atan(p.y, p.x);
  float live = 0.004 + 0.02*uThink + 0.05*uLevel + 0.03*uInput;
  float r = 0.80*uScale + 0.006*sin(uTime*1.1);
  r += live*(0.55*sin(2.*a + uDrift*0.9 + uSeed*6.283) + 0.35*sin(3.*a - uDrift*1.3) + 0.25*(0.4+uBands.z)*sin(5.*a + uDrift*2.1));
  float pl = length(uPtr.xy);
  r += 0.06*uPtr.z*smoothstep(0.1, 0.9, pl)*pow(max(dot(p/max(length(p),1e-4), uPtr.xy/max(pl,1e-4)), 0.), 4.);
  return r + 0.02*tapRing(p);
}
struct Ball { vec2 p; vec2 u; vec3 n; float r; float l; float fres; float a; };
Ball ball(){
  Ball b;
  b.p = (gl_FragCoord.xy*2. - uRes) / uRes.y;
  b.l = length(b.p);
  b.r = orbRadius(b.p);
  b.u = b.p / b.r;
  b.n = vec3(b.u, sqrt(max(0., 1. - dot(b.u, b.u))));
  b.fres = pow(1. - b.n.z, 2.2);
  float aa = 3. / uRes.y;
  b.a = smoothstep(b.r + aa, b.r - aa, b.l);
  return b;
}
// Pattern coordinates react: gather under the finger, ring outward with the voice, draw in while listening, ripple on tap.
vec2 react(vec2 q, Ball b){
  vec2 dp = b.p - uPtr.xy;
  q -= 0.35*uPtr.z*dp*exp(-dot(dp,dp)*4.);
  float d = length(b.u);
  vec2 dir = b.u / max(d, 1e-3);
  q += dir*(0.04*uLevel*sin(d*11. - uPulse*6.283) - 0.06*uInput*d);
  vec2 dt = b.p - uTap.xy;
  return q + dt/max(length(dt),1e-3)*0.06*tapRing(b.p);
}
vec3 lightDir(){ return normalize(vec3(mix(vec2(-0.45, 0.55), uPtr.xy, 0.45*uPtr.z), 0.7)); }
// Rim highlight that circles while thinking, the tap ring, the halo; premultiplied out.
vec4 compose(vec3 c, Ball b, vec3 halo){
  vec2 dir = vec2(cos(uTime*2.4), sin(uTime*2.4));
  float arc = pow(max(dot(b.u/max(length(b.u),1e-3), dir), 0.), 10.)*smoothstep(.55, 1., length(b.u));
  c = mix(c, vec3(1.), arc*uThink*0.75);
  c += vec3(0.9, 0.92, 1.)*tapRing(b.p)*0.3;
  vec4 col = vec4(c*b.a, b.a);
  float g = smoothstep(1., 0., (b.l - b.r)/(0.18 + 0.06*uLevel)) * step(b.r, b.l) * (0.35 + 0.35*uLevel + 0.15*uThink);
  return col + vec4(halo*g, g)*(1. - col.a);
}
`;

/** The Kaido pearl: a milky glass ball, fresnel rim, iridescent wash and a lilac-blue ribbon. */
export const PEARL = `
float ribbon(vec2 q, float t, float off, float amp){
  float w = amp*(0.11*sin(q.x*2.1 + t + off) + 0.05*sin(q.x*4.3 - t*1.3 + off*2.)) + 0.025*sin(q.x*8.7 + t*.8);
  float th = 0.045 + 0.13*pow(abs(q.x), 1.4);
  float d = (q.y - w) / th;
  return exp(-d*d*1.7);
}
void main(){
  Ball b = ball();
  vec3 base = vec3(1.);
  if (b.l < b.r + 0.02) {
    float t = uDrift*0.32;
    vec2 u = b.u; vec3 n = b.n;
    vec2 q = react(u * (1. + 0.45*(1. - n.z)), b);
    q += 0.04*vec2(noise(q*2.5 + t), noise(q*2.5 - t + 7.)) - 0.02;
    float amp = 1. + 1.4*uBands.x + 0.6*uInput + 0.5*uThink;
    base = vec3(0.955, 0.962, 0.968);
    base = mix(base, irid(0.15*q.x - 0.25*q.y + 0.08*sin(t) + 0.55), 0.35 + 0.25*(1. - n.z));
    base = mix(base, vec3(0.90, 0.96, 0.80), smoothstep(0.0, -0.9, q.y)*0.45);
    base = mix(base, vec3(0.84, 0.95, 0.93), smoothstep(0.3, 1.1, q.y - q.x)*0.30);
    float b1 = ribbon(q, t, 0.0, amp);
    float b2 = ribbon(q*vec2(1.,1.15) + vec2(0.,0.05), t*1.2, 1.7, amp);
    vec3 lilac = vec3(0.80, 0.76, 0.96), blue = vec3(0.60, 0.70, 0.96), deep = vec3(0.36, 0.46, 0.86);
    vec3 band = mix(lilac, blue, smoothstep(-0.9, 0.9, q.x + 0.2*sin(t)));
    base = mix(base, band, b1*(0.85 + 0.15*uLevel));
    base = mix(base, mix(blue, vec3(0.92,0.9,1.), 0.4), b2*0.35);
    float streak = ribbon(q*vec2(1.,3.2) + vec2(0., 0.02), t, 0.3, amp) * smoothstep(-0.3, 0.6, q.x) * smoothstep(1.0, 0.5, q.x);
    base = mix(base, deep, streak*0.55);
    base += pow(max(dot(n, lightDir()), 0.), 36.)*0.35;
    base = mix(base, vec3(1.), b.fres*0.8);
    base -= 0.06*smoothstep(0.3, 1.0, -u.y)*(1. - b.fres);
  }
  gl_FragColor = compose(base, b, vec3(1.));
}
`;

/** Aurora (board S4): a glass ball with soft curtains of lilac, blue and mint inside. */
export const AURORA = `
const vec3 LILAC = vec3(0.80, 0.76, 0.96);
const vec3 BLUE = vec3(0.60, 0.70, 0.96);
const vec3 DEEP = vec3(0.36, 0.46, 0.86);
const vec3 MINT = vec3(0.72, 0.92, 0.88);
float bandAt(int i){ return i == 0 ? uBands.x : (i == 1 ? uBands.y : uBands.z); }
void main(){
  Ball b = ball();
  vec3 c = vec3(1.);
  if (b.l < b.r + 0.02) {
    float t = uDrift*0.25;
    vec2 q = react(b.u*(1. + 0.35*(1. - b.n.z)), b);
    c = mix(vec3(0.955, 0.96, 0.978), vec3(0.87, 0.89, 0.97), smoothstep(-1., 1., -q.y));
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float x = q.x - 0.38*(fi - 1.) - 0.18*sin(q.y*2.3 + t*(1. + 0.3*fi) + fi*2.1) - 0.08*sin(q.y*5. - t*1.7 + fi);
      float wd = 0.08 + 0.03*fi + 0.07*bandAt(i) + 0.03*uThink;
      float cur = exp(-x*x/(wd*wd))*smoothstep(1., 0.15, abs(q.y + 0.1*sin(q.x*3. + t)));
      cur *= 0.6 + 0.4*noise(vec2(q.x*14., q.y*1.5 - t*2.));
      vec3 col = i == 0 ? LILAC : (i == 1 ? BLUE : MINT);
      c = mix(c, col, cur*0.78);
    }
    c += vec3(0.9, 0.88, 1.)*exp(-dot(q, q)*6.)*(0.12 + 0.35*uLevel + 0.2*uThink + 0.2*uInput);
    c += pow(max(dot(b.n, lightDir()), 0.), 36.)*0.45;
    c = mix(c, vec3(1.), b.fres*0.8);
  }
  gl_FragColor = compose(c, b, vec3(0.93, 0.93, 1.));
}
`;

const UNIFORMS = ["uRes", "uTime", "uDrift", "uPulse", "uLevel", "uInput", "uThink", "uScale", "uSeed", "uBands", "uPtr", "uTap"] as const;
type Program = { program: WebGLProgram; loc: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null> };

interface View {
  canvas: HTMLCanvasElement;
  o: OrbOptions;
  visible: boolean;
  dirty: boolean;
  cur: { time: number; drift: number; pulse: number; speed: number; think: number; scale: number; level: number; input: number; bands: Bands; ptr: [number, number, number]; ptrOn: boolean; tap: [number, number, number] };
}

class Renderer {
  private gl: WebGLRenderingContext;
  private programs = new Map<string, Program>();
  private views = new Set<View>();
  private frameId = 0;
  private last = 0;
  private lost = false;
  private reduce = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(private canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.gl = gl;
    this.reduce.addEventListener("change", () => this.invalidate());
    document.addEventListener("visibilitychange", () => this.wake());
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
      this.programs.clear();
      cancelAnimationFrame(this.frameId);
      this.frameId = 0;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this.setup();
      this.invalidate();
    });
    this.setup();
  }

  private setup() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  private program(fs: string): Program | null {
    const hit = this.programs.get(fs);
    if (hit) return hit;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
      console.error("[orb]", gl.getShaderInfoLog(s));
      return null;
    };
    const v = sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}");
    const f = sh(gl.FRAGMENT_SHADER, PRELUDE + fs);
    if (!v || !f) return null;
    const program = gl.createProgram()!;
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.bindAttribLocation(program, 0, "p");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const loc = {} as Program["loc"];
    for (const u of UNIFORMS) loc[u] = gl.getUniformLocation(program, u);
    const entry = { program, loc };
    this.programs.set(fs, entry);
    return entry;
  }

  add(v: View) {
    this.views.add(v);
    this.wake();
  }
  remove(v: View) {
    this.views.delete(v);
  }
  invalidate() {
    for (const v of this.views) v.dirty = true;
    this.wake();
  }
  wake() {
    if (this.frameId || this.lost || document.hidden) return;
    this.last = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.frameId = 0;
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), 1 / 20); // clamped: no leap after a pause
    this.last = now;
    let again = false;
    for (const v of this.views) {
      if (!v.visible) continue;
      const moving = !this.reduce.matches; // ponytail: every state drifts, so a visible orb always loops; still states would need a live() check
      if (!moving && !v.dirty) continue;
      step(v, moving ? dt : 0);
      if (this.draw(v)) v.dirty = false;
      if (moving) again = true;
    }
    if (again && !document.hidden && !this.lost) this.frameId = requestAnimationFrame(this.tick);
  };

  private draw(v: View): boolean {
    const gl = this.gl;
    const { width: w, height: h } = v.canvas;
    if (this.lost || gl.isContextLost() || !w || !h) return false;
    if (this.canvas.width < w || this.canvas.height < h) {
      this.canvas.width = Math.max(this.canvas.width, w);
      this.canvas.height = Math.max(this.canvas.height, h);
    }
    const p = this.program(v.o.shader);
    if (!p) return false;
    const c = v.cur, L = p.loc;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(p.program);
    gl.uniform2f(L.uRes, w, h);
    gl.uniform1f(L.uTime, c.time);
    gl.uniform1f(L.uDrift, c.drift);
    gl.uniform1f(L.uPulse, c.pulse);
    gl.uniform1f(L.uLevel, c.level);
    gl.uniform1f(L.uInput, c.input);
    gl.uniform1f(L.uThink, c.think);
    gl.uniform1f(L.uScale, c.scale);
    gl.uniform1f(L.uSeed, v.o.seed);
    gl.uniform4f(L.uBands, c.bands[0], c.bands[1], c.bands[2], c.bands[3]);
    gl.uniform3f(L.uPtr, c.ptr[0], c.ptr[1], c.ptr[2]);
    gl.uniform3f(L.uTap, c.tap[0], c.tap[1], c.tap[2]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // The frame sits at GL's bottom left, which is the shared canvas's bottom rows; copied in the same task.
    const x = v.canvas.getContext("2d")!;
    x.clearRect(0, 0, w, h);
    x.drawImage(this.canvas, 0, this.canvas.height - h, w, h, 0, 0, w, h);
    return true;
  }
}

function step(v: View, dt: number) {
  const c = v.cur, t = TARGETS[v.o.state];
  const k = 1 - Math.exp(-dt * EASE);
  c.speed += (t.speed - c.speed) * k;
  c.think += (t.think - c.think) * k;
  // The voice: the user's while listening, the agent's while talking; let go gently otherwise.
  const heard = dt && v.o.voice && (v.o.state === "talking" || v.o.state === "listening") ? v.o.voice.read(dt) : null;
  const talking = v.o.state === "talking";
  const up = 1 - Math.exp(-dt * ATTACK), down = 1 - Math.exp(-dt * RELEASE);
  const follow = (from: number, to: number) => from + (to - from) * (to > from ? up : down);
  for (let i = 0; i < 4; i++) c.bands[i] = follow(c.bands[i], heard ? heard.bands[i] * (talking ? 1 : 0.8) : 0);
  c.level = follow(c.level, heard && talking ? heard.level : 0);
  c.input = follow(c.input, heard && !talking ? heard.level : 0);
  // Drift clock: time scaled by state plus the voice, so speech speeds the field up and silence coasts without a jump.
  c.time += dt;
  c.drift += dt * (c.speed + 0.9 * c.level + 0.6 * c.input);
  c.pulse += dt * (0.22 * c.speed + 1.6 * c.bands[1]);
  const breathe = Math.sin(c.time * 2.4) * 0.012 * c.think;
  const target = t.scale - c.input * 0.05 + c.level * 0.05 + breathe;
  c.scale += (target - c.scale) * (1 - Math.exp(-dt * 9));
  c.ptr[2] += ((c.ptrOn ? 1 : 0) - c.ptr[2]) * (1 - Math.exp(-dt * 6));
  c.tap[2] += dt;
}

let renderer: Renderer | null | undefined;
function getRenderer() {
  if (renderer !== undefined) return renderer;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
  return (renderer = gl ? new Renderer(canvas, gl) : null);
}

/** Draw an orb into `canvas` (its width/height attributes set the resolution). Null where WebGL is missing. */
export function mountOrb(canvas: HTMLCanvasElement, opts: Partial<OrbOptions> = {}): OrbHandle | null {
  const r = getRenderer();
  if (!r) return null;
  const o: OrbOptions = { shader: PEARL, state: "idle", voice: null, touch: false, seed: 0.3, ...opts };
  const t = TARGETS[o.state];
  const v: View = {
    canvas, o, visible: false, dirty: true,
    cur: { time: 4.2, drift: 4.2, pulse: 0, speed: t.speed, think: t.think, scale: t.scale, level: 0, input: 0, bands: [0, 0, 0, 0], ptr: [0, 0, 0], ptrOn: false, tap: [0, 0, 99] },
  };
  const io = new IntersectionObserver(([e]) => {
    v.visible = e.isIntersecting;
    if (v.visible) r.wake();
  });
  io.observe(canvas);
  const toOrb = (e: PointerEvent): [number, number] => {
    const b = canvas.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2];
  };
  const move = (e: PointerEvent) => {
    [v.cur.ptr[0], v.cur.ptr[1]] = toOrb(e);
    v.cur.ptrOn = true;
    v.dirty = true;
    r.wake();
  };
  const leave = () => (v.cur.ptrOn = false);
  const down = (e: PointerEvent) => {
    move(e);
    [v.cur.tap[0], v.cur.tap[1]] = toOrb(e);
    v.cur.tap[2] = 0;
  };
  const touch = (on: boolean) => {
    const f = on ? canvas.addEventListener.bind(canvas) : canvas.removeEventListener.bind(canvas);
    f("pointermove", move as EventListener);
    f("pointerdown", down as EventListener);
    f("pointerleave", leave);
    f("pointercancel", leave);
    canvas.style.touchAction = on ? "none" : "";
  };
  if (o.touch) touch(true);
  r.add(v);
  return {
    set(next) {
      if (next.touch !== undefined && next.touch !== o.touch) touch(next.touch);
      Object.assign(o, next);
      v.dirty = true;
      r.wake();
    },
    destroy() {
      if (o.touch) touch(false);
      io.disconnect();
      r.remove(v);
    },
  };
}
