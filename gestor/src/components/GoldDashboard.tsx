import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Database } from '../lib/types';
import type { Period } from '../lib/dates';
import { breakdown, timeSeries, type Filter, type Totals } from '../lib/metrics';
import { money, monthLabel, num, pct, shortDate } from '../lib/format';
import { updateSettings } from '../lib/store';
import { DecimalInput } from './DecimalInput';

// Template "Profissional (dourado)": fundo grafite, destaques em dourado, histórico de faturamento,
// anéis de indicadores, rankings em barra e coluna lateral com saldos e meta.
// Mesmos números dos outros templates; só a apresentação muda.

interface Props {
  db: Database;
  f: Filter;
  period: Period;
  t: Totals;
  cash: number | null;
  currency: string;
}

const share = (part: number, whole: number) => (whole ? part / whole : null);

export function GoldDashboard({ db, f, period, t, cash, currency }: Props) {
  const m = (v: number) => money(v, currency);
  const mc = (v: number) => money(v, currency, true);
  const data = useMemo(() => {
    const series = timeSeries(db, f);
    const names = new Map(db.products.map((p) => [p.id, p.name]));
    const products = breakdown(db, f, 'productId')
      .filter((r) => r.gross > 0)
      .sort((a, b) => b.gross - a.gross)
      .slice(0, 8)
      .map((r) => ({ label: names.get(r.key) ?? 'Sem produto', value: r.gross, units: r.units }));
    const countries = breakdown(db, f, 'country')
      .filter((r) => r.gross > 0)
      .sort((a, b) => b.gross - a.gross)
      .slice(0, 8)
      .map((r) => ({ label: r.key, value: r.gross, units: r.units }));
    return { series, products, countries };
  }, [db, f]);

  const goal = db.settings.revenueGoal ?? 0;
  const progress = goal > 0 ? t.gross / goal : null;
  const costs = t.fees + t.refunds + t.ads + t.expenses + t.tax;
  const rings: { label: string; value: number | null; hint: string }[] = [
    { label: 'Margem líquida', value: t.margin, hint: 'Lucro ÷ faturamento bruto' },
    { label: 'Vira líquido', value: share(t.net, t.gross), hint: 'Receita líquida ÷ bruto (depois de taxas e reembolsos)' },
    { label: 'Reembolsos', value: t.refundRate, hint: 'Reembolsos ÷ faturamento bruto' },
    { label: 'Peso do tráfego', value: share(t.ads, t.gross), hint: 'Investimento em ads ÷ faturamento bruto' },
    { label: 'Peso das despesas', value: share(t.expenses, t.gross), hint: 'Despesas operacionais ÷ faturamento bruto' },
    { label: 'Peso dos impostos', value: share(t.tax, t.gross), hint: 'Impostos (CNPJ + Meta) ÷ faturamento bruto' },
  ];

  return (
    <div className="tpl-gold" data-testid="gold-template">
      <div className="gd-top">
        <span className="gd-period">
          {shortDate(period.from)} – {shortDate(period.to)} · {currency}
        </span>
        <div className="gd-pill" title={goal ? `Faturamento do período ÷ meta de ${m(goal)}` : 'Defina uma meta de faturamento no cartão "Meta de faturamento"'}>
          <span className="gd-bolt">⚡</span>
          <span>Progresso da meta</span>
          <span className="gd-pill-bar">
            <i style={{ width: `${Math.min(1, progress ?? 0) * 100}%` }} />
          </span>
          <b>{progress === null ? '—' : pct(progress, 0)}</b>
        </div>
      </div>

      <div className="gd-grid">
        <div className="gd-main">
          <section className="gd-section">
            <h2>Histórico de faturamento</h2>
            <RevenueChart series={data.series} currency={currency} />
          </section>

          <section className="gd-section">
            <h2>Indicadores do período</h2>
            <div className="gd-rings">
              {rings.map((r) => (
                <Ring key={r.label} {...r} />
              ))}
            </div>
          </section>

          <div className="gd-two">
            <section className="gd-section">
              <h2>Top produtos</h2>
              <RankBars rows={data.products} money={mc} empty="Sem vendas no período." wide />
            </section>
            <section className="gd-section">
              <h2>Top países</h2>
              <RankBars rows={data.countries} money={mc} empty="Sem vendas no período." />
            </section>
          </div>
        </div>

        <aside className="gd-rail">
          <div className="gd-card">
            <div className="gd-card-head">
              <span>Faturamento</span>
              <span className="gd-chip">{num(t.units)} venda(s)</span>
            </div>
            <div className="gd-value gold">{m(t.gross)}</div>
          </div>
          <div className="gd-card">
            <div className="gd-card-head">
              <span>Saldo em caixa</span>
              <Link to="/caixa" className="gd-btn">
                Ver caixa
              </Link>
            </div>
            <div className="gd-value">{cash === null ? '—' : m(cash)}</div>
          </div>
          <div className="gd-card">
            <div className="gd-card-head">
              <span>Lucro líquido</span>
            </div>
            <div className={`gd-value ${t.profit < 0 ? 'neg' : ''}`}>{m(t.profit)}</div>
          </div>
          <div className="gd-card">
            <div className="gd-card-head">
              <span>Custos totais</span>
              <span className="gd-chip">tráfego {mc(t.ads)}</span>
            </div>
            <div className="gd-value">{m(costs)}</div>
          </div>
          <GoalCard goal={goal} progress={progress} currency={currency} />
        </aside>
      </div>
    </div>
  );
}

