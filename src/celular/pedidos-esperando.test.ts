import { describe, expect, it } from 'vitest'
import { semOsQueJaEntraram } from './pedidos-esperando'

// Luiz (28/12/2026 06h38, FIO): mandou 3 arquivos e a aba Desenho marcou 4. O fio-2 aparecia em "O notebook está lendo" e em "Na fila".
const esp = (n: string, h: string) => ({ id: `p-${n}-${h}`, criado_em: `2026-12-28T09:${h}+00:00`, arquivos: [n] })
const item = (n: string, h: string) => ({ id: `l-${n}-${h}`, desde: `2026-12-28T09:${h}Z`, texto: `Siga o que está no arquivo que mandei: ${n}.`, arquivos: [n] })

describe('pedido que já entrou na lista não aparece como "lendo"', () => {
  it('o print do FIO: 3 arquivos, 3 cartões', () => {
    const r = semOsQueJaEntraram([esp('fio-3.md', '38:06'), esp('fio-2.md', '37:57')], [item('fio-1.md', '38:12'), item('fio-2.md', '38:21')])
    expect(r.map((x) => x.arquivos[0])).toEqual(['fio-3.md'])
  })
  it('o notebook guardou o arquivo com outro número no nome: ainda é o mesmo', () => {
    expect(semOsQueJaEntraram([esp('nomes.md', '37:57')], [item('nomes-2.md', '38:21')])).toEqual([])
  })
  it('a versão antiga do mesmo arquivo, que já estava na lista, não esconde a nova', () => {
    expect(semOsQueJaEntraram([esp('nomes.md', '37:57')], [item('nomes.md', '10:00')])).toHaveLength(1)
  })
  it('dois pedidos iguais e só um entrou: o outro continua aparecendo', () => {
    const r = semOsQueJaEntraram([esp('a.md', '38:02'), esp('a.md', '37:57')], [item('a.md', '38:21')])
    expect(r.map((x) => x.id)).toEqual(['p-a.md-38:02'])
  })
  it('pedido escrito: compara o texto, sem ligar para as quebras de linha', () => {
    const e = [{ id: 'p', criado_em: '2026-12-28T09:37:57Z', texto: 'Setas\nmaiores  na tela' }, { id: 'q', criado_em: '2026-12-28T09:37:58Z', texto: 'Outra coisa' }]
    expect(semOsQueJaEntraram(e, [{ id: 'l', desde: '2026-12-28T09:38:10Z', texto: 'Setas maiores na tela' }]).map((x) => x.id)).toEqual(['q'])
  })
  it('sem hora, sem texto ou sem lista: não esconde nada', () => {
    expect(semOsQueJaEntraram([{ id: 'p', criado_em: '' }], [item('a.md', '38:21')])).toHaveLength(1)
    expect(semOsQueJaEntraram([esp('a.md', '37:57')], null)).toHaveLength(1)
  })
})
