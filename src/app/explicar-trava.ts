// O Atlas é autoexplicativo (26/11/2026, pedido do Luiz): TODA trava que o processo principal pode devolver tem aqui
// uma explicação em português — o que houve e o que fazer. Nenhuma tela mostra "tente de novo" sem dizer o porquê.
// O teste explicar-trava.test.ts lê todos os códigos lançados em app/ e falha se aparecer um sem explicação.

export type Conta = 'supabase' | 'vercel' | 'github'

export interface Explicacao {
  /** O que aconteceu, em uma frase, sem jargão. */
  houve: string
  /** O que a pessoa faz agora (ou "nada: o Atlas resolve sozinho"). */
  fazer: string
  /** Quando a saída é religar uma conta. */
  conta?: Conta
}

const DEFEITO: Explicacao = {
  houve: 'Isso é um defeito do Atlas, não algo que você fez.',
  fazer: 'Toque em Chamar o Claude: ele já recebe o código e o caso chega ao suporte.',
}
const INTERNET: Explicacao = {
  houve: 'A internet não respondeu a tempo.',
  fazer: 'Confira se o computador está conectado e tente de novo. Nada se perdeu.',
}

/** Códigos que só aparecem se o próprio Atlas mandou algo errado (validação interna). Explicação: defeito do Atlas. */
export const CODIGOS_INTERNOS = [
  'args-invalidos', 'caminho-fora-da-raiz', 'cofre-chave-invalida', 'origem-com-link', 'url-invalida',
  'arquivo-invalido', 'ref-invalida', 'caminho-invalido', 'caminho-inseguro', 'campo-inexistente', 'caso-invalido', 'chave-invalida', 'como-invalido',
  'conta-invalida', 'corpo-invalido', 'destino-invalido', 'endereco-invalido', 'entendimento-invalido', 'entrada-invalida', 'estilo-invalido',
  'estilos-invalidos', 'frases-invalidas', 'gateway-invalido', 'grupo-invalido', 'guia-invalido', 'host-nao-permitido', 'ip-nao-publico', 'jeito-invalido', 'kit-invalido',
  'link-desconhecido', 'logo-invalido', 'mapa-invalido', 'marca-invalida', 'metodo-invalido', 'modelo-invalido', 'modo-invalido', 'molde-invalido',
  'nomes-invalidos', 'obra-invalida', 'opcao-invalida', 'origem-invalida', 'pagina-fora-da-lista', 'pagina-invalida', 'pasta-invalida',
  'pedido-invalido', 'plano-invalido', 'ponto-invalido', 'posicao-invalida', 'prefs-invalidas', 'progresso-invalido', 'prototipo-invalido',
  'remetente-nao-confiavel', 'resposta-invalida', 'rota-nao-permitida', 'segredo-invalido', 'site-invalido', 'slug-invalido',
  'sugestao-invalida', 'telas-invalidas', 'tela-inexistente', 'token-invalido', 'trava-invalida', 'versao-invalida', 'versoes-invalidas',
  'publicar-nao-implementado', 'sem-token', 'ocorrencia-inexistente', 'versao-inexistente', 'logo-inexistente', 'obra-inexistente',
  'arquivo-inexistente', 'sem-pasta', 'sem-janela',
]

