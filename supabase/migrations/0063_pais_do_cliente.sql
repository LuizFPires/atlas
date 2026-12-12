-- Luiz, 11/12/2026 22h11: "o pedido da cidade pode ser para usuários estrangeiros também ... o mapa para um mapa global".
-- O país da cidade do cliente (sigla ISO de 2 letras). Brasil: com estado (uf). Fora do Brasil: sem estado.
alter table public.clientes add column if not exists pais text;
alter table public.clientes drop constraint if exists clientes_pais_valido;
alter table public.clientes add constraint clientes_pais_valido check (pais is null or pais ~ '^[A-Z]{2}$');
update public.clientes set pais = 'BR' where pais is null and uf is not null;
