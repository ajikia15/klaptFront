# TODO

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
- autotagging (rtx? gaming. price <2.5k? budget.)

## Improvements

- GEORGIAN FONT
- tooltips in content moderation
- system settings (define front page laptops)
- Chart for price ranges shadcn https://ui.shadcn.com/docs/components/chart
- slider step forms for registering initially, then for posting the laptop.

## Backend

- [ ] Move away from sqlite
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
