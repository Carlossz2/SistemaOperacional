-- Operação da despesa (BR, LATAM, GLOBAL) para o controle global; vazio = geral (ou a do produto atribuído).
alter table public.expenses add column if not exists market text;
alter table public.expenses drop constraint if exists expenses_market_check;
alter table public.expenses add constraint expenses_market_check check (market is null or market in ('BR', 'LATAM', 'GLOBAL'));
