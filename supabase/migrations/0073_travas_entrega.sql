-- Revisão geral (Luiz, 14/12/2026): o "Colocar no ar" (começou, ficou no ar, parou) passa a ir para o servidor junto das
-- paradas da obra. Matheus (11/12): ninguém sabia se ele tinha publicado; o histórico só existia no computador dele.
alter table travas_obras drop constraint if exists travas_obras_tipo_check;
alter table travas_obras add constraint travas_obras_tipo_check check (tipo in ('parada', 'defeito', 'pedido', 'retomada', 'entrega'));
