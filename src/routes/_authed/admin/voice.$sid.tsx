import { Suspense, lazy, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { getVoice } from "@/server/voicelog";
import { screens, transcript } from "@/kd/voice/speech";

const VoiceMode = lazy(() => import("@/kd/voice/VoiceMode"));

// Admin: one voice session as lines (what was heard, tapped, said, shown, how long it took) and a replay of the screen.
export const Route = createFileRoute("/_authed/admin/voice/$sid")({
  loader: ({ params }) => getVoice({ data: { sid: params.sid } }),
  component: VoiceSession,
});

function VoiceSession() {
  const { start, ev, messages } = Route.useLoaderData();
  const [play, setPlay] = useState(false);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link to="/admin/voice" className="text-sm text-[#6b6b70]">
        ← Voice sessions
      </Link>
      <div className="mt-2 mb-6 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{start ? new Date(start).toLocaleString() : "Not found"}</h1>
        {ev.length > 0 && (
          <button type="button" onClick={() => setPlay(true)} className="h-11 rounded-full bg-ink px-5 font-medium text-white">
            Replay
          </button>
        )}
      </div>
      <ol className="space-y-2">
        {transcript(ev).map((l, i) => (
          <li key={i} className="flex gap-3">
            <span className="w-10 shrink-0 text-sm text-[#6b6b70] tabular-nums">{l.at}</span>
            <span>
              {l.who && <b className="font-medium">{l.who}: </b>}
              {l.text}
            </span>
          </li>
        ))}
      </ol>
      {messages.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-sm text-[#6b6b70]">The chat as the model wrote it</summary>
          <ol className="mt-3 space-y-2 text-sm">
            {messages.map((m, i) => (
              <li key={i}>
                <b className="font-medium">{m.role === "user" ? "Shopper" : "Kaido"}: </b>
                {m.content}
              </li>
            ))}
          </ol>
        </details>
      )}
      {play && (
        <Suspense fallback={null}>
          <VoiceMode replay={screens(ev)} msgs={[]} push={() => {}} ids={() => ({ cid: "" })} onClose={() => setPlay(false)} />
        </Suspense>
      )}
    </div>
  );
}
