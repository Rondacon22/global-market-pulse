import { PageHero } from '../ui';
import { Link } from '../router';

const UPDATED = '13 December 2026';

function Sections({ items }) {
  return (
    <section className="s-section bg-white">
      <div className="s-container">
        <div className="mx-auto max-w-3xl space-y-12">
          {items.map(([title, body]) => (
            <div key={title}>
              <h2 className="s-h3 text-ink">{title}</h2>
              <div className="s-body mt-4 space-y-4 [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-6">{body}</div>
            </div>
          ))}
          <p className="border-t border-stone pt-8 text-sm text-slate">Last updated: {UPDATED}.</p>
        </div>
      </div>
    </section>
  );
}

const contact = <Link to="/contact" className="s-link">contact form</Link>;

export function Privacy() {
  return (
    <>
      <PageHero crumb="Privacy" eyebrow="Privacy policy" title="What we keep, and why." intro="In plain words: Global Market Pulse keeps as little about you as it can, never sells or shares it, and shows no advertising. Here is exactly what is stored, where, and how to remove it." />
      <Sections items={[
        ['You don’t need to give us anything', <>
          <p>You can read the website and use the whole dashboard without an account, without giving a name or email, and without cookies. Everything below only applies if you choose to use that feature.</p>
        </>],
        ['Kept only in your own browser', <>
          <p>Your watchlist, saved routes, theme, colour and pop-up choices, filters and tour progress are saved in your browser’s storage on your device. They are not sent to us. Clearing this site’s data in your browser deletes them.</p>
        </>],
        ['If you create an account', <>
          <ul>
            <li><strong>What we store:</strong> your username, your password and recovery code as one-way scrambled “hashes” (we can’t see the real ones), and your watchlist, custom alerts, saved routes and settings so they follow you between devices.</li>
            <li><strong>No email address</strong> is asked for or stored.</li>
            <li><strong>Deleting it:</strong> you can delete your account and everything in it at any time from the account menu in the dashboard (the person icon).</li>
          </ul>
        </>],
        ['If you turn on phone alerts', <>
          <p>We store your device’s notification address (given by your browser’s push service, such as Google, Apple or Mozilla), your alert rules and saved routes, so the server knows what to send. Turning phone alerts off deletes them.</p>
        </>],
        ['If you write to us or sign up for updates', <>
          <ul>
            <li><strong>Contact form:</strong> your name, topic, message, and the email address and/or WhatsApp number you give us. We use them only to reply to you, in the way you chose. Messages are kept until we delete them, and we keep at most the 500 most recent.</li>
            <li><strong>WhatsApp:</strong> if you choose WhatsApp, a person replies from our own WhatsApp account, where WhatsApp’s (Meta’s) own privacy policy applies. No automated messages are sent.</li>
            <li><strong>Product updates:</strong> your email address, used only for occasional updates about the site. To be removed, ask us through the {contact}.</li>
          </ul>
        </>],
        ['The AI helper', <>
          <p>When you ask the AI helper a question, your question and a small summary of the data on your screen are sent to an AI model run by Cloudflare (Workers AI) to write the answer. We don’t store your questions or the answers.</p>
        </>],
        ['Error reports', <>
          <p>If part of the site breaks in your browser, a short report is sent to us so we can fix it: the error text, which page, and your browser type (for example “Chrome”). It contains no name, address or other personal details.</p>
        </>],
        ['Protecting the service from abuse', <>
          <p>To stop spam and password guessing, the server counts requests per internet (IP) address. These counters are deleted after at most one hour.</p>
        </>],
        ['Backups', <>
          <p>Once a week, a locked (encrypted) copy of the data described above is made so it can be restored if something goes wrong. It can only be opened with a key that only the site owner holds, and each copy is deleted after 90 days.</p>
        </>],
        ['Services we rely on', <>
          <ul>
            <li><strong>Cloudflare</strong> and <strong>GitHub</strong> host the website and our server. Like any web host, they process your internet address to deliver pages.</li>
            <li><strong>Google Fonts</strong> supplies the typefaces, so your browser requests them from Google.</li>
            <li><strong>Open-Meteo</strong> supplies the real weather on the Weather map. Your browser asks it for the weather in our fixed list of regions (never your own location).</li>
            <li>The country figures come from the <strong>World Bank</strong> and the <strong>IMF</strong>, downloaded by us in advance, so your browser does not contact them.</li>
          </ul>
        </>],
        ['What we never do', <>
          <p>No advertising, no tracking or analytics cookies, no profiles of visitors, and no selling, renting or sharing of your data with anyone else.</p>
        </>],
        ['Your choices', <>
          <p>You can see, change or delete your account data in the dashboard at any time. For anything else (for example, to have a contact message or your email address deleted, or to ask what we hold about you) send us a message through the {contact} and we will do it as soon as possible.</p>
          <p>This site is not intended for children under 13.</p>
        </>],
        ['Changes', <>
          <p>If we change what we collect, we will update this page and the date below.</p>
        </>],
      ]} />
    </>
  );
}

export function Terms() {
  return (
    <>
      <PageHero crumb="Terms" eyebrow="Terms of use" title="The ground rules." intro="Global Market Pulse is free to use. By using the website or dashboard, you agree to these simple terms." />
      <Sections items={[
        ['Not financial advice', <>
          <p>Global Market Pulse is for information and learning. Market moves, commodity prices and shipping conditions on the dashboard are <strong>simulated</strong>; the country figures (from the World Bank and IMF) and weather (from Open-Meteo) are real but may be delayed or incomplete. Nothing here is investment, financial, trading or shipping advice. Check important decisions with official sources and qualified professionals.</p>
        </>],
        ['The AI helper can be wrong', <>
          <p>Answers from the AI helper are written automatically and may be inaccurate or incomplete. Treat them as a starting point, not a fact.</p>
        </>],
        ['Using the site fairly', <>
          <p>Please don’t:</p>
          <ul>
            <li>try to break into, overload or disrupt the site or its server;</li>
            <li>create accounts or send messages automatically, or send spam;</li>
            <li>use the contact form, accounts or AI helper for anything unlawful, abusive or misleading.</li>
          </ul>
          <p>We may limit or remove access, delete accounts or messages, when these rules are broken.</p>
        </>],
        ['Your account', <>
          <p>Keep your password and recovery code safe. We can’t see or reset your password for you: without the recovery code, a forgotten password cannot be recovered. You can delete your account at any time.</p>
        </>],
        ['Availability', <>
          <p>The service is provided free, “as is”, and may change, pause or stop at any time. We do our best to keep it running and accurate, but we can’t promise it will always be available, error-free, or that alerts will always arrive.</p>
        </>],
        ['Responsibility', <>
          <p>As far as the law allows, we are not responsible for losses that come from using, or not being able to use, the site, its data, alerts or AI answers.</p>
        </>],
        ['Privacy', <>
          <p>How we handle your information is explained in our <Link to="/privacy" className="s-link">privacy policy</Link>.</p>
        </>],
        ['Changes and questions', <>
          <p>We may update these terms; the date below shows the latest version. Questions? Use the {contact}.</p>
        </>],
      ]} />
    </>
  );
}
