-- Atlas · consumo por agente (Luiz, 02/12/2026): 83% da cota do Eduardo foi na construção, mas cada rodada vinha somada. Agora cada
-- rodada leva quanto cada agente gastou (coordenador, implementador, qa, fiscal…): só nomes de agente e números.
alter table consumo_obras add column if not exists por_agente jsonb not null default '{}'::jsonb;
