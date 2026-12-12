import { ArrowRight, Map as MapIcon, BellRing, CloudSun, Route as RouteIcon, Sparkles, Layers, Users, GitCompare, Check, Search, Moon, Download, Star, FlaskConical } from 'lucide-react';
import { Link } from '../router';
import { PageHero, Reveal } from '../ui';
import { FEATURES } from '../content';
import { FinalCta } from './Home';

const ICONS = { 'live-map': MapIcon, alerts: BellRing, weather: CloudSun, routes: RouteIcon, assistant: Sparkles, sectors: Layers, demographics: Users, compare: GitCompare };

const EXTRAS = [
  { icon: Search, title: 'Global search', text: 'Press / or ⌘K to find any country, city, sector or metric.' },
  { icon: Star, title: 'Watchlist', text: 'Star countries and sectors; alerts can follow only them.' },
  { icon: Download, title: 'PNG and CSV export', text: 'Every card exports for reports and slides.' },
  { icon: Moon, title: 'Dark and light themes', text: 'Plus a colour-blind-safe map palette.' },
  { icon: FlaskConical, title: 'Scenario lab', text: 'Inject a crash, a storm or a strike and watch the system react.' },
  { icon: Check, title: 'Installable app', text: 'Add it to your home screen like a native app.' },
];

export default function Features() {
  return (
    <>
      <PageHero crumb="Features" eyebrow="Product" title="Everything you need to read a moving world." intro="Eight connected tools in one dashboard. Each one below links straight to its screen.">
        <nav aria-label="On this page" className="mt-10">
          <ul className="flex flex-wrap gap-2">
            {FEATURES.map((f) => <li key={f.id}><Link to={`/features#${f.id}`} className="s-tag hover:text-ink hover:ring-[#94A3B8]">{f.title}</Link></li>)}
          </ul>
        </nav>
      </PageHero>

      <section className="s-section bg-white" aria-label="Features">
        <div className="s-container divide-y divide-stone">
          {FEATURES.map((f, i) => {
            const Icon = ICONS[f.id];
            return (
              <article key={f.id} id={f.id} data-site-tour={i === 0 ? 'page' : undefined} aria-labelledby={`${f.id}-t`} className="grid scroll-mt-24 grid-cols-12 gap-y-6 py-12 first:pt-0 last:pb-0 lg:gap-x-12">
                <Reveal className="col-span-12 lg:col-span-5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-navy text-sky"><Icon size={22} aria-hidden="true" /></span>
                  <h2 id={`${f.id}-t`} className="s-h3 mt-6 text-[28px] text-ink sm:text-[32px]">{f.title}</h2>
                  <p className="s-body mt-4 text-lg">{f.summary}</p>
                </Reveal>
                <Reveal delay={80} className="col-span-12 flex flex-col justify-between gap-8 lg:col-span-6 lg:col-start-7">
                  <ul className="space-y-4">
                    {f.points.map((p) => <li key={p} className="flex gap-3 text-ink"><Check size={20} className="mt-0.5 shrink-0 text-link" aria-hidden="true" />{p}</li>)}
                  </ul>
                  <Link to={f.tab} className="inline-flex items-center gap-2 self-start text-[15px] font-semibold text-link hover:underline">
                    Open {f.id === 'assistant' ? 'the dashboard and press Ask AI' : f.title.toLowerCase()} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </Reveal>
              </article>
            );
          })}
        </div>
      </section>

      <section className="s-section bg-mist" aria-labelledby="extras-title">
        <div className="s-container">
          <h2 id="extras-title" className="s-h2 max-w-2xl text-ink">And the details that make it quick to use.</h2>
          <ul className="mt-12 grid grid-cols-12 gap-6">
            {EXTRAS.map((e, i) => (
              <Reveal as="li" key={e.title} delay={(i % 3) * 80} className="col-span-12 rounded-2xl bg-white p-6 ring-1 ring-stone sm:col-span-6 lg:col-span-4">
                <e.icon size={22} className="text-link" aria-hidden="true" />
                <h3 className="mt-4 font-semibold text-ink">{e.title}</h3>
                <p className="s-body mt-1">{e.text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>
      <FinalCta />
    </>
  );
}
