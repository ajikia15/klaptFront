import { useEffect, useRef } from "react";
import type { LevelSource } from "./orb/audio";
import { AURORA, mountOrb, PEARL, type OrbHandle, type OrbState } from "./orb/engine";

// The Kaido AI sphere: a milky glass ball with a fresnel rim, an iridescent wash and a lilac-blue ribbon.
// Engine (states, voice, touch, one shared WebGL context) in ./orb/engine.ts.

export type { OrbState };

// Skins (board S1 and S4): same behaviour, different shader. The switch shows while a chat (/ask) orb is mounted.
const LOOKS = { S1: PEARL, S4: AURORA } as const;
type Look = keyof typeof LOOKS;
let look: Look = "S1";
try {
  const saved = typeof window === "undefined" ? null : localStorage.getItem("orb-look");
  if (saved && saved in LOOKS) look = saved as Look;
} catch {}
const live = new Set<OrbHandle>();
let chatOrbs = 0;
function skinSwitch(on: boolean) {
  chatOrbs += on ? 1 : -1;
  const el = document.getElementById("orb-look");
  if (el) return void (el.style.display = chatOrbs > 0 ? "flex" : "none");
  if (chatOrbs <= 0) return;
  const box = document.createElement("div");
  box.id = "orb-look";
  box.setAttribute("aria-label", "Orb skin");
  box.setAttribute("role", "group");
  box.style.cssText = "position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:9999;display:flex;gap:2px;padding:3px;border-radius:999px;background:#18181b;font:700 13px system-ui;box-shadow:0 4px 16px #0003";
  for (const k of Object.keys(LOOKS) as Look[]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = k === "S1" ? "S1 Pearl" : "S4 Aurora";
    const paint = () => (b.style.cssText = `border:0;border-radius:999px;padding:6px 12px;cursor:pointer;${look === k ? "background:#fff;color:#18181b" : "background:none;color:#fff"}`);
    paint();
    b.onclick = () => {
      look = k;
      try {
        localStorage.setItem("orb-look", k);
      } catch {}
      for (const h of live) h.set({ shader: LOOKS[k] });
      box.querySelectorAll("button").forEach((x) => (x as HTMLButtonElement & { paint?: () => void }).paint?.());
    };
    Object.assign(b, { paint });
    box.append(b);
  }
  document.body.append(box);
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

export default function Orb({
  size,
  className = "",
  label,
  state = "idle",
  voice = null,
  touch = false,
}: {
  size: number;
  className?: string;
  label?: string;
  /** thinking = generating an answer. */
  state?: OrbState;
  /** The user's mic while listening, the agent's audio while talking. */
  voice?: LevelSource | null;
  /** Leans toward the finger and ripples on tap; blocks scrolling that starts on the orb. */
  touch?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const orb = useRef<OrbHandle | null>(null);
  useEffect(() => {
    const c = ref.current!;
    const chat = location.pathname.startsWith("/ask");
    if (chat) skinSwitch(true);
    const h = (orb.current = mountOrb(c, { state, voice, touch, shader: LOOKS[look] }));
    if (h) live.add(h);
    else fallback(c);
    return () => {
      if (chat) skinSwitch(false);
      if (h) live.delete(h), h.destroy();
    };
    // Mounted once; props flow in through set() below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // A resized canvas is blank until drawn, so size counts as a change too.
  useEffect(() => orb.current?.set({ state, voice, touch }), [state, voice, touch, size]);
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
