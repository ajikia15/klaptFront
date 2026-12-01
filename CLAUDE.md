## AI provider keys

Server-only env vars (never `VITE_*`). Chat chain lives in `src/server/chat/chat.server.ts` `provider()`.

| Provider | Env var | Used by | Status | Notes |
|---|---|---|---|---|
| Vertex (express key `AQ.`) | `VERTEX_API_KEY` | `src/server/chat/gemini.ts` `vertex` | used now (chat, tried first when hosted) | model `LIBERTA_GEMINI_MODEL`, default `gemini-3.1-flash-lite` |
| Gemini AI Studio | `GEMINI_API_KEY` | `gemini.ts` `gemini` | fallback (chat, 2nd) | same model as Vertex |
| Anthropic | `ANTHROPIC_API_KEY` | `chat.server.ts` `anthropic` | fallback (chat, 3rd) | `claude-haiku-5-5`; dev uses the `claude` CLI login instead |
| Groq | `GROQ_API_KEY` | `src/routes/api/voice.hear.ts`, `voice.say.ts` | used now (voice) | `whisper-large-v3-turbo` (hear), `canopylabs/orpheus-v1-english` (say) |

- Chain when hosted (Netlify/Render/Vercel): Vertex -> Gemini -> Haiku -> mock, each step only if its key is set; falls through on 429/503 before any text. Local dev: Claude Code CLI, keys unused unless `LIBERTA_PROVIDER=gemini`.
- Keys are per-project: never reuse another repo's keys (norchi etc.).
- Prod: Netlify site env (`dgpeaks`). Dev: gitignored local env file (`.env`; see `.env.example` for names). Never commit values.
- A missing key must degrade loudly (log/metric, visible error), not silently. Today voice returns bare 503 and chat silently falls to the mock; fix when touching these.
- New AI features should reuse these providers first (and `.env.example` names) before adding another.
