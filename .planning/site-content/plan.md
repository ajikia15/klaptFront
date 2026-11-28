# Kaido site plan, round 1

Made 2026-11-28 from `PRODUCT.md`, `research.md` (evidence for every line below), the current routes and the 14 logged chats. Reply by id to keep, cut or change ("cut P9, H5", "keep all H"). No layout or visual design here. That comes next, on a board.

The 14 logged chats are our own testing ("Help me pick a laptop", "Gaming", "Up to $2,000"), so this plan has no real customer voice yet. Once real chats and WhatsApp questions come in, rename sections and FAQ items in the shoppers' own words.

## 1. Page tree

```
Home (/)
├── Laptops (/laptops)                       now /search and /explore
│   ├── For school (/laptops/for-school)
│   ├── For university (/laptops/for-university)
│   ├── For gaming (/laptops/for-gaming)
│   ├── For everyday (/laptops/for-everyday)
│   └── [Laptop] (/laptops/{slug})           now /laptop/{id}
├── Ask (/ask)                               the AI assistant
├── How we test (/how-we-test)               includes what each condition means
├── How buying works (/how-to-buy)
├── Guides (/guides)
│   └── [Guide] (/guides/{slug})
├── FAQ (/faq)
├── About (/about)                           the shop, contact, WhatsApp, hours
└── Compare (/compare)                       later
```

Not in the nav: login, favorites, profile, admin.

## 2. Pages

| id | Page | URL | Why it exists | When |
|---|---|---|---|---|
| P1 | Laptop page with test report | `/laptops/{slug}` | The main trust claim: tested, with results on the listing, known issues said as trade-offs. No Georgian seller does this. | now |
| P2 | Laptops (all, with simple filters) | `/laptops` | For shoppers who skip the chat. Filters by use, budget in ₾, new or used, with plain labels and no raw spec jargon. Absorbs Explore's search and tag tiles. | now |
| P3 | Shop by need pages | `/laptops/for-*` | One page per audience in PRODUCT.md: the listing with a preset filter and one plain intro line. Linked from home and from the chat. | now |
| P4 | Ask | `/ask` | The bet. It's the only "help me choose" on the site. Already built. | now |
| P5 | How we test + conditions | `/how-we-test` | PRODUCT.md promises to show the process and what was checked. Also gives New, Like new and Used one plain line each. | now |
| P6 | How buying works | `/how-to-buy` | With no checkout, shoppers need the steps: contact, see it (we bring it, Tbilisi), pay by transfer. It also says plainly that there's no warranty and why testing covers it. | now |
| P7 | About | `/about` | Real photos, your name, WhatsApp, hours. NN/g ties real photos and a reachable person to trust. Contact lives here, not on its own page. | now |
| P8 | FAQ | `/faq` | Parents' doubts: is used OK, why no warranty, how do I pay, can you bring it to me. | now |
| P9 | Guides hub + guides | `/guides`, `/guides/{slug}` | Plain-language help nobody in Georgia offers for laptops. Also the chat's sources. See section 5. | later (after P1 to P8) |
| P10 | Compare | `/compare` | Baymard: 67% use compare on spec-heavy sites. The chat already compares in words, so it can wait. | later |

## 3. Homepage sections, top to bottom

