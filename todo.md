# TODO

## Priority

- Competitor prices: show what the same laptop costs at Georgian shops (Zoommer, Alta) and how much the shopper saves, written like Back Market: a green "Save 350 ₾" under our price, then "Zoommer: 2,600 ₾" in grey. Needs a competitor price per listing (field in the admin form, maybe a scraper later) and a rule for when to show it (only when we're cheaper). (owner 2026-12-02)
  - Built: listing fields competitorPrice, competitorShop, onlyInGeorgia (admin form, DB, type) and the card display (mint "Cheaper than" ticket, blue "Only here in Georgia" ticket, green save line). Still open: filling in the prices on real listings (by hand in the admin form for now; maybe a scraper later).

Description should save different language results. for example
ka: "გეიმინგ ლეპტოპი"
en: "gaming laptop"
ru: "..."

it will be ok if not all of them are filled, most important is for at least one of them to have value.

add column isCertified which is false by default

## Features

- SOLD LAPTOPS ADD MORE CONTENT
- USER PAGES / SHOP PAGEs
- [x] REPLACE TEXT WITH LOGO ON LANDING MOBILE
- Kaidoverified etc
- Optimistic updates (hearting)
- Backend multiple language support
- site statistics
- view count
- autotagging (rtx? gaming. price <2.5k? budget.). Tags are internal: hidden from shoppers, used for categories, search and the AI chat. Needs more design: which rules, whether the admin can override a tag, and when tags get recomputed (on save, or when prices change).

## Improvements

- Voice: a pronunciation glossary for laptop names the voice gets wrong (TUF said like "tough", ROG, Aorus, Zephyrus), applied to the spoken name before Groq reads it (owner, 2026-12-01)

- GEORGIAN FONT
- tooltips in content moderation
- system settings (define front page laptops)
- Chart for price ranges shadcn https://ui.shadcn.com/docs/components/chart
- slider step forms for registering initially, then for posting the laptop.

## Backend

- [x] Move away from sqlite (Turso, locally too)
- move to postgress
- many to many fix

## Frontend

- [ ] profile settings

## User Model & Registration

- [x] username
- [ ] joindate
- [ ] email verification (email must be verified to be able to post)
- [ ] facebook auth

## Admin

- [x] usable admin dashboard

  - [x] content moderation
  - [x] user moderation
  - [ ] laptop updating
    - [x] update from form
    - [ ] inline updating on the page

- [ ] Kaido verified

## Completed

- [x] Filtering
- [x] Favorites
- [x] Get distinct parts
- [x] Get amount of favorited items by user
- [x] turn key highlihgts into accordion
- [x] IsAdmin
- [x] profile page
- [x] approve in frontend as well
- [x] ux improvements in content moderation
- [x] tags

## Site plan, later (2026-11-28, see .planning/site-content/plan.md)

- Test results per laptop: a field on the listing and in the admin form, shown in "Tested by us" on the laptop page, plus one real report on the homepage
- Fill shop details in src/kd/content.ts: WhatsApp number (buttons stay hidden until set), address, hours, About text and photos, full testing checklist
- Check the condition lines and FAQ answers in src/kd/content.ts
- Header nav: Laptops, How we test, Guides, About, Ask button and WhatsApp
- Shop by need pages (/laptops/for-school, for-university, for-gaming, for-everyday); category tags stand in for now
- URLs: /search to /laptops, /laptop/{id} to /laptops/{slug}, merge /explore into /laptops, redirect old paths
- Guides G1 to G7 from the plan, then the /guides hub
- Compare page
- Reviews section linked to Google Maps or Facebook, once real reviews exist
- Decide whether shoppers log in with Google at all (favorites could live in the browser)
- AI chat: the prompt still says "Contact button on the laptop's page"; point it to the chat and WhatsApp
- AI chat: budget step is now 1,000 to 4,000 ₾ in three steps (Entry, Mid, High end); check each step's description
- AI chat: the owner takes over a chat and keeps talking to the shopper
- Georgian and Russian copy for every page

## Kaido orb, later (2026-11-29, see .planning/orb)

- Chat: pass `state` to the orbs in AskScreen. "thinking" from send until the first token streams in, "talking" while the answer streams, "idle" when it's done
- Chat: the small avatar orbs should only animate on the latest bot message; the older ones stay idle
- Voice mode: "listening" while the mic is open, with `voice` = the mic (`openMicrophone` in orb/audio.ts). Then "thinking", then "talking" with `voice` = the reply's audio (`analyserForElement`, or the voice SDK's AnalyserNode)
- Voice mode: big orb with `touch` on, so it leans toward the finger and ripples on tap
- Pick S1 Pearl or S4 Aurora, make it the default and remove the skin switch from Orb.tsx
