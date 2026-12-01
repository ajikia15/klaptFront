# Deeper consultation: branches and cards

Built 2026-11-30: the cards are `src/kd/Choices.tsx` (one `ChoiceCard`, an option set per branch, each option sets its part of the brief), the rules behind "Why it fits you" are `src/kd/brief.ts` (check: `brief.check.ts`), the prompt has the markers and mappings, and both the text chat and voice mode show a card when the model's question carries its marker. Owner's change: the screen is three branches, not one: **size** (`[ask:size]`, any shopper), **refresh** (`[ask:refresh]`, gamers), **picture** (`[ask:picture]`, only when they bring up the screen). The size card shows three real laptops from the shop at their true relative size (owner's pick S3 of four proposals, 2026-11-30); try the three screen cards at voice mode's `?demo=18` to `20`.

Originally written 2026-11-30 from `PRODUCT.md`, `.planning/chat/considerations.md`, `specs/generated/voice-agent.md`, `src/kd/AskCards.tsx`, `src/server/chat/prompt.ts` and a read-only look at the live stock.

Goal: when a shopper says "gaming" or "work", Kaido goes one step deeper with one short question and a tap card, so the pick fits. The cards can be built ahead of time. Every card works by tap, by voice and by typing.

## 1. Principles

**When to go deeper**
- Go deeper only when the answer changes which laptop we show. If every option on a card leads to the same pick, don't ask.
- Show laptops now when the shopper gives a full brief ("Valorant, up to 2,200 ₾"), names a laptop, names specs, or asks a plain question ("is used safe?"). Answer that first.
- A shopper who names specs ("I want an RTX 4060 and 32 gigs") is answered directly. No cards. Kaido can add one line of what the spec means for them.

**Depth limit (reconciles "ask only what changes the answer, at most two rounds" with deeper consultation)**
- Three taps before the first pick, never four: **use, one deep card, budget**. The deep card is the one that replaces a generic question. It is not added on top of the old ones.
- The deep card goes before the budget card, because the answer often tells the budget what it needs ("big new games usually mean a mid or higher budget").
- After the first pick shows, Kaido may offer up to two **tune chips** under it ("Lighter to carry", "Smoothest screen", "Newer condition"). These are optional, never block anything, and each re-picks. They are the second round of the chat's "at most two rounds".
- Hard cap on any path: 3 questions before a pick, 2 tune taps after. A shopper who ignores the chips never sees a fifth question.

**Every card**
- Has a "Not sure" exit (for gaming: "A bit of everything"). It takes the middle answer and moves on. It never asks again.
- Is skipped when the shopper already said the answer in any earlier message, tap or voice turn. The brief remembers it. Kaido says it back in half a sentence ("Valorant, got it") and moves to the next thing.
- Never shows stock. Options are never greyed out or hidden because we have none. If nothing fits, the usual "closest, and here is what changes it" path runs, and the stretch card (branch 10) may open.
- Is written in the shopper's words. No part numbers on tiles. Game and software names are real and current.
- Never judges a shopper's choice. A light game is not "small". A big game is not "demanding for you". Kaido says what the laptop does for them.

**Honesty limits from the data**
- Listings have no battery hours, no colour accuracy figures and no noise levels. Kaido never gives them. Battery answers map to weight, size and the tested results on the listing.
- Listings say OLED and Mini-LED only in two titles (Legion Slim 5 14 OLED, Slim Pro 9i Mini-LED) and 2K only in one (Nitro 5 RTX 3070 Ti 2K). Screen claims stop there.
- No performance numbers anywhere. Needs are in tiers and plain words.

## 2. What the stock can tell apart

This is why the options below look the way they do. Read from the live listings (approved, not sold), 2026-11-30.

| Attribute | What differs in stock | Consequence for branches |
|---|---|---|
| GPU (by `tierOf`) | Two work laptops with no gaming card (Iris Xe, UHD 620). Then RTX 3050 Ti and 4050 (tier 1), RTX 4060, 3070, 3070 Ti, 4070 (tier 2). No tier 3. | Games: light and mid share tier 1 and up. Heavy means tier 2. Only three real steps exist. |
| Price | 800 and 1,000 ₾ for the two work laptops. Cheapest gaming laptop is 1,900 ₾. Most gaming sits 1,900 to 3,000 ₾. Top is 3,600 ₾. | Any gaming answer under about 1,900 ₾ has no gaming laptop. That's the stretch card's job. |
| RAM | 16 GB almost everywhere. 8 GB on the ThinkPad E15. 32 GB on both Aorus laptops and the Slim Pro 9i. | RAM splits only at "heavy work": 32 GB is a short list. Never promise upgradeability (not in the data). |
| Storage | 512 GB or 1 TB. 256 GB on the E15. | A real, easy split: "a lot of games, footage or projects" wants 1 TB. |
| Weight | Four laptops at or under 1.75 kg (X380 Yoga, Zephyrus G14, E15, Legion Slim 5 14 OLED). Gaming ones are mostly 1.86 to 2.6 kg. | Portability is a real branch, with a short list at the light end. |
| Refresh | 60 Hz (work laptops), 120, 144 (most), 165, 240 (Aorus 5 RTX 3070 and Helios 300), 360 (Aorus 5 SE4). | Refresh matters only to competitive shooter players. Asked once, there. |
| Screen size | 13.3, 14, 14.5, 15.6, 16. | Folds into portability. Size is not its own card. |
| Condition | New, like-new, used. Used: E15, X380 Yoga, Legion 5 RTX 3050 Ti. | Condition matters when budget is tight or the shopper is wary. |

Merged because stock can't tell them apart: web developers and mobile developers; Photoshop and Figma and Canva users (all "a good screen, 16 GB, no big graphics card"); movie and series watching with browsing. The 3050 Ti and the 4050 are one step on the cards. Note: `tierOf` currently gives the Asus Zephyrus G14 (RX 6800S) tier 0 because its regex only knows NVIDIA. Fix before these rules ship (section 6).

## 3. Branches

Ranked by how often they come up and how much they change the pick.

| # | Branch | Marker | Frequency | Pick impact |
|---|---|---|---|---|
| 1 | Games | `[ask:games]` | very high | very high (GPU, price) |
| 2 | Work field | `[ask:work]` | high | high (RAM, CPU, GPU, price) |
| 3 | School and uni | `[ask:school]` | high | medium to high |
| 4 | Carry | `[ask:carry]` | high | high (weight, size) |
| 5 | Who it's for | `[ask:who]` | medium | medium (tone, condition, default use) |
| 6 | Creative: what you make | `[ask:creative]` | medium | high (GPU, RAM, storage) |
| 7 | What you use now | `[ask:now]` | medium | medium |
| 8 | New or used | `[ask:condition]` | medium | high on price |
| 9 | Screen size | `[ask:size]` | medium | medium (size, weight) |
| 9b | Screen smoothness (gamers) | `[ask:refresh]` | low to medium | low to medium |
| 9c | Screen picture | `[ask:picture]` | low | low |
| 10 | Stretch or step down | `[ask:stretch]` | medium | high on price |

Markers follow the existing pattern: hidden code in the model's reply, vetted on the server like `[ask:use]` and `[ask:budget]`. The tapped or spoken answer goes back as plain text ("I play Valorant and CS2") so the model and the brief both see it.

### Branch 1. Games

- **Trigger:** taps Gaming, or says "gaming", "I want to play", "for my son's games", names any game. Skip when games are already named.
- **What it changes:** GPU tier (strong), price band (strong), storage (medium, many big games), refresh rate (only via the tune chip), RAM (weak).
- **The question:** "Which games will you play?"
- **The card:** tiles with pictures (the existing `UseTiles` look: 3dicons, white tile, one tile per group), three tiles and a wide exit pill. New option set on a shared tiles component.

| Option on the card | Maps to |
|---|---|
| "Valorant, CS2, Fortnite, LoL, Dota 2, Minecraft, EA FC" | `games: "light"`. GPU tier 1 is enough. Sort by lowest price in budget. Do not push tier 2. Offer the smooth-screen tune chip. |
| "GTA V, Apex, Warzone, PUBG, Rust, Genshin Impact" | `games: "mid"`. Tier 1 works, tier 2 gives room. Prefer tier 2 if it is within 10 percent of the budget ceiling, else best tier 1. Storage 512 GB gets a note. |
| "Cyberpunk 2077, Elden Ring, Baldur's Gate 3, Hogwarts Legacy, new big releases" | `games: "heavy"`. Tier 2 only. 1 TB preferred. Weight is a desk-first note. |
| "A bit of everything" (exit) | `games: "mid"`. Ask nothing more here. |

- **Marker:** `[ask:games]`
- **Follow-ups:** budget card next. Under about 1,900 ₾ with light or mid games, go to the stretch card. After the pick: tune chip "Smoothest screen" (for CS2, Valorant, Fortnite players), mapped in branch 9. If they say "and I also study/work", set a second use, `also: "school" | "work"`, and favour laptops tagged both (`gaming,productivity` in stock) when price is close.
- **Honesty line for the prompt:** a light-games shopper should never be steered up for no reason. "Valorant and CS2 run well on a mid pick, so you don't need to spend more." Never claim fps.

### Branch 2. Work field

- **Trigger:** taps Work and coding, or says "for work", "my job", "I'm a programmer/accountant/architect".
- **What it changes:** RAM (strong, 16 vs 32), GPU tier (strong for 3D and video, none for office), CPU (medium), storage (medium), price (strong, the office end is cheapest), condition (used is fine for office).
- **The question:** "What kind of work will it be for?"
- **The card:** multi-pick not needed. Single pick, 2 column tiles with pictures for the five most common, plus chips for the rest. New option set on the shared card.

| Option | Maps to |
|---|---|
| "Programming or web (VS Code, Python, JavaScript)" | `field: "code"`. CPU i5 or Ryzen 5 and up. RAM 16 GB. GPU any. Storage 512 GB ok. Follow-up chip in the pick: "Heavy tools?" |
| "Docker, virtual machines, Android emulator, AI models" (a chip under code, or its own tile) | `field: "code-heavy"`. RAM 32 GB if the budget allows, else 16 GB with an honest note. NVIDIA GPU tier 1 if they say AI. CPU H-series or i7/Ryzen 7+. 1 TB. |
| "Office, Excel, accounting (Excel, 1C, RS.ge), emails and calls" | `field: "office"`. No GPU needed. RAM 8 GB acceptable, 16 GB preferred. Lowest weight and price wins. Used is fine. |
| "Design and photos (Photoshop, Illustrator, Lightroom, Figma, Canva)" | `field: "design"`. Goes to branch 6 only if photo or video. Otherwise RAM 16 GB, GPU tier 0 or 1, screen quality note from the listing text only. |
| "Video editing (Premiere Pro, DaVinci Resolve, CapCut)" | Hands over to branch 6 (creative). |
| "3D, rendering or CAD (Blender, AutoCAD, SolidWorks, Revit, ArchiCAD)" | `field: "3d"`. Tier 2 GPU, 16 GB min, 32 GB if offered in budget, 1 TB. Say we can't promise a specific program version, the shop can check. |
| "Music (FL Studio, Ableton, Reaper, Cubase)" | `field: "music"`. CPU strong (i7, Ryzen 7+ or H-series), RAM 16 GB, 32 GB for big projects, storage 1 TB. GPU any. |
| "Not sure" (exit) | `field: "office"` with the middle numbers: 16 GB, CPU i5 class. |

- **Marker:** `[ask:work]`
- **Follow-ups:** code-heavy, video and 3D lead into budget with a hint line ("This kind of work likes more memory"). "I also game" sets `also: "game"` and then asks branch 1. That makes four questions on one path, so it replaces the budget-first order: use, work, games, budget is allowed only here, and the budget card goes last. Cap stays at 3 questions plus the use tap: if this happens, skip the carry tune chip.

### Branch 3. School and uni

- **Trigger:** taps School and uni, or says "for school", "my daughter's uni", "for lessons".
- **What it changes:** weight and price (strong, students carry it and have a small budget), GPU tier (only for engineering or "also games"), RAM, condition (used is often fine).
- **The question:** "What will they study, or do most?" (said to the parent, a shopper may be the student: "What will you study?").
- **The card:** chips in one column, short. Reuses the chips used for follow-ups. New option set.

| Option | Maps to |
|---|---|
| "Notes, essays, slides and the internet" | `field: "office"`, `carry` leans daily. Lowest price that is not a gaming-class weight. 16 GB preferred, 8 GB acceptable. |
| "Computer science or programming" | `field: "code"`. Same as branch 2. |
| "Engineering or architecture (AutoCAD, SolidWorks, Revit, MATLAB)" | `field: "3d"`. Tier 2 GPU, 16 GB. Honest note: heavy, desk-first. |
| "Art, design, film or photo" | Hands to branch 6. |
| "And some games after class" (add-on toggle, not a separate option) | `also: "game"`. Branch 1 mapping, `games: "light"` unless told. |
| "Not sure yet" (exit) | `field: "office"`, `carry: "daily"`. |

- **Marker:** `[ask:school]`
- **Follow-ups:** `[ask:carry]` is skipped, because "uni" implies daily carry; the chip stays available in tune chips. Parents get branch 5 first when third person is clear.
- **Stock note:** the two work laptops (800 and 1,000 ₾) are the only light, cheap fits. Above 1,900 ₾ the lightest gaming-class laptops are the GF63 Thin, Cyborg 15 and Zephyrus G14. Kaido says that in the shopper's terms: "a gaming laptop can do school too, it's a bit heavier."

### Branch 4. Carry

- **Trigger:** "I take it everywhere", "for travel", "light", "for my commute", "it stays at home". Also asked as a tune chip after the first pick, and as the first card for "Help me decide" with no laptop.
- **What it changes:** weight (strong), screen size (strong), price (medium, light with a strong GPU costs more), battery (no data, so never claimed).
- **The question:** "Will you carry it around, or does it stay on a desk?"
- **The card:** three icon chips with one line each. New small card.

| Option | Maps to |
|---|---|
| "Every day, in a backpack" | `carry: "daily"`. Weight up to 1.8 kg. Screen 13 to 14.5 inch. Today that means ThinkPad X380 Yoga, E15, Zephyrus G14 and Legion Slim 5 14 OLED. |
| "Now and then, between home and work or uni" | `carry: "some"`. Weight up to 2.3 kg. Includes GF63 Thin, Cyborg 15, Nitro V, Katana, Slim Pro 9i. |
| "It stays on my desk" | `carry: "desk"`. No weight limit. Prefer larger screens (15.6 to 16) and the better cooling class. |
| "Not sure" (exit) | `carry: "some"`. |

- **Marker:** `[ask:carry]`
- **Follow-ups:** none. A strong-GPU light laptop gets the line "plan to keep it plugged in for long sessions" for gaming. Battery hours are not quoted.
- **Voice:** one short question, the answer is usually three words. No card needed if the shopper just says it.

### Branch 5. Who it's for

- **Trigger:** third person in the first message ("for my son", "my mother needs one", "a gift"). Never asked cold.
- **What it changes:** the first question's wording, default use, condition leaning (parents often want new), simplicity of Kaido's words. Price leans down for a child, up for a gift only if the shopper says so.
- **The question:** "Who is it for?"
- **The card:** chips. New small option set. Asked only if the first message leaves it unclear; if the shopper said "for my son", it is skipped and the next question is worded for the child.

| Option | Maps to |
|---|---|
| "My child, for school" | `who: "child"`, `use: "school"`. Weight and price lean. Condition: show new or like-new first, mention used only if the budget needs it. Then `[ask:school]` with parent wording. |
| "My teenager, who plays games" | `who: "teen"`, `use: "game"`. Then `[ask:games]` ("what does he or she play?"). Show cost honestly, no pushing a bigger one. |
| "A parent or grandparent, simple use" | `who: "senior"`, `field: "office"`. 15.6 inch or larger, low price, no gaming-class weight. Kaido keeps words plain, no specs unless asked. |
| "A gift for someone" | `who: "gift"`. Ask `[ask:now]` equivalent in third person ("what do they do on it?"). New condition leaning. |
| "Me" (default, skipped) | nothing |

- **Marker:** `[ask:who]`
- **Follow-ups:** goes to branch 1, 2 or 3 reworded. Never counts as a fourth question: it replaces the use tiles.
- **Voice:** if a parent is buying, Kaido speaks to the parent, not the child.

### Branch 6. Creative: what you make

- **Trigger:** taps Photo and video, or comes from branch 2 or 3 (video, design, art).
- **What it changes:** GPU tier (strong for video), RAM (strong), storage (strong), screen (medium, only from listing words), price.
- **The question:** "What will you be making?"
- **The card:** tiles with pictures for the first two, chips below. New option set on the shared card.

| Option | Maps to |
|---|---|
| "Photos (Lightroom, Photoshop)" | `field: "photo"`. 16 GB, tier 0 or 1, 1 TB preferred. Prefer the listing that names its screen type (Mini-LED or OLED), no claim beyond the title. |
| "Videos for social or YouTube (CapCut, Premiere Pro, DaVinci Resolve)" | `field: "video"`. Tier 1 minimum, tier 2 if long or 4K, 16 GB, 1 TB. |
| "Longer or 4K video and big projects" | `field: "video-heavy"`. Tier 2, 32 GB if budget allows (Slim Pro 9i, Aorus laptops), 1 TB. |
| "Design and illustration (Illustrator, Figma, Photoshop)" | `field: "design"`. Same as branch 2 design. |
| "Streaming or recording my games" | `field: "stream"`. Tier 2, 16 GB, 1 TB. Treated as games plus video. |
| "Not sure" (exit) | `field: "video"`. |

- **Marker:** `[ask:creative]`
- **Follow-ups:** budget. Under about 2,200 ₾ for video-heavy goes to the stretch card.

### Branch 7. What you use now

- **Trigger:** "my laptop is slow", "I'm replacing my old one", "my laptop died", or the exit path of "Help me decide" when they own a laptop.
- **What it changes:** whatever bothers them decides the pick. It is the main route for people who can't name a use.
- **The question:** "What bothers you most about your laptop now?"
- **The card:** multi-pick chips, up to two, then "Done". New.

| Option | Maps to |
|---|---|
| "It's slow" | Raise CPU class and RAM to 16 GB, SSD. If it is slow for a game, go to branch 1. |
| "The battery dies fast" | `carry: "daily"`, prefer new or like-new, lighter weight. Do not quote hours. Point to the tested results on the listing. |
| "It's too heavy" | `carry: "daily"`, weight at or under 1.8 kg. |
| "The screen is small" | Screen 15.6 inch or larger (16 if wanted). |
| "I run out of space" | Storage 1 TB. |
| "It can't run my games or programs" | Ask branch 1 or branch 2, wording "which ones?". |
| "Nothing, it's just old" | Use ordinary route: ask branch 4 next. |
| "I don't have one" | `[ask:carry]` |

- **Marker:** `[ask:now]`
- **Follow-ups:** none, goes to budget.
- **Prompt line:** don't ask for the old model unless they offer it. Never criticise their current laptop.

### Branch 8. New or used

- **Trigger:** "is used safe", "cheaper one", "I want brand new", or the budget is tight and a used option would fit. Never first.
- **What it changes:** price band (strong), the order of picks.
- **The question:** "Are you comfortable with a like-new or used one if it costs less?"
- **The card:** three chips. Reuses the existing "What does like-new mean?" ready answer under a small link.

| Option | Maps to |
|---|---|
| "Only new" | `condition: ["new"]` |
| "Like new is fine" | `condition: ["new", "like-new"]` |
| "Used is fine if it's cheaper" | no filter, sort by price |
| "Not sure, tell me what it means" (exit) | Run the ready answer for condition grades, then ask again once. |

- **Marker:** `[ask:condition]`
- **Follow-ups:** none. Kaido says every laptop is tested and the results are on the listing. No warranty claim (there isn't one for now).

### Branch 9. Screen

- **Trigger:** "smooth", "high refresh", "2K", "OLED", "big screen", "good colours", or a tune chip.
- **What it changes:** refresh rate, screen size, and panel type from the title only. Low overall.
- **The question:** "Anything special about the screen?"
- **The card:** chips, single pick. New.

| Option | Maps to |
|---|---|
| "Smoothest for fast shooters" | `screen: "fast"`. 240 Hz or more (Aorus 5 RTX 3070, Aorus 5 SE4 360Hz, Helios 300). Else 165 Hz. Say fast games like it, don't claim a result. |
| "Sharper picture" | `screen: "sharp"`. Today only the Nitro 5 RTX 3070 Ti 2K says 2K. Otherwise say none of the listings says it, closest is the 16 inch ones. |
| "Rich colours (OLED or Mini-LED)" | `screen: "rich"`. Legion Slim 5 14 OLED, Slim Pro 9i Mini-LED. |
| "A big screen" | `screen: "big"`. 16 inch (Predator Helios, Legion Slim 5 16 and Pro). |
| "A normal screen is fine" (exit) | nothing |

- **Marker:** `[ask:screen]`
- **Follow-ups:** none. Honest note when a rich or fast screen needs a pricier laptop.

### Branch 10. Stretch or step down

- **Trigger:** the answers need more than the budget ceiling (for example heavy games under 2,000 ₾), or nothing fits.
- **What it changes:** the budget, or the need, by one step.
- **The question:** "That usually needs a bit more. Want to see something a little higher, or something lighter on games?"
- **The card:** two buttons and an exit. Reuses the budget card's button style.

| Option | Maps to |
|---|---|
| "Show me a bit higher" | budget raised to the next price step in stock, shown as "up to X ₾", never the stock itself. |
| "Show the best at my budget" | keep the budget, lower the need one step (`games: "mid"`, tier 1). Kaido names the trade-off in one line. |
| "I'll think about it" (exit) | Kaido offers to hold the brief or message the shop. |

- **Marker:** `[ask:stretch]`
- **Follow-ups:** results.

### Branches 11 to 13: for shoppers who don't know specs (owner, 2026-12-01)

Designs: the "Kaido consult cards" canvas (claude.ai artifact 3feACg67U7hfADEoz9YTCY). Research: Microsoft's PC finder opens with
what you'll do in plain words; Intel's retail guidance and parent buying guides (Currys, Today's Parent) say gauge the
person's technical level, ask what the computer must do, and for a child check what the school and the child need.

| # | Branch | Marker | When | Options (brief) |
|---|---|---|---|---|
| 11 | A normal week | `[ask:week]` | "Help me decide", or they don't know what they need | up to 3 of: browsing and YouTube, films and series, video calls, school or office work (field office), games (also game), editing photos and videos (field video), learning to code (field code); exit "I'm not sure" |
| 12 | What the child plays | `[ask:kid]` | it's for a child or teenager | Roblox or Minecraft (games kids: any laptop runs them, a graphics card is a plus), EA FC / GTA / Call of Duty (games mid), no games, just school (field office); switch "They'll carry it to school" (carry daily); exit "I don't know what they play" (games kids) |
| 13 | What matters most | `[ask:priority]` | the use doesn't decide the laptop (browsing, office, school without games) | spend as little as I can (priority price), last for years (years: 16 GB, 2022+), easy to carry (carry daily), never slow (fast: 16 GB); exit "A good balance" |

"Help me decide" in the text chat now posts the week card instead of the budget card. The multi-pick card is now `multi: { max, lead }`
on any layout (`now`: 2 rows, "What bothers me:"; `week`: 3 in a grid, "In a normal week:"). Roblox is listed on the games card too.

## 4. The tree

```
Start
 |-- Spec named or laptop named --> answer directly, no cards
 |-- Third person ("for my son") --> [ask:who] replaces use tiles
 |
 [ask:use]  (existing tiles)
   |- Gaming ------------> [ask:games] -> [ask:budget] -> PICK
   |- School and uni ----> [ask:school] -> [ask:budget] -> PICK
   |- Work and coding ---> [ask:work] ---> (creative -> [ask:creative])
   |                                       [ask:budget] -> PICK
   |- Photo and video ---> [ask:creative] -> [ask:budget] -> PICK
   '- Help me decide ----> owns one? yes: [ask:now] / no: [ask:carry]
                           -> [ask:budget] -> PICK

PICK  (any use)
   |- Budget too low for the need --> [ask:stretch] -> PICK again
   '- Tune chips (optional, max 2): "Lighter to carry" [ask:carry],
      "Smoothest screen" [ask:screen], "Newer condition" [ask:condition]
```

**Maximum questions on any path:** use, one deep card, budget = 3 before a pick. Two optional tune taps after. The one exception is "Work, and I also game": work, games, budget, which is the use tap plus two deep cards, and then no tune chips are offered. Hard limit stays 5 taps, never 6.

Skips: any card whose answer is already in the brief is not shown. A shopper who says "I want it for Valorant, around 2,000" gets a pick with zero cards.

## 5. Build notes

### New or extension

- **One component, many option sets.** Build `ChoiceCard` with props `{ title, layout: "tiles" | "chips" | "buttons", multi?: boolean, options: {k, label, img?, say}[], exit }`. It extends the look of `UseTiles` (tile and exit pill) and reuses the existing tap-sends-text path. Branches 1, 2, 3, 5, 6, 8, 9, 10 are option sets only. Branch 7 needs `multi`. Branch 4 uses `chips` with small icons.
- `USES` / `UseTiles` stay as they are. "Help me decide" currently says "let's start with the money". Change its `say` and the model's next step to `[ask:now]` or `[ask:carry]`.
- `BudgetCard` stays. Its description line should read from the deep answer ("heavy games", "video") instead of only `game`/`other`.
- New picture files (3dicons style, in `/public/3d`): one per game group (three), one per creative option (two), plus carry icons. Chips need no pictures.
- Voice: a card appears the same way as `[ask:use]`. Add each marker to the server's vetted list. The orb shrinks while a card is showing, as today.

### Brief and needs

Extend `Brief` (currently `{ use, budget }`):

```ts
type Brief = {
  use?: Use; also?: "game" | "work" | "school";
  budget?: number;
  games?: "light" | "mid" | "heavy";
  field?: "code" | "code-heavy" | "office" | "design" | "photo" | "video" | "video-heavy" | "3d" | "music" | "stream";
  carry?: "daily" | "some" | "desk";
  who?: "me" | "child" | "teen" | "senior" | "gift";
  condition?: ("new" | "like-new" | "used")[];
  screen?: "fast" | "sharp" | "rich" | "big";
  pain?: string[];
};
```

Add one function, `needs(b: Brief)`, returning `{ minTier, minRamGB, minStorageGB, maxKg, minHz }`, from the tables above. `fits()` and the picker read only that. Rules:

| Answer | minTier | RAM | Storage | maxKg | Other |
|---|---|---|---|---|---|
| games light | 1 | 16 | 512 | none | cheapest in budget wins |
| games mid | 1 (2 preferred) | 16 | 512 | none | note on 512 GB |
| games heavy | 2 | 16 | 1 TB | none | desk note |
| code | 0 | 16 | 512 | none | i5 or Ryzen 5 and up |
| code-heavy | 0 (1 if AI) | 32 preferred | 1 TB | none | CPU H-series or i7+ |
| office | 0 | 8 acceptable, 16 preferred | 256 acceptable | none | used is fine, cheapest wins |
| design, photo | 0 | 16 | 512, 1 TB for photo | none | screen words from title |
| video | 1 | 16 | 1 TB | none | |
| video-heavy, 3d | 2 | 16 (32 preferred) | 1 TB | none | |
| music | 0 | 16 | 1 TB | none | CPU strong |
| carry daily | | | | 1.8 | size 13 to 14.5 |
| carry some | | | | 2.3 | |
| screen fast | | | | | minHz 240 (else 165) |

### Fix before shipping

- `tierOf` does not know the RX 6800S (Zephyrus G14 gets tier 0) and puts the RTX 4070 in tier 2. Add AMD RX 6800S to tier 2 so the Zephyrus can answer "light and strong". No tier 3 exists in stock, so "heavy" means tier 2.
- Per `considerations.md` section 12, some listing text is wrong (LOQ 15, Katana, GF63). The prompt must trust the structured fields (GPU, RAM, weight, price) over descriptions.

### "Why it fits you" lines (shopper words, listing data only)

`fits()` takes a `needs` and the answers. Examples, one check each, three at most:

| Answer | Line |
|---|---|
| games light | "Runs the games you play, and you don't need to spend more for them" (GPU model named after) |
| games mid | "{GPU} for GTA V and Apex" (names only the games they chose) |
| games heavy | "{GPU}, enough for the big new games you named" |
| code | "{CPU} and {RAM} RAM for coding" |
| code-heavy | "{RAM} RAM for Docker and virtual machines" (only if 32 GB; else a note: "16 GB is the minimum for this, plan to close tools you don't use") |
| office | "Light on price, enough for Excel and email" |
| photo or design | "{RAM} RAM and {storage} for your photos" |
| video | "{GPU} for editing, {storage} for the footage" |
| 3d | "{GPU} for AutoCAD or Blender" |
| music | "{CPU} and {RAM} RAM for your sessions" |
| carry daily | "{kg} kg, easy in a backpack" |
| carry desk | "A bigger {size}-inch screen for your desk" |
| screen fast | "{Hz} Hz screen for fast games" |
| condition used | "Used and tested, the results are on the listing" |
| child | "Light and simple, a good fit for school" |

Notes use the existing honest-note slot (one only): 512 GB for games or video, weight at or over 2.4 kg for carry daily, 16 GB for code-heavy, price above the ceiling. Wording stays "a trade-off, not a fault".

### Prompt additions (`src/server/chat/prompt.ts`)

Add, short:

- The extra cards, their markers and their question wording, with one line each on when to use them. "Ask a deep card only if it changes which laptop you'd show. Skip it if the shopper already said the answer."
- Order: use, then one deep card, then budget. Never two deep cards in a row except work plus games.
- A tapped answer arrives as plain text. Read it as the brief and don't ask it again.
- The game-group mapping (which games need which tier) and the work-field mapping (section 3). Real names only, no performance numbers.
- "A shopper who names specs gets a direct answer, no cards."
- "If the budget can't meet the need, say so kindly and open `[ask:stretch]`. Never call a cheaper laptop bad."
- Don't quote battery hours, colour accuracy or noise. Point to the tested results on the listing.
- No stock counts, no "N laptops match". Cards and lines describe fit, never what we have.
- Voice: one question, one marker at the end, the sentence before the marker stays under 15 words.
