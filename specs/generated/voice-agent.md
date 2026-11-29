# Voice agent: generated spec

Written by Claude from the owner's notes (`specs/voice-agent.md`), the build on 2026-11-29 and the owner's first try. The owner's file is the source of intent; this one records what's decided, how it's built, what's measured and what's still open. Update it when any of that changes.

## What it is

A spoken shop assistant on /ask. The shopper presses Voice, the screen goes full screen with the orb, and they talk to Kaido like they would to someone in the shop. Kaido answers briefly, shows laptops as cards while it talks, and moves the conversation toward a laptop that fits them and the Contact step. English only; Georgian is out of scope for a long time.

## Stack rules

- No models running on the website. The one exception is Silero, a 2 MB model that only detects when someone starts and stops talking. Groq can't do that from a live microphone, and doing it on our side would need a server that stays connected, which Netlify can't run.
- Groq for everything it offers: Whisper turbo hears, Orpheus speaks.
- Gemini only for the answers, through the same `/api/chat` as the text chat.
- We run the conversation ourselves. No end-to-end voice agent platforms (Gemini Live, Vapi, Retell).

## How a turn works

1. Silero hears speech and waits for 550 ms of quiet to end the turn.
2. The clip goes to `/api/voice/hear` → Groq Whisper (English, with shop words in the prompt). Whisper's inventions on silence ("Thank you.") are dropped.
3. The words go to `/api/chat` with `voice: true`. That adds the spoken rules below and sets Gemini's thinking to `minimal`.
4. Each finished sentence goes to `/api/voice/say` → Groq Orpheus right away. Sentences are requested in parallel and played in order.
5. The turn joins the chat history, so text and voice are one conversation.

## Conversation behaviour

