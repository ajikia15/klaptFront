// The site's own words (PRODUCT.md, plan in .planning/site-content/plan.md). Alpha copy: the owner edits it here.
// Empty SHOP fields render as a visible "to fill" note on the info pages and hide the buttons that need them.
export const SHOP = {
  name: "Kaido",
  whatsapp: "995598857374", // digits with country code
  address: "",
  hours: "",
};

export const waLink = (text?: string) =>
  SHOP.whatsapp ? `https://wa.me/${SHOP.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ""}` : null;

export const TRUST = [
  { t: "Best prices", d: "We keep our prices as low as we can." },
  { t: "Every laptop tested", d: "We check each one ourselves and put the results on its page." },
  { t: "We tell you about any problem", d: "If something isn't perfect, it's on the laptop's page before you ask." },
];

// ponytail: the owner named these three; the rest of the checklist comes from their testing pitch.
export const CHECKS = [
  { t: "Keyboard", d: "Every key." },
  { t: "Screen", d: "The whole display." },
  { t: "Graphics", d: "Under load, the way games and heavy apps use it." },
];

// Keys match the listing's condition field.
export const CONDITIONS = [
  { key: "new", t: "New", d: "Never used." },
  { key: "like-new", t: "Like new", d: "Used before, with no marks you'd notice." },
  { key: "used", t: "Used", d: "Shows signs of use, like light scratches. Anything we found is listed on its page." },
];

export const STEPS = [
  { t: "Choose a laptop", d: "Browse, or ask our assistant to help you pick one." },
  { t: "Get in touch", d: "In the chat or on WhatsApp. Tell us which laptop you like." },
  { t: "See it in person", d: "Come to us, or we bring it to you. Around Tbilisi for now." },
  { t: "Pay if you like it", d: "By bank transfer, right there. You never pay before you've seen it." },
];

export const FAQ = [
  {
    q: "I don't know much about laptops. Can you help me choose?",
    a: "Yes, that's what our assistant is for. Tell it what you need the laptop for and how much you want to spend. It suggests laptops that fit and explains why in plain words. You can also message us on WhatsApp.",
  },
  {
    q: "Is a used laptop a good idea?",
    a: "A used laptop costs much less than the same one new. We test every one and list anything that isn't perfect, so you know exactly what you're getting before you pay.",
  },
  {
    q: "Do you give a warranty?",
    a: "Not for now. Instead, every laptop is tested, its results are on its page, and you check it yourself before you pay.",
  },
  { q: "How do I pay?", a: "By bank transfer, once you've seen the laptop and you like it. We don't take payment on the site." },
  { q: "Can you bring the laptop to me?", a: "Yes, around Tbilisi. Or you can come to us and see it." },
];

// Buyers reviews for the strip in Reviews.tsx. Real ones only, with the buyer's permission and photo; never invent one.
// While this is empty the strip renders nothing.
export type Review = {
  name: string; // shown on the white tag over the photo
  photo: string; // the buyer's photo, URL
  quote: string; // their words
  rating: 1 | 2 | 3 | 4 | 5;
  laptopId: number; // the listing they bought; its photo, name and price come from the shop
};
export const REVIEWS: Review[] = [];
