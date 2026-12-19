# Teste grátis novo: a degustação no próprio computador

Luiz, 19/12/2026 (12h49 a 15h40). Status: desenho para aprovação.

## Por quê

O teste grátis precisa impressionar rápido e fazer a pessoa querer pagar. Hoje ele é o Atlas inteiro por alguns dias:
ligar GitHub, Vercel e Supabase, construir e colocar no ar. Isso demora, assusta o leigo e entrega de graça o que é pago.

O teste novo mostra o sistema funcionando em minutos, no computador e no celular da pessoa, sem ligar nenhuma conta.
O sistema completo, com dados de verdade e no ar, só vem com o plano.

## O que muda (decisões do Luiz)

- **Só quem testa.** A degustação vale para quem pede o teste grátis pela página de vendas: licença de teste, origem `degustacao`.
  A cortesia liberada pelo Luiz no painel continua como está: Atlas inteiro, plano Master, como se estivesse pagando.
- **Nada sai do aparelho.** Nada passa pelo servidor do Atlas. Também não há GitHub, Vercel, Supabase, publicação ou lojas.
  O sistema continua sendo da pessoa. Se ela trocar de computador ou limpar tudo, perde o teste ("paciência").
- **5 dias.** O número de dias já é ajustável no painel; passa a ser 5.
- **Sempre 10 telas de celular e 5 de computador (Luiz, 19/12 18h48).** No teste, o protótipo é desenhado com essas 15 telas, as do dia a dia,
  escolhidas pelo Atlas, no mesmo nível do Atlas pago; são menos telas, não telas piores. As 15 funcionam de verdade.
  O resto do mapa aparece só como nomes ("Com o plano: …"), sem desenho. DECISÃO MINHA (para o Luiz conferir): os nomes do resto aparecem.
- **No celular pelo QR code.** O sisteminha roda no computador dela, dentro do Atlas. O celular abre pelo QR code, no mesmo Wi-Fi,
  servido pelo próprio computador.
- **Os dados digitados ficam para trás.** São fictícios, só de degustação, e não vão para o sistema comprado.
  O teste avisa desde o começo: "o que você digitar aqui é só para experimentar".
- **O trabalho fica.** Ao assinar, o Atlas aproveita tudo, sem a pessoa repetir nada:
  - a ideia contada (a memória do que ela quer);
  - o jeito escolhido, o nome e o protótipo;
  - as 15 telas que já funcionavam.

  Ele avisa que vai aproveitar o que ela construiu e produz as demais telas, até o sistema 100%.

## Quem recebe o teste novo (garantido, Luiz 19/12 19h12)

Só a licença com `tipo = 'cortesia'` e `origem = 'degustacao'`. Essa marca é gravada num lugar só: `criar_degustacao`, quando a pessoa
confirma pelo e-mail o teste pedido na página de vendas. Ninguém mais grava essa marca:
- a compra apaga a marca (`criar_compra`);
- a cortesia do gestor também apaga (migração 0081; antes ela ficava).

No app, uma função única (`ehTesteGratis`) decide se a tela do teste aparece. Ela lê a licença assinada pelo servidor. Os testes garantem
que cortesia do gestor, compra e licença sem marca nunca veem o teste.

## O caminho

### No teste

1. A pessoa conta a ideia, escolhe o jeito, dá o nome e confere o protótipo, como hoje.
2. No lugar de "Ligar as contas", aparece "Veja o seu sistema funcionando", com as 10 telas de celular e as 5 de computador.
3. Em poucos minutos, o sisteminha abre dentro do Atlas, com os dados de exemplo do protótipo, e mostra o QR code para o celular.
4. Durante os 5 dias, ela usa, mostra para a equipe e pede mudanças nas telas do protótipo, como hoje.
5. O contador do teste e o "Ficar com o Atlas" continuam onde estão.

### Ao assinar

1. A marca de teste sai da obra quando a licença deste computador vira paga, com qualquer e-mail.
   Comprar pelo app já usa o mesmo e-mail e converte a mesma licença. Comprar pelo site com outro e-mail também funciona,
   porque as obras moram em Atlas/Obras, que não é presa ao e-mail.
2. A obra abre em "Ligar as contas", com o aviso "Vamos aproveitar o que você já construiu: as 15 telas que já funcionam e a sua ideia.
   Agora o Atlas faz o resto, até o sistema completo."
3. O caminho normal segue: documentos, etapas, revisão, testes e no ar.
   - O plano de construção nasce com uma primeira etapa: "Aproveitar as telas do teste". Essas telas são ligadas ao banco de verdade
     e ganham testes e a revisão de segurança.
   - As demais etapas constroem as telas que faltam.