- **Interruptions.** The first sound of the shopper's voice lowers Kaido's voice at once. Real speech (over 250 ms) stops it and cancels everything still in flight. A cough or a short noise lets it carry on.
- **After an interruption.** Kaido doesn't pick up where it stopped. If the interruption turns out to be empty, it asks: "Sorry, I didn't catch that. Could you say it again?" Noise at other times is ignored without comment.
- **History after a cut.** Only what was actually spoken stays in the history, marked as stopped. A reply cut before its first word leaves nothing.
- **Greeting.** A fresh chat opens with "Hi! What kind of laptop are you looking for?" A chat that's already going opens with "Go ahead, I'm listening."
- **Kaido's own voice.** While Kaido talks, the speech detector is less sensitive, so its own voice leaking back from the speaker doesn't count as an interruption.
- **Going quiet.** After a minute without the shopper speaking, voice mode pauses: the mic closes (the browser's mic light goes off) and a "Tap to talk" button appears. A tap picks up where it left off.
- **Goodbye.** When the shopper says goodbye or that they're done, Kaido says a one-sentence goodbye and pauses the same way. The model marks it with a hidden `[end]`.
- **Cutting in before Kaido speaks.** If the shopper talks or taps before Kaido has said a word, their earlier words lead their next message ("Gaming. Up to 2,000 ₾"), so nothing they said is lost.

## How Kaido talks

- One or two short sentences, about 35 words at most. The first sentence is short so the voice can start sooner.
- At most one question, at the end.
- Spoken words only: no lists or markdown. Prices are said as "2,500 lari". Specs are said the way people say them: "16 gigs of RAM", "an RTX 4060".
- **Laptop names are short.** Brand plus the fewest model words that tell it apart from the rest of the stock, always including the first word with a number: "MSI GF63", "Lenovo ThinkPad E15", "Lenovo Legion Slim 5 16". Two of the same model add what tells them apart: "Acer Nitro 5 2022" and "Acer Nitro 5 RTX 3070 Ti". The server works this out (`spokenNames` in `chat.server.ts`), so the model never says a name itself and never reads specs after it.
- **A downside comes once.** Only the first time a laptop is recommended, and only if it matters for what the shopper said. Never repeated, and not at the end of every answer. (The text chat follows the same rule.)
- **Never "bad".** A trade-off is named, not used to put a laptop down (`PRODUCT.md`).
- **Follow-ups are buttons.** The model's follow-up suggestions are never read out. They show as tap buttons, so the shopper can answer without speaking.
- **Speech-recognition mistakes.** The shopper's words are read generously. If the meaning is unclear, Kaido asks them to say it again.

## The screen

- Full screen over /ask, with a close button and Escape to close.
- **The orb:** idle while loading, listening (driven by the mic) while the shopper talks, thinking between turns, talking (driven by Kaido's voice) while Kaido speaks. A tap leans and ripples it.
- **One caption line:** what the shopper said while Kaido thinks, then the sentence Kaido is saying.
- **Product cards** appear as soon as the answer names a laptop, about a second before the voice gets there. "Ask about this one" on a card asks by voice.
- Follow-up buttons fade in when Kaido finishes speaking.
- **Guided cards.** When Kaido asks what the laptop is for, or about budget, the model adds `[ask:use]` or `[ask:budget]` and the text chat's cards appear: the use tiles and the budget slider. A tap answers for the shopper, and saying it works just as well. Tapped answers also feed the cards' "Why it fits you" lines. The orb shrinks while cards are showing.
- **If the voice fails** (a Groq limit, the network), the sentence appears as text instead of being skipped.
- **Design pass to do:** you named most of the remaining work as design.

## Speed

Speed comes first. Measured 2026-11-29, from the end of the shopper's turn:

| Stage | Local | Production |
|---|---|---|
| Waiting for silence | 550 ms | 550 ms |
| Groq Whisper (with upload) | 550–750 ms | ~1.2 s |
| Gemini to first word | 1.2–2.1 s | ~1.3 s |
| Groq Orpheus, first sentence | 550–700 ms | ~1.4 s for a full greeting line |
| Total to first sound | ~3–3.4 s | ~3.5–4 s, estimated |

Target: under 2.5 s from the end of speech to the first sound.

Ways to get there, biggest first:

1. **Gemini's first word.** Keep the prompt prefix cached. Try other Gemini regions. Start the answer from a partial transcript while the shopper is still finishing.
2. **Start the voice sooner.** Cut the first spoken piece at a comma when the first sentence is long. Pre-record the fixed lines (greeting, "say it again") instead of calling Groq each time.
3. **The silence wait.** Keep 550 ms. Shorter cuts people off. Smart Turn, an open model that judges when someone has finished, could replace the fixed wait if cut-offs appear.
4. **The Netlify hop.** Every Groq call goes through a Netlify function. If it costs too much, try Netlify's edge functions.

Rejected: Kokoro running in the browser (5–15 s per sentence) and Moonshine running in the browser (misheard words).

## Selling (from your notes, not built)

- **A priority per laptop,** set in the admin ("sell this one soon").
- **It breaks near-ties only.** When two laptops fit about equally, the priority one is recommended first. It never wins over a clearly better fit.
- **Never:** made-up urgency or discounts, hiding a better option, or pressure ("buy now"). See `PRODUCT.md`.
- **The finish line is Contact** with the laptop named. There's no checkout.
- **To decide:** how the priority reaches the model (a note on the stock line), and whether the shopper ever sees it (no).

## Logs and privacy

- Voice turns are logged like text turns: anonymous, kept 30 days, emails and phone numbers masked, flagged `voice`. The log holds the transcribed words and Kaido's answer, never audio. Read it with `node --env-file=.env scripts/chats.mjs`.
- The voice routes store nothing.

## Limits and cost

- **Rate limits:** voice requests have their own limit per IP (40 a minute), separate from the chat's 8 a minute. The same kill switch (`LIBERTA_ENABLED=0`) turns voice off too.
- **Groq's free tier can't carry voice.** The voice is limited to 100 requests a day and 1,200 tokens a minute, and every sentence is one request. Two or three replies within a minute go over the per-minute limit, which happened during testing. The key is also shared with Fantastika. A paid plan (and ideally Kaido's own key) is required before real traffic.
- **Orpheus costs** about $22 per million characters, roughly half a cent per spoken reply. Whisper's price isn't checked yet.

## Known gaps

- **Silero's files** load from jsdelivr. Host them ourselves.
- **Echo** isn't tested on a phone speaker (no headphones). If Kaido interrupts itself, raise the while-talking threshold or add an echo check.
- **iPhone Safari** isn't tested.
- **Gemini's `minimal` thinking** once called a 1,000 ₾ laptop the cheapest when an 800 ₾ one was in stock. Watch for this in the logs.
- **The `/alex` voice-agent skill** (your notes): write it from what this build and Fantastika taught.
