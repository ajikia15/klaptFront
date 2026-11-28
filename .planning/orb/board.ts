import { mountOrb, type OrbHandle, type OrbState } from "../../src/kd/orb/engine";
import { AnalyserLevels, SimulatedVoice, type LevelSource } from "../../src/kd/orb/audio";
import { VARIANTS } from "./variants";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const NOTES: Record<OrbState, string> = {
  idle: "Resting on the page. A slow drift.",
  listening: "You are speaking. Your voice draws it in.",
  thinking: "Generating the answer. A light circles the rim and the shape breathes.",
  talking: "It is answering. Its voice pushes rings out and swells the outline.",
};

let state: OrbState = "idle";
let selected = 0;
let analyser: AnalyserNode | null = null;
const orbs: { h: OrbHandle; seed: number }[] = [];

const voiceFor = (seed: number): LevelSource => (analyser ? new AnalyserLevels(analyser) : new SimulatedVoice(seed));

function sized(c: HTMLCanvasElement, h: () => OrbHandle | null) {
  const fit = () => {
    const w = Math.round(c.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2));
    if (w && (c.width !== w || c.height !== w)) {
      c.width = c.height = w;
      h()?.set({});
    }
  };
  fit();
  new ResizeObserver(fit).observe(c);
}

function add(c: HTMLCanvasElement, shader: string, seed: number) {
  let h: OrbHandle | null = null;
  sized(c, () => h);
  h = mountOrb(c, { shader, state, voice: voiceFor(seed), touch: true, seed });
  if (h) orbs.push({ h, seed });
  return h;
}

// Stage
const big = add($<HTMLCanvasElement>("big"), VARIANTS[0].shader, 0.3);

// Grid
const grid = $("grid");
VARIANTS.forEach((v, i) => {
  const card = document.createElement("article");
  card.className = "card";
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", `${v.id} ${v.name}, touch to play with it`);
  canvas.setAttribute("role", "img");
  const pick = document.createElement("button");
  pick.type = "button";
  pick.className = "pick";
  pick.innerHTML = `<span class="id"></span><span class="nm"></span><span class="show">Show large</span>`;
  pick.querySelector(".id")!.textContent = v.id;
  pick.querySelector(".nm")!.textContent = v.name;
  const p = document.createElement("p");
  p.textContent = v.note;
  card.append(canvas, pick, p);
  grid.append(card);
  add(canvas, v.shader, 0.15 + i * 0.13);
  pick.addEventListener("click", () => select(i, true));
});

function select(i: number, scroll = false) {
  selected = i;
  big?.set({ shader: VARIANTS[i].shader });
  $("big-name").textContent = `${VARIANTS[i].id} ${VARIANTS[i].name}`;
  $("big-note").textContent = VARIANTS[i].note;
  grid.querySelectorAll(".card").forEach((c, j) => c.toggleAttribute("data-on", j === selected));
  if (scroll && innerWidth < 720) $("stage").scrollIntoView({ behavior: "smooth", block: "start" });
}

// States
const segs = [...document.querySelectorAll<HTMLButtonElement>(".seg button")];
function setState(s: OrbState) {
  state = s;
  for (const o of orbs) o.h.set({ state: s });
  segs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.state === s)));
  $("state-note").textContent = NOTES[s];
}
let turn: number[] = [];
const stopTurn = () => (turn.forEach(clearTimeout), (turn = []));
segs.forEach((b) => b.addEventListener("click", () => (stopTurn(), setState(b.dataset.state as OrbState))));
$("turn").addEventListener("click", () => {
  stopTurn();
  setState("listening");
  turn = [
    window.setTimeout(() => setState("thinking"), 2600),
    window.setTimeout(() => setState("talking"), 4800),
    window.setTimeout(() => setState("idle"), 10500),
  ];
});

// Your own audio: drives listening and talking instead of the simulated voice.
let ctx: AudioContext | null = null;
let src: AudioBufferSourceNode | null = null;
const fileBtn = $("file-label");
function useVoices() {
  for (const o of orbs) o.h.set({ voice: voiceFor(o.seed) });
}
function stopAudio() {
  if (src) (src.onended = null), src.stop();
  src = null;
  analyser = null;
  useVoices();
  fileBtn.firstChild!.textContent = "Play your own audio";
  $("audio-note").hidden = true;
  $("stop-audio").hidden = true;
  if (state === "talking") setState("idle");
}
$<HTMLInputElement>("file").addEventListener("change", async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  if (src) stopAudio();
  try {
    ctx ??= new AudioContext();
    await ctx.resume();
    const buf = await ctx.decodeAudioData(await file.arrayBuffer());
    analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(analyser);
    analyser.connect(ctx.destination);
    src.onended = stopAudio;
    src.start();
    useVoices();
    stopTurn();
    setState("talking");
    fileBtn.firstChild!.textContent = "Choose another file";
    $("audio-note").hidden = false;
    $("audio-note").textContent = `Playing ${file.name}.`;
    $("stop-audio").hidden = false;
  } catch {
    stopAudio();
    $("audio-note").hidden = false;
    $("audio-note").textContent = "That file could not be played. Try an MP3, WAV or M4A.";
  }
});
$("stop-audio").addEventListener("click", stopAudio);

select(0);
setState("idle");
