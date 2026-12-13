// @vitest-environment node
// M91 parte 2 — CRM do representante (Luiz, 05/12/2026), aproveitando o Pipeflow CRM dele: contatos, quadro de negócios
// (arrastar e soltar com posição pela média dos vizinhos) e histórico. Cada representante só enxerga e só mexe no que é dele.
import { describe, expect, it } from 'vitest'
import { lerEmailsAdmin } from '../functions/_shared/admin.ts'
import { ETAPAS_NEGOCIO, posicaoAoSoltar } from '../functions/_shared/representante-crm.ts'
import { chamar, comDoisClientes, JWT_ANA } from './helpers-portal.ts'

const JWT_LUIZ = 'jwt-luiz'
const JWT_MARINA = 'jwt-marina'
const JWT_CAIO = 'jwt-caio'

async function montar() {
  const m = await comDoisClientes()
  m.sessoes.set(JWT_LUIZ, { auth_user_id: 'auth-luiz', email: 'luiz@atlas.com' })
  m.sessoes.set(JWT_MARINA, { auth_user_id: 'auth-marina', email: 'marina@exemplo.com.br' })
  m.sessoes.set(JWT_CAIO, { auth_user_id: 'auth-caio', email: 'caio@exemplo.com.br' })
  const admin = { ...m.deps, emailsAdmin: lerEmailsAdmin('luiz@atlas.com') }
  const bruto = (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA) => chamar(m.ctx({ admin }), rota, jwt, corpo)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const post = async (rota: string, corpo: object = {}, jwt: string | null = JWT_MARINA): Promise<any> => (await bruto(rota, corpo, jwt)).json()
  for (const [nome, codigo] of [['Marina Duarte', 'marina'], ['Caio Figueiredo', 'caio']]) {
    await post('/admin/representantes/criar', { nome, email: `${codigo}@exemplo.com.br`, codigo }, JWT_LUIZ)
  }
  return { ...m, bruto, post }
}
const JU = { nome: 'Juliana Reis', email: 'Juliana@Exemplo.com.br', telefone: '(31) 90000-0000', empresa: 'Loja da Ju', cargo: 'Dona', cidade: 'Betim', uf: 'mg' }

describe('a conta da posição ao soltar o cartão (a mesma do Pipeflow)', () => {
  it('entre dois vizinhos é a média; só com o de cima soma 1024; só com o de baixo tira 1024; coluna vazia começa em 1024', () => {
    expect(posicaoAoSoltar(1024, 2048)).toBe(1536)
    expect(posicaoAoSoltar(2048, undefined)).toBe(3072)
    expect(posicaoAoSoltar(undefined, 1024)).toBe(0)
    expect(posicaoAoSoltar(undefined, undefined)).toBe(1024)
  })
  it('as etapas do quadro, na ordem das colunas', () => {
    expect(ETAPAS_NEGOCIO).toEqual(['novo', 'conversa_marcada', 'conversando', 'proposta', 'negociacao', 'ganho', 'perdido'])
  })
})

describe('quem pode usar o CRM', () => {
  it('sem login 401; cliente e administrador 403; nada é gravado', async () => {
    const m = await montar()
    expect((await m.bruto('/representante/crm', {}, null)).status).toBe(401)
    for (const jwt of [JWT_ANA, JWT_LUIZ]) {
      expect((await m.bruto('/representante/crm', {}, jwt)).status).toBe(403)
      expect((await m.bruto('/representante/crm/contato/salvar', JU, jwt)).status).toBe(403)
    }
    expect(m.store.contatosRep).toHaveLength(0)
  })
  it('desligado ainda vê, mas não cria nem muda nada', async () => {
    const m = await montar()
    await m.post('/representante/crm/contato/salvar', JU)
    Object.assign(m.store.representantes[0], { situacao: 'desligado', desligado_em: new Date('2026-11-01T12:00:00Z') })
    expect((await m.post('/representante/crm')).contatos).toHaveLength(1)
    const r = await m.bruto('/representante/crm/contato/salvar', { ...JU, nome: 'Outra Pessoa' })
    expect(r.status).toBe(403)
    expect((await r.json()).erro).toBe('parceria_encerrada')
    expect(m.store.contatosRep).toHaveLength(1)
  })
})

