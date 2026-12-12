import { ArrowRight, BarChart3, GraduationCap, Truck, ShoppingCart, Info } from 'lucide-react';
import { Link } from '../router';
import { PageHero, Reveal } from '../ui';
import { USE_CASES } from '../content';
import { FinalCta } from './Home';

const ICONS = { analysts: BarChart3, students: GraduationCap, logistics: Truck, buyers: ShoppingCart };

export default function UseCases() {
  return (
    <>
      <PageHero crumb="Use cases" eyebrow="Use cases" title="Four ways teams put it to work." intro="Each one is an example workflow you can follow in the live dashboard in a few minutes.">
        <p className="mt-8 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm text-slate ring-1 ring-stone">
          <Info size={16} className="shrink-0 text-link" aria-hidden="true" /> These are illustrative scenarios, not customer stories.
        </p>
      </PageHero>
      <section className="s-section bg-white" aria-label="Use cases">
        <div className="s-container space-y-6">
          {USE_CASES.map((u, i) => {
            const Icon = ICONS[u.id];
            return (
              <Reveal as="article" key={u.id} id={u.id} data-site-tour={i === 0 ? 'page' : undefined} aria-labelledby={`${u.id}-t`} className="grid scroll-mt-24 grid-cols-12 gap-y-8 rounded-3xl border border-stone p-8 sm:p-12 lg:gap-x-12">
                <div className="col-span-12 lg:col-span-5">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-mist text-navy ring-1 ring-stone"><Icon size={22} aria-hidden="true" /></span>
                  <p className="s-eyebrow mt-8">Example scenario</p>
                  <h2 id={`${u.id}-t`} className="s-h3 mt-2 text-[28px] text-ink sm:text-[32px]">{u.who}</h2>
                  <p className="s-body mt-4 text-lg"><span className="font-semibold text-ink">Goal:</span> {u.goal}</p>
                </div>
                <div className="col-span-12 lg:col-span-7">
                  <ol className="space-y-4">
                    {u.steps.map((s, i) => (
                      <li key={s} className="flex gap-4">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-navy text-sm font-semibold text-white" aria-hidden="true">{i + 1}</span>
                        <span className="pt-1 text-ink"><span className="sr-only">Step {i + 1}: </span>{s}</span>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-8 rounded-xl bg-mist p-4 ring-1 ring-stone"><span className="font-semibold text-ink">Result: </span><span className="text-slate">{u.outcome}</span></div>
                  <Link to={u.cta.to} className="s-btn s-btn-primary mt-8">{u.cta.label} <ArrowRight size={18} aria-hidden="true" /></Link>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>
      <FinalCta title="Have a different workflow in mind?" text="Tell us what you need to watch. We read every message." />
    </>
  );
}
