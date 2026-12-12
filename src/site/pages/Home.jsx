import { ArrowRight, BarChart3, CloudSun, Route as RouteIcon, Sparkles, BellRing, Smartphone, RefreshCw, ShieldCheck, Code2, Gift, Lock, Accessibility, TrendingUp, TrendingDown, AlertTriangle, Users, GraduationCap, Truck, ShoppingCart } from 'lucide-react';
import { Link } from '../router';
import { Reveal, CountUp, SectionHeading } from '../ui';
import WorldPulse from '../WorldPulse';
import { STATS, SOURCES, USE_CASES } from '../content';

function Hero() {
  return (
    <section className="on-dark relative overflow-hidden bg-navy text-white" aria-labelledby="hero-title">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_40%,rgba(56,189,248,0.16),transparent_70%)]" />
      <div className="s-container relative pb-16 pt-16 sm:pt-24 lg:pb-24">
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-12 lg:col-span-8">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-[13px] font-semibold text-[#E2E8F0] ring-1 ring-white/15">
              <span className="live-dot" aria-hidden="true" /> Updated every minute · free to use
            </p>
            <h1 id="hero-title" className="s-h1 mt-8 text-white">See global markets move, before they move&nbsp;you.</h1>
            <p className="s-lead mt-6 max-w-2xl">
              One live dashboard for 45 economies: market trends, weather that moves prices, and the fastest safe route for your freight, with alerts on your phone.
            </p>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <Link to="/app" data-site-tour="dashboard" className="s-btn s-btn-accent">Open the dashboard <ArrowRight size={18} aria-hidden="true" /></Link>
              <Link to="/features" className="s-btn s-btn-ghost-dark">See how it works</Link>
            </div>
            <p className="mt-6 text-sm text-[#94A3B8]">No sign-up needed. Works on desktop and phone. Real country figures and weather, simulated market moves.</p>
          </div>
        </div>
        <figure className="relative mt-16" data-site-tour="page">
          <WorldPulse className="h-auto w-full" />
          <figcaption className="sr-only">Illustration: the dashboard’s 37 financial hubs and some of the trade lanes it monitors.</figcaption>
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block">
            <MapNote className="left-[3%] top-[8%]" tone="up" icon={TrendingUp} title="Growth leaders" text="Ranked live by region" />
            <MapNote className="left-[60%] top-[50%]" tone="warn" icon={CloudSun} title="Weather impact" text="Prices and sectors at risk" />
            <MapNote className="right-[2%] top-[6%]" tone="sky" icon={RouteIcon} title="Route re-checked" text="Every minute, by sea, air, road or rail" />
          </div>
        </figure>
      </div>
    </section>
  );
}

function MapNote({ className, tone, icon: Icon, title, text }) {
  const ring = { up: 'text-[#4ADE80]', warn: 'text-[#FBBF24]', sky: 'text-sky' }[tone];
  return (
    <div className={`absolute flex items-center gap-3 rounded-xl bg-[#0F2747]/90 px-4 py-3 shadow-xl ring-1 ring-white/10 backdrop-blur ${className}`}>
      <Icon size={18} className={ring} />
      <div>
        <div className="text-sm font-semibold text-white">{title}</div>
        <div className="text-xs text-[#CBD5E1]">{text}</div>
      </div>
    </div>
  );
}

