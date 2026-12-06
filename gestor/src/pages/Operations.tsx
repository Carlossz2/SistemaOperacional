import { useMemo } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useDb } from '../lib/store';
import { FilterBar, FilterNote, usePeriod } from '../lib/period';
import { breakdown, marketSummary, timeSeries, type Totals } from '../lib/metrics';
import { MARKET_LABEL, type Market } from '../lib/markets';
import { money, monthLabel, num, pct, ratio, shortDate } from '../lib/format';
import { download, toCsv } from '../lib/io';
import { MiniKpi } from '../components/Kpi';
import { Icon } from '../components/Icon';
import { BreakdownTable } from '../components/BreakdownTable';

// Cor fixa por operação (a cor segue a operação, nunca a posição): teal, âmbar, azul — paleta validada (claro/escuro).
const COLOR: Record<Market, string> = { BR: 'var(--series-1)', LATAM: 'var(--series-2)', GLOBAL: 'var(--series-5)' };
const costsOf = (t: Totals) => t.fees + t.refunds + t.ads + t.expenses + t.tax;

/** Controle global: cada operação (Brasil, América Latina, Global) lado a lado e a soma das marcadas. */
export function Operations() {
  const db = useDb();
  const { period, productId, country, markets, marketFilter } = usePeriod();
  const cur = db.settings.baseCurrency;
  const m = (v: number) => money(v, cur);
  const f = useMemo(
    () => ({ from: period.from, to: period.to, productId: productId || undefined, country: country || undefined }),
    [period.from, period.to, productId, country],
  );

  const data = useMemo(() => {
    const summary = marketSummary(db, f, markets);
    const series = markets.map((mk) => ({ mk, s: timeSeries(db, { ...f, markets: [mk] }) }));
    const granularity = series[0]?.s.granularity ?? 'day';
    const points = (series[0]?.s.points ?? []).map((pt, i) => {
      const row: Record<string, number | string> = { key: pt.key };
      for (const { mk, s } of series) row[mk] = s.points[i]?.profit ?? 0;
      return row;
    });
    const countries = breakdown(db, { ...f, markets: marketFilter }, 'country');
    return { ...summary, points, granularity, countries };
  }, [db, f, markets, marketFilter]);

  const { rows, general, total } = data;
  const all = markets.length === 3;
  const empty = !rows.some((r) => r.gross || r.ads || r.expenses);

  const exportCsv = () =>
    download(
      `operacoes-${period.from}-a-${period.to}.csv`,
      toCsv(
        [...rows.map((r) => ({ ...r, nome: r.market })), { ...total, nome: `Total (${markets.join(' + ')})` }].map((r) => ({
          Operacao: r.nome,
          Faturamento: r.gross,
          'Taxas e reembolsos': r.fees + r.refunds,
          Trafego: r.ads,
          Despesas: r.expenses,
          Impostos: r.tax,
          Lucro: r.profit,
          Margem: r.margin ?? '',
          ROAS: r.roas ?? '',
          ROI: r.roi ?? '',
          Vendas: r.units,
        })),
      ),
      'text/csv;charset=utf-8',
    );

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Operações</h1>
          <p className="muted">
            Controle global: Brasil, América Latina e Global lado a lado. Marque as operações para somar — BR + LATAM + GLOBAL é o total da empresa. Tudo em {cur}, com a
            cotação de cada lançamento.
          </p>
        </div>
        <div className="head-actions">
          <FilterBar inline />
          <button onClick={exportCsv} disabled={empty}>
            <Icon name="download" size={15} /> CSV
          </button>
        </div>
      </div>
      <FilterNote />

      <h2 className="section-title">
        Total {markets.join(' + ')}{' '}
        <span className="muted small">
          ({shortDate(period.from)} – {shortDate(period.to)})
        </span>
      </h2>
      <div className="grid mini-row five">
        <MiniKpi label="Faturamento bruto" value={m(total.gross)} current={null} previous={null} extra={<span className="muted small">{num(total.units)} venda(s)</span>} />
        <MiniKpi label="Custos totais" value={m(costsOf(total))} current={null} previous={null} extra={<span className="muted small">tráfego {m(total.ads)}</span>} />
        <MiniKpi label="Lucro líquido" value={m(total.profit)} negative={total.profit < 0} current={null} previous={null} extra={<span className="muted small">margem {pct(total.margin, 0)}</span>} />
        <MiniKpi label="ROI" value={pct(total.roi)} negative={total.roi !== null && total.roi < 0} current={null} previous={null} extra={<span className="muted small">lucro ÷ (ads + despesas)</span>} />
        <MiniKpi label="ROAS" value={ratio(total.roas)} current={null} previous={null} extra={<span className="muted small">bruto ÷ ads</span>} />
      </div>

      <div className="grid op-cards mb">
        {rows.map((r) => {
          const share = total.gross ? r.gross / total.gross : 0;
          return (
            <div key={r.market} className="card op-card" style={{ ['--c' as string]: COLOR[r.market] }}>
              <div className="op-head">
                <span className="op-tag">{r.market}</span>
                <span className="muted small">{MARKET_LABEL[r.market]}</span>
              </div>
              <div className={`op-profit ${r.profit < 0 ? 'neg' : ''}`}>{m(r.profit)}</div>
              <div className="muted small">lucro · margem {pct(r.margin, 0)} · ROI {pct(r.roi, 0)}</div>
              <dl className="op-stats">
                <div>
                  <dt>Faturamento</dt>
                  <dd>{m(r.gross)}</dd>
                </div>
                <div>
                  <dt>Tráfego</dt>
                  <dd>{m(r.ads)}</dd>
                </div>
                <div>
                  <dt>Vendas</dt>
                  <dd>{num(r.units)}</dd>
                </div>
                <div>
                  <dt>ROAS</dt>
                  <dd>{ratio(r.roas)}</dd>
                </div>
              </dl>
              <div className="op-share" title={`${pct(share, 0)} do faturamento somado`}>
                <i style={{ width: `${share * 100}%` }} />
              </div>
              <div className="muted small">{pct(share, 0)} do faturamento somado</div>
            </div>
          );
        })}
      </div>

      <div className="card mb">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-box"><Icon name="globe" size={17} /></span>
            <h2>Comparativo por operação</h2>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Operação</th>
                <th className="num">Faturamento</th>
                <th className="num">Taxas e reembolsos</th>
                <th className="num">Tráfego</th>
                <th className="num">Despesas</th>
                <th className="num">Impostos</th>
                <th className="num">Lucro</th>
                <th className="num">Margem</th>
                <th className="num">ROAS</th>
                <th className="num">ROI</th>
                <th className="num">Vendas</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.market}>
                  <td>
                    <i className="swatch" style={{ background: COLOR[r.market] }} />
                    {r.market} <span className="muted small">{MARKET_LABEL[r.market]}</span>
                  </td>
                  <td className="num">{m(r.gross)}</td>
                  <td className="num">{m(r.fees + r.refunds)}</td>
                  <td className="num">{m(r.ads)}</td>
                  <td className="num">{m(r.expenses)}</td>
                  <td className="num">{m(r.tax)}</td>
                  <td className={`num ${r.profit < 0 ? 'neg' : r.profit > 0 ? 'pos' : ''}`}>{m(r.profit)}</td>
                  <td className="num">{pct(r.margin, 0)}</td>
                  <td className="num">{ratio(r.roas)}</td>
                  <td className="num">{pct(r.roi, 0)}</td>
                  <td className="num">{num(r.units)}</td>
                </tr>
              ))}
              {all && (
                <tr>
                  <td>
                    Despesas gerais <span className="muted small">sem operação definida</span>
                  </td>
                  <td className="num">—</td>
                  <td className="num">—</td>
                  <td className="num">—</td>
                  <td className="num">{m(general)}</td>
                  <td className="num">—</td>
                  <td className="num neg">{m(-general)}</td>
                  <td colSpan={4} />
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>Total {markets.join(' + ')}</td>
                <td className="num">{m(total.gross)}</td>
                <td className="num">{m(total.fees + total.refunds)}</td>
                <td className="num">{m(total.ads)}</td>
                <td className="num">{m(total.expenses)}</td>
                <td className="num">{m(total.tax)}</td>
                <td className="num">{m(total.profit)}</td>
                <td className="num">{pct(total.margin, 0)}</td>
                <td className="num">{ratio(total.roas)}</td>
                <td className="num">{pct(total.roi, 0)}</td>
                <td className="num">{num(total.units)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          {all
            ? 'Despesas sem operação (ex.: contador, ferramentas usadas por todas) entram só no total. Para colocar uma despesa numa operação, edite e escolha a operação ou atribua a um produto.'
            : 'Somando só parte das operações: despesas gerais (sem operação) ficam de fora — elas aparecem com as três marcadas.'}
        </p>
      </div>

      <div className="card mb">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-box"><Icon name="trend" size={17} /></span>
            <h2>Lucro por {data.granularity === 'day' ? 'dia' : 'mês'} em cada operação</h2>
          </div>
        </div>
        {empty ? (
          <div className="empty">Sem movimento no período.</div>
        ) : (
          <div role="img" aria-label="Lucro de cada operação ao longo do período">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={data.points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--grid)" />
                <XAxis
                  dataKey="key"
                  tickFormatter={(k: string) => (data.granularity === 'day' ? shortDate(k).slice(0, 5) : monthLabel(k))}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                  dy={8}
                />
                <YAxis tickFormatter={(v: number) => money(v, cur, true)} tickLine={false} axisLine={false} width={74} />
                <ReferenceLine y={0} stroke="var(--axis)" />
                <Tooltip
                  formatter={(v: number, name: string) => [m(v), name]}
                  labelFormatter={(k: string) => (data.granularity === 'day' ? shortDate(k) : monthLabel(k))}
                  contentStyle={{ background: 'var(--surface-2)', border: '1px solid var(--border-strong)', borderRadius: 10, color: 'var(--ink)' }}
                />
                <Legend wrapperStyle={{ fontSize: 12.5, color: 'var(--ink-2)' }} />
                {markets.map((mk) => (
                  <Line key={mk} dataKey={mk} name={mk} stroke={COLOR[mk]} strokeWidth={2} dot={false} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="card mb">
        <div className="card-head">
          <div className="card-title">
            <span className="icon-box"><Icon name="map" size={17} /></span>
            <h2>Por país</h2>
          </div>
          <span className="muted small">{markets.join(' + ')} · lucro = margem de contribuição (sem despesas)</span>
        </div>
        <BreakdownTable rows={data.countries} dim="country" currency={cur} compact />
      </div>
    </>
  );
}