function RevenueChart({ series, currency }: { series: ReturnType<typeof timeSeries>; currency: string }) {
  const g = series.granularity;
  const label = (k: string) => (g === 'day' ? shortDate(k).slice(0, 5) : monthLabel(k));
  if (!series.points.some((p) => p.gross)) return <div className="gd-empty">Sem faturamento no período.</div>;
  return (
    <div role="img" aria-label="Histórico de faturamento bruto">
      <ResponsiveContainer width="100%" height={240}>
        <AreaChart data={series.points} margin={{ top: 10, right: 6, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="gdFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--gd-gold)" stopOpacity={0.55} />
              <stop offset="100%" stopColor="var(--gd-gold)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--gd-grid)" />
          <XAxis dataKey="key" tickFormatter={label} tickLine={false} axisLine={false} minTickGap={28} dy={8} />
          <YAxis tickFormatter={(v: number) => money(v, currency, true)} tickLine={false} axisLine={false} width={70} />
          <Tooltip
            cursor={{ stroke: 'var(--gd-gold)', strokeOpacity: 0.4 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const pt = payload[0].payload as { key: string; gross: number };
              return (
                <div className="gd-tt">
                  <span>{g === 'day' ? shortDate(pt.key) : monthLabel(pt.key)}</span>
                  <b>{money(pt.gross, currency)}</b>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="gross" stroke="var(--gd-gold)" strokeWidth={2} fill="url(#gdFill)" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Anel de porcentagem (valor sempre em texto; o anel enche até 100%). */
function Ring({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  const fill = value === null ? 0 : Math.max(0, Math.min(1, value));
  return (
    <div className="gd-ring" title={hint}>
      <svg width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--gd-track)" strokeWidth="5" />
        {fill > 0 && <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke="var(--gd-gold)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${fill * c} ${c}`}
          transform="rotate(-90 38 38)"
        />}
      </svg>
      <b className="gd-ring-value">{value === null ? '—' : pct(value, value !== null && Math.abs(value) < 0.1 ? 1 : 0)}</b>
      <span className="gd-ring-label">{label}</span>
    </div>
  );
}

function RankBars({ rows, money: m, empty, wide }: { rows: { label: string; value: number; units: number }[]; money: (v: number) => string; empty: string; wide?: boolean }) {
  if (!rows.length) return <div className="gd-empty">{empty}</div>;
  const max = Math.max(...rows.map((r) => r.value));
  return (
    <ul className={`gd-ranks ${wide ? 'wide' : ''}`}>
      {rows.map((r) => (
        <li key={r.label} title={`${r.label}: ${m(r.value)} · ${num(r.units)} venda(s)`}>
          <span className="gd-tag">{r.label}</span>
          <span className="gd-track">
            <i style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <b>{m(r.value)}</b>
        </li>
      ))}
    </ul>
  );
}

function GoalCard({ goal, progress, currency }: { goal: number; progress: number | null; currency: string }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(goal);
  const done = progress !== null && progress >= 1;
  return (
    <div className="gd-card gd-goal">
      <svg className="gd-plaque" viewBox="0 0 64 76" aria-hidden="true">
        <rect x="4" y="2" width="56" height="72" rx="6" fill="#0b0b0b" stroke="var(--gd-gold)" strokeWidth="1.5" />
        <rect x="11" y="9" width="42" height="40" rx="3" fill="var(--gd-gold)" fillOpacity=".14" stroke="var(--gd-gold)" strokeOpacity=".5" />
        <path d="M20 40 L27 31 L32 35 L41 23" fill="none" stroke="var(--gd-gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M38 22 L42 21.5 L41.5 25.5" fill="none" stroke="var(--gd-gold)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <text x="32" y="64" textAnchor="middle" fontSize="9" fontWeight="700" fill="var(--gd-gold)" letterSpacing="1">
          {done ? '100%' : 'META'}
        </text>
      </svg>
      <h3>Meta de faturamento</h3>
      {editing ? (
        <div className="gd-goal-edit">
          <DecimalInput aria-label="Meta de faturamento" value={draft} onChange={setDraft} autoFocus />
          <button
            className="gd-btn"
            onClick={() => {
              updateSettings({ revenueGoal: draft > 0 ? draft : undefined });
              setEditing(false);
            }}
          >
            Salvar
          </button>
        </div>
      ) : (
        <>
          <div className="gd-goal-bar">
            <i style={{ width: `${Math.min(1, progress ?? 0) * 100}%` }} />
            {/* texto escuro sobre o dourado; claro quando a barra ainda está curta */}
            <span className={(progress ?? 0) >= 0.4 ? 'on-gold' : ''}>{goal ? money(goal, currency) : 'Sem meta definida'}</span>
          </div>
          <p>
            {goal ? (
              <>
                Você já atingiu <b>{pct(progress, 0)}</b> da sua meta no período.
              </>
            ) : (
              'Defina quanto quer faturar e acompanhe aqui.'
            )}
          </p>
          <button className="gd-link" onClick={() => (setDraft(goal), setEditing(true))}>
            {goal ? 'Alterar meta' : 'Definir meta'}
          </button>
        </>
      )}
    </div>
  );
}
