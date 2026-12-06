import { describe, expect, it } from 'vitest';
import { marketOfCountry, normMarket, marketsFilter } from './markets';
import { computeTotals, marketSummary } from './metrics';
import { emptyDb } from './store';
import type { Database } from './types';

const db = (): Database => {
  const d = emptyDb();
  d.settings.taxRate = 10;
  d.settings.adTaxRate = 12;
  d.products = [
    { id: 'br', name: 'Oferta BR', market: 'BR', kind: 'front', active: true },
    { id: 'la', name: 'Truco', market: 'LATAM', kind: 'front', active: true },
    { id: 'gl', name: 'Global offer', market: 'GLOBAL', kind: 'front', active: true },
  ];
  const sale = (id: string, productId: string, gross: number, currency = 'BRL', rate = 1, country = 'BR') =>
    ({ id, date: '2026-11-10', productId, platform: 'Hotmart', country, currency, rate, quantity: 1, gross, fees: gross * 0.1, refunds: 0 });
  d.sales = [sale('s1', 'br', 1000), sale('s2', 'la', 100, 'USD', 5, 'MX'), sale('s3', 'gl', 50, 'USD', 5, 'US'), sale('s4', '', 200, 'BRL', 1, 'CO')];
  d.ads = [
    { id: 'a1', date: '2026-11-10', productId: 'br', source: 'Meta Ads', country: 'BR', currency: 'BRL', rate: 1, amount: 300, origin: 'meta' },
    { id: 'a2', date: '2026-11-10', productId: 'la', source: 'Meta Ads', country: 'MX', currency: 'BRL', rate: 1, amount: 200, origin: 'meta' },
    { id: 'a3', date: '2026-11-10', productId: '', source: 'Meta Ads', country: 'US', currency: 'BRL', rate: 1, amount: 50, origin: 'meta' },
  ];
  d.expenses = [
    { id: 'e1', date: '2026-11-05', category: 'IA', description: 'Voice clone', currency: 'BRL', rate: 1, amount: 80, recurrence: 'none', market: 'LATAM' },
    { id: 'e2', date: '2026-11-05', category: 'Ferramentas / SaaS', description: 'Utmify', currency: 'BRL', rate: 1, amount: 100, recurrence: 'none' },
    { id: 'e3', date: '2026-11-05', category: 'Edição', description: 'Editor BR', currency: 'BRL', rate: 1, amount: 40, recurrence: 'none', productId: 'br' },
  ];
  return d;
};
const f = { from: '2026-11-01', to: '2026-11-30' };

describe('operações (BR, LATAM, GLOBAL)', () => {
  it('normaliza mercado e país', () => {
    expect([normMarket('BR'), normMarket('latam'), normMarket('US'), normMarket('MX'), normMarket('')]).toEqual(['BR', 'LATAM', 'GLOBAL', 'LATAM', 'BR']);
    expect([marketOfCountry('BR'), marketOfCountry('CO'), marketOfCountry('US'), marketOfCountry('')]).toEqual(['BR', 'LATAM', 'GLOBAL', 'BR']);
    expect(marketsFilter(['BR', 'LATAM', 'GLOBAL'])).toBeUndefined();
    expect(marketsFilter(['BR', 'LATAM'])).toEqual(['BR', 'LATAM']);
  });
  it('venda/gasto vão para a operação do produto; sem produto, a do país', () => {
    const la = computeTotals(db(), { ...f, markets: ['LATAM'] });
    expect(la.gross).toBe(100 * 5 + 200); // Truco (USD) + venda sem produto na Colômbia
    expect(la.ads).toBe(200);
    expect(la.expenses).toBe(80); // só a despesa marcada como LATAM
    const gl = computeTotals(db(), { ...f, markets: ['GLOBAL'] });
    expect([gl.gross, gl.ads, gl.expenses]).toEqual([250, 50, 0]);
    expect(computeTotals(db(), { ...f, markets: ['BR'] }).expenses).toBe(40); // atribuída ao produto BR
  });
  it('BR + LATAM + GLOBAL + despesas gerais = total', () => {
    const d = db();
    const { rows, general, total } = marketSummary(d, f, ['BR', 'LATAM', 'GLOBAL']);
    expect(general).toBe(100);
    const sum = (k: 'gross' | 'ads' | 'expenses' | 'tax' | 'profit') => rows.reduce((a, r) => a + r[k], 0);
    expect(sum('gross')).toBeCloseTo(total.gross);
    expect(sum('ads')).toBeCloseTo(total.ads);
    expect(sum('tax')).toBeCloseTo(total.tax);
    expect(sum('expenses') + general).toBeCloseTo(total.expenses);
    expect(sum('profit') - general).toBeCloseTo(total.profit);
    expect(total).toEqual(computeTotals(d, f));
  });
  it('seleção parcial soma só as operações marcadas (sem despesas gerais)', () => {
    const d = db();
    const { rows, general, total } = marketSummary(d, f, ['BR', 'GLOBAL']);
    expect(general).toBe(0);
    expect(total.gross).toBeCloseTo(rows[0].gross + rows[1].gross);
    expect(total.expenses).toBe(40);
  });
});
