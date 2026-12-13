import { ArrowRight, Compass, Plus, Smartphone } from 'lucide-react';
import { Link, navigate } from '../router';
import { PageHero, Reveal } from '../ui';
import { FAQ } from '../content';
import { startTour, showWelcome, startSiteTour } from '../../onboarding/state';

const IMG = (id) => `${import.meta.env.BASE_URL}help/${id}.jpg`;

/** Step-by-step guides. Each instruction stays under 20 words. */
export const GUIDES = [
  {
    id: 'map',
    title: 'Read the live map',
    why: 'See at a glance which markets are rising or falling.',
    steps: ['Open the dashboard. The map colours each country by how its market is doing.', 'Pick what the colours show in the left menu, for example Inflation.', 'Tap a country to see its details, trend and sectors.', 'Drag the time slider under the map to replay the past.'],
    to: '/app/',
    cta: 'Open the live map',
    alt: 'The live map with a country details panel open on the right.',
  },
  {
    id: 'alerts',
    title: 'Get alerts on your phone',
    why: 'Hear about big changes without keeping the app open.',
    steps: ['Open the Alerts tab.', 'In “Pop-ups & phone alerts”, tap “Turn on phone alerts”, then Allow.', 'Choose how serious an alert must be before your phone buzzes.', 'On iPhone, first add the app to your Home Screen (see below).'],
    to: '/app/alerts/',
    cta: 'Open Alerts',
    alt: 'The Alerts tab with the Phone alerts card and the alert feed.',
  },
  {
    id: 'weather',
    title: 'See how weather moves prices',
    why: 'Know early when a storm or drought may change prices.',
    steps: ['Open the Weather tab.', 'Each card shows an event, its impact score and what may move.', 'Check the commodity board for prices like wheat, rice and oil.', 'On the Live map tab, switch to “Weather map” to see temperature, rain, wind and storms.'],
    to: '/app/weather/',
    cta: 'Open Weather',
    alt: 'The Weather tab with weather event cards and impact scores.',
  },
  {
    id: 'routes',
    title: 'Plan a shipping route',
    why: 'Find the fastest route that is still safe.',
    steps: ['Open the Routes tab.', 'Pick where from, where to, and road, sea, air or rail.', 'Green is recommended, amber are alternatives, red are routes to avoid.', 'Tap “Save current” to get an alert if the route gets worse.'],
    to: '/app/routes/',
    cta: 'Open Routes',
    alt: 'The route planner showing a recommended route on the map.',
  },
  {
    id: 'ask',
    title: 'Ask the AI helper',
    why: 'Get answers in plain words, and a shortcut to the right screen.',
    steps: ['Tap Ask AI (the sparkle button at the top).', 'Type a question, like “Which markets are falling in Europe?”', 'Read the answer. It may open the right tab for you.'],
    to: '/app/',
    cta: 'Open the dashboard',
    alt: 'The AI helper panel answering a question.',
  },
];

