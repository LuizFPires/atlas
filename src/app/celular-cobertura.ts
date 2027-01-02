// Regra (Luiz, 28/11/2026): "o telefone precisa ser uma forma do usuário fazer a obra andar". Toda ação que o Atlas do computador
// sabe fazer (cada canal do processo principal, app/main.cjs) está classificada aqui. O teste celular-cobertura.test.ts reprova a
// construção quando aparece um canal novo sem classificação, ou quando um pedido do celular não chega ao notebook.
//   celular  = o celular faz pelo(s) pedido(s) indicados (o notebook executa com a mesma ponte da tela do computador);
//   mostra   = só leitura: o celular recebe pelo que o notebook publica (status, momento, teste, projeto);
//   sozinho  = o Atlas faz sem clique de ninguém (não precisa de botão em lugar nenhum);
//   interno  = encanamento do app (cofre, navegador lateral, arquivos, atualização);
//   excecao  = fica só no computador, com o motivo (registrado também no PLAN, Milestone 72).
import type { TipoPedido } from './celular-remoto'

export type Cobertura = { celular: TipoPedido[] } | { mostra: string } | { sozinho: string } | { interno: string } | { excecao: string }

const ABRIR_PARA_CLIENTES = 'Abrir para clientes é opcional e acontece depois da obra no ar: envolve compra (domínio, contas de loja), conferir páginas inteiras e textos legais na tela grande. Fica no computador; a obra não depende disso para andar.'
const EQUIPE = 'Pessoas da equipe: a senha inicial aparece uma vez para o dono mandar pelo WhatsApp e nunca passa pelo servidor do Atlas. Fica no computador.'

const TESTE_NO_COMPUTADOR = 'Teste grátis (19/12/2026): o sisteminha do teste roda no computador da pessoa, sem nada na internet; o celular abre ele pelo QR code, no mesmo Wi-Fi.'