describe('contatos', () => {
  it('cria com os dados limpos (e-mail minúsculo, estado maiúsculo) e situação "novo"', async () => {
    const m = await montar()
    const r = await m.post('/representante/crm/contato/salvar', JU)
    expect(r.contato).toMatchObject({ nome: 'Juliana Reis', email: 'juliana@exemplo.com.br', telefone: '(31) 90000-0000', empresa: 'Loja da Ju', cargo: 'Dona', cidade: 'Betim', uf: 'MG', situacao: 'novo', origem: 'manual' })
    expect(typeof r.contato.id).toBe('string')
  })
  it('só o nome é obrigatório; e-mail torto e situação inventada são recusados com frase clara', async () => {
    const m = await montar()
    expect((await m.post('/representante/crm/contato/salvar', { nome: 'Só Nome' })).contato).toMatchObject({ nome: 'Só Nome', email: null, telefone: null })
    expect((await (await m.bruto('/representante/crm/contato/salvar', { nome: ' ' })).json()).erro).toBe('nome_invalido')
    expect((await (await m.bruto('/representante/crm/contato/salvar', { nome: 'Fulano', email: 'sem-arroba' })).json()).erro).toBe('email_invalido')
    expect((await (await m.bruto('/representante/crm/contato/salvar', { nome: 'Fulano', situacao: 'vip' })).json()).erro).toBe('situacao_invalida')
  })
  it('edita e muda a situação; apagar leva junto o histórico e solta os negócios dele', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    const e = await m.post('/representante/crm/contato/salvar', { id: contato.id, nome: 'Juliana R. Reis', situacao: 'em_contato' })
    expect(e.contato).toMatchObject({ id: contato.id, nome: 'Juliana R. Reis', situacao: 'em_contato', email: 'juliana@exemplo.com.br' })
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'Pediu proposta' })
    const { negocio } = await m.post('/representante/crm/negocio/salvar', { titulo: 'Plano Team', valor: 297, contato_id: contato.id })
    expect(await m.post('/representante/crm/contato/apagar', { id: contato.id })).toMatchObject({ ok: true })
    const tudo = await m.post('/representante/crm')
    expect(tudo.contatos).toEqual([])
    expect(tudo.negocios.map((n: { id: string; contato_id: string | null }) => [n.id, n.contato_id])).toEqual([[negocio.id, null]])
    expect(m.store.atividadesRep).toHaveLength(0)
  })
  it('um representante não lê, não edita e não apaga o contato do outro', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    expect((await m.post('/representante/crm', {}, JWT_CAIO)).contatos).toEqual([])
    expect((await m.bruto('/representante/crm/contato/salvar', { id: contato.id, nome: 'Tomado' }, JWT_CAIO)).status).toBe(404)
    expect((await m.bruto('/representante/crm/contato/apagar', { id: contato.id }, JWT_CAIO)).status).toBe(404)
    expect((await m.bruto('/representante/crm/contato/historico', { id: contato.id }, JWT_CAIO)).status).toBe(404)
    expect((await m.bruto('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'x' }, JWT_CAIO)).status).toBe(404)
    expect(m.store.contatosRep[0].nome).toBe('Juliana Reis')
  })
})

