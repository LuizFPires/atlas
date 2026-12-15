// Auditoria de lançamento (15/12/2026): relógio do computador errado não pode virar "confira a sua licença".
import { describe, expect, it } from 'vitest'
import { recadoLicenca } from './ponte-posobra'

describe('recado da licença: relógio errado', () => {
  it('diz que é a data e a hora, como acertar, e que a licença está certa', () => {
    const t = recadoLicenca('relogio')
    expect(t).toMatch(/data e a hora deste computador/)
    expect(t).toMatch(/Definir horário automaticamente/)
    expect(t).toMatch(/licença não tem nada de errado/)
    expect(t).not.toMatch(/portal|em dia|computador ativo/)
  })
  it('o recado de licença negada de verdade continua o mesmo', () => {
    expect(recadoLicenca('negado')).toMatch(/Entre no portal/)
  })
})