export default function Help() {
  const replay = () => { startTour(); navigate('/app'); };
  return (
    <>
      <PageHero crumb="Help" eyebrow="Help" title="How to use Global Market Pulse." intro="Short guides for the main features. Each takes about a minute.">
        <div className="mt-10 flex flex-col gap-4 sm:flex-row">
          <button type="button" className="s-btn s-btn-primary" onClick={replay}><Compass size={18} aria-hidden="true" /> Take the dashboard tour</button>
          <button type="button" className="s-btn s-btn-ghost" onClick={() => { window.scrollTo({ top: 0 }); startSiteTour(); }}>Take the website tour</button>
          <button type="button" className="s-btn s-btn-ghost" onClick={() => { showWelcome(); navigate('/app'); }}>Show the welcome screens</button>
        </div>
        <nav aria-label="Guides on this page" className="mt-10" data-site-tour="page">
          <ul className="flex flex-wrap gap-2">
            {GUIDES.map((g) => <li key={g.id}><Link to={`/help#${g.id}`} className="s-tag hover:text-ink">{g.title}</Link></li>)}
            <li><Link to="/help#install" className="s-tag hover:text-ink">Install on your phone</Link></li>
            <li><Link to="/help#faq" className="s-tag hover:text-ink">FAQ</Link></li>
          </ul>
        </nav>
      </PageHero>

      <section className="s-section bg-white" aria-label="Guides">
        <div className="s-container space-y-16 sm:space-y-24">
          {GUIDES.map((g, n) => (
            <article key={g.id} id={g.id} aria-labelledby={`${g.id}-t`} className="grid scroll-mt-24 grid-cols-12 items-start gap-y-8 lg:gap-x-12">
              <Reveal className={`col-span-12 lg:col-span-5 ${n % 2 ? 'lg:order-2' : ''}`}>
                <p className="s-eyebrow">Guide {n + 1}</p>
                <h2 id={`${g.id}-t`} className="s-h3 mt-2 text-[28px] text-ink sm:text-[32px]">{g.title}</h2>
                <p className="s-body mt-3 text-lg">{g.why}</p>
                <ol className="mt-6 space-y-4">
                  {g.steps.map((s, i) => (
                    <li key={s} className="flex gap-4">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white" aria-hidden="true">{i + 1}</span>
                      <span className="pt-1 text-ink"><span className="sr-only">Step {i + 1}: </span>{s}</span>
                    </li>
                  ))}
                </ol>
                <Link to={g.to} className="s-btn s-btn-primary mt-8">{g.cta} <ArrowRight size={18} aria-hidden="true" /></Link>
              </Reveal>
              <Reveal delay={100} className={`col-span-12 lg:col-span-7 ${n % 2 ? 'lg:order-1' : ''}`}>
                <img src={IMG(g.id)} alt={g.alt} width="1200" height="750" loading="lazy" decoding="async" className="h-auto w-full rounded-2xl ring-1 ring-stone" />
              </Reveal>
            </article>
          ))}

          <article id="install" aria-labelledby="install-t" className="scroll-mt-24 rounded-3xl bg-mist p-8 ring-1 ring-stone sm:p-12">
            <Smartphone size={28} className="text-link" aria-hidden="true" />
            <h2 id="install-t" className="s-h3 mt-4 text-[28px] text-ink">Install it on your phone</h2>
            <p className="s-body mt-2 text-lg">It works like an app: its own icon, full screen, and alerts when closed.</p>
            <div className="mt-8 grid grid-cols-12 gap-6">
              {[
                ['Android (Chrome)', ['Open the dashboard in Chrome.', 'Tap the ⋮ menu, then “Install app” or “Add to Home screen”.', 'Open Market Pulse from your home screen.']],
                ['iPhone or iPad (Safari)', ['Open the dashboard in Safari.', 'Tap Share, then “Add to Home Screen”.', 'Open Market Pulse from your home screen. Needs iOS 16.4 or later for alerts.']],
              ].map(([t, steps]) => (
                <div key={t} className="col-span-12 rounded-2xl bg-white p-6 ring-1 ring-stone md:col-span-6">
                  <h3 className="font-semibold text-ink">{t}</h3>
                  <ol className="mt-4 list-decimal space-y-2 pl-5 text-ink">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
                </div>
              ))}
            </div>
          </article>
        </div>
      </section>

      <section id="faq" className="s-section scroll-mt-20 bg-mist" aria-labelledby="help-faq">
        <div className="s-container grid grid-cols-12 gap-y-10 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-4">
            <p className="s-eyebrow">FAQ</p>
            <h2 id="help-faq" className="s-h2 mt-4 text-ink">Common questions.</h2>
            <p className="s-body mt-6">Still stuck? <Link to="/contact" className="s-link">Contact us</Link>.</p>
          </div>
          <div className="col-span-12 divide-y divide-stone rounded-2xl bg-white ring-1 ring-stone lg:col-span-8">
            {FAQ.map((f, i) => (
              <details key={f.q} id={`help-faq-${i}`} className="group px-6 sm:px-8">
                <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <Plus size={20} aria-hidden="true" className="shrink-0 text-link transition-transform group-open:rotate-45 motion-reduce:transition-none" />
                </summary>
                <p className="s-body pb-6">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
