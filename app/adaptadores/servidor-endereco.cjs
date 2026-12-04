// De onde o Atlas instalado tira o endereço do servidor de licenças (rodada contra pirataria, 04/12/2026).
//
// O QUE ERA: a variável de ambiente ATLAS_API_URL ganhava do endereço gravado no instalador. Bastava o usuário criar essa variável
// no Windows apontando para um servidor dele (que responde "licença em dia" e entrega um kit copiado) para o Atlas instalado
// funcionar sem pagar, sem mexer em nenhum arquivo do programa. O mesmo valia para ATLAS_KIT_PLUGIN (uma pasta de kit do disco).
//
// O QUE É: no Atlas INSTALADO só vale o endereço gravado na hora de empacotar (config.json). As variáveis de ambiente só valem no
// desenvolvimento. Instalado e sem endereço gravado: fica sem servidor (licença e kit negam: falha fechada).
//
// LIMITE HONESTO: quem abrir os arquivos do programa e trocar o config.json ainda consegue. Isto fecha o caminho que não exigia
// mexer em nada; o passo seguinte é o app conferir a assinatura do servidor (chave pública embutida).
'use strict'

const https = (v) => {
  if (typeof v !== 'string' || !v) return null
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.toString().replace(/\/+$/, '') : null } catch { return null }
}

/** { api, kitLocal }: o endereço do servidor (ou null) e a pasta de kit do disco que pode ser usada (só no desenvolvimento). */
function enderecoDoServidor({ empacotado, ambiente = {}, config = null }) {
  const doConfig = https(config && typeof config === 'object' ? config.api : null)
  if (empacotado) return { api: doConfig, kitLocal: null }
  return { api: https(ambiente.ATLAS_API_URL) || doConfig, kitLocal: typeof ambiente.ATLAS_KIT_PLUGIN === 'string' && ambiente.ATLAS_KIT_PLUGIN ? ambiente.ATLAS_KIT_PLUGIN : null }
}

/** A chave pública do servidor (assinatura-servidor.cjs): no instalado, só a gravada no pacote; estragada = sem chave. */
function chaveDoServidor({ empacotado, ambiente = {}, config = null }) {
  const { chaveValida } = require('./assinatura-servidor.cjs')
  const doConfig = config && typeof config === 'object' && chaveValida(config.chave) ? config.chave : null
  if (empacotado) return doConfig
  return chaveValida(ambiente.ATLAS_CHAVE_SERVIDOR) ? ambiente.ATLAS_CHAVE_SERVIDOR : doConfig
}

module.exports = { enderecoDoServidor, chaveDoServidor }
