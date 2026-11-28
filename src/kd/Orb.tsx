import { useEffect, useRef } from "react";

// The Kaido AI sphere: a milky glass ball with a fresnel rim, an iridescent wash and a lilac-blue ribbon.
// One WebGL context for the whole page, drawn into every mounted <Orb> canvas each frame.

const FS = `
precision highp float;
uniform vec2 R; uniform float T;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
vec3 irid(float t){ return 0.78 + 0.22*cos(6.28318*(t + vec3(0.0, 0.33, 0.67))); }
float ribbon(vec2 q, float t, float off){
  float w = 0.11*sin(q.x*2.1 + t + off) + 0.05*sin(q.x*4.3 - t*1.3 + off*2.) + 0.025*sin(q.x*8.7 + t*.8);
  float th = 0.045 + 0.13*pow(abs(q.x), 1.4);
  float d = (q.y - w) / th;
  return exp(-d*d*1.7);
}
void main(){
  vec2 p = (gl_FragCoord.xy*2. - R) / R.y;
  float t = T*0.32;
  float r = 0.80 + 0.006*sin(T*1.1);
  float l = length(p);
  vec4 col = vec4(0.);
  if (l < r + 0.01) {
    vec2 u = p / r;
    vec3 n = vec3(u, sqrt(max(0., 1. - dot(u,u))));
    float fres = pow(1. - n.z, 2.2);
    vec2 q = u * (1. + 0.45*(1. - n.z));
    q += 0.04*vec2(noise(q*2.5 + t), noise(q*2.5 - t + 7.)) - 0.02;
    vec3 base = vec3(0.955, 0.962, 0.968);
    base = mix(base, irid(0.15*q.x - 0.25*q.y + 0.08*sin(t) + 0.55), 0.35 + 0.25*(1. - n.z));
    base = mix(base, vec3(0.90, 0.96, 0.80), smoothstep(0.0, -0.9, q.y)*0.45);
    base = mix(base, vec3(0.84, 0.95, 0.93), smoothstep(0.3, 1.1, q.y - q.x)*0.30);
    float b1 = ribbon(q, t, 0.0);
    float b2 = ribbon(q*vec2(1.,1.15) + vec2(0.,0.05), t*1.2, 1.7);
    vec3 lilac = vec3(0.80, 0.76, 0.96), blue = vec3(0.60, 0.70, 0.96), deep = vec3(0.36, 0.46, 0.86);
    vec3 band = mix(lilac, blue, smoothstep(-0.9, 0.9, q.x + 0.2*sin(t)));
    base = mix(base, band, b1*0.85);
    base = mix(base, mix(blue, vec3(0.92,0.9,1.), 0.4), b2*0.35);
    float streak = ribbon(q*vec2(1.,3.2) + vec2(0., 0.02), t, 0.3) * smoothstep(-0.3, 0.6, q.x) * smoothstep(1.0, 0.5, q.x);
    base = mix(base, deep, streak*0.55);
    float sp = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.), 36.);
    base += sp*0.35;
    base = mix(base, vec3(1.), fres*0.8);
    base -= 0.06*smoothstep(0.3, 1.0, -u.y)*(1.-fres);
    float a = smoothstep(r + 0.006, r - 0.006, l);
    col = vec4(base*a, a);
  }
  float g = smoothstep(1.0, 0.0, (l - r)/0.18) * step(r, l) * 0.35;
  col += vec4(vec3(g), g) * (1. - col.a);
  gl_FragColor = col;
}`;

const SIZE = 560;
type Renderer = { draw: (ms: number) => void; canvas: HTMLCanvasElement } | null;
let renderer: Renderer | undefined;
const targets = new Set<HTMLCanvasElement>();
let raf = 0;

function makeRenderer(): Renderer {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const v = sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}");
  const f = sh(gl.FRAGMENT_SHADER, FS);
  if (!v || !f) return null;
  const pr = gl.createProgram()!;
  gl.attachShader(pr, v);
  gl.attachShader(pr, f);
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uT = gl.getUniformLocation(pr, "T");
  gl.viewport(0, 0, SIZE, SIZE);
  gl.uniform2f(gl.getUniformLocation(pr, "R"), SIZE, SIZE);
  return {
    canvas,
    draw(ms) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uT, ms / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

// Still CSS-like sphere when WebGL is off.
function fallback(c: HTMLCanvasElement) {
  const x = c.getContext("2d")!, w = c.width, r = w * 0.4;
  const g = x.createRadialGradient(w * 0.42, w * 0.4, r * 0.1, w / 2, w / 2, r);
  g.addColorStop(0, "#f6f7f8");
  g.addColorStop(0.55, "#dfe6f5");
  g.addColorStop(0.8, "#cfd8f2");
  g.addColorStop(1, "#ffffff");
  x.fillStyle = g;
  x.beginPath();
  x.arc(w / 2, w / 2, r, 0, 7);
  x.fill();
}

function paint(ms: number) {
  if (!renderer) return;
  renderer.draw(ms + 4200);
  for (const c of targets) {
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, c.width, c.height);
    x.drawImage(renderer.canvas, 0, 0, c.width, c.height);
  }
}

function loop(ms: number) {
  paint(ms);
  raf = targets.size ? requestAnimationFrame(loop) : 0;
}

export default function Orb({ size, className = "", label }: { size: number; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    if (renderer === undefined) renderer = makeRenderer();
    if (!renderer) return fallback(c);
    targets.add(c);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) paint(0);
    else if (!raf) raf = requestAnimationFrame(loop);
    return () => {
      targets.delete(c);
    };
  }, []);
  // A resized canvas is blank until drawn: with reduced motion nothing redraws it.
  useEffect(() => {
    if (renderer && matchMedia("(prefers-reduced-motion: reduce)").matches) paint(0);
  }, [size]);
  const px = size * 2; // ponytail: fixed 2x so SSR and the client agree; sharp on retina, fine elsewhere
  return (
    <canvas
      ref={ref}
      width={px}
      height={px}
      style={{ width: size, height: size }}
      className={`block shrink-0 ${className}`}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    />
  );
}
