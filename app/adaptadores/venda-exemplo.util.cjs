// SÓ PARA TESTES: um sistema mínimo que passa na conferência antes de abrir as vendas (venda-conferir.cjs).
'use strict'
function sistemaDeVendaDeExemplo(gateway = 'asaas') {
  return {
    'supabase/migrations/001.sql': "create table public.empresas (id uuid primary key, nome text);\ncreate table public.funcionarios (id uuid primary key, empresa_id uuid not null references public.empresas(id), nome text);\ncreate table public.planos (id text primary key, empresa_id uuid, preco_centavos int);\ninsert into public.planos (id, preco_centavos) values ('mensal', 4900), ('anual', 47000);",
    'src/App.tsx': "export const rotas = ['/vendas', '/termos', '/privacidade']\nexport function App() { return null }\n",
    'api/vendas/compra-teste.ts': 'export default function handler() {}\n',
    'api/vendas/webhook.ts': gateway === 'stripe' ? "const assinatura = req.headers['stripe-signature']\n" : "const token = req.headers['asaas-access-token']\n",
  }
}
module.exports = { sistemaDeVendaDeExemplo }
