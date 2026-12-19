-- 0081: ativação de computador atômica — fecha a janela de corrida da contagem de assentos.
-- Antes, ativacao.ts fazia "conta os ativos; se cabe no plano, insere" em dois passos: duas
-- ativações simultâneas do último assento passavam as duas e furavam o limite do plano.
-- Esta função trava a licença na transação, confere o limite e insere numa só operação.
-- Análoga a trocar_computador (0019). Devolve true se ativou (ou já estava ativo), false se
-- o limite do plano está cheio.
create or replace function inserir_ativacao_limitada(
  p_licenca uuid,
  p_computador_hash text,
  p_token_hash text,
  p_limite int,
  p_quando timestamptz
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  -- Serializa as ativações da MESMA licença: duas concorrentes esperam uma pela outra.
  perform pg_advisory_xact_lock(hashtextextended(p_licenca::text, 0));

  -- Confere o limite DEPOIS do lock (ninguém insere em paralelo).
  if (select count(*) from ativacoes where licenca_id = p_licenca and ativo) >= p_limite then
    return false;
  end if;

  -- O índice único parcial ativacoes_um_ativo_por_computador ainda garante 1 ativo por computador:
  -- este caminho só é chamado para computador novo (ativacao.ts), então um duplicado é erro, como antes.
  insert into ativacoes (licenca_id, computador_hash, token_hash, ativo, ativado_em)
  values (p_licenca, p_computador_hash, p_token_hash, true, p_quando);
  return true;
end;
$$;

revoke all on function inserir_ativacao_limitada from public, anon, authenticated;
grant execute on function inserir_ativacao_limitada to service_role;
