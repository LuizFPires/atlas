-- Atlas · o colocar no ar vai para a nuvem por padrão (Luiz, 19/12/2026 04h24: "Vamos deixar por default o colocar no ar com o
-- computador desligado. Não precisa ter o clique."). O computador deixa o pedido no estado 'nuvem': a função que entrega os
-- pedidos ao notebook (levar_pedidos_celular) só leva 'pendente' e 'entregue', então o notebook nunca faz; a nuvem do GitHub pega.
alter table celular_pedidos drop constraint if exists celular_pedidos_estado_check;
alter table celular_pedidos add constraint celular_pedidos_estado_check
  check (estado in ('pendente', 'entregue', 'feito', 'erro', 'nuvem'));
