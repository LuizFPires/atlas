-- M96 (07/12/2026): o id com que o celular conhece a obra (nome da pasta ou o c… da obra nascida no celular), para o servidor
-- saber em qual repositório dar a partida na nuvem quando o celular pede e o computador está desligado.
alter table nuvem_obras add column if not exists obra_celular text check (obra_celular is null or obra_celular ~ '^[A-Za-z0-9_.-]{1,64}$');
create index if not exists nuvem_obras_obra_celular on nuvem_obras (licenca_id, obra_celular);
