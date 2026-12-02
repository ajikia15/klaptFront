import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { CHECKS, CONDITIONS, FAQ, SHOP, STEPS, waLink } from "./content";
import { CircleLink, Screen } from "./ui";

// Alpha: plain content blocks, shared by the info pages and the home sections. Design comes later.

export const Todo = ({ children }: { children: ReactNode }) => (
  <span className="rounded border border-dashed border-amber-500 px-1.5 text-sm text-amber-700">To fill: {children}</span>
);

export const Section = ({ title, more, children }: { title: string; more?: LinkProps & { label: string }; children: ReactNode }) => (
  <section className="px-5 pt-8">
    <div className="flex items-baseline justify-between gap-3 pb-3">
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
      {more && (
        <Link {...more} className="shrink-0 text-base text-[#4a4a4e] underline-offset-2 hover:underline">
          {more.label}
        </Link>
      )}
    </div>
    {children}
  </section>
);

export const Items = ({ items, numbered }: { items: { t: string; d: string }[]; numbered?: boolean }) => (
  <ol className="grid gap-2 md:grid-cols-2">
    {items.map((x, i) => (
      <li key={x.t} className="rounded-[22px] bg-white px-4 py-3.5">
        <div className="font-semibold">
          {numbered && `${i + 1}. `}
          {x.t}
        </div>
        <div className="mt-0.5 text-[15px] leading-snug text-[#55555a]">{x.d}</div>
      </li>
    ))}
  </ol>
);

export const Checks = () => (
  <>
    <Items items={CHECKS} />
    <p className="mt-2 text-sm">
      <Todo>the rest of the checks from your testing process</Todo>
    </p>
  </>
);
export const Conditions = () => <Items items={CONDITIONS} />;
export const Steps = () => <Items items={STEPS} numbered />;

export const FaqList = ({ n = FAQ.length }: { n?: number }) => (
  <div className="grid gap-2">
    {FAQ.slice(0, n).map((f) => (
      <details key={f.q} className="rounded-[22px] bg-white px-4 py-3.5">
        <summary className="cursor-pointer font-semibold">{f.q}</summary>
        <p className="mt-2 text-[15px] leading-snug text-[#55555a]">{f.a}</p>
      </details>
    ))}
  </div>
);

export const WhatsApp = ({ text, className = "" }: { text?: string; className?: string }) => {
  const href = waLink(text);
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={`kd-btn wa ${className}`}>
      Message us on WhatsApp
    </a>
  ) : null;
};

function Page({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <Screen>
      <div className="px-5 pt-4">
        <CircleLink label="Home" to="/">
          <ArrowLeft size={22} strokeWidth={1.7} />
        </CircleLink>
        <h1 className="mt-4 font-display text-[30px] font-bold tracking-[-0.03em]">{title}</h1>
        <p className="mt-2 max-w-[640px] text-base leading-snug text-[#55555a]">{intro}</p>
      </div>
      {children}
    </Screen>
  );
}

export const HowWeTest = () => (
  <Page title="How we test every laptop" intro="Before a laptop goes on the site, we check it ourselves. The results go on its page, including anything that isn't perfect.">
    <Section title="What we check">
      <Checks />
    </Section>
    <Section title="What New, Like new and Used mean">
      <Conditions />
    </Section>
  </Page>
);

export const HowToBuy = () => (
  <Page title="How buying works" intro="There's no checkout on the site. You see the laptop first, and pay only if you like it.">
    <Section title="Four steps">
      <Steps />
    </Section>
    <Section title="Is there a warranty?">
      <p className="text-base leading-snug text-[#55555a]">
        Not for now. Instead, every laptop is tested and its results are on its page, so you know exactly what you're getting. You check it yourself before you pay.
      </p>
    </Section>
    <div className="px-5 pt-6">
      <WhatsApp text="Hi, I'd like to buy a laptop" />
    </div>
  </Page>
);

export const About = () => (
  <Page
    title={`About ${SHOP.name}`}
    intro={`${SHOP.name} sells laptops, new and used. We test every one, keep prices as low as we can, and tell you about any problem before you ask.`}
  >
    <Section title="Who we are">
      <p className="text-base">
        <Todo>your name, a few lines about the shop, and real photos</Todo>
      </p>
    </Section>
    <Section title="Find us">
      <dl className="grid gap-2 text-base">
        <div>
          <dt className="font-semibold">Address</dt>
          <dd>{SHOP.address || <Todo>address, or say you always bring the laptop</Todo>}</dd>
        </div>
        <div>
          <dt className="font-semibold">Hours</dt>
          <dd>{SHOP.hours || <Todo>opening hours</Todo>}</dd>
        </div>
        <div>
          <dt className="font-semibold">WhatsApp</dt>
          <dd>{SHOP.whatsapp ? <WhatsApp className="mt-1" /> : <Todo>WhatsApp number in src/kd/content.ts</Todo>}</dd>
        </div>
      </dl>
    </Section>
    {/* The assistant's suggestion photos are licensed stand-ins; their licences ask for this credit. */}
    <div id="photo-credits">
      <Section title="Photo credits">
        <ul className="grid gap-1.5 text-[14px] text-[#55555a]">
          {PHOTO_CREDITS.map(([what, who, licence, url]) => (
            <li key={url}>
              {what}: {who},{" "}
              <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {licence}, Wikimedia Commons
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  </Page>
);

const PHOTO_CREDITS: [string, string, string, string][] = [
  ["Students with a laptop", "Kallie Hagel", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Discussing_Wikipedia_in_a_Library.jpg"],
  ["A game on a laptop", "TechEquity", "CC BY-SA 4.0", "https://commons.wikimedia.org/wiki/File:Playing-video-game-on-laptop-coding.jpg"],
  ["A woman using a laptop at home", "Shixart1985", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Senior_woman_using_laptop_at_home.jpg"],
  ["Working on a laptop at home", "Shixart1985", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:Working_on_a_laptop_while_enjoying_a_cup_of_coffee_at_home.jpg"],
];

export const Faq = () => (
  <Page title="Questions people ask" intro="Can't find yours? Ask our assistant or message us.">
    <Section title="Buying from us">
      <FaqList />
    </Section>
  </Page>
);