describe('histórico do contato', () => {
  it('registra ligação, WhatsApp, e-mail, reunião e nota; devolve do mais novo para o mais velho', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'ligacao', descricao: 'Primeira conversa', ocorreu_em: '2026-11-10T14:00:00Z' })
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'whatsapp', descricao: 'Mandei o link', ocorreu_em: '2026-11-12T14:00:00Z' })
    const r = await m.post('/representante/crm/contato/historico', { id: contato.id })
    expect(r.atividades.map((a: { tipo: string; descricao: string }) => [a.tipo, a.descricao])).toEqual([['whatsapp', 'Mandei o link'], ['ligacao', 'Primeira conversa']])
  })
  // Carteira (13/12/2026): "último contato" de cada lead, para filtrar quem está esquecido.
  it('o CRM traz o último contato de cada pessoa (a atividade mais nova); sem atividade, null', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    expect((await m.post('/representante/crm')).contatos[0].ultimo_contato).toBeNull()
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'ligacao', descricao: 'a', ocorreu_em: '2026-11-10T14:00:00Z' })
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'b', ocorreu_em: '2026-11-12T14:00:00Z' })
    expect((await m.post('/representante/crm')).contatos[0].ultimo_contato).toBe('2026-11-12T14:00:00.000Z')
  })
  // Luiz, 13/12/2026 (14h22): anotações em cartões (ideia 4 das referências de CRM): todas as do representante numa tela.
  it('anotações: todas as dele, das mais novas para as mais velhas, com o nome do contato; nada de outro representante', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    const outro = (await m.post('/representante/crm/contato/salvar', { nome: 'Beto Lima' })).contato
    await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'Quer o Team', ocorreu_em: '2026-11-10T14:00:00Z' })
    await m.post('/representante/crm/atividade/criar', { contato_id: outro.id, tipo: 'reuniao', descricao: 'Gostou da demo', ocorreu_em: '2026-11-12T14:00:00Z' })
    const doCaio = (await m.post('/representante/crm/contato/salvar', { nome: 'Do Caio' }, JWT_CAIO)).contato
    await m.post('/representante/crm/atividade/criar', { contato_id: doCaio.id, tipo: 'nota', descricao: 'segredo do Caio' }, JWT_CAIO)
    const r = await m.post('/representante/crm/atividades')
    expect(r.atividades.map((a: { descricao: string; contato_nome: string }) => [a.descricao, a.contato_nome])).toEqual([['Gostou da demo', 'Beto Lima'], ['Quer o Team', contato.nome]])
    expect(JSON.stringify(r)).not.toContain('segredo do Caio')
  })
  // Luiz, 13/12/2026 (17h12): anotação resolvida vai para "Arquivadas" e pode voltar quando ele quiser.
  it('arquivar e desarquivar uma anotação; só a dele', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    const { atividade } = await m.post('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'Mandar proposta' })
    expect((await m.post('/representante/crm/atividades')).atividades[0].arquivada_em).toBeNull()
    const r = await m.post('/representante/crm/atividade/arquivar', { id: atividade.id, arquivar: true })
    expect(r.atividade.arquivada_em).toEqual(expect.any(String))
    expect((await m.post('/representante/crm/atividades')).atividades[0].arquivada_em).toEqual(r.atividade.arquivada_em)
    expect((await m.bruto('/representante/crm/atividade/arquivar', { id: atividade.id, arquivar: false }, JWT_CAIO)).status).toBe(404)
    expect((await m.post('/representante/crm/atividade/arquivar', { id: atividade.id, arquivar: false })).atividade.arquivada_em).toBeNull()
  })
  it('tipo inventado, texto vazio e data no futuro distante são recusados', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    const erro = async (c: object) => (await (await m.bruto('/representante/crm/atividade/criar', { contato_id: contato.id, tipo: 'nota', descricao: 'ok', ...c })).json()).erro
    expect(await erro({ tipo: 'fax' })).toBe('tipo_invalido')
    expect(await erro({ descricao: '   ' })).toBe('descricao_invalida')
    expect(await erro({ ocorreu_em: '2031-01-01T00:00:00Z' })).toBe('data_invalida')
    expect(m.store.atividadesRep).toHaveLength(0)
  })
})

