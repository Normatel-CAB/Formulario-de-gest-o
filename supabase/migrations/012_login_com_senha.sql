-- ============================================================================
-- Migracao 012 - login com e-mail e senha sem abrir brecha no dominio
--
-- RODE DEPOIS DA 011.
--
-- POR QUE: com o provider Email ligado no Supabase, qualquer um pode chamar o
-- cadastro da API com um e-mail @normatel.com.br inventado. A registrar_acesso
-- aprovava pelo dominio sem perguntar como a pessoa entrou, entao essa conta
-- falsa caia direto como aprovada. Conta Microsoft prova que o e-mail e dela,
-- conta de senha nao.
--
-- AGORA: liberacao automatica por dominio so pra quem entrou pela Microsoft.
-- Conta de senha nova cai como pendente e alguem aprova na tela de Usuarios.
-- Quem ja tem acesso aprovado nao muda nada, entra com a senha provisoria que o
-- administrador gerou (ver api/senha-provisoria.ts).
--
-- Mesmo retorno da 008, entao create or replace basta, sem drop.
--
-- Respeite a nota de formato da migracao 002 ao editar: sem bloco DO, sem
-- ponto-e-virgula dentro de aspas-dolar, e sem ponto-e-virgula em comentario.
-- ============================================================================

create or replace function registrar_acesso(p_nome text default '')
returns table (status text, papel text, projeto text, cargo text)
language sql
security definer
set search_path = public
as $fn$
  insert into solicitacoes_acesso (email, nome, status, papel, cargo, projeto, "decididoEm", "decididoPor")
  select
    lower(auth.jwt() ->> 'email'),
    coalesce(nullif(trim(p_nome), ''), split_part(lower(auth.jwt() ->> 'email'), '@', 1)),
    case when d.dominio is null then 'pendente' else 'aprovado' end,
    coalesce(d.papel, 'visualizador'),
    coalesce(d.papel, 'visualizador'),
    '',
    case when d.dominio is null then null else now() end,
    case when d.dominio is null then null else 'liberacao automatica por dominio' end
  from (select lower(split_part(auth.jwt() ->> 'email', '@', 2)) as dom) e
  left join dominios_liberados d
    on lower(d.dominio) = e.dom
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'email'
  where nullif(auth.jwt() ->> 'email', '') is not null
  on conflict (lower(email)) do update
    set nome = coalesce(nullif(excluded.nome, ''), solicitacoes_acesso.nome)
  returning
    solicitacoes_acesso.status,
    solicitacoes_acesso.papel,
    solicitacoes_acesso.projeto,
    coalesce(solicitacoes_acesso.cargo, solicitacoes_acesso.papel)
$fn$;

grant execute on function registrar_acesso(text) to authenticated;
