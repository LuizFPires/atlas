# Serviços de terceiros — o que já aprendemos

Leia antes de escrever código, um `--pessoa` ou uma pergunta sobre um serviço de fora (WhatsApp, pagamento, e-mail, banco de dados, hospedagem).
Cada linha veio de um travamento real resolvido. Quando resolver um travamento novo de serviço, acrescente aqui uma linha curta (serviço, a armadilha, o que fazer) no mesmo commit da correção.

## Antes de integrar
- Os painéis mudam e muitos serviços têm duas variantes (painel antigo e novo, plano grátis e pago). Pergunte ao dono **qual conta/painel ele usa**, de preferência com um print, e registre a resposta em `docs/briefing.md` (Dados e integrações) e no `Notas:` do milestone. Construa para essa variante.
- Confira a documentação **atual** do serviço (WebFetch) antes de escrever o passo a passo ou o código. Se a documentação não bater com o print do dono, confie no print.
- Separe credencial **obrigatória** de **opcional**, pela documentação. O código segue sem a opcional; se o serviço recusar, o erro diz qual dado falta e onde achar.

## Por serviço
- **Z-API (WhatsApp)** — há dois painéis. Clássico (app.z-api.io): ID da instância + token da instância; o "Token de segurança da conta" (Client-Token, menu Segurança) é **opcional** (começa desligado e só é exigido depois de ativado). Omni (app.omni.z-api.io): não tem menu Segurança nem Client-Token; usa Chaves de API (sk_live / pk_live) e a API do Omni com `Authorization: Bearer <Secret Key>`. Pergunte qual painel antes de integrar; nunca peça Client-Token a uma conta Omni; mande o Client-Token só se existir. (FIO, 25/12/2026.)
