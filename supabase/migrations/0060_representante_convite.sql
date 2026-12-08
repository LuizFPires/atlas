-- Convite do representante (Luiz, 07/12/2026): o admin cria, o Atlas manda o convite por e-mail; o representante lê o contrato,
-- aceita e cria a senha. Enquanto o convite está pendente, o link de venda não leva venda para a carteira.
-- Só o RESUMO (sha-256) do token fica no banco. A versão do contrato e a hora do aceite ficam guardadas.
alter table representantes
  add column if not exists convite_pendente boolean not null default false,
  add column if not exists convite_hash text unique check (convite_hash is null or convite_hash ~ '^[0-9a-f]{64}$'),
  add column if not exists convite_expira_em timestamptz,
  add column if not exists contrato_versao text check (contrato_versao is null or char_length(contrato_versao) <= 60),
  add column if not exists contrato_aceito_em timestamptz;

-- Quem foi criado a partir de 07/12/2026 (Brasília) ainda não recebeu convite: fica pendente e o admin manda pelo "Mandar o convite".
-- Os mais antigos seguem como estão (já vendiam antes do convite existir).
update representantes set convite_pendente = true where criado_em >= '2026-12-07T03:00:00Z' and contrato_aceito_em is null;
