---
name: kaido-ai-logs
description: "Review Kaido's real AI conversations (text chat and voice mode on /ask) and turn them into fixes: pull what's new since the last batch, read every chat and voice session with the owner (good, broken, slow, what shoppers ask), save the findings, act on what the owner picks (prompt, voice rules, spoken names, cards, stock notes), prove voice fixes with the voice tester, then record the batch as processed. Use when the owner says \"kaido ai-logs\", \"/kaido-ai-logs\", \"pull the kaido chats\", \"what did shoppers ask\", \"check the voice sessions\", \"review the logs\" or \"new chats\" while working on Kaido."
---

# Kaido AI logs: from real conversations to fixes

Kaido's AI is the shop assistant on `/ask`: a text chat and a full-screen voice mode. Every text turn is logged
anonymously for 30 days (`src/server/chat/log.server.ts`, table `chat`), and every voice session too (what the
screen showed, what Whisper heard, taps, interruptions, timings, errors: `src/routes/api/voice.log.ts`, table
`voice_log`). This skill is the loop: pull what's new, read all of it, discuss, fix, prove, record.
It is the Kaido port of `norchi-ai-logs`; the pattern is in the `alex` skill, agent library, evals.

Repo: `/home/aleks/Documents/github/klaptFront`. Dev and production share one Turso database. Never print the
credentials. This skill writes nothing to the database.

## 0. Before the first run

`scripts/chats.mjs` needs `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` in the repo's `.env`. Netlify keeps them as
secrets (the CLI shows them masked), so if they're missing, ask the owner to paste them into `.env` (from the Turso
dashboard). Don't look for them in other repos: keys are per project.

## 1. Pull only what's new

The last processed batch is the newest `.planning/chat/logs-<date>.md`; its first line says
`Processed up to: <ISO time>`. None yet: take the last 7 days.

```bash
D=<scratchpad>/kaido-logs-$(date +%F); mkdir -p $D
npm run -s chats -- --since <ISO time> > $D/chats.md     # or: npm run -s chats -- 7
```

Read **all** of `chats.md`, not a sample. Note the newest time in it: that becomes this batch's
"Processed up to". Nothing new: say so and stop. Replays of any voice session: `/admin/voice/<sid>` (admin login).
Never archive raw logs past 30 days; findings quote briefly.

## 2. Read it with these lenses

**Numbers first** (the header of `chats.md`): chats, answers outside tests, which provider answered (`vertex`,
`gemini`, `haiku`, `mock` = no key reached, a loud problem), flags (`429`, `503`, `aborted`, `error`, `retry:*`),
median and slowest time to first text. Voice sessions: count, turns, the "First sound N ms after they stopped" lines
(target under 2.5 s; split into to text / first word / voice to see which stage is slow).

**Separate tests:** sessions and chats marked `TEST` come from `scripts/voice-test.mjs` (the TESTER device id).
The owner's own tries are not marked: recognise them by date and content and ask if unsure. Don't count tests as
shopper behaviour; skim them only for bugs.

**Voice, session by session:**
- **Heard wrong:** "Shopper said" vs what they obviously meant; `(nothing: noise)` right after Kaido talked means its
  own voice leaked into the mic.
- **Talked over:** "Shopper talked over Kaido": was Kaido too long, too slow, or did it say something wrong?
- **Slow turns:** which stage. A long first sentence makes the voice slow (the rule: open with a few words).
- **Voice failed:** `Error: voice` means Groq TTS refused (usually its rate limit: the free key has 100 requests a
  day); the shopper only saw text.
- **Names:** spoken names should be as short as tells laptops apart ("the Asus", "the Asus TUF F15", then "the F16",
  never filler like "Gaming"); `spokenName` in `src/server/chat/chat.server.ts`. A name a shopper couldn't follow, or
  one Groq mispronounces (todo: pronunciation glossary).
- **Cards:** a question card should show with its question, a laptop card when its sentence starts. Cards that
  never came, or came for the wrong question.
- **Goodbye and pauses:** did it stop when they were done, or pause on someone still talking?