function Stats() {
  return (
    <section aria-label="In numbers" className="border-b border-stone bg-white">
      <div className="s-container py-12 sm:py-16">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
          {STATS.map((s, i) => (
            <Reveal key={s.label} delay={i * 80} className={i === 4 ? 'col-span-2 sm:col-span-1' : ''}>
              <dt className="sr-only">{s.label}</dt>
              <dd>
                <span className="block font-display text-[48px] font-semibold leading-none tracking-tight text-navy"><CountUp value={s.value} suffix={s.suffix} /></span>
                <span className="mt-3 block text-[15px] font-semibold text-ink">{s.label}</span>
                <span className="mt-1 block text-sm text-slate">{s.detail}</span>
              </dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}

const PILLARS = [
  { icon: BarChart3, title: 'Markets', text: 'Growth, spending, stocks, inflation, currencies and 8 sectors for 45 countries, on one heatmap you can replay.', to: '/features#live-map' },
  { icon: CloudSun, title: 'Weather', text: 'Storms, droughts and heatwaves across 38 regions, with the sectors and commodity prices each one is likely to move.', to: '/features#weather' },
  { icon: RouteIcon, title: 'Logistics', text: 'The fastest and safest road, sea, air or rail route, and an alert when a disruption makes another one better.', to: '/features#routes' },
];

function Pillars() {
  return (
    <section className="s-section bg-white" aria-labelledby="pillars-title">
      <div className="s-container">
        <SectionHeading id="pillars-title" eyebrow="One view of what moves markets" title="Three signals that usually live in three different tools." intro="Global Market Pulse puts them on one map and one clock, so you can see how a cyclone in the Arabian Sea reaches a port, a price and a portfolio." />
        <div className="mt-16 grid grid-cols-12 gap-6">
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 100} className="col-span-12 md:col-span-4">
              <Link to={p.to} className="group flex h-full flex-col rounded-2xl border border-stone bg-white p-8 transition-shadow hover:shadow-[0_24px_48px_-24px_rgba(11,31,58,0.25)]">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-mist text-navy ring-1 ring-stone"><p.icon size={24} aria-hidden="true" /></span>
                <h3 className="s-h3 mt-8 text-ink">{p.title}</h3>
                <p className="s-body mt-4 flex-1">{p.text}</p>
                <span className="mt-8 inline-flex items-center gap-2 text-[15px] font-semibold text-link">Learn more <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-1" /><span className="sr-only">about {p.title.toLowerCase()}</span></span>
              </Link>
            </Reveal>
          ))}
        </div>
        <Reveal className="mt-6">
          <Link to="/features#assistant" className="group flex flex-col gap-4 rounded-2xl bg-mist p-8 ring-1 ring-stone sm:flex-row sm:items-center">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-navy text-sky"><Sparkles size={24} aria-hidden="true" /></span>
            <span className="flex-1">
              <span className="block text-lg font-semibold text-ink">Not sure where to look? Ask the free AI assistant.</span>
              <span className="mt-1 block text-slate">“Fastest way to ship from Karachi to Dubai?” It answers from the live data and takes you to the right screen.</span>
            </span>
            <ArrowRight size={20} aria-hidden="true" className="text-link transition-transform group-hover:translate-x-1" />
          </Link>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- Spotlights (illustrations built from the real UI vocabulary) ---------- */

function AlertsVisual() {
  const rows = [
    { sev: 'Critical', cls: 'bg-[#FEE2E2] text-[#991B1B]', icon: TrendingDown, title: 'Stock index drop', place: 'Example · Argentina', text: 'Down 6.2% in 3 sessions' },
    { sev: 'Warning', cls: 'bg-[#FEF3C7] text-[#92400E]', icon: AlertTriangle, title: 'Port congestion', place: 'Example · Karachi', text: 'Sea routes delayed by about 2 days' },
    { sev: 'Watch', cls: 'bg-[#DCFCE7] text-[#166534]', icon: TrendingUp, title: 'Retail sector surge', place: 'Example · India', text: 'Up 1.8 pp this week' },
  ];
  return (
    <div className="relative rounded-2xl bg-mist p-6 ring-1 ring-stone sm:p-10">
      <div className="mx-auto max-w-sm space-y-3">
        {rows.map((r, i) => (
          <div key={r.title} className="flex gap-4 rounded-xl bg-white p-4 shadow-[0_12px_24px_-16px_rgba(11,31,58,0.35)] ring-1 ring-stone" style={{ marginLeft: `${i * 16}px`, marginRight: `${(2 - i) * 16}px` }}>
            <r.icon size={20} className="mt-0.5 shrink-0 text-navy" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.cls}`}>{r.sev}</span><span className="text-xs text-slate">{r.place}</span></div>
              <div className="mt-1 font-semibold text-ink">{r.title}</div>
              <div className="text-sm text-slate">{r.text}</div>
            </div>
          </div>
        ))}
      </div>
      <p className="mt-6 text-center text-xs text-slate">Illustration with example alerts</p>
    </div>
  );
}

function WeatherVisual() {
  const rows = [['Rice', '+3 to +6%', 'up'], ['Cotton', '+1 to +3%', 'up'], ['Freight rates', '+2 to +5%', 'up'], ['Retail', '−0.5 to −1.5 pp', 'down']];
  return (
    <div className="rounded-2xl bg-mist p-6 ring-1 ring-stone sm:p-10">
      <div className="mx-auto max-w-sm rounded-xl bg-white p-6 shadow-[0_12px_24px_-16px_rgba(11,31,58,0.35)] ring-1 ring-stone">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate">Example event</span>
          <span className="rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#92400E]">High impact · 7.1</span>
        </div>
        <div className="mt-3 font-display text-xl font-semibold text-ink">Cyclone, Bay of Bengal</div>
        <div className="mt-1 text-sm text-slate">Landfall expected in 2 days · confidence 72%</div>
        <ul className="mt-6 divide-y divide-stone">
          {rows.map(([k, v, d]) => (
            <li key={k} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-ink">{k}</span>
              <span className={`num flex items-center gap-1 font-semibold ${d === 'up' ? 'text-[#B45309]' : 'text-[#B91C1C]'}`}>{d === 'up' ? <TrendingUp size={14} aria-hidden="true" /> : <TrendingDown size={14} aria-hidden="true" />}{v}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-6 text-center text-xs text-slate">Illustration of the Market Impact Engine</p>
    </div>
  );
}

function RouteVisual() {
  const rows = [
    { tag: 'Recommended', cls: 'bg-[#DCFCE7] text-[#166534]', via: 'via Suez Canal', t: '27 d 4 h', risk: 'Low' },
    { tag: 'Alternative', cls: 'bg-[#FEF3C7] text-[#92400E]', via: 'via Cape of Good Hope', t: '35 d 10 h', risk: 'Low' },
    { tag: 'Avoid', cls: 'bg-[#FEE2E2] text-[#991B1B]', via: 'via congested port', t: '31 d 2 h', risk: 'High' },
  ];
  return (
    <div className="rounded-2xl bg-mist p-6 ring-1 ring-stone sm:p-10">
      <div className="mx-auto max-w-sm rounded-xl bg-white p-6 shadow-[0_12px_24px_-16px_rgba(11,31,58,0.35)] ring-1 ring-stone">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate">Example · Shanghai → Rotterdam · sea</div>
        <ul className="mt-4 space-y-3">
          {rows.map((r) => (
            <li key={r.tag} className="rounded-lg p-3 ring-1 ring-stone">
              <div className="flex items-center justify-between"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.cls}`}>{r.tag}</span><span className="num text-sm font-semibold text-ink">{r.t}</span></div>
              <div className="mt-2 flex items-center justify-between text-sm text-slate"><span>{r.via}</span><span>Delay risk: {r.risk}</span></div>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-6 text-center text-xs text-slate">Illustration with example routes</p>
    </div>
  );
}

const SPOTS = [
  { eyebrow: 'Smart alerts', icon: BellRing, title: 'Know the moment something important changes.', text: 'Seven built-in rules watch every market and grade what they find as Watch, Warning or Critical. Add your own rules in plain terms, and get them on your phone even when the app is closed.', points: ['Index drops, inflation spikes, devaluations and supply stress', 'Custom rules for any country, sector or metric', 'Push notifications on Android, iPhone and desktop'], to: '/app/alerts', cta: 'Set up alerts', Visual: AlertsVisual },
  { eyebrow: 'Weather and market impact', icon: CloudSun, title: 'See which prices a storm is likely to move.', text: 'Every weather event comes with an impact score, a confidence level and a plain-language explanation of which sectors and commodities it affects, and by roughly how much.', points: ['38 market-moving regions with 7-day forecasts', '11 commodities on one board', 'Cyclone tracks and forecast cones on the map'], to: '/app/weather', cta: 'Open Weather', Visual: WeatherVisual },
  { eyebrow: 'Smart route planner', icon: RouteIcon, title: 'Ship by the fastest route that is still safe.', text: 'Compare routes by time, distance, cost and delay risk. The planner only counts a storm if your shipment would meet it, and re-checks your saved routes every minute.', points: ['Road, sea, air and rail between 80+ locations', 'Clear reasons for every route to avoid', 'Re-routing alerts with the time you would save'], to: '/app/routes', cta: 'Plan a route', Visual: RouteVisual },
];

function Spotlights() {
  return (
    <section className="s-section border-t border-stone bg-white" aria-label="Highlights">
      <div className="s-container space-y-24 sm:space-y-32">
        {SPOTS.map((s, i) => (
          <div key={s.title} className="grid grid-cols-12 items-center gap-y-10 lg:gap-x-16">
            <Reveal className={`col-span-12 lg:col-span-5 ${i % 2 ? 'lg:order-2' : ''}`}>
              <p className="s-eyebrow flex items-center gap-2"><s.icon size={16} aria-hidden="true" />{s.eyebrow}</p>
              <h2 className="s-h2 mt-4 text-ink">{s.title}</h2>
              <p className="s-body mt-6 text-lg">{s.text}</p>
              <ul className="mt-8 space-y-3">
                {s.points.map((p) => <li key={p} className="flex gap-3 text-ink"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-link" />{p}</li>)}
              </ul>
              <Link to={s.to} className="s-btn s-btn-primary mt-10">{s.cta} <ArrowRight size={18} aria-hidden="true" /></Link>
            </Reveal>
            <Reveal delay={120} className={`col-span-12 lg:col-span-7 ${i % 2 ? 'lg:order-1' : ''}`}><s.Visual /></Reveal>
          </div>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  { icon: RefreshCw, title: 'One shared clock', text: 'Every minute the market, weather and logistics simulation advances one session. Your browser and the alert server calculate the same numbers.' },
  { icon: BellRing, title: 'Rules check every change', text: 'Built-in and custom rules grade what changed. Saved routes are re-planned against new storms, strikes and closures.' },
  { icon: Smartphone, title: 'You hear about it', text: 'Alerts appear on the map and in the feed, and as a push notification on your phone or desktop if you turn them on.' },
];

function HowItWorks() {
  return (
    <section className="s-section bg-mist" aria-labelledby="how-title">
      <div className="s-container">
        <SectionHeading id="how-title" eyebrow="How it works" title="From signal to notification in under a minute." />
        <ol className="mt-16 grid grid-cols-12 gap-6">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.title} delay={i * 100} className="col-span-12 rounded-2xl bg-white p-8 ring-1 ring-stone md:col-span-4">
              <div className="flex items-center justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-sky"><s.icon size={22} aria-hidden="true" /></span>
                <span className="font-display text-[40px] font-semibold leading-none text-[#7C8CA3]" aria-hidden="true">0{i + 1}</span>
              </div>
              <h3 className="s-h3 mt-8 text-ink"><span className="sr-only">Step {i + 1}: </span>{s.title}</h3>
              <p className="s-body mt-4">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

const UC_ICONS = { analysts: BarChart3, students: GraduationCap, logistics: Truck, buyers: ShoppingCart };

function UseCasesPreview() {
  return (
    <section className="s-section bg-white" aria-labelledby="uc-title">
      <div className="s-container">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading id="uc-title" eyebrow="Use cases" title="Built for the people who need to see it first." />
          <Link to="/use-cases" className="s-btn s-btn-ghost shrink-0">All use cases <ArrowRight size={18} aria-hidden="true" /></Link>
        </div>
        <div className="mt-16 grid grid-cols-12 gap-6">
          {USE_CASES.map((u, i) => {
            const Icon = UC_ICONS[u.id] || Users;
            return (
              <Reveal key={u.id} delay={i * 80} className="col-span-12 sm:col-span-6 lg:col-span-3">
                <Link to={`/use-cases#${u.id}`} className="group flex h-full flex-col rounded-2xl border border-stone p-6 hover:border-navy">
                  <Icon size={24} className="text-link" aria-hidden="true" />
                  <h3 className="mt-6 text-lg font-semibold text-ink">{u.who}</h3>
                  <p className="s-body mt-2 flex-1">{u.goal}</p>
                  <span className="mt-6 text-sm font-semibold text-link">See the example workflow <span aria-hidden="true">→</span></span>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const FACTS = [
  { icon: Gift, title: 'Free, with no catch', text: 'Site, alert server and AI assistant all run on free plans. Nothing is ever billed.' },
  { icon: ShieldCheck, title: 'Honest about the data', text: 'Real figures say where they come from, simulated ones are labelled as such, and examples are marked as examples.' },
  { icon: Lock, title: 'Private by default', text: 'No account needed. Create one only if you want your watchlist and alerts on every device.' },
  { icon: Code2, title: 'Open source', text: 'Every line is public. Each data source sits behind an adapter you can replace.' },
  { icon: Accessibility, title: 'Built to be usable', text: 'Keyboard friendly, colour-blind-safe palette, and motion that respects your settings.' },
  { icon: RefreshCw, title: 'Same numbers everywhere', text: 'A deterministic simulation on a shared clock, so the alert on your phone matches the screen.' },
];

function Trust() {
  return (
    <section className="s-section border-t border-stone bg-white" aria-labelledby="trust-title">
      <div className="s-container">
        <div className="grid grid-cols-12 gap-y-12 lg:gap-x-16">
          <div className="col-span-12 lg:col-span-4">
            <SectionHeading id="trust-title" eyebrow="Why you can rely on it" title="Transparent by design." />
            <Link to="/about#methodology" className="s-link mt-8 inline-block">Read the methodology</Link>
          </div>
          <ul className="col-span-12 grid grid-cols-1 gap-x-8 gap-y-10 sm:grid-cols-2 lg:col-span-8">
            {FACTS.map((f, i) => (
              <Reveal as="li" key={f.title} delay={(i % 2) * 80} className="flex gap-4">
                <f.icon size={24} className="mt-0.5 shrink-0 text-link" aria-hidden="true" />
                <div><h3 className="font-semibold text-ink">{f.title}</h3><p className="s-body mt-1">{f.text}</p></div>
              </Reveal>
            ))}
          </ul>
        </div>
        <div className="mt-20 rounded-2xl bg-mist p-8 ring-1 ring-stone">
          <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-slate">Adapters ready for</h3>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-4" aria-label="Data sources the dashboard can connect to">
            {SOURCES.map((s) => <li key={s} className="text-lg font-semibold text-[#334155]">{s}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

function InsightTeaser() {
  return (
    <section className="s-section bg-mist" aria-labelledby="brief-title">
      <div className="s-container">
        <Reveal className="grid grid-cols-12 items-center gap-y-8 rounded-3xl bg-white p-8 ring-1 ring-stone sm:p-12 lg:gap-x-12">
          <div className="col-span-12 lg:col-span-7">
            <p className="s-eyebrow">Live market brief</p>
            <h2 id="brief-title" className="s-h2 mt-4 text-ink">Today’s movers, alerts and risks, in plain words.</h2>
            <p className="s-body mt-6 text-lg">A short brief written from the live simulation every minute. Read it in one minute, then open the dashboard where it matters.</p>
          </div>
          <div className="col-span-12 flex lg:col-span-5 lg:justify-end">
            <Link to="/insights" className="s-btn s-btn-primary">Read today’s brief <ArrowRight size={18} aria-hidden="true" /></Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export function FinalCta({ title = 'Open the dashboard and see what’s moving now.', text = 'Free, no sign-up needed, and ready on your phone.' }) {
  return (
    <section className="on-dark bg-navy text-white" aria-labelledby="cta-title">
      <div className="s-container py-20 text-center sm:py-24">
        <h2 id="cta-title" className="s-h2 mx-auto max-w-3xl text-white">{title}</h2>
        <p className="s-lead mx-auto mt-6 max-w-xl">{text}</p>
        <div className="mt-10 flex flex-col justify-center gap-4 sm:flex-row">
          <Link to="/app" className="s-btn s-btn-accent">Open the dashboard <ArrowRight size={18} aria-hidden="true" /></Link>
          <Link to="/contact" className="s-btn s-btn-ghost-dark">Talk to us</Link>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <Stats />
      <Pillars />
      <Spotlights />
      <HowItWorks />
      <UseCasesPreview />
      <Trust />
      <InsightTeaser />
      <FinalCta />
    </>
  );
}
