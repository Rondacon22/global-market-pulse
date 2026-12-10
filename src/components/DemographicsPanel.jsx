import { useMemo, useState } from 'react';
import { Users, Lightbulb, BarChart3, CircleDot, Building2, UserRound, Smartphone, Wallet, ShoppingCart } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import { useMarket } from '../store/MarketContext';
import { COUNTRIES, COUNTRY_BY_ISO3, REGIONS, flagEmoji } from '../data/countries';
import { AGE_GROUPS, GENDERS, INCOME_BRACKETS, countryDemographics, demographicInsights, ecommerceContribution } from '../engine/demographics';
import { fmtPop, fmtUsd } from '../utils/format';
import { Card, ChartTooltip, Segmented, Stat } from './ui';

const INSIGHT_ICONS = { Users, Building2, Smartphone, Wallet, UserRound };
const X_OPTIONS = [
  { id: 'internet', label: 'Internet %', get: (d) => d.internet },
  { id: 'urban', label: 'Urban %', get: (d) => d.urban },
  { id: 'age', label: 'Age-group share %', get: (d, g) => (g === 'all' ? d.ageGroups.find((x) => x.id === '18-34').share : d.ageGroups.find((x) => x.id === g).share) },
  { id: 'median', label: 'Median age', get: (d) => d.meta.medianAge },
];