const EXPLICACOES: Record<string, Explicacao> = {
  // Serviços de fora (26/12/2026).
  'projeto-errado': { houve: 'O banco ligado a esta obra não é dela, então eu não guardei a chave.', fazer: 'Toque em Colocar no ar para a obra ganhar o banco certo e cole a chave de novo.' },
  'sem-chave': { houve: 'Eu não tenho mais essa chave para testar.', fazer: 'Cole a chave de novo e toque em Guardar e testar.' },
  'site-desconhecido': { houve: 'Não achei o endereço desse serviço.', fazer: 'Abra o site do serviço no seu navegador e volte aqui com a chave.' },
  // Licença, Claude e cota
  // M82: montar um app pronto como obra.
  'nao-ativado': { houve: 'Este computador ainda não está ativado no Atlas.', fazer: 'Termine a ativação (o código chega no seu e-mail) e tente de novo.' },
  'app-invalido': { houve: 'Os arquivos do app pronto vieram errados do nosso lado, então nada foi gravado no seu computador.', fazer: 'Tente de novo daqui a pouco. Se continuar, use o Chamar o Claude.' },
  'obra-vazia': { houve: 'A pasta dessa obra está vazia (ou só tem arquivos que não vão para a prateleira).', fazer: 'Confira se escolheu a obra certa e tente de novo.' },
  'obra-grande-demais': { houve: 'A obra tem arquivos demais para ir à prateleira de uma vez.', fazer: 'Use o Chamar o Claude para ver o que pode sair da pasta antes de mandar.' },
  'arquivo-grande-demais': { houve: 'Um arquivo da obra passa de 8 MB e não vai para a prateleira.', fazer: 'Diminua essa imagem ou vídeo (ou tire da obra) e mande de novo.' },
  'segmento-invalido': { houve: 'Esse app pronto não está na lista do Atlas.', fazer: 'Volte para Apps prontos no menu e escolha um dos apps da lista.' },
  'sem-licenca': { houve: 'O servidor do Atlas não reconheceu a licença deste computador.', fazer: 'Confira a internet e a assinatura em Conta. Se a licença estiver em outro computador, ela vale para um computador ativo por vez.' },
  'claude-nao-logado': { houve: 'O Claude não está conectado neste computador.', fazer: 'Abra a tela Claude no menu, entre com a sua conta do Claude e tente de novo.' },
  'claude-nao-instalado': { houve: 'O Claude ainda não está instalado neste computador.', fazer: 'Feche e abra o Atlas: ele termina de preparar o computador sozinho, com o Claude, e você conecta em seguida.' },
  'claude-instalando': { houve: 'O Claude ainda não estava instalado neste computador. O Atlas está instalando agora (leva uns minutos).', fazer: 'Deixe esta tela aberta: o Atlas tenta conectar de novo sozinho quando terminar.' },
  'claude-falhou': { houve: 'O Claude não conseguiu terminar esse pedido.', fazer: 'Tente de novo. Se a sua cota do plano acabou, o Atlas pausa e retoma sozinho quando ela renovar.' },
  'claude-cota': { houve: 'A cota do seu plano do Claude acabou por agora.', fazer: 'Não precisa fazer nada: deixe o Atlas aberto e ele continua sozinho de onde parou quando a cota renovar. A Ajuda do Atlas também usa o Claude, então ela volta junto.' },
  'claude-indisponivel': { houve: 'O Claude fechou antes de responder.', fazer: 'Tente de novo. Se repetir, abra a tela Claude no menu e confira se ele está conectado.' },
  'claude-timeout': { houve: 'O Claude demorou demais para responder e o Atlas parou de esperar.', fazer: 'Tente de novo. Se a internet estiver lenta, espere ela melhorar e tente outra vez.' },
  'claude-saida-grande': { houve: 'A resposta do Claude veio grande demais para o Atlas ler com segurança.', fazer: 'Tente de novo. Se repetir, peça uma parte de cada vez.' },
  'cota-nao-renovou': { houve: 'A cota do seu plano do Claude ainda não renovou.', fazer: 'Nada a fazer: o Atlas confere sozinho e retoma quando renovar.' },
  'nao-sei': { houve: 'O Claude não conseguiu entender essa parte com segurança.', fazer: 'Conte com outras palavras ou mande mais um exemplo.' },

  // Linha de produção (construção)
  // Revisão geral (07/12/2026)
  'revisao-em-andamento': { houve: 'A revisão geral desta obra já está rodando.', fazer: 'Espere ela terminar: o resultado aparece aqui, com o que consertar.' },
  'revisao-em-dia': { houve: 'Nada mudou no sistema desde a última revisão geral.', fazer: 'Não precisa revisar de novo. Veja o resultado da última; depois de uma mudança, o botão volta.' },
  'revisao-sem-achado': { houve: 'Esse ponto não está na lista da última revisão geral.', fazer: 'Abra o resultado de novo e escolha o que consertar na lista.' },
  'revisao-sem-resultado': { houve: 'Esta obra ainda não tem o resultado de uma revisão geral.', fazer: 'Toque em "Fazer a revisão geral" e espere os especialistas terminarem.' },
  'estado-git': { houve: 'Não deu para trazer do seu GitHub o ponto em que a obra estava.', fazer: 'Confira a internet. O Atlas tenta de novo sozinho a cada minuto e a obra continua de onde parou.' },
  'nuvem-precisa-computador': { houve: 'Esta parte do colocar no ar ainda é feita com o computador ligado.', fazer: 'Ligue o computador: o Atlas continua de onde parou.' },
  'nuvem-claude-nao-autorizou': { houve: 'O Claude não foi autorizado para trabalhar na nuvem (a janela do navegador foi fechada ou o clique em Autorizar não aconteceu).', fazer: 'Toque em Autorizar o Claude de novo e clique em Autorizar na página do Claude que abrir.' },
  'nuvem-github-recusou': { houve: 'O GitHub não aceitou guardar a chave da obra no cofre dele.', fazer: 'Confira se o GitHub está ligado no Atlas (Contas). O Atlas tenta de novo sozinho em alguns minutos.' },
  'nuvem-repo-invalido': { houve: 'Esta obra ainda não tem um repositório no GitHub que o Atlas reconheça.', fazer: 'Não precisa fazer nada: assim que a obra for para o GitHub, o Atlas liga a nuvem dela sozinho.' },
  'escolha-invalida': { houve: 'Essa escolha não existe.', fazer: 'Escolha uma das opções da tela: Computador ou nuvem, ou Só com o computador ligado.' },
  'nuvem-app-indisponivel': { houve: 'A página do app do Atlas no GitHub não abriu agora (o GitHub não está ligado no Atlas ou o servidor não respondeu).', fazer: 'Ligue o GitHub em Contas e toque de novo. Se continuar, siga: dá para liberar depois, em Conta.' },
  'trazer-sem-github': { houve: 'O GitHub saiu deste computador, e o que a nuvem fez está guardado lá.', fazer: 'Ligue o GitHub de novo, com a mesma conta de antes. A obra continua de onde a nuvem parou.' },
  'trazer-sem-internet': { houve: 'Este computador está sem internet para buscar no GitHub o que a nuvem fez.', fazer: 'Confira o wi-fi ou o cabo. O Atlas tenta de novo sozinho.' },
  'trazer-falhou': { houve: 'O Atlas não conseguiu buscar no GitHub o que a nuvem fez.', fazer: 'Reinicie o computador e abra o Atlas de novo. Se continuar, toque em Chamar o Claude.' },
  'main-atrasada': { houve: 'A nuvem do seu GitHub já fez parte da obra, mas o Atlas não conseguiu trazer isso para este computador.', fazer: 'Feche programas que estejam com a pasta da obra aberta (editor de código, Explorador de Arquivos ou terminal). O Atlas tenta de novo sozinho; se não andar em 10 minutos, toque em Chamar o Claude.' },
  'versao-velha': { houve: 'A versão mais nova da obra está no GitHub, mas o Atlas não conseguiu trazer para este computador. Nada foi publicado: o que está no ar continua igual.', fazer: 'Feche programas que estejam com a pasta da obra aberta e toque em "Tentar de novo". Se repetir, toque em Chamar o Claude.' },
  'claude-app-falta': { houve: 'O aplicativo do Claude ainda não está instalado neste computador.', fazer: 'Toque em "Baixar o Claude", instale, entre com a sua conta e volte aqui.' },
  'tela-recusada': { houve: 'Uma das telas que o Claude mudou tem algo que o Atlas não aceita (programa dentro da tela, nome fora do padrão ou arquivo grande demais). Nada mudou no seu protótipo.', fazer: 'Abra o Claude de novo e diga: "o Atlas recusou uma tela; confira as regras de como trabalhar". Depois toque outra vez em "Já resolveu: conferir agora".' },
  'publicando-a-obra': { houve: 'Esta obra está sendo colocada no ar neste momento.', fazer: 'Espere terminar, uns minutos, e toque de novo.' },
  'claude-com-a-obra': { houve: 'O Claude direto (Força total) ainda está com esta obra, então o Atlas não mexe nela ao mesmo tempo.', fazer: 'Quando ele terminar, abra o Chamar o Claude e toque em "Já resolveu: conferir agora".' },
  'obra-na-nuvem': { houve: 'A obra está terminando um passo na nuvem do seu GitHub. Só um lugar trabalha por vez, para nenhum arquivo ficar desatualizado.', fazer: 'Não precisa fazer nada: assim que a nuvem guardar o passo, a obra volta para este computador sozinha, em poucos minutos.' },
  'ja-rodando': { houve: 'Outra obra está trabalhando agora neste computador (o Claude trabalha uma obra de cada vez).', fazer: 'Espere ela terminar ou mude a vez no Canteiro de obras. O Atlas retoma sozinho.' },
  'outra-obra-trabalhando': { houve: 'Outra obra está trabalhando agora neste computador (o Claude trabalha uma obra de cada vez).', fazer: 'Escolha se esta obra entra na fila ou passa na frente.' },
  'ja-iniciada': { houve: 'Esta obra já começou a ser construída.', fazer: 'Acompanhe pelo Canteiro de obras.' },
  // Controles do pós-obra (Guilherme, 27/11/2026): cancelar, descartar e publicar agora.
  // Senha do dono criada no Atlas (28/11/2026).
  'senha-curta': { houve: 'A senha precisa ter 8 letras ou mais.', fazer: 'Escolha uma senha um pouco maior e salve de novo.' },
  'senha-longa': { houve: 'Essa senha é longa demais para o sistema.', fazer: 'Use uma senha mais curta.' },
  'sem-acesso': { houve: 'Não achei a sua conta de dono no sistema.', fazer: 'Toque em "Colocar no ar" de novo: o Atlas cria a conta e você cria a senha em seguida.' },
  'nao-cancelavel': { houve: 'Esse pedido não pode mais ser cancelado: ele já ficou pronto ou já saiu da fila.', fazer: 'Se ele já está pronto, use Descartar quando aparecer para conferir.' },
  'ja-pronta': { houve: 'Essa mudança acabou de ficar pronta, então não dá mais para cancelar.', fazer: 'Quando ela aparecer para conferir, use Descartar.' },
  'nao-descartavel': { houve: 'Só dá para descartar uma mudança pronta que ainda não foi para o ar.', fazer: 'Para tirar algo que já está no ar, peça em Pedir mudança.' },
  'obra-trabalhando': { houve: 'A obra está trabalhando em outra mudança agora.', fazer: 'Pause a obra e tente de novo.' },
  'descartar-nao-achou': { houve: 'Não achei essa mudança na versão de teste para tirar sozinho.', fazer: 'Peça em Pedir mudança o que você quer desfazer.' },
  'acao-em-andamento': { houve: 'O Atlas ainda está terminando outra ação nesta obra.', fazer: 'Espere 1 minuto e toque de novo.' },
  'nada-escolhido': { houve: 'Nenhuma mudança está marcada para publicar.', fazer: 'Marque pelo menos uma na lista e toque em Publicar.' },
  'escolha-nao-separou': { houve: 'As mudanças que você marcou estão misturadas com as outras, então não dá para publicar só elas. Nada foi publicado.', fazer: 'Marque todas e publique juntas.' },
  'escolha-nao-monta': { houve: 'Sem as mudanças que você desmarcou, o sistema não funciona. Nada foi publicado.', fazer: 'Marque todas e publique juntas.' },
  'escolha-reprovada': { houve: 'Só com as mudanças que você marcou, o sistema não passou na conferência de segurança. O que está no ar não mudou.', fazer: 'Volte em Pedidos, marque todas e publique juntas: aí o Atlas corrige sozinho o que faltar.' },
  'escolha-de-novo': { houve: 'Você tinha marcado só algumas mudanças, e essa publicação parou.', fazer: 'Volte em Pedidos, confira o que está marcado e toque em Publicar.' },
  'escolha-primeira-vez': { houve: 'Este sistema ainda não foi publicado: a primeira vez leva tudo o que está pronto.', fazer: 'Marque todas e toque em Publicar.' },
  'descartar-conflito': { houve: 'Essa mudança se misturou com outras que vieram depois, então não dá para tirar sozinha. Nada foi mexido.', fazer: 'Peça em Pedir mudança o que você quer desfazer.' },
  'objetivo-vazio': { houve: 'Ainda não há um objetivo escrito para esta obra.', fazer: 'Escreva numa frase o que o sistema precisa fazer e tente de novo.' },
  'sem-publicacao': { houve: 'Esta obra ainda não foi publicada.', fazer: 'Use "Colocar no ar" quando ela ficar pronta.' },
  'git-falhou': { houve: 'O Atlas não conseguiu mexer no histórico do código desta obra agora. Nada se perdeu.', fazer: 'Tente de novo em instantes. Se repetir, toque em Chamar o Claude.' },
  'sem-base': { houve: 'O Atlas não achou a versão principal do código desta obra.', fazer: 'Toque em Chamar o Claude.' },
  'sem-git': { houve: 'Esta parte do Atlas ainda não está disponível neste computador.', fazer: 'Atualize o Atlas e tente de novo.' },
  'obra-sem-plano': { houve: 'A obra não tem mais o plano de construção (o arquivo PLAN.md sumiu da pasta).', fazer: 'Não apague arquivos da pasta da obra. Toque em Chamar o Claude para recuperar.' },
  'plan-invalido': { houve: 'O plano de construção da obra (PLAN.md) está danificado e o Atlas não consegue acrescentar etapas.', fazer: 'Toque em Chamar o Claude para recuperar o plano.' },
  'sem-plano': { houve: 'Esta obra ainda não tem plano de construção.', fazer: 'Volte ao protótipo e aprove as telas: o plano nasce daí.' },
  'kit-faltando': { houve: 'As instruções de construção do Atlas não chegaram a este computador.', fazer: 'Confira a internet e tente de novo. Elas são baixadas a cada obra e nunca ficam guardadas no computador.' },
  'kit-indisponivel': { houve: 'O servidor do Atlas não entregou as instruções de construção agora.', fazer: 'Tente de novo em alguns minutos. Nada se perdeu.' },
  'kit-grande': { houve: 'As instruções de construção chegaram corrompidas.', fazer: 'Tente de novo. Se repetir, toque em Chamar o Claude.' },
  'kit-temp': { houve: 'Não consegui preparar uma pasta temporária para a construção.', fazer: 'Confira se o disco não está cheio e tente de novo.' },
  'obra-com-config-suspeita': { houve: 'Apareceu na pasta da obra um arquivo de configuração que o Atlas não criou, e por segurança ele não mexe na obra.', fazer: 'Toque em Chamar o Claude: ele mostra qual arquivo é e como tirar.' },
  // Luiz (17/12/2026): ao excluir, o Atlas já parou o Claude daquela obra e tentou de novo; quem segura é outro programa.
  'obra-excluida': { houve: 'Esta obra foi excluída enquanto o Claude trabalhava nela, e o trabalho parou junto.', fazer: 'Não precisa fazer nada: ela já saiu do Canteiro.' },
  'obra-em-uso': { houve: 'Algum programa do computador está com a pasta da obra aberta, e o Windows não deixa mandar para a Lixeira.', fazer: 'Feche o Explorador de Arquivos, o VS Code ou o terminal que estiverem nessa pasta e toque em Excluir de novo.' },
  'obra-concluida': { houve: 'Esta obra já está concluída.', fazer: 'Para mudar algo, use Pedir mudança na obra.' },
  'nada-para-corrigir': { houve: 'A vistoria já não tem pontos para corrigir.', fazer: 'Toque em Colocar no ar de novo.' },
  'obra-embargada': { houve: 'Esta obra foi pausada pela regra de uso do Atlas.', fazer: 'Leia o aviso na tela da obra; se achar que foi engano, conte por lá.' },
  'uso-recusado': { houve: 'Este pedido foi recusado pela regra de uso do Atlas.', fazer: 'Leia o aviso na tela da obra; se achar que foi engano, conte por lá.' },
  'cofre-indisponivel': { houve: 'O cofre do computador, onde o Atlas guarda as chaves das suas contas, não está disponível agora.', fazer: 'Feche e abra o Atlas. Se repetir, reinicie o computador e entre com a sua conta de usuário (não como convidado).' },
  'plan-nao-gravado': { houve: 'O Atlas não conseguiu gravar o plano da obra na pasta dela.', fazer: 'Confira se há espaço no disco e se a pasta Atlas\\Obras não está aberta em outro programa. Depois toque em Tentar de novo.' },
  'previa-invalida': { houve: 'O desenho da mudança mudou enquanto você decidia (ou o Atlas foi reaberto).', fazer: 'Confira o desenho que aparece agora e toque em "Está assim, pode construir" de novo.' },
  'sem-navegador': { houve: 'O Atlas não achou o Edge nem o Chrome neste computador para tirar o print do seu sistema.', fazer: 'Nada a fazer agora: o Atlas mostra um desenho de como vai ficar no lugar do print.' },
  'navegador-nao-abriu': { houve: 'O navegador deste computador não abriu a tempo para tirar o print do seu sistema.', fazer: 'Tente de novo em instantes; se continuar, o Atlas mostra um desenho de como vai ficar no lugar do print.' },
  'correcao-nao-entrou': { houve: 'A correção que você pediu na Ajuda não conseguiu entrar no plano da obra.', fazer: 'Conte de novo na Ajuda do Atlas o que aconteceu: ela começa a correção outra vez.' },
  'nao-esta-para-conferir': { houve: 'Essa mudança não está mais esperando você conferir (já foi para o ar ou foi descartada).', fazer: 'Peça uma mudança nova contando o que você quer.' },
  'pedido-inexistente': { houve: 'O Atlas não achou essa mudança na lista.', fazer: 'Abra a lista de pedidos de novo e escolha a mudança outra vez.' },
  'politica-bloqueado': { houve: 'Este pedido foi parado pela regra de uso do Atlas.', fazer: 'Leia o aviso na tela da obra; se achar que foi engano, conte por lá.' },
  'logo-invalida': { houve: 'Esse arquivo não serve como logo: as telas só mostram imagem PNG, JPG ou WebP, de até 2 MB.', fazer: 'Escolha a logo nesse formato; se você só tem PDF, mande pelo "Mandar o manual da marca".' },
  'pedido-vazio': { houve: 'O pedido chegou vazio.', fazer: 'Conte o que você quer mudar e mande de novo.' },
  'cor-invalida': { houve: 'Essa cor não veio num formato que o Atlas entende.', fazer: 'Toque numa das cores da paleta de novo.' },
  'pedido-sumiu': { houve: 'O pedido saiu da lista antes de ficar pronto.', fazer: 'Mande o pedido de novo; ele entra no fim da fila.' },
  'texto-vazio': { houve: 'Não chegou nenhum texto.', fazer: 'Escreva ou fale o que você quer e mande de novo.' },
  'ocupado': { houve: 'O Atlas ainda está trabalhando no pedido anterior desta obra.', fazer: 'Espere terminar; a tela atualiza sozinha.' },
  'ajuda-ocupada': { houve: 'O Atlas ainda está respondendo a pergunta anterior.', fazer: 'Espere a resposta aparecer e mande a próxima.' },
  'sem-numero-livre': { houve: 'O protótipo chegou ao limite de telas.', fazer: 'Junte ou apague telas que não usa e tente de novo.' },
  'sem-mapa': { houve: 'O mapa das telas do protótipo não foi encontrado.', fazer: 'Toque em Chamar o Claude para refazer o mapa.' },
  'sem-prototipo': { houve: 'Esta obra ainda não tem protótipo.', fazer: 'Comece pelo protótipo: conte a ideia e o Atlas desenha as telas.' },
  'sem-raio-x': { houve: 'A planilha ainda não foi lida.', fazer: 'Volte um passo e mande a planilha de novo.' },
  'sem-etapas': { houve: 'Ainda não há etapas para mostrar.', fazer: 'Nada a fazer: elas aparecem quando a construção começar.' },
  'sem-teste': { houve: 'Esta obra ainda não tem um teste para abrir.', fazer: 'Nada a fazer: ele aparece quando a construção terminar uma etapa.' },
  'teste-sem-conta': { houve: 'A versão de teste precisa do banco da obra, e a conta do Supabase não está ligada neste computador.', fazer: 'Religue a conta e toque em “Ver como ficou” de novo. O sistema no ar não foi mexido.', conta: 'supabase' },
  'teste-sem-banco': { houve: 'Não consegui ler no Supabase as configurações do banco para montar a versão de teste.', fazer: 'Confira a internet e toque em “Ver como ficou” de novo em um minuto. O sistema no ar não foi mexido.' },
  'teste-nao-montou': { houve: 'A versão de teste não montou neste computador. Pode ser que o Atlas esteja no meio de um ajuste no código.', fazer: 'Espere a obra terminar o passo de agora e toque de novo. Se repetir, toque em Chamar o Claude. O sistema no ar não foi mexido.' },
  'nao-abriu': { houve: 'Não consegui abrir o sistema para teste neste computador.', fazer: 'Tente de novo. Se repetir, toque em Chamar o Claude.' },
  'cancelado': { houve: 'O pedido foi cancelado.', fazer: 'Comece de novo quando quiser.' },

  // Arquivos trazidos pelo cliente
  'grande-demais': { houve: 'O arquivo é grande demais para o Atlas receber.', fazer: 'Mande uma versão menor (ou em partes).' },
  'nao-clonou': { houve: 'Não consegui copiar o repositório do GitHub.', fazer: 'Confira a internet e se o GitHub está ligado nas Contas do Atlas, e tente de novo.' },
  'nao-e-pasta': { houve: 'O que você escolheu não é uma pasta.', fazer: 'Escolha a pasta onde o sistema está guardado.' },
  'pasta-das-obras': { houve: 'Essa pasta já é a pasta das obras do Atlas.', fazer: 'Escolha a pasta onde o sistema está.' },
  'repo-invalido': { houve: 'Esse nome de repositório não é válido.', fazer: 'Escolha o repositório na lista do Atlas.' },
  'tipo-nao-aceito': { houve: 'Esse tipo de arquivo não é aceito aqui.', fazer: 'Mande em PDF, imagem, planilha (Excel/CSV) ou texto.' },
  'arquivo-nao-aceito': { houve: 'Esse arquivo não é aceito aqui.', fazer: 'Mande em PDF, imagem, planilha (Excel/CSV) ou texto.' },
  'zip-bomba': { houve: 'O arquivo compactado se expande demais e foi recusado por segurança.', fazer: 'Mande os arquivos soltos, sem compactar.' },
  'compressao-suspeita': { houve: 'O arquivo compactado parece corrompido e foi recusado por segurança.', fazer: 'Mande os arquivos soltos, sem compactar.' },
  'zip-vazio': { houve: 'O arquivo compactado está vazio.', fazer: 'Confira o arquivo e mande de novo.' },
  'link-nao-aceito': { houve: 'A pasta tem atalhos para outros lugares do computador, e por segurança o Atlas não segue atalhos.', fazer: 'Copie os arquivos de verdade para uma pasta e mande essa pasta.' },
  'caminho-com-link': { houve: 'A pasta tem atalhos para outros lugares do computador, e por segurança o Atlas não segue atalhos.', fazer: 'Copie os arquivos de verdade para uma pasta e mande essa pasta.' },
  'muitos-links': { houve: 'A pasta tem atalhos demais.', fazer: 'Copie os arquivos de verdade para uma pasta e mande essa pasta.' },
  'muitas-entradas': { houve: 'A pasta tem arquivos demais para trazer de uma vez.', fazer: 'Mande só a parte que importa (por exemplo, a pasta do projeto, sem backups).' },
  'precisa-adaptar': { houve: 'Esse sistema precisa ser adaptado antes de ser vendido para outras empresas.', fazer: 'Confirme a adaptação na tela de lançamento.' },
  'ajuste-vazio': { houve: 'Faltou dizer o que você quer mudar.', fazer: 'Fale, escreva ou mande um print com a mudança e toque em Criar de novo.' },
  'nuvem-desligada': { houve: 'A nuvem do seu GitHub não está ligada nesta obra.', fazer: 'O Atlas segue pelo computador. Para usar a nuvem, ligue em Conta.' },
  'nuvem-parou': { houve: 'A nuvem do seu GitHub parou antes de colocar no ar.', fazer: 'Toque em Tentar de novo: desta vez o Atlas publica pelo computador.' },
  'publicando-agora': { houve: 'O Atlas está publicando um sistema agora e não pode fechar no meio.', fazer: 'Não precisa fazer nada: ele se atualiza sozinho assim que a publicação terminar.' },
  'atlas-fechou': { houve: 'O Atlas fechou no meio da publicação, e ela parou.', fazer: 'Toque em Tentar de novo: ele publica desde o começo. Nada se perdeu.' },
  'nuvem-nao-comecou': { houve: 'A nuvem do seu GitHub não começou a colocar no ar em 15 minutos.', fazer: 'Toque em Tentar de novo: desta vez o Atlas publica pelo computador.' },
  'perguntas-invalidas': { houve: 'O Claude não conseguiu montar as perguntas das regras desta vez.', fazer: 'Pode seguir sem elas: quando a construção precisar saber uma regra, ela pergunta. Ou toque em “Tentar de novo”.' },
  'so-no-teste-gratis': { houve: 'Esta parte é só do teste grátis do Atlas.', fazer: 'Siga pelo caminho de sempre: ligue as contas e comece a obra.' },
  'so-depois-de-assinar': { houve: 'As outras telas do seu sistema chegam quando você assina o Atlas.', fazer: 'Toque em Ficar com o Atlas para ter o sistema completo.' },
  'teste-nao-pronto': { houve: 'O seu sistema do teste ainda não ficou pronto.', fazer: 'Toque em Fazer funcionar agora e espere uns minutos.' },
  'sem-mudanca': { houve: 'O Claude leu o pedido, mas devolveu a tela igual: nada mudou.', fazer: 'Escreva o pedido de outro jeito, dizendo o pedaço da tela pelo texto que aparece nele (ex.: “o campo E-mail”), e toque em Tentar de novo.' },
  'pedido-vago': { houve: 'O pedido ficou com mais de um jeito de entender, então o Atlas não mexeu em nada.', fazer: 'Leia a pergunta embaixo do pedido, escreva de novo dizendo qual é o pedaço e toque em Tentar de novo.' },
  'pergunta-inexistente': { houve: 'Esta pergunta não existe mais (as perguntas foram refeitas).', fazer: 'Feche e abra a obra de novo para ver as perguntas atuais.' },
  'missoes-invalidas': { houve: 'O Claude não conseguiu montar as missões de teste com as telas que existem agora.', fazer: 'Toque em “Testar com missões” de novo. Se repetir, use o sistema livre e marque os pontos que quiser mudar.' },
  'sem-telas': { houve: 'Ainda não há telas desenhadas para testar.', fazer: 'Espere as primeiras telas aparecerem no protótipo e tente de novo.' },
  'sem-telas-trazidas': { houve: 'O .zip chegou, mas não tem nenhuma tela (arquivos .html na pasta telas).', fazer: 'Peça para a outra IA mandar de novo o prototipo-atlas.zip com a pasta telas/ e uma tela por arquivo .html. Depois traga o novo .zip numa obra nova.' },
  'nao-validou': { houve: 'Não consegui conferir os arquivos trazidos.', fazer: 'Confira se a pasta ainda existe e se não está aberta em outro programa, e tente de novo.' },
  'nao-gravou': { houve: 'Não consegui gravar os arquivos na pasta da obra.', fazer: 'Confira se o disco não está cheio e se a pasta Atlas › Obras existe, e tente de novo.' },
  'extrair': { houve: 'Não consegui abrir um arquivo que o Atlas baixou.', fazer: 'Confira a internet e tente de novo; o download recomeça do zero.' },

  // Publicação e contas do cliente
  'sem-conta-supabase': { houve: 'A sua conta do Supabase (onde fica o banco de dados do sistema) não está ligada a este computador.', fazer: 'Religue a conta e tente de novo.', conta: 'supabase' },
  'supabase-limite-gratis': { houve: 'A sua conta grátis do Supabase já tem 2 bancos ativos, e o limite do plano grátis é 2.', fazer: 'Para este sistema ter o banco dele, mude a sua conta do Supabase para o plano pago. Toque em Mudar o plano do Supabase: o Atlas mostra o passo a passo, com o site aqui dentro. Depois toque em Tentar de novo.' },
  'supabase-401': { houve: 'O Supabase não aceitou a ligação com a sua conta (ela pode ter vencido).', fazer: 'Religue a conta e tente de novo.', conta: 'supabase' },
  'supabase-403': { houve: 'O Supabase não deu permissão para criar o banco nesta conta.', fazer: 'Religue a conta com um usuário dono da organização e tente de novo.', conta: 'supabase' },
  'supabase-429': { houve: 'O Supabase pediu uma pausa (muitos pedidos seguidos).', fazer: 'Espere um minuto e tente de novo.' },
  'supabase-sem-organizacao': { houve: 'A sua conta do Supabase ainda não tem uma organização.', fazer: 'O Atlas tentou criar uma e o Supabase não deixou. No site do Supabase, toque em New organization, escreva o nome da sua empresa, escolha o plano Free e toque em Create organization. Depois toque em Tentar de novo aqui.' },
  'supabase-nao-criou': { houve: 'O Supabase não confirmou a criação do banco.', fazer: 'Tente de novo em alguns minutos.' },
  'supabase-falhou': { houve: 'O Supabase não conseguiu criar o banco desta obra.', fazer: 'No site do Supabase, apague o projeto com o nome desta obra e tente de novo.' },
  'supabase-demorou': { houve: 'O Supabase está demorando para preparar o banco novo (às vezes passa de 20 minutos).', fazer: 'Toque em Tentar de novo daqui a pouco; o Atlas continua do mesmo banco.' },
  'supabase-link': { houve: 'Não consegui conectar a obra ao banco novo no Supabase.', fazer: 'Tente de novo em alguns minutos; se repetir, toque em Chamar o Claude.' },
  'supabase-migrations': { houve: 'O banco foi criado, mas as tabelas do sistema não subiram.', fazer: 'Toque em Corrigir e continuar: o Atlas manda o erro para a linha da obra, ela corrige as tabelas e a publicação continua sozinha.' },
  'supabase-funcoes': { houve: 'O banco e as tabelas estão prontos, mas as funções do servidor não subiram.', fazer: 'Toque em Corrigir e continuar: o Atlas manda o erro para a linha da obra, ela corrige e a publicação continua sozinha.' },
  'supabase-conexao': { houve: 'O Atlas não conseguiu falar com o Supabase para montar o banco (tabelas e funções), mesmo tentando várias vezes por cerca de 1 minuto.', fazer: 'Confira a internet deste computador e toque em Tentar de novo; o Atlas continua do mesmo banco, sem refazer nada.' },
  'supabase-sem-chave': { houve: 'O banco ficou pronto, mas o Supabase ainda não entregou a chave pública dele (sem ela o sistema não fala com o banco).', fazer: 'Espere uns minutos e toque em Tentar de novo; o Atlas continua do mesmo banco.' },
  'supabase-sem-permissao-banco': { houve: 'A conta do Supabase ligada ao Atlas não deixou mexer no banco desta obra.', fazer: 'Religue a conta do Supabase (entrando com a conta dona do projeto) e tente de novo.', conta: 'supabase' },
  'vercel-404': { houve: 'A Vercel publicou o sistema, mas o endereço abre uma página "404" (não acha a tela inicial).', fazer: 'Toque em Corrigir e continuar: a linha da obra arruma onde a montagem grava as telas e a publicação continua sozinha.' },
  'site-fora': { houve: 'O endereço do sistema não está abrindo (a Vercel responde "404").', fazer: 'Toque em Colocar no ar de novo: o Atlas publica outra vez, testa o endereço e, se for defeito da obra, a linha corrige.' },
  // O robô no Fly.io (29/11/2026): só nas obras com robô.
  // Pagamento da obra na conta do cliente (30/11/2026).
  'pagamento-desligado': { houve: 'Este sistema cobra online, e a conta onde o dinheiro cai (Asaas ou Stripe) ainda não está ligada a este computador.', fazer: 'Toque em Criar e ligar o Asaas (ou Prefiro o Stripe): o Atlas guia clique por clique e, depois, é só tocar em Colocar no ar de novo. A conta é sua e o dinheiro cai nela.' },
  'pagamento-recusada': { houve: 'O site do pagamento (Asaas ou Stripe) não aceitou mais a chave guardada neste computador. Ela pode ter sido apagada ou trocada.', fazer: 'Gere uma chave nova no site e ligue de novo: toque em Criar e ligar o Asaas (ou Prefiro o Stripe) e cole a chave nova.' },
  'pagamento-resposta': { houve: 'O site do pagamento respondeu de um jeito inesperado.', fazer: 'Tente de novo em alguns minutos.' },
  'pagamento-webhook': { houve: 'Não consegui avisar o site do pagamento para onde mandar as confirmações das cobranças.', fazer: 'Confira a internet e toque em Tentar de novo. Se continuar, fale com o Atlas.' },
  'fly-desligado': { houve: 'Este sistema tem um robô que trabalha sozinho, e ele mora no Fly.io. A conta do Fly.io ainda não está ligada a este computador.', fazer: 'Toque em Criar e ligar o Fly.io: o Atlas guia clique por clique e, depois, é só tocar em Colocar no ar de novo. O resto do sistema continua como está.' },
  'fly-deploy': { houve: 'O Fly.io não aceitou colocar o robô no ar agora (pode ser a conta, o cartão ou o próprio Fly.io fora do ar).', fazer: 'Confira no site do Fly.io se o cartão está cadastrado e toque em Tentar de novo. Se continuar, fale com o Atlas.' },
  'fly-build': { houve: 'O robô do sistema não conseguiu ser montado no Fly.io: o código dele tem um erro.', fazer: 'Toque em Corrigir e continuar: o Atlas manda o erro para a linha da obra, ela corrige e a publicação continua sozinha.' },
  'vercel-build': { houve: 'A Vercel não conseguiu montar o sistema: o código da obra tem um erro que só aparece na montagem de produção.', fazer: 'Toque em Corrigir e continuar: o Atlas manda o erro para a linha da obra, ela corrige e a publicação continua sozinha.' },
  'supabase-resposta': { houve: 'O Supabase respondeu de um jeito inesperado.', fazer: 'Tente de novo em alguns minutos.' },
  // Avisos no celular (29/11/2026).
  'sem-avisos': { houve: 'Este sistema ainda não manda avisos.', fazer: 'Peça em Pedir mudança, com as suas palavras (por exemplo: mandar um lembrete um dia antes do horário).' },
  'nao-publicada': { houve: 'Os avisos ligam quando o sistema estiver no ar.', fazer: 'Toque em Colocar no ar: o Atlas prepara os avisos no seu Supabase, sem conta nova.' },
  'aviso-invalido': { houve: 'Não achei esse aviso no sistema.', fazer: 'Volte e abra os avisos de novo.' },
  'avisos-resposta': { houve: 'O sistema respondeu de um jeito inesperado ao teste dos avisos.', fazer: 'Coloque no ar de novo e mande o teste outra vez.' },
  'fly-resposta': { houve: 'O Fly.io respondeu de um jeito inesperado.', fazer: 'Tente de novo em alguns minutos.' },
  'sem-token-vercel': { houve: 'A sua conta da Vercel (onde o sistema fica publicado) não está ligada a este computador.', fazer: 'Religue a conta e tente de novo.', conta: 'vercel' },
  'vercel-link': { houve: 'A Vercel não aceitou ligar a obra à sua conta.', fazer: 'Religue a conta da Vercel e tente de novo.', conta: 'vercel' },
  'vercel-variaveis': { houve: 'A Vercel não aceitou as configurações do banco desta obra.', fazer: 'Religue a conta da Vercel e tente de novo.', conta: 'vercel' },
  'vercel-bloqueado': { houve: 'A Vercel recusou publicar porque não reconheceu quem assinou as mudanças (o plano grátis só aceita o dono da conta). O Atlas já tentou publicar sem esse histórico e ela recusou de novo.', fazer: 'Toque em Tentar de novo daqui a alguns minutos. Se repetir, toque em Chamar o Claude: não precisa mexer no GitHub.', conta: 'vercel' },
  'vercel-deploy': { houve: 'A Vercel não conseguiu montar o sistema. No plano grátis ela aceita até 100 publicações por dia.', fazer: 'Tente de novo (se a conta tiver sido desligada, religue antes); se repetir, toque em Chamar o Claude.', conta: 'vercel' },
  'vercel-dominio': { houve: 'A Vercel não aceitou o seu domínio.', fazer: 'Confira se o domínio está ativo no Registro.br e tente de novo.' },
  'vercel-dns': { houve: 'A Vercel ainda não enxerga o seu domínio apontado para ela.', fazer: 'Mudanças no Registro.br levam até algumas horas para valer. Tente de novo mais tarde.' },
  'dns-indisponivel': { houve: 'Não consegui conferir o domínio agora.', fazer: 'Tente de novo em alguns minutos.' },
  'dominio-invalido': { houve: 'Esse domínio não está escrito do jeito certo.', fazer: 'Confira: tem que terminar em .com.br (ou outro final do Registro.br), sem https:// nem barras.' },
  'pessoa-invalida': { houve: 'Faltou o nome ou o e-mail está escrito de um jeito que não vale.', fazer: 'Confira o nome e o e-mail (tipo nome@empresa.com.br) e toque em Criar acesso de novo.' },
  'papel-invalido': { houve: 'Esse papel não existe no seu sistema.', fazer: 'Escolha um dos papéis da lista e tente de novo.' },
  'pessoa-ja-existe': { houve: 'Esse e-mail já tem conta no seu sistema.', fazer: 'Procure a pessoa na lista "Quem já entra". Se ela esqueceu a senha, toque em Nova senha.' },
  'nao-pode-tirar-dono': { houve: 'O dono não pode tirar o próprio acesso.', fazer: 'Se quiser trocar a sua senha, toque em Trocar senha.' },
  'vercel-dns-recusou': { houve: 'A Vercel não deixou o Atlas criar os registros do e-mail nesse domínio.', fazer: 'Confira se o domínio está na mesma conta da Vercel ligada ao Atlas. Se ele estiver em outra conta, escolha "Já tenho, em outro lugar".', conta: 'vercel' },
  'vercel-dominios': { houve: 'Não consegui ler os domínios da sua conta da Vercel agora.', fazer: 'Confira a internet e se a Vercel está ligada em Contas. Depois toque em Tentar de novo.', conta: 'vercel' },
  'teste-em-andamento': { houve: 'Já tem um teste da ideia rodando nesta obra.', fazer: 'Espere ele terminar (ou continuar sozinho quando a cota voltar) e comece outro depois.' },
  'quantidade-invalida': { houve: 'Essa quantidade de agentes não existe.', fazer: 'Escolha 100, 250, 500 ou 1.000.' },
  'teste-invalido': { houve: 'Não achei esse teste nesta obra.', fazer: 'Volte para a lista de testes e escolha de novo.' },
  'notebook-recusou': { houve: 'O notebook não conseguiu fazer isso agora.', fazer: 'Confira se ele está ligado com o Atlas aberto (e atualizado) e tente de novo.' },
  'notebook-demorou': { houve: 'O notebook não respondeu a tempo.', fazer: 'Confira se ele está ligado com o Atlas aberto. O pedido continua na fila: quando ele ligar, faz sozinho.' },
  'agente-invalido': { houve: 'Não achei esse agente neste teste.', fazer: 'Feche a conversa e escolha o agente de novo na lista.' },
  'pergunta-vazia': { houve: 'A pergunta ficou vazia.', fazer: 'Escreva ou fale a pergunta e toque em Perguntar.' },
  'entrevista-falhou': { houve: 'O agente não conseguiu responder agora.', fazer: 'Toque em Perguntar de novo. Se continuar, tente outra pergunta.' },
  'etapa-invalida': { houve: 'O teste se perdeu no meio do caminho.', fazer: 'Comece um teste novo. O anterior continua guardado.' },
  'resend-sem-chave': { houve: 'A chave do Resend sumiu deste computador.', fazer: 'Abra Contas, toque em Ligar o Resend e cole a chave de novo; o Atlas continua de onde parou.' },
  'resend-falhou': { houve: 'O Resend não respondeu do jeito esperado ao preparar o domínio dos e-mails.', fazer: 'Espere uns minutos e tente de novo. Se continuar, toque em Pedir ajuda ao Atlas.' },
  'nome-ocupado': { houve: 'Esse nome de endereço já é de outra pessoa.', fazer: 'Escolha um dos nomes sugeridos ou escreva outro.' },
  'nome-invalido': { houve: 'Esse nome não serve como endereço de internet.', fazer: 'Use só letras, números e hífen, sem acento nem espaço.' },
  'sem-nome-livre': { houve: 'Não achei um nome livre parecido com o da obra.', fazer: 'Escreva outro nome para o endereço.' },
  'dono-nao-entra': { houve: 'O sistema foi publicado, mas o Atlas entrou como o dono e não chegou ao painel: o sistema tratou o dono como alguém sem acesso. O Atlas não diz que está pronto sem conferir isso.', fazer: 'O Atlas já tentou consertar sozinho uma vez. Toque em Corrigir e continuar para a linha da obra tentar de novo; se repetir, toque em Chamar o Claude.' },
  'teste-falhou': { houve: 'O sistema foi publicado, mas não respondeu no teste. O Atlas não diz que está no ar sem conferir.', fazer: 'O Atlas já tentou consertar sozinho uma vez. Toque em Corrigir e continuar para a linha da obra tentar de novo; se repetir, toque em Chamar o Claude.' },
  'ferramentas-indisponiveis': { houve: 'Falta neste computador uma ferramenta que o Atlas usa para publicar (da Vercel, do Supabase ou da Expo), e a instalação não terminou (tentei 2 vezes).', fazer: 'Confira a internet e tente de novo; o Atlas instala sozinho.' },
  'gh-falhou': { houve: 'O GitHub não aceitou o pedido.', fazer: 'Religue a conta do GitHub e tente de novo.', conta: 'github' },
  'obra-fora-do-ar': { houve: 'O sistema desta obra ainda não está no ar.', fazer: 'Primeiro toque em Colocar no ar; depois volte aqui.' },
  'sem-codigo': { houve: 'A conta não devolveu o código de ligação a tempo.', fazer: 'Tente ligar a conta de novo e confirme no navegador que abrir.' },

  // Vender o sistema (lançamento, página de vendas, lojas)
  'sem-gateway': { houve: 'Ainda falta escolher onde você recebe os pagamentos (Stripe ou Asaas, na sua conta).', fazer: 'Escolha o gateway na tela de lançamento.' },
  'nao-comecado': { houve: 'O lançamento desta obra ainda não começou.', fazer: 'Toque em Começar o lançamento.' },
  'sem-lancamento': { houve: 'O lançamento desta obra ainda não começou.', fazer: 'Toque em Começar o lançamento.' },
  'ja-construindo': { houve: 'A página de vendas já está sendo montada.', fazer: 'Espere terminar; a tela atualiza sozinha.' },
  'ja-montando': { houve: 'O app para as lojas já está sendo montado.', fazer: 'Espere terminar; a tela atualiza sozinha.' },
  'sem-pagina': { houve: 'A página de vendas ainda não foi montada.', fazer: 'Toque em Montar a página.' },
  'sem-marcacoes': { houve: 'Não há marcações na página para mandar.', fazer: 'Marque na página o que quer mudar e mande de novo.' },
  'teste-nao-passou': { houve: 'A página de vendas ainda não passou no teste.', fazer: 'Espere o teste terminar ou peça a correção.' },
  'chave-de-outro-gateway': { houve: 'A chave é de outro serviço de pagamento, não do que esta obra usa.', fazer: 'Pegue a chave no site certo (Asaas ou Stripe, o que a obra pediu) e cole de novo.' },
  'sem-endereco': { houve: 'O seu sistema ainda não tem endereço na internet, então o aviso de pagamento não tem para onde ir.', fazer: 'Coloque o sistema no ar e tente de novo.' },
  'lista-cheia': { houve: 'A lista de pedidos chegou a 30.', fazer: 'Implemente os aprovados ou tire da lista os que não quer mais, e peça de novo.' },
  'nada-aprovado': { houve: 'Nenhum pedido da lista foi aprovado ainda.', fazer: 'Abra um pedido pronto, confira como vai ficar e toque em Aprovar.' },
  'fotos-nao-montou': { houve: 'Não consegui montar a cópia do sistema para fotografar as telas.', fazer: 'O Atlas usa o endereço no ar ou o desenho, e avisa na tela. Você não precisa fazer nada.' },
  'falta-decidir': { houve: 'Você pediu uma tela diferente neste pedido.', fazer: 'Toque em "Redesenhar" para o Atlas refazer essa tela, ou aprove a tela como está.' },
  'nao-esta-pronto': { houve: 'Este pedido ainda está sendo desenhado.', fazer: 'Espere ficar "Pronto para você ver" e tente de novo.' },
  'desenhando': { houve: 'O Atlas está desenhando este pedido agora.', fazer: 'Espere terminar (uns minutos) para tirar da lista.' },
  'gateway-aviso': { houve: 'Não consegui cadastrar o aviso de pagamento na sua conta do gateway.', fazer: 'Confira se a chave está inteira e se é a do modo certo, e tente de novo.' },
  'vendas-fechadas': { houve: 'As vendas desta página ainda não foram abertas.', fazer: 'Toque em Aprovar e publicar quando estiver tudo certo.' },
  'sem-painel': { houve: 'O painel do dono ainda não está no ar.', fazer: 'Ele fica pronto junto com a página de vendas.' },
  'falta-expo': { houve: 'Falta ligar a sua conta da Expo (usada para montar o app das lojas).', fazer: 'Ligue a conta da Expo na tela das lojas e tente de novo.' },
  'sem-arquivo': { houve: 'O arquivo do app para a Play Store ainda não ficou pronto.', fazer: 'Espere a montagem do app terminar e toque em Baixar de novo.' },
  'segredo-obrigatorio': { houve: 'Falta preencher a chave pedida.', fazer: 'Cole a chave no campo e confirme.' },

  // Celular, atualização e instalação
  'celular-nao-conectado': { houve: 'O celular ainda não está ligado a este computador.', fazer: 'Abra o link no celular e confirme; a escolha já ficou guardada.' },
  'link-negado': { houve: 'O servidor não liberou o link do celular para esta licença.', fazer: 'Confira a assinatura em Conta e tente de novo.' },
  'link-indisponivel': { houve: 'O servidor do Atlas não gerou o link agora.', fazer: 'Tente de novo em alguns minutos.' },
  'servidor-indisponivel': { houve: 'O servidor do Atlas não respondeu.', fazer: 'Confira a internet e tente de novo em alguns minutos.' },
  'download': { houve: 'A atualização não baixou inteira.', fazer: 'Confira a internet; o Atlas tenta de novo sozinho.' },
  'impressao-diferente': { houve: 'A atualização baixada não bateu com a original e foi descartada por segurança.', fazer: 'Nada a fazer: o Atlas baixa de novo sozinho.' },
  'impressao-digital': { houve: 'Uma ferramenta baixada não bateu com a original e foi descartada por segurança.', fazer: 'Tente de novo; o download recomeça do zero.' },
  'sem-versao': { houve: 'Não consegui descobrir a versão das ferramentas para baixar.', fazer: 'Confira a internet e tente de novo.' },
  'sem-node': { houve: 'Faltou o motor do Atlas (Node) para instalar o Claude Code.', fazer: 'Toque em "Tentar de novo": o Atlas baixa o motor e segue.' },
  'npm': { houve: 'Não consegui instalar o Claude neste computador.', fazer: 'Confira a internet e tente de novo; se repetir, toque em Chamar o Claude.' },
  'git-sem-resposta': { houve: 'A instalação das ferramentas de desenvolvedor do Mac não terminou.', fazer: 'Confirme a janela do Mac que pede para instalar as ferramentas e tente de novo.' },
  'sem-trava': { houve: 'Não há uma trava aberta nesta obra.', fazer: 'Nada a fazer.' },

  // Rede (genéricos)
  'sem-conexao': INTERNET,
  'timeout': INTERNET,
  'falhou': INTERNET,
  'indisponivel': { houve: 'Essa parte do Atlas não está disponível neste computador.', fazer: 'Atualize o Atlas (Conta → Atualizar) e tente de novo.' },
  'resposta-inesperada': { houve: 'O serviço respondeu de um jeito inesperado.', fazer: 'Tente de novo em alguns minutos.' },
  'resposta-grande': { houve: 'O serviço respondeu com dados demais.', fazer: 'Tente de novo; se repetir, toque em Chamar o Claude.' },
  'resposta-estranha': { houve: 'O serviço respondeu de um jeito inesperado.', fazer: 'Tente de novo em alguns minutos.' },
}