**Text and voice alike:**
- **Wrong or invented facts:** check against the stock (listings in the DB) and `src/server/chat/prompt.ts`.
  A spec, price or promise not in the listing is a bug.
- **Selling:** did it get to a recommendation within three questions, recommend at or under the budget, give one
  honest downside once? Never calls a laptop bad (PRODUCT.md voice rules).
- **Repeating:** the same downside or question twice; re-asking what a card already answered.
- **Follow-up pills:** sensible, under 4 words, none after a card question (the rule) or after goodbye.
- **What shoppers ask:** recurring needs and questions the prompt or stock notes don't cover.
- **Good:** keep the best exchanges as examples.

## 3. Present to the owner

Short. Numbers, then **good**, then **problems ranked worst first**: each with the session or chat time, a short
quote, and the replay link for voice. End with a recommended order and a question. Don't fix before the owner
reacts: their calls change the fixes.

## 4. Save findings

`.planning/chat/logs-<date>.md`, first line `Processed up to: <ISO time>` (the newest time read), then the numbers,
the owner's decisions in their words, a numbered to-do list (Voice / Prompt / Names and cards / Stock notes /
Bugs) and the good ones. One `todo.md` line pointing at it. A rule the owner states goes to
`~/claude-ctx/projects/kaido/CONTEXT.md` "Rules" too.

## 5. Act: where each fix goes

| Problem | Fix in | Prove with |
|---|---|---|
| Behaviour, tone, a rule for text and voice | `src/server/chat/prompt.ts` (narrow lines, not rewrites) | a voice-test scenario or a curl to `/api/chat` |
| Voice-only behaviour (length, first sentence, goodbye, card markers) | `VOICE` in `src/server/chat/chat.server.ts` | `npm run voice:test` |
| Spoken names | `spokenName` / `FILLER` in `chat.server.ts` | asserts in `src/server/chat/chat.check.ts` |
| Card timing, interruptions, pauses, captions | `src/kd/voice/VoiceMode.tsx` | `npm run voice:test -- --audio` (its checks cover card timing) |
| Speech text (what's read, sentence cutting, Whisper phantoms) | `src/kd/voice/speech.ts` | `src/kd/voice/speech.check.ts` |
| Silence wait, barge-in sensitivity | `SILENCE`, `LISTEN`, `OVER` in `VoiceMode.tsx` | a voice-test `over: true` step, `--audio` |
| Missing or wrong laptop facts | the listing (admin) or `scripts/seed-laptops.mjs` notes | tell the owner: the stock is theirs |
| TTS limits, keys, providers | `CLAUDE.md` key table; Groq console | tell the owner |

**Turn a real failure into a test:** add the shopper's exact words as a scenario in `SCENARIOS` in
`scripts/voice-test.mjs` (with `guide`, `cards`, `end` expectations where they apply). Run it before and after the
fix. It runs as text by default (the model's answer is the same heard or typed: cards, names, length, the opening
sentence, the goodbye), which is quick and spends no Groq voice quota. `--audio` goes through the real mic and voice:
only when the owner reports a voice bug (timing, cards out of step with the voice, the voice failing, cut-ins), owner
2026-12-01. How well real people are heard comes from the session logs, never from synthetic speech.

```bash
npm run dev                                   # or point --url at a deploy
npm run voice:test -- <scenario> --url http://localhost:5173
npm run voice:test -- --say "the shopper's words" --say "next line"
npm run voice:test -- barge --audio           # only for a reported voice bug
```

After edits: `node --experimental-strip-types src/server/chat/chat.check.ts`, the same for
`src/kd/voice/speech.check.ts`, and `npm run typecheck`. Commit or push only when the owner asks; `main` deploys.

## 6. Record the batch

When the owner agrees the batch is handled, the findings file's `Processed up to:` line is the record; the next run
starts from it. Nothing is written to the database.

## Privacy (never relax)

Logs are anonymous: no IP, user agent or account; emails and phones masked. Don't try to identify anyone, don't paste
logs to outside services, quote only briefly in the findings file. No audio is stored; recording shoppers' voices
needs the owner's decision and a consent line first.
