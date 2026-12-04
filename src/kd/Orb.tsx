import { useEffect, useRef } from "react";
import type { LevelSource } from "./orb/audio";
import { AURORA, mountOrb, PEARL, type OrbHandle, type OrbState } from "./orb/engine";

// The Kaido AI sphere: a milky glass ball with a fresnel rim, an iridescent wash and a lilac-blue ribbon.
// Engine (states, voice, touch, one shared WebGL context) in ./orb/engine.ts.

export type { OrbState };

// Skins (board S1 and S4): same behaviour, different shader. The switcher that sat on /ask is gone (its spot holds the
// voice switch now, owner 2026-12-01); the skin last picked on a device stays.
const LOOKS = { S1: PEARL, S4: AURORA } as const;
type Look = keyof typeof LOOKS;
let look: Look = "S1";
try {
  const saved = typeof window === "undefined" ? null : localStorage.getItem("orb-look");
  if (saved && saved in LOOKS) look = saved as Look;
} catch {
  // no storage (private mode): keep the default look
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
    const h = (orb.current = mountOrb(c, { state, voice, touch, shader: LOOKS[look] }));
    if (!h) fallback(c);
    return () => h?.destroy();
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
