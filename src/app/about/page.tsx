import type { Metadata } from "next";
import Link from "next/link";
import { PageIntro } from "@/components/ui/PageIntro";
import { Reveal, RevealText } from "@/components/ui/Reveal";
import { SmartImage } from "@/components/ui/Media";
import { ArrowRight, Instagram } from "@/components/ui/Icons";
import { site } from "@/data/site";
import { Formats } from "@/components/home/Formats";
import { CityBand } from "@/components/home/CityBand";
import { resolveImage } from "@/lib/media";
import s from "./about.module.css";

export const metadata: Metadata = {
  title: "About",
  description:
    "CLUB SZN is a Chennai-based social community creating parties, celebrations and gatherings that bring people together.",
  openGraph: { title: "About CLUB SZN", url: "/about" },
  alternates: { canonical: "/about" },
};

const values = [
  ["Belonging", "Walk in on your own, leave as part of something. Every SZN event is designed so it's easy to meet people."],
  ["Celebration", "Festivals, seasons, milestones or just a Saturday: we think there's always a reason to get together."],
  ["Good energy", "The right music, the right room and the right crowd. We care about how a night feels, not just how it looks."],
  ["Memories", "We capture the night so you can come back to it. The best moments deserve more than one evening."],
];


const reasons = [
  ["Meet people worth knowing", "A community of people in Chennai who like showing up, dressing up and making new friends."],
  ["Hear about it first", "New events are announced to the community on Instagram before anywhere else."],
  ["Experiences with care", "Every SZN is planned with attention to detail, from the invite to the last photo."],
  ["Be part of what's next", "CLUB SZN is growing with its people. Ideas, collaborations and new faces are always welcome."],
];

export default function AboutPage() {
  const wide = resolveImage({ type: "image", src: site.assets.aboutImages[2], alt: "The CLUB SZN community" });
  const portrait = resolveImage({ type: "image", src: site.assets.aboutImages[0], alt: "CLUB SZN community moment" });

  return (
    <>
      <PageIntro
        index="02"
        eyebrow="About"
        title={
          <>
            It&apos;s social <em className="metal">szn.</em>
          </>
        }
        lede="CLUB SZN is a community-driven social and event brand from Chennai. We create parties, celebrations and gatherings that bring people together, and we make sure every one of them is worth remembering."
      />

      <Reveal className={s.bleed} y={0}>
        <div className={s.bleedFrame}>
          <SmartImage item={wide} sizes="100vw" />
        </div>
        <div className={`container ${s.bleedCap}`}>
          <span>Fig. 01 — The community</span>
          <span>{site.location.city}, {site.location.country}</span>
        </div>
      </Reveal>

      {/* Who we are */}
      <section className="section" aria-labelledby="who">
        <div className={`container ${s.split}`}>
          <div className={s.label}>
            <p className="section-num">01 — Who we are</p>
          </div>
          <div>
            <h2 id="who" className={s.big}>
              <RevealText text="More than an event." /> <em>It&apos;s a community.</em>
            </h2>
            <Reveal className={`body-copy dropcap ${s.cols}`} delay={0.1}>
              <p>
                CLUB SZN is built on a simple idea: Chennai deserves more nights that bring people together. Not just
                another party, but an experience you feel part of, with people you actually want to see again.
              </p>
              <p>
                Each event is its own season, its own SZN. A new theme, a new reason to celebrate and a new set of
                memories. What stays the same is the community that shows up for it.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* What we represent */}
      <section className={`section on-paper ${s.values}`} aria-labelledby="represent">
        <div className="container">
          <div className={s.valuesHead}>
            <p className="section-num">02 — What we represent</p>
            <h2 id="represent" className={s.big}>
              Four things <em>we stand for.</em>
            </h2>
          </div>
          <ol className={s.valueList}>
            {values.map(([t, d], i) => (
              <Reveal as="li" key={t} className={s.value} delay={i * 0.05}>
                <span className={s.vNum}>0{i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Our community */}
      <section className="section" aria-labelledby="community">
        <div className={`container ${s.community}`}>
          <Reveal className={s.portrait} y={60}>
            <div className={s.portraitFrame}>
              <SmartImage item={portrait} sizes="(min-width: 980px) 40vw, 100vw" />
            </div>
            <p className={s.figcap}>Fig. 02 — Your people</p>
          </Reveal>
          <div className={s.communityText}>
            <Reveal>
              <p className="section-num">03 — Our community</p>
            </Reveal>
            <h2 id="community" className={s.big}>
              <RevealText text="Your people," /> <em>all in one room.</em>
            </h2>
            <Reveal className="body-copy" delay={0.1}>
              <p>
                The SZN community is made up of people across Chennai who enjoy good company, great music and a
                reason to celebrate. Come with friends or come on your own. Either way, you&apos;ll be among people
                who are there for the same reason you are.
              </p>
              <p>
                It&apos;s friendly, it&apos;s welcoming and it&apos;s a little bit exclusive in the best way: the
                people who are part of it are what make it special.
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Experiences */}
      <section className="section" aria-labelledby="experiences" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className={s.valuesHead}>
            <p className="section-num">04 — The experiences we create</p>
            <h2 id="experiences" className={s.big}>
              Different nights, <em>same energy.</em>
            </h2>
          </div>
          <Formats />
        </div>
      </section>

      <CityBand a="The city is yours" b="It's social szn" />

      {/* Vision */}
      <section className={`section ${s.vision}`} aria-labelledby="vision">
        <div className="container">
          <Reveal>
            <p id="vision" className="section-num" style={{ justifyContent: "center" }}>
              05 — Our vision
            </p>
          </Reveal>
          <Reveal delay={0.1}>
            <blockquote className={s.visionQuote}>
              To make every season in Chennai a <em>social szn.</em>
            </blockquote>
          </Reveal>
          <Reveal delay={0.2}>
            <p className={s.visionText}>
              We want CLUB SZN to be the name people think of when they want a night out that feels considered,
              welcoming and genuinely fun, and a community they&apos;re proud to be part of.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Why join */}
      <section className="section" aria-labelledby="why">
        <div className="container">
          <div className={s.valuesHead}>
            <p className="section-num">06 — Why be part of it</p>
            <h2 id="why" className={s.big}>
              Your SZN <em>starts here.</em>
            </h2>
          </div>
          <div className={s.reasons}>
            {reasons.map(([t, d], i) => (
              <Reveal key={t} className={s.reason} delay={i * 0.06}>
                <span className={s.vNum}>0{i + 1}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className={s.closing}>
            <Link href="/events" className="btn btn--primary">
              Explore Events <ArrowRight />
            </Link>
            <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
              <Instagram /> Follow {site.social.instagram.handle}
            </a>
          </Reveal>
        </div>
      </section>
    </>
  );
}
