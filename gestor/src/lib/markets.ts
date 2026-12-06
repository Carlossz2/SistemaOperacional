// Operações (mercados) da empresa: BR, LATAM e GLOBAL.
// Venda e gasto pertencem à operação do produto; sem produto, à do país.
// Despesa pertence à operação escolhida nela, à do produto atribuído, ou é "geral" (de todas).
import type { Database, Expense } from './types';

export type Market = 'BR' | 'LATAM' | 'GLOBAL';
export const MARKETS: Market[] = ['BR', 'LATAM', 'GLOBAL'];
export const MARKET_LABEL: Record<Market, string> = { BR: 'Brasil', LATAM: 'América Latina', GLOBAL: 'Global' };

/** Países da América Latina (fora o Brasil), pelo código ISO. */
export const LATAM_COUNTRIES = new Set(['MX', 'CO', 'AR', 'CL', 'PE', 'EC', 'UY', 'PY', 'BO', 'VE', 'GT', 'CR', 'PA', 'DO', 'HN', 'SV', 'NI', 'PR', 'CU']);

/** Normaliza o mercado salvo no produto (aceita valores antigos em texto livre). */
export function normMarket(v: string | undefined | null): Market {
  const s = (v ?? '').trim().toUpperCase();
  if (s === 'BR' || s === 'BRASIL' || s === 'BRAZIL' || s === '') return 'BR';
  if (s === 'LATAM' || s.startsWith('LATAM') || s === 'LATINOAMERICA' || LATAM_COUNTRIES.has(s)) return 'LATAM';
  return 'GLOBAL';
}

export function marketOfCountry(country: string | undefined): Market {
  const c = (country ?? '').trim().toUpperCase();
  if (!c || c === 'BR') return 'BR';
  return LATAM_COUNTRIES.has(c) ? 'LATAM' : 'GLOBAL';
}

const cache = new WeakMap<object, Map<string, Market>>();
/** Mapa produto → operação (guardado por lista de produtos, para não refazer em cada conta). */
function productMarkets(db: Database): Map<string, Market> {
  let m = cache.get(db.products);
  if (!m) {
    m = new Map(db.products.map((p) => [p.id, normMarket(p.market)]));
    cache.set(db.products, m);
  }
  return m;
}

/** Operação de uma venda ou gasto: a do produto; sem produto (ou produto removido), a do país. */
export function marketOfEntry(db: Database, x: { productId?: string; country?: string }): Market {
  return (x.productId && productMarkets(db).get(x.productId)) || marketOfCountry(x.country);
}

/** Operação de uma despesa; null = despesa geral (vale para todas as operações). */
export function marketOfExpense(db: Database, e: Expense): Market | null {
  if (e.market && MARKETS.includes(e.market as Market)) return e.market as Market;
  return (e.productId && productMarkets(db).get(e.productId)) || null;
}

/** Seleção de operações vira filtro: todas marcadas = sem filtro. */
export function marketsFilter(selected: Market[]): Market[] | undefined {
  return selected.length && selected.length < MARKETS.length ? selected : undefined;
}