// Erros do sistema operacional (Windows e Mac mandam o nome em maiúsculas: EPERM, EBUSY...).
const DO_SISTEMA: Record<string, Explicacao> = {
  EPERM: { houve: 'O computador não deixou mexer num arquivo da obra (ele está aberto em outro programa, ou o antivírus ou a nuvem de arquivos está segurando).', fazer: 'Feche a pasta da obra e os programas que usam esses arquivos, espere um minuto e tente de novo.' },
  EACCES: { houve: 'O computador não deu permissão para mexer num arquivo da obra.', fazer: 'Feche a pasta da obra e os programas que usam esses arquivos e tente de novo.' },
  EBUSY: { houve: 'Um arquivo da obra está em uso por outro programa.', fazer: 'Feche a pasta da obra e os programas que usam esses arquivos e tente de novo.' },
  ENOSPC: { houve: 'O disco do computador está cheio.', fazer: 'Libere espaço (apague arquivos grandes ou esvazie a lixeira) e tente de novo.' },
  ENOENT: { houve: 'Um arquivo da obra sumiu da pasta (pode ter sido apagado ou movido).', fazer: 'Não mova nem apague arquivos de dentro da pasta Atlas › Obras. Toque em Chamar o Claude para recuperar.' },
  ETIMEDOUT: INTERNET, ECONNRESET: INTERNET, ENOTFOUND: INTERNET, ECONNREFUSED: INTERNET, EAI_AGAIN: INTERNET,
}

