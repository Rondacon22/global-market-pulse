import { ArrowRight, Plus } from 'lucide-react';
import { Link } from '../router';
import { PageHero, Reveal } from '../ui';
import { FAQ, SOURCES, STATS } from '../content';

const METHOD = [
  { title: 'Anchored on real reference values', text: 'Each country starts from recent public figures for population, income, urban share, internet use, inflation and growth. These map one-to-one to World Bank indicators, so the reference data can be loaded live.' },
  { title: 'Linked, mean-reverting series', text: 'Growth, inflation, spending, a stock index, FX, confidence, sentiment, supply-chain stress and 8 sector growth rates move as random walks that pull back towards their baseline. They are linked: inflation weakens the currency, sentiment moves stocks, and supply stress drags on retail.' },
  { title: 'Shocks, weather and disruptions', text: 'Random shocks (crashes, devaluations, inflation spikes, sector booms) play out over several sessions. Weather events and logistics disruptions are part of the same simulation, so a storm really does move freight, commodity prices and routes.' },
  { title: 'One deterministic clock', text: 'The simulation is seeded and advances one session per minute of real time. The alert server and every browser compute identical numbers, which is why a phone notification always matches the screen.' },
];

export default function About() {
  return (
    <>
      <PageHero crumb="About" eyebrow="About" title="A clear, honest view of what moves markets." intro="Global Market Pulse began as a question: what if market trends, weather and logistics lived on one map and one clock? This page explains how it works and what it is, and is not." />

      <section className="s-section bg-white" aria-labelledby="mission-title">
        <div className="s-container grid grid-cols-12 gap-y-10 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-5">
            <p className="s-eyebrow">Our aim</p>
            <h2 id="mission-title" className="s-h2 mt-4 text-ink">Make global signals readable in a minute.</h2>
          </div>
          <div className="col-span-12 space-y-6 text-lg leading-relaxed text-slate lg:col-span-7">
            <p>Analysts, students and supply-chain teams all ask the same thing: what changed, where, and does it affect me? The answer is usually spread across market terminals, weather services and freight trackers.</p>
            <p>We bring those signals together, explain them in plain language, and send an alert when it matters. It is free, an account is optional, and the code is open for anyone to check or extend.</p>
            <dl className="grid grid-cols-2 gap-6 pt-6 sm:grid-cols-3">
              {STATS.slice(0, 3).map((s) => (
                <div key={s.label}><dt className="text-sm text-slate">{s.label}</dt><dd className="font-display text-[40px] font-semibold text-navy">{s.value}</dd></div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section id="methodology" className="s-section scroll-mt-20 bg-mist" aria-labelledby="method-title">
        <div className="s-container">
          <div className="max-w-3xl">
            <p className="s-eyebrow">Methodology</p>
            <h2 id="method-title" className="s-h2 mt-4 text-ink">How the data works.</h2>
            <div className="mt-8 rounded-xl border-l-4 border-[#B45309] bg-white p-6 ring-1 ring-stone">
              <p className="font-semibold text-ink">Real figures, simulated markets.</p>
              <p className="s-body mt-2"><strong>Real:</strong> each country’s official figures (World Bank and IMF, refreshed weekly) and the Weather map’s weather and 7-day forecasts (Open-Meteo). <strong>Simulated:</strong> the minute-by-minute market moves, the storms used for price forecasts and the shipping data, which move around those real figures. Use it to explore, learn and test workflows. It is not investment advice.</p>
            </div>
          </div>
          <ol className="mt-12 grid grid-cols-12 gap-6">
            {METHOD.map((m, i) => (
              <Reveal as="li" key={m.title} delay={(i % 2) * 80} className="col-span-12 rounded-2xl bg-white p-8 ring-1 ring-stone md:col-span-6">
                <span className="font-display text-2xl font-semibold text-link" aria-hidden="true">0{i + 1}</span>
                <h3 className="mt-4 text-xl font-semibold text-ink">{m.title}</h3>
                <p className="s-body mt-2">{m.text}</p>
              </Reveal>
            ))}
          </ol>
          <div className="mt-12 rounded-2xl bg-white p-8 ring-1 ring-stone">
            <h3 className="text-xl font-semibold text-ink">Data sources it can connect to</h3>
            <p className="s-body mt-2 max-w-3xl">Each source sits behind an adapter in the open-source code. World Bank and IMF need no key; the others need the provider’s own API key on your own server.</p>
            <ul className="mt-6 flex flex-wrap gap-2">{SOURCES.map((s) => <li key={s} className="s-tag">{s}</li>)}</ul>
          </div>
        </div>
      </section>

      <section id="privacy" className="s-section scroll-mt-20 bg-white" aria-labelledby="privacy-title">
        <div className="s-container grid grid-cols-12 gap-y-8 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-5">
            <p className="s-eyebrow" data-site-tour="page">Privacy</p>
            <h2 id="privacy-title" className="s-h2 mt-4 text-ink">We keep as little as possible.</h2>
            <p className="s-body mt-6">The full details are in our <Link to="/privacy" className="s-link">privacy policy</Link> and <Link to="/terms" className="s-link">terms of use</Link>.</p>
          </div>
          <ul className="col-span-12 space-y-6 lg:col-span-7">
            {[
              ['In your browser', 'Your watchlist, theme, saved routes and settings. You can clear them by clearing site data.'],
              ['Only if you create an account', 'Your username, a hashed password and recovery code (never the plain text), and your watchlist, custom alerts, saved routes and settings, so they follow you between devices. No email address. You can delete the account and everything in it at any time.'],
              ['On the alert server, only if you turn on phone alerts', 'Your device’s push address, your alert rules and saved routes. Turn phone alerts off to delete them.'],
              ['When you write to us', 'Your name, message, and the email and/or WhatsApp number you give us, used only to reply in the way you chose. Newsletter emails are used only for product updates.'],
              ['WhatsApp', 'If you choose WhatsApp on the contact form, a person messages you from our own WhatsApp, where Meta’s privacy policy applies. No automated messages are sent.'],
              ['The AI assistant', 'Your question and a small snapshot of the data on screen are sent to the model to answer it. They are not stored.'],
              ['Never', 'No advertising, no tracking cookies, no selling or sharing of data.'],
            ].map(([t, d]) => (
              <li key={t} className="border-b border-stone pb-6"><h3 className="font-semibold text-ink">{t}</h3><p className="s-body mt-1">{d}</p></li>
            ))}
          </ul>
        </div>
      </section>

      <section id="faq" className="s-section scroll-mt-20 bg-mist" aria-labelledby="faq-title">
        <div className="s-container grid grid-cols-12 gap-y-10 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-4">
            <p className="s-eyebrow">FAQ</p>
            <h2 id="faq-title" className="s-h2 mt-4 text-ink">Common questions.</h2>
            <p className="s-body mt-6">Can’t find your answer? <Link to="/contact" className="s-link">Send us a message</Link>.</p>
          </div>
          <div className="col-span-12 divide-y divide-stone rounded-2xl bg-white ring-1 ring-stone lg:col-span-8">
            {FAQ.map((f, i) => (
              <details key={f.q} id={`faq-${i}`} className="group scroll-mt-24 px-6 sm:px-8">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Plus size={20} aria-hidden="true" className="shrink-0 text-link transition-transform group-open:rotate-45" />
                </summary>
                <p className="s-body pb-6">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white">
        <div className="s-container flex flex-col items-start justify-between gap-8 py-16 sm:flex-row sm:items-center">
          <h2 className="s-h3 text-[28px] text-ink">Ready to see it live?</h2>
          <Link to="/app" className="s-btn s-btn-primary">Open the dashboard <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
      </section>
    </>
  );
}
