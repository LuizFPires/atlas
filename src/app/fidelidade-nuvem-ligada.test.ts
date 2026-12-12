// Fidelidade da confirmação "a nuvem está ligada nesta obra" com o desenho aprovado pelo Luiz em 12/12/2026, 15h30
// (docs/prototipos/nuvem-ligada, PLAN Milestone 156). Diferenças conscientes: o botão "Acompanhar pelo celular" não entrou
// (o painel da obra no computador não tem esse caminho) e, quando falta um passo, o cartão diz o que falta em vez de "Pronto".
import proto from '../../docs/prototipos/nuvem-ligada/index.html?raw'
import tela from './Nuvem.tsx?raw'

test('os textos da confirmação e do selo são os do desenho aprovado', () => {
  for (const t of ['CONTINUAR COM O COMPUTADOR DESLIGADO', 'Pronto: a nuvem está ligada nesta obra', 'Pode desligar o computador quando quiser. Em 1 a 2 minutos a obra continua numa máquina do seu GitHub, e volta para cá sozinha quando você ligar de novo.', 'Claude autorizado', 'Atlas liberado no seu GitHub', 'Chaves guardadas no cofre do GitHub', 'Trabalhando agora: neste computador', 'A nuvem só entra quando ele desligar', 'Esta obra está pausada.', 'Pausada, ela não anda nem aqui nem na nuvem.', 'Continuar a obra', 'Deixar pausada', 'Entendi', 'Nuvem ligada']) {
    expect(proto, t).toContain(t)
    expect(tela, t).toContain(t)
  }
})