| id | Section | What it shows (real content) | Why | Evidence |
|---|---|---|---|---|
| H1 | Find the right laptop for you | One line saying who we are, the chat launcher (the current hero) and a WhatsApp button | Say what you sell and how you differ. Make the chat the first thing they see. | NN/g homepages, research 2 |
| H2 | Why buy here | Three points: best prices, every laptop tested, we tell you about any problem | The three trust pillars in PRODUCT.md | Back Market promise block, research 2.7 |
| H3 | What do you need it for? | Tiles: School, University, Gaming, Everyday, each opening a P3 page | Match the audience groups, with no specs needed | Back Market "Shop by lifestyle", research 4 |
| H4 | Just tested | The newest laptops, each with its condition and price in ₾ | Shows the range (Baymard: a narrow homepage makes people think you don't sell it) and ties to testing. Replaces "Made for you", which claims personalisation we don't do. | research 2 |
| H5 | Best for gaming | Row of gaming laptops | Your filler row. Gamers are a named audience. | owner |
| H6 | See how we test one | One real listing with its test results opened | Proof instead of a claim | research 7.2 item 5 |
| H7 | What New, Like new and Used mean | Three words, one plain line each, linking to P5 | Three words need a meaning a non-expert can picture | Back Market grade table, research 3.2 |
| H8 | How buying works | 3 steps: ask or WhatsApp, we show you the laptop, pay by transfer if you like it | No checkout, so the steps must be obvious | Alta "how to buy", research 7.1 |
| H9 | Questions people ask | 4 to 5 FAQ items, linking to P8 | Answers doubts before they leave | Refurbed, Back Market homepage FAQ |
| H10 | What customers say | Reviews pulled from or linked to Google Maps or Facebook | Self-hosted reviews are discounted on small sites (Baymard 62%) | research 5.2. Only once real reviews exist. |
| H11 | Footer | See section 4 | | |

On "Best sellers": I left it out until there are real sales to back it. Never invent. "Just tested" (H4) does the same job honestly.

## 4. Navigation

**Header, left to right:** Logo (home), Laptops, How we test, Guides (once P9 exists), About, then the **Ask the assistant** button on the right. A WhatsApp icon sits next to it. On phones: logo, Ask button, menu.

**Footer groups:**
- **Shop:** Laptops, For school, For university, For gaming, For everyday, Ask the assistant
- **How it works:** How we test, How buying works, FAQ, Guides
- **About:** About us, WhatsApp, Phone, Hours, Instagram/Facebook

**URLs:** `/search` → `/laptops`, `/explore` → merged into `/laptops`, `/laptop/{id}` → `/laptops/{slug}`. The slug comes from the title (`asus-tuf-a15`), with a short number added only when two listings share a model. Old paths redirect.

## 5. Guides (P9), ranked

Scores are 1 to 10. Total = impact x 0.4 + fit x 0.3 + search x 0.2 + effort x 0.1, where a higher effort score means less work. Search scores are guesses: I have no Georgian search data.

| id | Guide | What it adds that search results don't | Impact | Fit | Search | Effort | Total |
|---|---|---|---|---|---|---|---|
| G1 | Is a used laptop OK? | Our real test results and the trade-offs, said plainly | 9 | 10 | 6 | 9 | 8.7 |
| G2 | Laptop for school | Real listings in ₾ at each budget, in Georgian | 9 | 9 | 7 | 8 | 8.5 |
| G3 | Gaming laptop under 2,000 / 3,000 ₾ | Real laptops and what they actually run | 8 | 9 | 7 | 7 | 8.0 |
| G4 | Laptop for university | By study type (design, coding, everyday) with real picks | 8 | 9 | 6 | 8 | 7.9 |
| G5 | Buying a laptop for your child | Written for the parent who doesn't know tech | 8 | 9 | 5 | 8 | 7.7 |
| G6 | What to check when buying a used laptop | Our own checklist, also proof that we do it | 7 | 9 | 7 | 8 | 7.7 |
| G7 | RAM, storage and processor in plain words | "How much do I need" answered per use | 8 | 7 | 7 | 8 | 7.5 |

Start with G1 to G3. Every guide links to the hub and to P3 pages, and the hub links to every guide. Languages: English while in development. At launch, P1 to P8 must exist in Georgian, guides in Georgian first, Russian and English after.

## 6. Skip

- Cart, checkout, instalments, price reservation: no online payment.
- Warranty page and guarantee badges: there's no warranty. P6 says so plainly and points to testing.
- Return window or trial copy: buying face to face, "look it over before you pay", does the job.
- Stock counts, "in stock" badges, "only 2 left": project rule, and against the voice.
- "Best sellers" without sales data: it would be an invented claim (see H4).
- Press logos, customer-count numbers, sustainability stats: we can't back them, and they don't fit the audience.
- Trade-in, loyalty, referral, gift cards, B2B, vacancies: not asked for. Trade-in might come later.
- Accessory upsell rows: we sell laptops only.
- A big blog: 3 to 7 guides are enough.
- A second finder or quiz: the chat is the finder.
- A separate Contact page: it lives in About and the footer.

## 7. Questions that block the plan

1. Is there a place people can visit (address, hours), or do you always bring the laptop? This decides H8, P7 and the About content.
2. Where can we link real reviews (Google Maps, Facebook, Instagram)? This decides H10.
3. What exactly do you check on every laptop? Send the list from your old testing pitch, so P1, P5 and H6 use your real checks.
4. Should shoppers log in with Google at all? I'd remove it from the shopper side (favorites could live in the browser) and keep login for admin only.
