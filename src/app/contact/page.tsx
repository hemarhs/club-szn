import type { Metadata } from "next";
import { PageIntro } from "@/components/ui/PageIntro";
import { Reveal } from "@/components/ui/Reveal";
import { Instagram } from "@/components/ui/Icons";
import { ContactForm } from "@/features/contact/ContactForm";
import { site } from "@/data/site";
import s from "./contact.module.css";

export const metadata: Metadata = {
  title: "Contact",
  description: "Get in touch with CLUB SZN in Chennai for general enquiries and event collaborations.",
  openGraph: { title: "Contact CLUB SZN", url: "/contact" },
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  const { email, collaborationsEmail, phone } = site.contact;
  return (
    <>
      <PageIntro
        index="05"
        eyebrow="Contact"
        title={
          <>
            Let&apos;s <em className="metal">talk.</em>
          </>
        }
        lede="Questions about an event, ideas for a collaboration or just want to say hello? Here's how to reach CLUB SZN."
      />

      <section className="section">
        <div className={`container ${s.layout}`}>
          <div className={s.channels}>
            <Reveal className={s.channel}>
              <p className="section-num">Instagram</p>
              <h2>The fastest way to reach us.</h2>
              <p>Follow for new event announcements, and send us a DM for anything else.</p>
              <a href={site.social.instagram.url} target="_blank" rel="noopener noreferrer" className={s.ig}>
                <Instagram /> {site.social.instagram.handle}
              </a>
            </Reveal>

            <Reveal className={s.channel} delay={0.05}>
              <p className="section-num">General enquiries</p>
              <h2>Questions about an event?</h2>
              <p>Ask us about upcoming events, entry, timings or anything else you&apos;d like to know.</p>
              {email ? (
                <a href={`mailto:${email}`} className="link-arrow">
                  {email}
                </a>
              ) : (
                <p className="placeholder-note">Email address coming soon</p>
              )}
              {phone && <a href={`tel:${phone.replace(/\s/g, "")}`}>{phone}</a>}
            </Reveal>

            <Reveal className={s.channel} delay={0.1}>
              <p className="section-num">Event collaborations</p>
              <h2>Let&apos;s build a SZN together.</h2>
              <p>We&apos;re open to working with:</p>
              <ul>
                <li>Brands and sponsors</li>
                <li>Venues in and around Chennai</li>
                <li>Artists, DJs and performers</li>
                <li>Photographers and creators</li>
              </ul>
              {collaborationsEmail ? (
                <a href={`mailto:${collaborationsEmail}`} className="link-arrow">
                  {collaborationsEmail}
                </a>
              ) : (
                <p className="placeholder-note">Collaborations email coming soon</p>
              )}
            </Reveal>

            <Reveal className={s.channel} delay={0.15}>
              <p className="section-num">Based in</p>
              <h2>
                {site.location.city}, {site.location.country}
              </h2>
            </Reveal>
          </div>

          <Reveal className={s.formWrap} delay={0.1}>
            <div className={s.formRail} aria-hidden>
              <span>Club SZN</span>
              <span>Correspondence</span>
            </div>
            <h2 className={s.formTitle}>
              Send a <em>message</em>
            </h2>
            <ContactForm />
          </Reveal>
        </div>
      </section>
    </>
  );
}
