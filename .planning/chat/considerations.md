# Kaido AI chat: considerations (2026-11-28)

What the shopper meets, step by step, and what has to be true at each step. Built from the owner's norchi/Liberta
sessions (98 sessions, findings in the round's scratchpad) plus the current klaptop code. Status: ✓ built, ○ not yet.

## 1. Doors (where the chat opens)
- ○ A calm launcher pill, findable on phones, never a support-widget look (owner: "bad association with it"). No BETA, no idle send arrow.
- ✓ "Ask about this laptop" on the laptop page (context = that laptop, by id).
- ○ Search page: "Help me choose" next to filters; and on an empty search result ("nothing matches, let me help").
- ○ Hero launcher (the redesign's finder): a click opens the chat, it isn't a real input.
- ○ Must not compete with the redesign's /ask page orb: one AI, one look.

## 2. Empty state
- ○ One short greeting line, no staged intro, no disclaimers except a small "AI · can make mistakes" that quiets after the first message.
- ○ 4 starter chips written as things a shopper would say, not categories: "Help me pick a laptop", "Gaming laptop under $1,500", "What does like-new mean?", "Lightest one you have?". On a laptop page they switch to questions about that laptop (✓ built).
- ○ Phone: the empty state doesn't scroll; tapping a chip scrolls the reveal into view.

## 0. Rule (owner, 2026-11-28)
- Never show the shopper our stock: no counts ("4 of 6", "3 laptops in this range"), no laptops pinned on the budget ruler, no "our range" scales. Cards say how a laptop fits *them*.
- Locked: P3 "Why it fits you" product card. Pictures: 3dicons colour finish (CC0), site-wide design language. B12 budget: one "Up to $X" handle on a track of 3 equal segments (Entry $1,000-1,500, Mid to $2,200, High end to $3,000) lined up over 3 pills, description line, "Show laptops".

## 3. Guided picking (the main path)
- ○ "Help me pick" → "What will you use it for?" → **quick-reply tiles**: Gaming · School and uni · Work and coding · Photo and video · Not sure yet.
- ○ → "How much are you comfortable spending?" → **budget range slider** from $1,000 to $3,000, a Done button (no stock counts, see rule 0). Typing a number still works.
- ○ At most 2 questions, then results. Every step skippable; free typing works at any step.
- ○ An answered step collapses into the user's bubble ("Gaming, $1,200 to $2,000") and can be tapped to change.
- ○ Nothing fits → say so, show the closest, offer "Widen the budget" chip. Never a dead end.
- ○ The brief (use + budget) can open /search with the same filters.

## 4. Answers
- ✓ Short, honest downside, never invented specs or deals, never where stock comes from.
- ○ Split into 2-3 bubbles (verdict, reason, question); a product card is its own message, introduced by a line.
- ✓ Streaming; ○ typing dots before the first word.
- ○ Unknown model or term → ask for context or "that one isn't in our catalog", never bluff.

## 5. Product cards (the chat's "video")
- ✓ Photo, title, price, stock; ○ condition grade, 2-3 key specs (GPU, RAM, weight).
- ○ More than one → a horizontal row on phones. Plain cards, no overlays.
- ○ Card actions: open the listing, "Compare", "Ask about this one" (reply-to that card).
- ○ Two laptops → a compare card (rows, differences marked), not prose.

## 6. After every answer
- ○ 2-3 short follow-up chips, fading in after the answer settles, scrolled into view. Also on ready answers.
- ○ Thumbs up/down under the last answer; down opens "What could be better?" with an optional contact.

## 7. Ready answers (no model call)
- ○ Starter chips and FAQs (condition grades, testing, delivery, returns, payment) typed out locally, audited by the owner in a hand-audit table. Owner gives the sales playbook later.

## 8. Next step (conversion)
- ○ The ask is Contact, with the laptop named. Never pushy, never "buy now". Shown on cards and when the user says they want it.
- ○ A "message the shop" fallback whenever the AI can't answer.

## 9. Memory and limits
- ○ Resume the chat within a day (now: lost on reload).
- ✓ 10-turn cap, 8 req/min per IP, calm error lines, kill switch. ○ Troll brush-off; mute input 10 min after 3 abusive messages.

## 10. Phone details (owner tests on Android Vivaldi)
- ○ Input glued to the bottom, no jump when the keyboard opens, no gap above it.
- ○ Sheet with a floating close (chevron), not a full-width bar; send button grey until text, then active.

## 11. What we learn from it
- ✓ Anonymous 30-day log with cards shown per turn. ○ Card clicks and Contact clicks after a chat; which laptops the AI recommends most; admin viewer later.

## 12. Data the AI reads (fix before launch)
- LOQ 15 and Katana descriptions are the Predator's text (RTX 4080, i9, 250Hz): the AI will repeat it.
- GF63 lists 16GB VRAM; an RTX 4050 has 6GB.

## Open decision
- Guided steps: scripted in the client (instant, free, same every time; the model writes only the final pick) or model-driven (the model emits `[ask:use]`, `[ask:budget]`, `[chips:…]` codes, vetted like `[l:ID]`). Recommendation: scripted steps, model for the pick and everything typed.

## Ported into src/kd 2026-11-28 (commit 19bd7c1, pushed to main; mock: board artifact Ls6mGVBeiVwa6vRTtF293i, top section)
- Pictures site-wide: 3dicons (Vijay Verma, CC0), colour "dynamic" finish, e.g. `https://3dicons.sgp1.cdn.digitaloceanspaces.com/v1/dynamic/color/<name>-dynamic-color.png` (chess, notebook, computer, camera, puzzle). Part of the whole site's design language, not only the chat.
- /ask empty state closer to the Dribbble shot: no "Kaido AI" pill above the title; title, subline and orb sit lower; orb bigger (~300px, ~26dvh on phones under 780px tall); chips right above the composer; composer: "+" circle left, "Voice" outlined pill (button only, voice later), Send.
- Chips as shopper sentences: Help me pick a laptop · Gaming under $1,500 · Light for travel · What does like-new mean? · Compare two laptops · Is used safe?
- Chat view: the bot orb avatar top-aligns with its bubble (bubble margin-top 0); one orb per group of bubbles.
- Guided flow inside /ask: what-for tiles (3dicons), B12 budget, P3 "Why it fits you" merged into the Rec card, C3 compare, max 3 follow-up pills, thumbs.
