---
name: notificacoes
description: Capacidade das obras do cliente - avisos para os usuários finais do app (e-mail, WhatsApp, aviso no celular/PWA), com permissão e opção de parar de receber. Use quando a obra precisar lembrar, confirmar ou avisar alguém ("lembrete de horário", "avisa quando o pedido sair", "notificação push").
---

# Avisos para os usuários do app

Em palavras simples: é o recado no celular da pessoa ("seu horário é amanhã às 15h"). Útil, curto e só para quem aceitou receber.

Não confunda com as notícias da obra para o celular do **dono** (isso é o Atlas no celular do dono). Aqui são os avisos **do app do cliente** para as pessoas que usam o app.

## Canal padrão: aviso no celular (Web Push do PWA)
Grátis e sem conta nova. O Atlas cuida das chaves e do relógio na hora do "Colocar no ar"; a obra segue o **contrato abaixo à risca** (o painel "Avisos" do Atlas lê estas tabelas). E-mail é a segunda via (Resend, quando ligado). WhatsApp oficial só quando o dono pedir: é conta nova (Meta) que o Atlas abre à parte; não faça WhatsApp sem isso.

### Contrato (não mude nomes)
1. **Migration** em `supabase/migrations/` com:
   - `public.avisos_tipos (id text primary key, nome text not null, quando text not null, ligado boolean not null default true, texto text not null)`. Um registro por aviso (ex.: `lembrete`, "Lembrete do horário", "Às 18h do dia anterior · só para quem aceitou"). `id` só com a-z, 0-9, `-` e `_`.
   - `public.avisos_inscricoes (id uuid primary key default gen_random_uuid(), usuario uuid references auth.users on delete cascade, endpoint text unique not null, p256dh text not null, auth text not null, ativo boolean not null default true, criado_em timestamptz not null default now(), parou_em timestamptz)`.
   - `public.avisos_iphone (usuario uuid primary key references auth.users on delete cascade, em timestamptz not null default now())`: quem tocou em "Quero receber" num iPhone sem o sistema na tela de início.
   - `public.avisos_envios (id bigserial primary key, tipo text not null, enviado_em timestamptz not null default now(), ok boolean not null)`: nunca guarde o texto nem dado da pessoa aqui.
   - RLS ligado nas quatro. `avisos_tipos`: leitura para `authenticated`. `avisos_inscricoes` e `avisos_iphone`: cada pessoa insere, lê e atualiza só as linhas com `usuario = auth.uid()`. `avisos_envios`: nenhuma política (só o servidor).
2. **No app (PWA)**:
   - Depois da ação que pede aviso (ex.: marcar horário), pergunte com um cartão: "Quer um lembrete no dia anterior?" com **Quero receber** e **Agora não**. Nunca peça a permissão do navegador antes desse "sim".
   - Com o sim: `Notification.requestPermission()`, depois `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: import.meta.env.VITE_VAPID_PUBLIC_KEY })` e grave em `avisos_inscricoes`. Sem `VITE_VAPID_PUBLIC_KEY` (antes do "Colocar no ar"), não mostre o cartão.
   - iPhone fora da tela de início (`navigator.standalone !== true` no iOS): não dá para receber. Grave em `avisos_iphone` e mostre como instalar: "Toque em Compartilhar e depois em Adicionar à Tela de Início".
   - Em Ajustes: liga/desliga e **Não quero mais receber** (marca `ativo = false` e `parou_em = now()`, e chama `subscription.unsubscribe()`).
   - Service worker: `push` mostra `self.registration.showNotification(titulo, { body, icon })`; `notificationclick` abre o app.
   - `VITE_VAPID_PUBLIC_KEY=` no `.env.example`.
3. **Função** `supabase/functions/avisos-enviar/index.ts` (Deno; `npm:web-push`), com `verify_jwt = false` para ela em `supabase/config.toml`:
   - Só aceita quem manda o cabeçalho `x-atlas-cron` igual a `Deno.env.get('AVISOS_CRON_TOKEN')`. Senão, 401.
   - Chaves: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (variáveis de ambiente; nunca em arquivo).
   - Corpo `{}` (o relógio, de 15 em 15 min): para cada aviso de `avisos_tipos` com `ligado`, acha quem deve receber agora e manda **só para inscrições ativas**. Horário calmo: nada entre 21h e 8h (America/Sao_Paulo). Não mande o mesmo aviso duas vezes para o mesmo evento (marque no registro do evento).
   - Corpo `{ "teste": true }`: manda "Teste do Atlas: os avisos estão funcionando." só para as inscrições de quem tem `app_metadata.papel = 'dono'`, a qualquer hora. Responde `{ "enviados": N }`.
   - Cada envio vira uma linha em `avisos_envios` (`ok` = entregue). Inscrição que respondeu 404 ou 410 vira `ativo = false`.
4. Texto curto, em português, com o nome do negócio: "Lembrete do seu horário · Amanhã às 15:30, corte com o Zé."

## Passos
1. Na SPEC, liste os avisos: o que dispara, para quem, em que canal e o texto. Cada um vira uma linha de `avisos_tipos`.
2. Peça permissão antes de avisar (consentimento claro, por canal). Sem permissão, não envia.
3. Todo aviso tem como parar de receber.
4. Teste em modo fixture (um "enviador falso" que só anota o que enviaria) antes do envio de verdade.

## Nunca
Mandar aviso a quem não deu permissão, guardar chave em arquivo, gravar o texto do aviso ou dado pessoal em `avisos_envios`, ou ligar o WhatsApp sem a conta da Meta que o Atlas abre com o dono.