export default function DemographicsPanel() {
  const { sim, N, chart, region: globalRegion, selection, version } = useMarket();
  const [region, setRegion] = useState(globalRegion);
  const [ageGroup, setAgeGroup] = useState('18-34');
  const [income, setIncome] = useState('all');
  const [gender, setGender] = useState('all');
  const [stackKind, setStackKind] = useState('income');
  const [xKey, setXKey] = useState('internet');

  const isos = useMemo(() => COUNTRIES.filter((c) => region === 'all' || c.region === region).map((c) => c.iso3), [region]);
  const defaultFocus = selection?.type === 'country' && isos.includes(selection.id) ? selection.id : isos.slice().sort((a, b) => COUNTRY_BY_ISO3[b].populationM - COUNTRY_BY_ISO3[a].populationM)[0];
  const [focusPick, setFocusPick] = useState(null);
  const focus = focusPick && isos.includes(focusPick) ? focusPick : defaultFocus;
  const d = countryDemographics(focus);
  const label = region === 'all' ? 'the tracked markets' : region;

  const insights = useMemo(() => demographicInsights(isos, label, { ageGroup, income, gender }), [isos, label, ageGroup, income, gender]);
  const contrib = useMemo(() => {
    const c = ecommerceContribution(isos);
    const pop = AGE_GROUPS.filter((g) => g.id !== 'all').map((g) => {
      let tot = 0; let share = 0;
      isos.forEach((iso) => { const dd = countryDemographics(iso); tot += dd.meta.populationM; share += dd.meta.populationM * dd.ageGroups.find((x) => x.id === g.id).share / 100; });
      return { id: g.id, label: g.label, 'Share of e-commerce growth': c[g.id], 'Share of population': (share / tot) * 100 };
    });
    return pop;
  }, [isos]);

  const pyramid = d.pyramid.slice().reverse().map((b) => {
    const g = AGE_GROUPS.find((x) => x.id === ageGroup);
    const inGroup = ageGroup === 'all' || (b.from >= g.from && b.from <= g.to) || (b.to >= g.from && b.from <= g.to);
    return { band: b.band, Male: gender === 'female' ? 0 : -b.male, Female: gender === 'male' ? 0 : b.female, inGroup };
  });
  const pyrMax = Math.ceil(Math.max(...d.pyramid.map((b) => Math.max(b.male, b.female))));
  const pyrStep = pyrMax > 6 ? 2 : 1;
  const pyrTicks = [];
  for (let t = -pyrMax; t <= pyrMax; t += 1) if (t % pyrStep === 0) pyrTicks.push(t);

  // Stacked bars across countries (top 14 by population in region).
  const stackCountries = isos.slice().sort((a, b) => COUNTRY_BY_ISO3[b].populationM - COUNTRY_BY_ISO3[a].populationM).slice(0, 14);
  const stackDefs = {
    income: { keys: INCOME_BRACKETS.map((b) => ({ id: b.id, label: b.label.split(' (')[0] })), colors: [chart.series[7], chart.series[3], chart.series[2], chart.series[0]], get: (dd) => Object.fromEntries(dd.income.map((b) => [b.id, b.share])), highlight: income },
    education: { keys: [{ id: 'primary', label: 'Primary or less' }, { id: 'secondary', label: 'Secondary' }, { id: 'tertiary', label: 'Tertiary' }], colors: [chart.neutral, chart.series[6], chart.series[0]], get: (dd) => Object.fromEntries(dd.education.map((e) => [e.id, e.share])), highlight: 'all' },
    age: { keys: AGE_GROUPS.filter((g) => g.id !== 'all').map((g) => ({ id: g.id, label: g.label })), colors: [chart.series[2], chart.series[0], chart.series[6], chart.series[1]], get: (dd) => Object.fromEntries(dd.ageGroups.map((g) => [g.id, g.share])), highlight: ageGroup },
  };
  const sd = stackDefs[stackKind];
  const stackData = stackCountries.map((iso) => ({ name: COUNTRY_BY_ISO3[iso].iso3, full: COUNTRY_BY_ISO3[iso].name, ...sd.get(countryDemographics(iso)) }));

  // Bubble chart: x = demographic, y = consumer spending growth (market behaviour), size = population.
  const xo = X_OPTIONS.find((x) => x.id === xKey);
  const bubbles = useMemo(() => COUNTRIES.map((c) => {
    const dd = countryDemographics(c.iso3);
    const genderFactor = gender === 'female' ? dd.female / 100 : gender === 'male' ? dd.male / 100 : 1;
    return {
      iso: c.iso3,
      name: c.name,
      region: c.region,
      x: xo.get(dd, ageGroup),
      y: sim.countries[c.iso3].hist.spending[N - 1],
      z: c.populationM * genderFactor,
      inRegion: region === 'all' || c.region === region,
    };
  }), [xo, ageGroup, gender, region, sim, N, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const inSet = bubbles.filter((b) => b.inRegion);
  const outSet = bubbles.filter((b) => !b.inRegion);

  const pct = (v) => `${v.toFixed(1)}%`;

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="card flex flex-wrap items-end gap-3 p-3">
        <label className="min-w-[150px] flex-1">
          <span className="label">Region</span>
          <select className="input py-1.5" value={region} onChange={(e) => { setRegion(e.target.value); setFocusPick(null); }}>
            <option value="all">All regions</option>
            {REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="min-w-[150px] flex-1">
          <span className="label">Focus country</span>
          <select className="input py-1.5" value={focus} onChange={(e) => setFocusPick(e.target.value)}>
            {isos.map((iso) => <option key={iso} value={iso}>{COUNTRY_BY_ISO3[iso].name}</option>)}
          </select>
        </label>
        <div>
          <span className="label">Age group</span>
          <Segmented options={AGE_GROUPS} value={ageGroup} onChange={setAgeGroup} />
        </div>
        <label className="min-w-[150px]">
          <span className="label">Income bracket</span>
          <select className="input py-1.5" value={income} onChange={(e) => setIncome(e.target.value)}>
            <option value="all">All brackets</option>
            {INCOME_BRACKETS.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </label>
        <div>
          <span className="label">Gender</span>
          <Segmented options={GENDERS} value={gender} onChange={setGender} />
        </div>
      </div>

      {/* Insights */}
      <Card title="How demographics drive market behaviour" subtitle={`Modelled from population, income, urbanisation and digital adoption · ${region === 'all' ? 'all tracked markets' : region}`} icon={Lightbulb}
        exportName="demographic-insights" exportRows={() => insights.map((i) => ({ insight: i.text, detail: i.detail }))}
      >
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {insights.map((ins, i) => {
            const I = INSIGHT_ICONS[ins.icon] || Users;
            return (
              <div key={ins.id} className={`rounded-xl border p-3 ${i === 0 ? 'border-accent/40 bg-accent/5 md:col-span-2 xl:col-span-1' : 'border-line bg-raised/60'}`}>
                <I size={16} className="mb-2 text-accent" />
                <p className="text-sm font-semibold leading-snug text-fg">{ins.text}</p>
                <p className="mt-1.5 text-xs leading-snug text-muted">{ins.detail}</p>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        {/* Focus country profile + pyramid */}
        <Card
          className="xl:col-span-3"
          title={`${flagEmoji(d.meta.iso2)} ${d.meta.name} — population pyramid`}
          subtitle={`% of total population by 5-year band${ageGroup !== 'all' ? ` · highlighting ${AGE_GROUPS.find((g) => g.id === ageGroup).label}` : ''}`}
          icon={Users}
          exportName={`pyramid-${d.meta.iso3}`}
          exportRows={() => d.pyramid.map((b) => ({ band: b.band, male_pct: b.male, female_pct: b.female }))}
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Population" value={fmtPop(d.meta.populationM)} sub={d.meta.sources?.populationM ? `World Bank ${d.meta.sources.populationM.year} · median age ${d.meta.medianAge}` : `Median age ${d.meta.medianAge}`} />
            <Stat label="Urban / Rural" value={`${d.urban.toFixed(0)} / ${d.rural.toFixed(0)}`} sub="% of people" />
            <Stat label="Female / Male" value={`${d.female.toFixed(0)} / ${d.male.toFixed(0)}`} sub="% of people" />
            <Stat label="Internet · Phone" value={`${d.internet}% · ${d.smartphone}%`} sub={`GDP/cap ${fmtUsd(d.meta.gdpPerCapita)}`} />
          </div>
          <div className="mt-3 h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pyramid} layout="vertical" stackOffset="sign" barCategoryGap={2} margin={{ top: 4, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid stroke={chart.grid} horizontal={false} />
                <XAxis type="number" domain={[-pyrMax, pyrMax]} ticks={pyrTicks} tick={{ fill: chart.muted }} tickLine={false} axisLine={false} tickFormatter={(v) => `${Math.abs(v).toFixed(0)}%`} />
                <YAxis type="category" dataKey="band" width={44} tick={{ fill: chart.muted, fontSize: 10 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip formatter={(v) => `${Math.abs(v).toFixed(2)}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{v}</span>} />
                <Bar dataKey="Male" stackId="p" fill={chart.series[0]} radius={[4, 0, 0, 4]} isAnimationActive={false}>
                  {pyramid.map((b) => <Cell key={b.band} fillOpacity={b.inGroup ? 1 : 0.25} />)}
                </Bar>
                <Bar dataKey="Female" stackId="p" fill={chart.series[4]} radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {pyramid.map((b) => <Cell key={b.band} fillOpacity={b.inGroup ? 1 : 0.25} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* E-commerce contribution */}
        <Card className="xl:col-span-2" title="Who drives e-commerce growth?" subtitle={`By age group · ${region === 'all' ? 'all tracked markets' : region}`} icon={ShoppingCart} exportName="ecommerce-by-age" exportRows={() => contrib}>
          <div className="h-[23rem]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={contrib} margin={{ top: 8, right: 8, bottom: 0, left: -10 }} barGap={3} barCategoryGap="24%">
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} />
                <YAxis tick={{ fill: chart.muted }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip formatter={pct} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{v}</span>} />
                <Bar dataKey="Share of population" fill={chart.neutral} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="Share of e-commerce growth" fill={chart.series[0]} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                  {contrib.map((c) => <Cell key={c.id} fillOpacity={ageGroup === 'all' || ageGroup === c.id ? 1 : 0.35} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Stacked bars */}
        <Card
          title="Country breakdown"
          subtitle={`100% stacked · ${stackCountries.length} most populous ${region === 'all' ? 'markets' : `in ${region}`}`}
          icon={BarChart3}
          exportName={`stacked-${stackKind}`}
          exportRows={() => stackData}
          actions={<Segmented options={[{ id: 'income', label: 'Income' }, { id: 'education', label: 'Education' }, { id: 'age', label: 'Age' }]} value={stackKind} onChange={setStackKind} />}
        >
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stackData} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barCategoryGap="20%">
                <CartesianGrid stroke={chart.grid} horizontal={false} />
                <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} allowDataOverflow tick={{ fill: chart.muted }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <YAxis type="category" dataKey="name" width={40} tick={{ fill: chart.muted, fontSize: 11 }} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: chart.grid }} content={<ChartTooltip labelFormatter={(l, p) => p?.[0]?.payload.full || l} formatter={pct} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{v}</span>} />
                {sd.keys.map((k, i) => (
                  <Bar key={k.id} dataKey={k.id} name={k.label} stackId="s" fill={sd.colors[i]} fillOpacity={sd.highlight === 'all' || sd.highlight === k.id ? 1 : 0.3} stroke={chart.surface} strokeWidth={1} isAnimationActive={false} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Bubble chart */}
        <Card
          title="Demographics vs consumer spending"
          subtitle={`X: ${xo.label} · Y: consumer spending growth · size = ${gender === 'all' ? '' : `${gender} `}population${region === 'all' ? '' : ` · ${region} highlighted`}`}
          icon={CircleDot}
          exportName="bubble-demographics"
          exportRows={() => bubbles.map(({ iso, name, region: r, x, y, z }) => ({ iso3: iso, country: name, region: r, [xo.label]: x, spending_growth_pct: y, population_m: z }))}
          actions={(
            <select className="input w-auto py-1 text-xs" value={xKey} onChange={(e) => setXKey(e.target.value)} aria-label="X axis" data-no-export="true">
              {X_OPTIONS.map((o) => <option key={o.id} value={o.id}>X: {o.label}</option>)}
            </select>
          )}
        >
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, bottom: 8, left: -6 }}>
                <CartesianGrid stroke={chart.grid} />
                <XAxis type="number" dataKey="x" name={xo.label} tick={{ fill: chart.muted }} tickLine={false} axisLine={{ stroke: chart.axis }} domain={['auto', 'auto']} />
                <YAxis type="number" dataKey="y" name="Spending growth" tick={{ fill: chart.muted }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} domain={['auto', 'auto']} />
                <ZAxis type="number" dataKey="z" range={[30, 1600]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: chart.axis }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload;
                    return (
                      <div className="rounded-lg border border-line bg-panel/95 px-3 py-2 text-xs shadow-xl">
                        <div className="font-semibold text-fg">{flagEmoji(COUNTRY_BY_ISO3[p.iso].iso2)} {p.name}</div>
                        <div className="text-muted">{p.region}</div>
                        <div className="mt-1 flex justify-between gap-4"><span className="text-muted">{xo.label}</span><b className="num text-fg">{p.x.toFixed(1)}</b></div>
                        <div className="flex justify-between gap-4"><span className="text-muted">Spending growth</span><b className="num text-fg">{p.y.toFixed(1)}%</b></div>
                        <div className="flex justify-between gap-4"><span className="text-muted">Population</span><b className="num text-fg">{fmtPop(p.z)}</b></div>
                      </div>
                    );
                  }}
                />
                {region !== 'all' && <Legend wrapperStyle={{ fontSize: 11 }} formatter={(v) => <span style={{ color: chart.muted }}>{v}</span>} />}
                {region !== 'all' && <Scatter name="Other regions" data={outSet} fill={chart.neutral} fillOpacity={0.35} isAnimationActive={false} />}
                <Scatter name={region === 'all' ? 'Countries' : region} data={inSet} fill={chart.series[0]} fillOpacity={0.7} stroke={chart.surface} strokeWidth={1.5} isAnimationActive={false} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}