export const COBERTURA: Record<string, Cobertura> = {
  // ── encanamento ──
  'atlas:argv': { interno: 'argumentos de abertura do app' },
  'atlas:cofre:guardar': { interno: 'cofre do sistema' }, 'atlas:cofre:ler': { interno: 'cofre do sistema' }, 'atlas:cofre:apagar': { interno: 'cofre do sistema' },
  'atlas:hash': { interno: 'identidade do computador' }, 'atlas:descricao': { interno: 'nome do computador' },
  'atlas:servidor:postar': { interno: 'canal com o servidor (é por ele que o celular fala com o notebook)' },
  // Avisos aos clientes (29/11/2026): ajuste fino do sistema já no ar, não faz a obra andar. Pelo celular, o mesmo se pede em
  // "Pedir mudança" (ex.: "parar o aviso de cancelado"), que já existe no celular.
  'atlas:objetivo:ler': { interno: 'desligado em 27/12/2026: o agente de sucesso vai usar o que o dono já contou (M166)' }, 'atlas:objetivo:gravar': { interno: 'desligado em 27/12/2026: o agente de sucesso vai usar o que o dono já contou (M166)' }, 'atlas:objetivo:provar': { interno: 'desligado em 27/12/2026: o agente de sucesso vai usar o que o dono já contou (M166)' },
  'atlas:area:ler': { interno: 'botão "Colar a chave copiada" do computador; no celular, colar é do próprio teclado' },
  'atlas:avisos:resumo': { excecao: 'Painel dos avisos aos clientes: só leitura do sistema no ar; no celular, quem usa o sistema já vê os avisos chegando.' },
  'atlas:avisos:ligar': { excecao: 'Ligar ou desligar um aviso também se pede em Pedir mudança, que já funciona pelo celular.' },
  'atlas:avisos:teste': { excecao: 'O teste chega no próprio celular do dono; pelo celular, ele confere pedindo um aviso em Pedir mudança.' },
  'atlas:pagamento:abrir': { excecao: 'Comprar ou renovar o Atlas abre o checkout da loja; no celular, o mesmo checkout abre pelo site do Atlas.' },
  'atlas:arquivos:escolher': { interno: 'escolher arquivo no computador' }, 'atlas:arquivos:guardar': { interno: 'guardar arquivo na pasta da obra' }, 'atlas:arquivos:guardarImagem': { interno: 'as fotos do celular entram por aqui' }, 'atlas:arquivos:guardarDocumento': { interno: 'o arquivo que a obra pediu numa parada, mandado pelo celular, entra por aqui' },
  'atlas:obras:raiz': { interno: 'pasta das obras' }, 'atlas:obras:listar': { mostra: 'status das obras' }, 'atlas:obras:situacao': { mostra: 'obras começadas no computador aparecem no celular como projeto' }, 'atlas:obras:retrato': { interno: 'retrato da obra para o admin (saúde das obras e onde o cliente trava)' },
  'atlas:obras:criar': { celular: ['obra_nova'] },
  // M82: o celular pega/compra pelo servidor (Portal) e pede ao notebook para montar como obra.
  'atlas:prontos:montar': { celular: ['app_pronto'] },
  'atlas:prontos:enviar': { excecao: 'Ferramenta só do administrador do Atlas: lê a pasta inteira de uma obra no computador e manda para a prateleira. Não faz a obra de nenhum cliente andar.' },
  'atlas:obras:abrir': { interno: 'abre a pasta no Explorador' },
  'atlas:obras:exportar': { excecao: 'Enviar a obra gera um arquivo no computador (salvar e anexar no WhatsApp ou no e-mail). Fica no computador.' },
  'atlas:obras:receber': { excecao: 'Receber uma obra é escolher o arquivo .atlas que chegou, guardado no computador. Fica no computador.' },
  'atlas:obras:excluir': { excecao: 'Excluir uma obra não tem volta (vai para a Lixeira do computador). Fica no computador, com a confirmação na tela.' },
  'atlas:claude:login': { excecao: 'Entrar no Claude é sempre no site da Anthropic, no computador onde a obra roda (regra da Anthropic: o Atlas nunca faz o login do Claude por ninguém). O celular mostra o motivo e a Ajuda explica.' },
  'atlas:claude:site': { excecao: 'Abre o site do Claude no computador; no celular, "Ver os planos do Claude" abre o mesmo site.' },
  'atlas:claude:estado': { mostra: 'momento da obra (o Claude desconectado aparece como defeito)' },
  'atlas:claude:renovar': { excecao: 'Só relê o login do Claude feito no computador (ver atlas:claude:login).' },
  'atlas:modos:ler': { mostra: 'momento.modo' }, 'atlas:modos:gravar': { celular: ['construir', 'modo'] },
  'atlas:construcao:planejar': { celular: ['construir'] }, 'atlas:construcao:iniciar': { celular: ['construir'] },
  'atlas:construcao:replanejar': { excecao: 'Mudar o plano antes de começar é da tela de aprovar do computador. Pelo celular a obra começa num toque só, sem essa tela; o dono muda o que quiser com a obra andando, em Pedir mudança.' }, 'atlas:capacidades:ler': { excecao: 'só mostra o que o sistema tem; pelo celular o dono pede o que falta em Pedir mudança' },
  'atlas:fila:estado': { mostra: 'momento da obra ("Na fila: começa sozinha quando…")' },
  'atlas:fila:mudar': { excecao: 'Mudar a ordem da fila compara várias obras lado a lado no Canteiro. As obras da fila começam sozinhas, uma depois da outra, sem precisar de ninguém.' },
  'atlas:painel:ler': { mostra: 'status e momento' }, 'atlas:painel:atividade': { mostra: 'atividade ao vivo da obra' }, 'atlas:painel:pausar': { celular: ['pausar'] }, 'atlas:painel:continuar': { celular: ['continuar'] },
  'atlas:painel:aprovar': { celular: ['aprovar_etapa'] }, 'atlas:painel:modo': { celular: ['modo'] }, 'atlas:painel:decidir': { celular: ['decidir'] },
  'atlas:painel:endereco': { interno: 'canteiro 3D local' },
  'atlas:painel:teste': { excecao: 'A versão de teste roda só dentro do notebook (127.0.0.1). Pelo celular a pessoa segue ("Pode seguir") e confere depois; pedir mudança continua aberto.' },
  'atlas:painel:diario': { mostra: 'notícias da obra' }, 'atlas:painel:projeto': { excecao: 'O projeto da obra é leitura opcional (ninguém precisa ler nem aprovar). Pelo celular o dono acompanha o avanço e as notícias da obra; para corrigir algo, fala em Pedir mudança.' }, 'atlas:painel:consumo': { interno: 'números do consumo da obra que vão para o painel do administrador' }, 'atlas:painel:cronograma': { mostra: 'etapas e % no status' }, 'atlas:painel:desempenho': { mostra: 'leitura (aba Desempenho do computador)' },
  'atlas:retomar:andamento': { mostra: 'status' }, 'atlas:retomar:paradas': { mostra: 'status' }, 'atlas:retomar:continuar': { celular: ['continuar'] },
  'atlas:cota:ler': { mostra: 'momento (parada pela cota, com a hora de volta)' }, 'atlas:cota:retomar': { celular: ['continuar'] },
  'atlas:ocorrencias:ler': { mostra: 'momento.ocorrencia' }, 'atlas:ocorrencias:paraVoce': { mostra: 'momento.ocorrencia' }, 'atlas:ocorrencias:avisar': { sozinho: 'o aviso vai ao celular e ao e-mail sem clique' },
  'atlas:ocorrencias:resolver': { celular: ['ocorrencia'] }, 'atlas:ocorrencias:adiar': { celular: ['ocorrencia'] },
  'atlas:celular:endereco': { interno: 'endereço do app do celular' }, 'atlas:celular:aplicar': { interno: 'preferências de avisos do celular' },
  'atlas:importar:escolher': { excecao: 'Trazer um protótipo de outra IA lê um .zip do computador. Pelo celular, a obra nova começa pela ideia falada e por fotos.' },
  'atlas:sistema:pasta': { excecao: 'Trazer um sistema que já existe copia uma pasta ou um repositório para a pasta das obras deste computador. Pelo celular, a obra trazida aparece no Canteiro e aceita "Pedir mudança" como as outras.' },
  'atlas:sistema:repos': { excecao: 'parte de atlas:sistema:pasta' }, 'atlas:sistema:trazer': { excecao: 'parte de atlas:sistema:pasta' }, 'atlas:sistema:analisar': { excecao: 'parte de atlas:sistema:pasta' }, 'atlas:sistema:adotar': { excecao: 'parte de atlas:sistema:pasta' },
  'atlas:importar:validar': { excecao: 'parte de atlas:importar:escolher' }, 'atlas:importar:receber': { excecao: 'parte de atlas:importar:escolher' },
  'atlas:estilo:propor': { celular: ['obra_nova'] }, 'atlas:estilo:materializar': { celular: ['obra_nova'] },
  // Os 10 jeitos de usar (M152): no celular, a obra nova segue com o visual que o Atlas escolhe; escolher o jeito pelo celular é o M154.
  'atlas:estilo:jeito-novo': { excecao: 'Criar o jeito 11 ("Nenhum me agradou") faz parte da tela de escolha dos jeitos, que hoje é do computador. Pelo celular, a obra nova anda com o visual que o Atlas escolhe; a escolha do jeito pelo celular entra no milestone 154 (anotado no PLAN).' },
  'atlas:estilo:frases': { excecao: 'Adaptar as telas dos 10 jeitos à ideia serve à tela de escolha do computador. Pelo celular, a obra nova anda com o visual que o Atlas escolhe; a escolha do jeito pelo celular entra no milestone 154 (anotado no PLAN).' },
  'atlas:prototipo:trocarCor': { excecao: 'Trocar a cor tocando na paleta é do modo Editar no computador (18/12/2026). Pelo celular, o dono pede a troca de cor em Pedir mudança, que já funciona.' },
  'atlas:prototipo:trocarTexto': { excecao: 'Trocar texto tocando na tela é do modo Editar no computador (17/12/2026). Pelo celular, o dono pede a mesma troca em Pedir mudança, que já funciona.' },
  'atlas:prototipo:regras': { mostra: 'projeto (regras das telas, no protótipo)' },
  'atlas:prototipo:anotarRegra': { excecao: 'Anotar regra na tela é do modo Editar no computador (17/12/2026). Pelo celular, a regra vai em Pedir mudança, que já funciona; a tela de Editar no celular entra com o grupo D.' },
  'atlas:prototipo:tirarRegra': { excecao: 'Tirar uma regra anotada é do modo Editar no computador (17/12/2026), junto com anotar.' },
  'atlas:prototipo:aprovacao': { mostra: 'projeto (telas aprovadas)' },
  'atlas:prototipo:aprovar': { celular: ['aprovar_telas'] },
  'atlas:prototipo:marca': { mostra: 'projeto (se o sistema já tem logomarca)' },
  'atlas:prototipo:usarLogo': { excecao: 'Colocar a logo pela tela "Sua marca" (17/12/2026) é do protótipo no computador; o arquivo é escolhido no disco. Pelo celular, a logo chega hoje pela marca da obra nova (fotos) e por Pedir mudança com a foto; a tela "Sua marca" no celular (galeria ou câmera) entra numa próxima etapa (anotado no PLAN).' },
  'atlas:prototipo:comentariosEquipe': { excecao: 'Os comentários da equipe (17/12/2026) chegam pelo link do protótipo e aparecem no protótipo do computador, onde viram pedido. Pelo celular, o dono vê o comentário no WhatsApp ou no próprio link e pede a mesma coisa em Pedir mudança, que já funciona; a lista no celular entra com o grupo D (anotado no PLAN).' },
  'atlas:prototipo:tirarComentarioEquipe': { excecao: 'Parte de atlas:prototipo:comentariosEquipe (Agora não, no protótipo do computador).' },
  'atlas:prototipo:conferir': { excecao: 'A conferência do que falta (17/12/2026) roda junto com o protótipo no computador e vira pedido de mudança; pelo celular, o dono pede o que falta em Pedir mudança, que já funciona. Os cartões da conferência no celular entram com a proposta dos pedidos de mudança.' },
  'atlas:prototipo:estado': { mostra: 'projeto (telas navegáveis)' }, 'atlas:prototipo:desenhar': { celular: ['obra_nova'] }, 'atlas:prototipo:ajustar': { celular: ['ajuste'] }, 'atlas:prototipo:pedir': { celular: ['ajuste'] }, 'atlas:prototipo:pedidos': { mostra: 'projeto (pedidos de mudança)' }, 'atlas:prototipo:refazerPedido': { celular: ['ajuste'] },
  'atlas:prototipo:voltar': { excecao: 'Voltar a uma versão antiga compara as versões lado a lado. Pelo celular, peça o ajuste em palavras ("volte o botão como estava").' },
  'atlas:prototipo:relato': { interno: 'lê o relato guardado' }, 'atlas:prototipo:versoes': { mostra: 'projeto' },
  'atlas:prototipo:marcacao': { excecao: 'Marcar um ponto exato na tela com o mouse. Pelo celular, o ajuste é falado.' },
  // Luiz, 18/12/2026: perguntas das regras enquanto o Atlas desenha. Opcionais (dá para pular): o que ficar sem resposta a
  // construção pergunta quando precisar, e essa parada chega no celular como "precisa de você".
  'atlas:prototipo:perguntasRegras': { excecao: 'As perguntas das regras aparecem no computador enquanto as telas são desenhadas e dá para pular. O que ficar sem resposta a construção pergunta quando precisar, e essa pergunta chega no celular.' },
  'atlas:prototipo:responderRegra': { excecao: 'Responder as perguntas das regras é opcional e fica no computador; pelo celular, a mesma regra se responde quando a construção perguntar.' },
  'atlas:prototipo:missoes': { excecao: 'Testar com missões é usar as telas no tamanho real, ao lado do roteiro. Pelo celular, o teste é o link do protótipo e o ajuste é falado.' },
  'atlas:prototipo:escolher': { excecao: 'Comparar 3 versões de uma tela lado a lado precisa da tela grande. Pelo celular, o ajuste é falado.' },
  'atlas:prototipo:link': { interno: 'link do protótipo para o celular' }, 'atlas:prototipo:whatsapp': { interno: 'manda o link do protótipo pelo WhatsApp' },
  'atlas:prototipo:progresso': { mostra: 'projeto (telas ficando prontas)' }, 'atlas:prototipo:mapear': { celular: ['obra_nova'] }, 'atlas:prototipo:pintar': { celular: ['obra_nova'] },
  'atlas:prototipo:adotarImportado': { excecao: 'parte de atlas:importar:escolher' },

  'atlas:ideia:conferir': { celular: ['obra_nova', 'decisoes'] },
  'atlas:ideia:sugerir': { excecao: 'As sugestões do Atlas aparecem quando a ideia é contada no computador (17/12/2026). No celular a ideia segue direto e o dono pede o que quiser em Pedir mudança, que já funciona pelo celular.' },
  'atlas:ideia:conversar': { excecao: 'A conversa sobre a ideia acontece na tela de sugestões do computador (17/12/2026). No celular, o dono pede o que quiser em Pedir mudança, que já funciona pelo celular.' },
  'atlas:politica:analise': { excecao: '"Acha que é engano? Explique" vai para a equipe do Atlas com o texto do dono; fica no computador, onde o bloqueio aparece com o motivo.' },
  'atlas:politica:situacao': { mostra: 'mudança bloqueada aparece no cartão de mudança' },
  'atlas:teste:estado': { excecao: TESTE_NO_COMPUTADOR }, 'atlas:teste:construir': { excecao: TESTE_NO_COMPUTADOR },
  'atlas:teste:abrir': { excecao: TESTE_NO_COMPUTADOR }, 'atlas:teste:fechar': { excecao: TESTE_NO_COMPUTADOR },
  'atlas:prototipo:comOPlano': { excecao: TESTE_NO_COMPUTADOR },
  'atlas:prototipo:completarDoPlano': { sozinho: 'depois de assinar, o Atlas desenha sozinho as telas que tinham ficado para o plano' },
  'atlas:licenca:testeGratis': { interno: 'a tela avisa se este computador está no teste grátis do site (marca da licença)' },
  'atlas:consulta:ler': { interno: 'lê o que foi decidido numa etapa feita (ideia, visual, nome) para conferir' },
  'atlas:batismo:sugerir': { celular: ['aprovar_telas'] }, 'atlas:batismo:batizar': { celular: ['nome'] }, 'atlas:nomes:conferir': { sozinho: 'confere nomes livres ao sugerir' },
  // Revisão geral (Luiz, 07/12/2026): começar, consertar e "Agora não" também pelo celular; o resultado vai no momento da obra.
  // M96: o jeito de trabalhar (computador ou nuvem) se escolhe na instalação, no computador, porque é lá que o dono autoriza o
  // Claude (regra da Anthropic: o login do Claude é sempre do próprio dono, no site dela). Depois disso, a nuvem existe justamente
  // para a obra andar pelo celular com o computador desligado.
  'atlas:melhoria:login': { mostra: 'momento.melhoriaLogin' },
  'atlas:melhoria:dispensarLogin': { interno: 'o "Agora não" do computador; no celular o "Agora não" esconde o cartão no próprio celular' },
  'atlas:nuvem:config': { interno: 'jeito de trabalhar guardado no computador' },
  'atlas:nuvem:app': { interno: 'confere se o app do Atlas está no GitHub do dono' },
  'atlas:nuvem:escolher': { excecao: 'Escolher computador ou nuvem acontece na instalação, no computador, junto com a autorização do Claude (que é sempre no site da Anthropic, no computador do dono). É essa escolha que faz a obra andar pelo celular com o computador desligado.' },
  'atlas:nuvem:autorizarClaude': { excecao: 'Autorizar o Claude é sempre no site da Anthropic, no computador do dono (regra da Anthropic: o Atlas nunca faz o login do Claude por ninguém).' },
  // Luiz (18/12/2026, obra APV do João): em que pé está a ligação da obra com a nuvem e o "Ligar agora".
  'atlas:nuvem:ligacao': { excecao: 'Ligar a obra à nuvem grava a chave do Claude, que mora só no cofre deste computador; sem o computador ligado não há como ligar. O aviso aparece no computador.' },
  'atlas:nuvem:ligarAgora': { excecao: 'Ligar a obra à nuvem grava a chave do Claude, que mora só no cofre deste computador; sem o computador ligado não há como ligar.' },
  'atlas:nuvem:obra': { mostra: 'nuvem (onde a obra está, minutos do GitHub e "voltando para o computador": o servidor manda ao celular)' },
  'atlas:nuvem:liberarNoAr': { celular: ['chave_conta'] },
  'atlas:nuvem:jeito': { mostra: 'o celular troca direto no servidor do Atlas (Conta → Jeito de trabalhar), sem pedido ao computador; o computador fica sabendo na próxima conta dos minutos' },
  'atlas:nuvem:instalarApp': { excecao: 'Liberar o app do Atlas no GitHub é um clique na página do GitHub, feito uma vez na instalação, no computador.' },
  'atlas:revisao:estado': { mostra: 'momento.revisao' }, 'atlas:revisao:iniciar': { celular: ['revisao_geral'] }, 'atlas:revisao:consertar': { celular: ['revisao_geral'] }, 'atlas:revisao:dispensar': { celular: ['revisao_geral'] },
  'atlas:posobra:entender': { celular: ['mudanca'] }, 'atlas:posobra:executar': { celular: ['mudanca'] }, 'atlas:posobra:historico': { mostra: 'momento.mudanca' }, 'atlas:posobra:guardado': { mostra: 'momento.mudanca' }, 'atlas:posobra:descartarGuardado': { celular: ['mudanca'] },
  'atlas:posobra:revisoes': { mostra: 'momento.mudanca' }, 'atlas:posobra:cancelar': { celular: ['mudanca'] }, 'atlas:posobra:comoFicou': { celular: ['mudanca'] }, 'atlas:posobra:descartar': { celular: ['mudanca'] }, 'atlas:posobra:previa': { celular: ['mudanca'] }, 'atlas:posobra:previaPendente': { mostra: 'momento.mudanca' }, 'atlas:posobra:descartarPrevia': { celular: ['mudanca'] }, 'atlas:posobra:naoFicou': { celular: ['mudanca'] }, 'atlas:posobra:publicarAgora': { celular: ['publicar'] },
  // Lista de pedidos (10/12/2026): o celular manda pedido para a lista, vê a lista e aprova, ajusta, tira e manda implementar.
  'atlas:posobra:servicoDepois': { celular: ['mudanca'] }, 'atlas:servicos:guardar': { celular: ['mudanca'] }, 'atlas:servicos:retestar': { celular: ['mudanca'] }, 'atlas:servicos:abrir': { celular: ['mudanca'] },
  'atlas:posobra:construirSemVer': { celular: ['mudanca'] }, 'atlas:posobra:listaPedidos': { mostra: 'momento.mudanca.lista' }, 'atlas:posobra:verPedido': { celular: ['mudanca'] }, 'atlas:posobra:adicionarPedido': { celular: ['mudanca'] }, 'atlas:posobra:aprovarPedido': { celular: ['mudanca'] }, 'atlas:posobra:decidirTela': { celular: ['mudanca'] }, 'atlas:posobra:testarProntas': { celular: ['mudanca'] }, 'atlas:posobra:ajustarPedido': { celular: ['mudanca'] }, 'atlas:posobra:tirarPedido': { celular: ['mudanca'] }, 'atlas:posobra:implementarAprovados': { celular: ['mudanca'] },
  'atlas:testar:listar': { mostra: 'resumo do teste' }, 'atlas:testar:iniciar': { celular: ['testar'] }, 'atlas:testar:estado': { mostra: 'resumo do teste' },
  'atlas:testar:relatorio': { mostra: 'resumo do teste' }, 'atlas:testar:cena': { mostra: 'resumo do teste' }, 'atlas:testar:entrevistas': { mostra: 'resumo do teste' },
  'atlas:testar:entrevistar': { celular: ['entrevistar'] }, 'atlas:testar:retomar': { celular: ['teste_pausa'] }, 'atlas:testar:pausar': { celular: ['teste_pausa'] }, 'atlas:testar:previa': { mostra: 'tela "Quem vai testar"' },
  // Força total (02/01/2027): no celular o link abre o aplicativo do Claude no próprio telefone; o computador pausa a obra e confere na volta.
  'atlas:forca:estado': { mostra: 'momento.forca' }, 'atlas:forca:naoDeu': { celular: ['ajuda'] }, 'atlas:forca:resolvido': { celular: ['ajuda'] }, 'atlas:forca:abrir': { celular: ['ajuda'] }, 'atlas:forca:voltou': { celular: ['ajuda'] },
  'atlas:ajuda:conversar': { celular: ['ajuda'] }, 'atlas:ajuda:pagina': { interno: 'abre a página da Ajuda' }, 'atlas:ajuda:print': { interno: 'print para a Ajuda' }, 'atlas:ajuda:anexar': { interno: 'anexo da Ajuda' }, 'atlas:ajuda:colar': { interno: 'print colado ou arrastado na Ajuda (no celular é a foto para a Ajuda)' }, 'atlas:ajuda:printCopiado': { interno: 'lê o print copiado no computador para a Ajuda (no celular é a foto para a Ajuda)' }, 'atlas:ajuda:fotoCelular': { celular: ['foto_ajuda'] },
  'atlas:casos:enviar': { interno: 'casos para a equipe do Atlas (administração)' },
  // Publicação antiga (domínio próprio pelo Registro.br, M12/M57): faz parte de "abrir para clientes".
  'atlas:publicar:site': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:publicar:nome': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:publicar:dns': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:publicar:dnsnoar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:publicar:noar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:publicar:cartaz': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:publicar:ler': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:publicar:gravar': { excecao: ABRIR_PARA_CLIENTES },
  // Colocar no ar (grátis, .vercel.app): é o fim da obra, então vai pelo celular.
  'atlas:noar:sugerir': { mostra: 'momento.noar.sugestao' }, 'atlas:noar:livre': { sozinho: 'confere o nome ao colocar no ar' }, 'atlas:noar:iniciar': { celular: ['publicar'] },
  'atlas:noar:estado': { mostra: 'momento.noar' }, 'atlas:noar:novidade': { mostra: 'momento.noar.novidade' }, 'atlas:noar:corrigir': { celular: ['publicar'] }, 'atlas:noar:conferirAntes': { mostra: 'momento.noar.aviso' },
  'atlas:noar:definirSenha': { excecao: 'A senha do dono do sistema não passa pelo servidor do Atlas. Sem ela, o dono entra por "Esqueci minha senha" no próprio sistema, de qualquer lugar.' },
  'atlas:noar:papeis': { excecao: EQUIPE }, 'atlas:noar:pessoas': { excecao: EQUIPE }, 'atlas:noar:colocarPessoa': { excecao: EQUIPE }, 'atlas:noar:novaSenha': { excecao: EQUIPE }, 'atlas:noar:tirarAcesso': { excecao: EQUIPE },
  'atlas:lancamento:estado': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lancamento:comecar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lancamento:gateway': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:lancamento:listar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lancamento:contaPronta': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:vendas:estado': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:desenhar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:ajustar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:aprovar': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:vendas:painel': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:numeros': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:abrir': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:vendas:abrirPainel': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:lojas:estado': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:escolher': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:marcar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:montar': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:lojas:convite': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:testadores': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:baixarAab': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:chaveAsc': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:lojas:googleEnviado': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:lojas:tokenExpo': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:dominio:conferir': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:dominio:conferirAgora': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:dominio:ligar': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:dominio:estado': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:resend:situacao': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:conferir': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:guardarChave': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:escolherDominio': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:resend:abrirChaves': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:dominiosNaVercel': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:ligarPelaVercel': { excecao: ABRIR_PARA_CLIENTES }, 'atlas:resend:nomeLivre': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:resend:abrirSite': { excecao: ABRIR_PARA_CLIENTES },
  'atlas:kit:entregar': { sozinho: 'o kit vai para a obra ao construir' }, 'atlas:kit:descartar': { sozinho: 'o kit sai da obra ao terminar' },
  'atlas:navegador:abrir': { interno: 'navegador ao lado' }, 'atlas:navegador:posicionar': { interno: 'navegador ao lado' }, 'atlas:navegador:mostrar': { interno: 'navegador ao lado' },
  'atlas:navegador:voltar': { interno: 'navegador ao lado' }, 'atlas:navegador:recarregar': { interno: 'navegador ao lado' }, 'atlas:navegador:fora': { interno: 'navegador ao lado' },
  'atlas:navegador:pronta': { interno: 'navegador ao lado' }, 'atlas:navegador:fechar': { interno: 'navegador ao lado' }, 'atlas:navegador:guia': { interno: 'navegador ao lado' }, 'atlas:navegador:guiaFora': { interno: 'navegador ao lado' },
  'atlas:planilha:ler': { excecao: 'Começar uma obra a partir de uma planilha lê o arquivo do computador. Pelo celular, a obra nova começa pela ideia falada.' },
  'atlas:planilha:entender': { excecao: 'parte de atlas:planilha:ler' }, 'atlas:planilha:levar': { excecao: 'parte de atlas:planilha:ler' }, 'atlas:planilha:relato': { excecao: 'parte de atlas:planilha:ler' },
  'atlas:contas:daObra': { interno: 'o nome da conta do GitHub da obra, para a tela de ligar do computador' },
  'atlas:contas:situacao': { mostra: 'notebook.contas' }, 'atlas:contas:estado': { sozinho: 'o notebook confere a cada batida se a pessoa confirmou no site' },
  'atlas:sucesso:investigar': { celular: ['olhar'] }, 'atlas:sucesso:longe': { interno: 'manda o aviso para o celular' },
  'atlas:sucesso:resumo': { excecao: 'quanto o agente olha e o que conferiu: ajuste do computador, não faz a obra andar' }, 'atlas:sucesso:nivel': { excecao: 'parte de atlas:sucesso:resumo' },
  'atlas:contas:abrirCodigo': { interno: 'abre de novo a página do código no site ao lado; no celular o site abre no navegador da pessoa' },
  'atlas:contas:ligar': { celular: ['ligar_conta'] }, 'atlas:contas:siteFora': { celular: ['ligar_conta'] }, 'atlas:contas:abrirChaves': { celular: ['chave_conta'] },
  'atlas:contas:chaveGithub': { celular: ['chave_conta'] }, 'atlas:contas:chaveSupabase': { celular: ['chave_conta'] }, 'atlas:contas:supabaseEntrar': { celular: ['chave_conta'] }, 'atlas:contas:supabaseCodigo': { celular: ['chave_conta'] }, 'atlas:contas:supabaseEndereco': { celular: ['chave_conta'] }, 'atlas:contas:supabaseSozinho': { interno: 'a tela pergunta se o Atlas já leu o código no navegador ao lado; no celular a pessoa digita o código' }, 'atlas:contas:chaveFly': { celular: ['chave_conta'] }, 'atlas:contas:chavePagamento': { celular: ['chave_conta'] }, 'atlas:contas:pagamento': { celular: ['chave_conta'] }, 'atlas:contas:abrirPagamento': { celular: ['chave_conta'] }, 'atlas:contas:abrirFly': { celular: ['chave_conta'] }, 'atlas:contas:abrirVercel': { celular: ['chave_conta'] }, 'atlas:contas:chaveVercel': { celular: ['chave_conta'] }, 'atlas:contas:cancelar': { sozinho: 'login que não terminou em 15 minutos é cancelado sozinho' }, 'atlas:contas:aposLigar': { sozinho: 'conta ligada pelo celular: as obras paradas por ela continuam sozinhas' },
  'atlas:travas:site': { celular: ['trava'] }, 'atlas:travas:siteFora': { celular: ['trava'] }, 'atlas:travas:publico': { celular: ['trava'] }, 'atlas:travas:ehPublico': { mostra: 'momento.trava' },
  'atlas:tampa:ajustada': { mostra: 'notebook.tampa' }, 'atlas:tampa:ajustar': { celular: ['construir', 'tampa'] }, 'atlas:tampa:abrirConfiguracao': { interno: 'abre a tela de energia do Windows no próprio computador (no celular a obra segue na nuvem)' },
  'atlas:prepararMac:estado': { interno: 'primeiro uso no Mac' }, 'atlas:prepararMac:iniciar': { excecao: 'Preparar o computador no primeiro uso (Mac e Windows) acontece no próprio computador, uma vez, antes da primeira obra; no Mac pede cliques da Apple.' },
  'atlas:atualizacao:pronta': { mostra: 'notebook.versaoNova' }, 'atlas:atualizacao:situacao': { mostra: 'notebook.versao' }, 'atlas:atualizacao:andamento': { interno: 'atualização do Atlas' }, 'atlas:atualizacao:procurar': { interno: 'atualização do Atlas' },
  'atlas:atualizacao:instalar': { celular: ['atualizar'] },
  'atlas:sono': { sozinho: 'o notebook não dorme durante a obra' },
}

/** Ações do momento que só informam (não têm botão em lugar nenhum). As outras precisam de botão no celular. */
export const ACOES_SO_INFORMAM = ['diario', 'esperar'] as const

/** Ações do momento que, no celular, moram no menu da obra (não no cartão). Luiz, 15/12/2026: no notebook o Pausar obra foi para o cartão;
 *  no celular ele fica na aba Ajustes da obra ("Pausar a obra", AppCelular.tsx, desde 25/12/2026). Cada uma tem o texto que o teste procura lá. */
export const ACOES_NO_MENU_DO_CELULAR: Record<string, string> = { pausar: 'Pausar a obra' }