4. Os dados digitados no teste não vão para o sistema comprado.

## Por que o sisteminha mora separado da obra

Hoje o Atlas entende que a obra está "Construindo" quando acha o PLAN.md na pasta (src/app/fase-obra.ts).
Se o teste deixasse um plano ali, a obra pareceria em construção e a compra não retomaria em "Ligar as contas".

Por isso o sisteminha fica em `degustacao/`, dentro da pasta da obra:
- tem só as telas e os dados no aparelho;
- não tem PLAN.md;
- não é repositório próprio.

A obra continua parada em "Ligar as contas".

### Como as 10 telas são aproveitadas

O sisteminha usa a mesma base do sistema de verdade: Vite, React e TypeScript, com as telas separadas em componentes.
A diferença é que os dados passam por um "guardador" no aparelho (localStorage/IndexedDB).

Na compra, a primeira etapa do plano copia essas telas para o projeto de verdade, troca o guardador pelo Supabase da pessoa
e passa pelo roteiro normal: testes, revisão de segurança e desempenho. O código rápido nunca vai ao ar sem esse roteiro.

## Abordagens consideradas

- **A (escolhida): telas do teste reaproveitadas como ponto de partida, refeitas no roteiro.** A pessoa vê a continuidade, e o sistema
  final passa pela mesma qualidade de sempre. Custo: a primeira etapa do plano depois da compra.
- **B: jogar fora o código do teste e construir tudo do protótipo.** Mais simples, mas a pessoa sente que perdeu o que viu funcionando.
  O Luiz pediu para aproveitar.
- **C: publicar o sisteminha do teste e evoluir em cima dele.** Contradiz "nada sai do aparelho" e levaria ao ar código sem revisão.

## O que sai ou muda no que existe

- `supabase/functions/_shared/entrega.ts`: o teste grátis deixa de "colocar no ar na hora" (liberação de 09/12/2026).
- Termos de Uso, item 3.4 (texto proposto, para o Luiz aprovar):
  > 3.4. No teste grátis do Atlas, o Cliente vê uma parte do seu sistema funcionando no próprio computador e no celular, na mesma rede,
  > com dados de exemplo e o que ele mesmo digitar. Nada é publicado na internet nem enviado às lojas, e nenhuma conta do Cliente é ligada.
  > O que ele digitar no teste fica só no aparelho e não passa para o sistema contratado. Ao contratar, a ideia, o visual, o nome,
  > o protótipo e as telas do teste são aproveitados na construção do sistema completo. Quando o teste termina sem contratação,
  > o Atlas deixa de construir e mudar Obras; o que foi feito continua no computador do Cliente.
- A versão em inglês dos Termos acompanha a mesma mudança.
- O Milestone 107 (o teste podia publicar) ganha uma nota de que foi substituído.
- Teste já em andamento quando a versão nova chegar: segue como era até vencer. DECISÃO MINHA (para o Luiz conferir).

## Fora do escopo

- Celular fora do Wi-Fi do computador: o celular só abre o sisteminha na mesma rede.
- Funções que dependem de serviço de fora (pagamento, e-mail, WhatsApp, login com Google): no teste, aparecem com o aviso "funciona com o plano".
- Trazer os dados digitados no teste.

## Riscos e limites

- **O Claude é o da pessoa.** O teste continua exigindo o Pro ou o Max dela (regra da Anthropic).
- **Firewall pode bloquear o celular.** O Windows pode pedir para liberar o Atlas na rede na primeira vez. A tela explica,
  e o computador continua funcionando sem o celular.
- **Rede do celular.** O endereço do QR code muda se o computador trocar de rede; o QR code é refeito na hora.
- **Segurança na rede.** Só quem está na mesma rede e tem o código do QR code abre o sisteminha. O endereço leva um código aleatório
  por obra, e o servidor só responde enquanto a tela do teste está aberta.

## O que fica com quem constrói

- A tela "Ver o seu sistema funcionando", o aviso na compra e a tela do QR code: protótipo antes de construir.
- Como o Atlas escolhe as 15 telas: o mapa de telas do teste pede 10 de celular e 5 de computador do caminho principal (regra fixa no código, que corta o que passar).
- Classificar os canais novos do app em celular-cobertura.ts. O próprio sisteminha já abre no celular; a escolha das telas e o
  "Ver funcionando" vêm do computador (exceção com motivo: o teste roda no computador).