/** Famílias de código com número (supabase-500, http-404...). */
function porFamilia(c: string): Explicacao | null {
  if (DO_SISTEMA[c]) return DO_SISTEMA[c]
  let m = /^supabase-(\d{3})$/.exec(c)
  if (m) return Number(m[1]) >= 500
    ? { houve: 'O site do Supabase está com problema agora.', fazer: 'Tente de novo em alguns minutos. Nada se perdeu.' }
    : { houve: `O Supabase recusou o pedido (código ${m[1]}).`, fazer: 'Toque em Chamar o Claude: ele já recebe o código.' }
  m = /^http-(\d{3})$/.exec(c)
  if (m) return Number(m[1]) >= 500
    ? { houve: 'O serviço está com problema agora.', fazer: 'Tente de novo em alguns minutos. Nada se perdeu.' }
    : { houve: `O serviço recusou o pedido (código ${m[1]}).`, fazer: 'Toque em Chamar o Claude: ele já recebe o código.' }
  if (c.startsWith('escolha-depende-')) return { houve: 'Uma das mudanças marcadas foi feita em cima de outra que ficou desmarcada. Nada foi publicado.', fazer: 'Marque as duas e publique juntas.' }
  if (c.startsWith('avisos-')) return { houve: 'O sistema não conseguiu mandar o aviso de teste agora.', fazer: 'Tente de novo em alguns minutos. Se continuar, coloque no ar de novo: o Atlas religa os avisos.' }
  if (c.startsWith('vercel-')) return { houve: 'A Vercel não aceitou a publicação agora (conta desligada ou a Vercel fora do ar).', fazer: 'Religue a conta da Vercel e tente de novo.', conta: 'vercel' }
  if (c.startsWith('supabase-')) return { houve: 'O Supabase não terminou de preparar o banco.', fazer: 'Tente de novo em alguns minutos.' }
  return null
}

