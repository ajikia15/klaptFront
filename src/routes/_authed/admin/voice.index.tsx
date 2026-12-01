import { Link, createFileRoute } from "@tanstack/react-router";
import { listVoice } from "@/server/voicelog";
import { TESTER } from "@/kd/voice/speech";

// Admin: the latest voice sessions, newest first; each opens as a transcript with a replay.
export const Route = createFileRoute("/_authed/admin/voice/")({
  loader: () => listVoice(),
  component: VoiceSessions,
});

function VoiceSessions() {
  const rows = Route.useLoaderData();
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-1 text-2xl font-semibold">Voice sessions</h1>
      <p className="mb-6 text-sm text-[#6b6b70]">The last 30 days, anonymous. Also printed for review by scripts/chats.mjs.</p>
      {!rows.length && <p>None yet.</p>}
      <ul className="divide-y rounded-2xl bg-white">
        {rows.map((r) => (
          <li key={r.sid}>
            <Link to="/admin/voice/$sid" params={{ sid: r.sid }} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-black/[.03]">
              <span>{new Date(r.start).toLocaleString()}</span>
              <span className="text-sm text-[#6b6b70]">
                {r.turns} {r.turns === 1 ? "turn" : "turns"}
                {r.did === TESTER ? " · test" : r.did && ` · device ${r.did.slice(0, 4)}`}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