describe('quadro de negócios', () => {
  it('negócio novo entra em "novo", no fim da coluna (1024, 2048, …)', async () => {
    const m = await montar()
    const a = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Plano Team', valor: '297,00', prazo: '2026-12-10' })).negocio
    const b = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Plano Master', valor: 397 })).negocio
    expect(a).toMatchObject({ titulo: 'Plano Team', valor: 297, etapa: 'novo', prazo: '2026-12-10', posicao: 1024, contato_id: null })
    expect(b).toMatchObject({ etapa: 'novo', posicao: 2048, prazo: null })
  })
  it('recusa título curto, valor negativo, etapa inventada, prazo torto e contato de outro representante', async () => {
    const m = await montar()
    const deCaio = (await m.post('/representante/crm/contato/salvar', JU, JWT_CAIO)).contato
    const erro = async (c: object) => (await (await m.bruto('/representante/crm/negocio/salvar', { titulo: 'Plano Team', valor: 297, ...c })).json()).erro
    expect(await erro({ titulo: 'x' })).toBe('titulo_invalido')
    expect(await erro({ valor: -1 })).toBe('valor_invalido')
    expect(await erro({ valor: 'muito' })).toBe('valor_invalido')
    expect(await erro({ etapa: 'quase' })).toBe('etapa_invalida')
    expect(await erro({ prazo: '10/12/2026' })).toBe('prazo_invalido')
    expect(await erro({ contato_id: deCaio.id })).toBe('contato_nao_encontrado')
    expect(m.store.negociosRep).toHaveLength(0)
  })
  it('mover troca a etapa e a posição do cartão, e só dele', async () => {
    const m = await montar()
    const a = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio A', valor: 100 })).negocio
    const b = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio B', valor: 200 })).negocio
    const r = await m.post('/representante/crm/negocio/mover', { id: b.id, etapa: 'proposta', posicao: 512.5 })
    expect(r.negocio).toMatchObject({ id: b.id, etapa: 'proposta', posicao: 512.5 })
    expect(m.store.negociosRep.find((n) => n.id === a.id)).toMatchObject({ etapa: 'novo', posicao: 1024 })
    expect((await (await m.bruto('/representante/crm/negocio/mover', { id: b.id, etapa: 'lua', posicao: 1 })).json()).erro).toBe('etapa_invalida')
    expect((await (await m.bruto('/representante/crm/negocio/mover', { id: b.id, etapa: 'ganho', posicao: 'x' })).json()).erro).toBe('posicao_invalida')
  })
  // Análises (Luiz, 13/12/2026): o funil precisa saber até onde cada cartão chegou e quando.
  it('cada cartão guarda quando chegou pela primeira vez em cada coluna', async () => {
    const m = await montar()
    const a = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio A', valor: 100 })).negocio
    const criado = a.etapas_em.novo
    expect(Object.keys(a.etapas_em)).toEqual(['novo'])
    const b = (await m.post('/representante/crm/negocio/mover', { id: a.id, etapa: 'proposta', posicao: 1 })).negocio
    expect(Object.keys(b.etapas_em).sort()).toEqual(['novo', 'proposta'])
    const c = (await m.post('/representante/crm/negocio/mover', { id: a.id, etapa: 'novo', posicao: 1 })).negocio
    expect(c.etapas_em.novo).toBe(criado) // voltar não apaga nem troca a primeira chegada
    const d = (await m.post('/representante/crm/negocio/salvar', { id: a.id, titulo: 'Negócio A', valor: 100, etapa: 'ganho' })).negocio
    expect(Object.keys(d.etapas_em).sort()).toEqual(['ganho', 'novo', 'proposta'])
    const e = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio B', valor: 100, etapa: 'conversando' })).negocio
    expect(Object.keys(e.etapas_em)).toEqual(['conversando'])
  })
  it('editar mudando a etapa manda o cartão para o fim da coluna nova; sem mudar a etapa a posição fica', async () => {
    const m = await montar()
    const a = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio A', valor: 100, etapa: 'proposta' })).negocio
    const b = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio B', valor: 200 })).negocio
    const mesma = (await m.post('/representante/crm/negocio/salvar', { id: b.id, titulo: 'Negócio B2', valor: 250 })).negocio
    expect(mesma).toMatchObject({ titulo: 'Negócio B2', valor: 250, etapa: 'novo', posicao: 1024 })
    const outra = (await m.post('/representante/crm/negocio/salvar', { id: b.id, titulo: 'Negócio B2', valor: 250, etapa: 'proposta' })).negocio
    expect(outra).toMatchObject({ etapa: 'proposta', posicao: a.posicao + 1024 })
  })
  it('um representante não vê, não move, não edita e não apaga o negócio do outro', async () => {
    const m = await montar()
    const { negocio } = await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio da Marina', valor: 100 })
    expect((await m.post('/representante/crm', {}, JWT_CAIO)).negocios).toEqual([])
    expect((await m.bruto('/representante/crm/negocio/mover', { id: negocio.id, etapa: 'perdido', posicao: 1 }, JWT_CAIO)).status).toBe(404)
    expect((await m.bruto('/representante/crm/negocio/salvar', { id: negocio.id, titulo: 'Tomado', valor: 1 }, JWT_CAIO)).status).toBe(404)
    expect((await m.bruto('/representante/crm/negocio/apagar', { id: negocio.id }, JWT_CAIO)).status).toBe(404)
    expect(m.store.negociosRep[0]).toMatchObject({ titulo: 'Negócio da Marina', etapa: 'novo' })
    expect(await m.post('/representante/crm/negocio/apagar', { id: negocio.id })).toMatchObject({ ok: true })
    expect(m.store.negociosRep).toHaveLength(0)
  })
  it('a lista vem na ordem das posições, com o nome do contato em cada negócio', async () => {
    const m = await montar()
    const { contato } = await m.post('/representante/crm/contato/salvar', JU)
    const a = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio A', valor: 100, contato_id: contato.id })).negocio
    const b = (await m.post('/representante/crm/negocio/salvar', { titulo: 'Negócio B', valor: 200 })).negocio
    await m.post('/representante/crm/negocio/mover', { id: b.id, etapa: 'novo', posicao: 10 })
    const r = await m.post('/representante/crm')
    expect(r.negocios.map((n: { titulo: string }) => n.titulo)).toEqual(['Negócio B', 'Negócio A'])
    expect(r.negocios[1]).toMatchObject({ id: a.id, contato_nome: 'Juliana Reis', contato_empresa: 'Loja da Ju' })
  })
})