/** Explicação de um código. Nunca devolve vazio: código desconhecido vira "defeito do Atlas" com o código. */
export function explicarTrava(codigo: string): Explicacao & { codigo: string; conhecido: boolean } {
  const c = codigoDe(String(codigo || ''))
  const e = EXPLICACOES[c] ?? porFamilia(c) ?? (CODIGOS_INTERNOS.includes(c) ? DEFEITO : null)
  if (e) return { ...e, codigo: c, conhecido: true }
  return { ...DEFEITO, houve: c ? 'Aconteceu algo que o Atlas ainda não sabe explicar.' : DEFEITO.houve, codigo: c, conhecido: false }
}

/** Código de um erro qualquer (o processo principal manda só o código na mensagem). */
export function codigoDe(e: unknown): string {
  // Só o código do começo ("EPERM: operation not permitted, open C:\\..." vira "EPERM"): nunca texto cru nem caminho na tela.
  const msg = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  return /^([A-Za-z][A-Za-z0-9_-]{1,40})(?=$|[:\s])/.exec(msg.trim())?.[1] ?? ''
}

/** A frase da própria tela + o código do motivo (revisão geral, 02/12/2026: nenhum erro some sem dizer o que houve). */
export function comMotivo(e: unknown, frase: string): string {
  const c = codigoDe(e)
  return c ? `${frase} (código: ${c})` : frase
}

/** Frase pronta para a tela: "<o que falhou> <o que houve> <o que fazer> (código: x)". */
export function textoDaTrava(e: unknown, oQueFalhou = ''): string {
  const x = explicarTrava(codigoDe(e))
  const partes = [oQueFalhou.trim(), x.houve, x.fazer].filter(Boolean).join(' ')
  return x.codigo ? `${partes} (código: ${x.codigo})` : partes
}

/** Existe explicação própria (não é só o "defeito do Atlas")? Para o teste de cobertura. */
export function temExplicacao(codigo: string): boolean {
  return codigo in EXPLICACOES || porFamilia(codigo) !== null || CODIGOS_INTERNOS.includes(codigo)
}

/** Para o Chamar o Claude: um detalhe que é só um código ganha a explicação junto (a Ajuda sabe o que houve e o que fazer). */
export function detalheExplicado(detalhe: string | undefined): string | undefined {
  if (!detalhe) return detalhe
  const c = codigoDe(detalhe)
  if (!c || c !== detalhe.trim()) return detalhe
  const x = explicarTrava(c)
  return `${c} — ${x.houve} ${x.fazer}`.slice(0, 600)
}
