import { randomInt } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

// Senha provisória pra quem não consegue entrar pela Microsoft. Roda na Vercel
// porque criar conta e trocar senha de outra pessoa exige a chave service_role,
// e ela não pode ir pro navegador. Não derruba a sessão de ninguém: o login pela
// Microsoft da mesma pessoa continua valendo.

// sem letras que confundem (0/O, 1/l/I)
const LETRAS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'

function gerarSenha() {
  let s = ''
  for (let i = 0; i < 10; i++) s += LETRAS[randomInt(LETRAS.length)]
  return s
}

function resposta(status: number, corpo: Record<string, unknown>) {
  return Response.json(corpo, { status })
}

const SEM_SESSAO = { auth: { persistSession: false, autoRefreshToken: false } }

export async function POST(request: Request): Promise<Response> {
  const url = process.env.VITE_SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY
  const servico = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon) return resposta(500, { erro: 'Faltam VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nas variáveis da Vercel.' })
  if (!servico) return resposta(500, { erro: 'Falta SUPABASE_SERVICE_ROLE_KEY nas variáveis da Vercel.' })

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return resposta(401, { erro: 'Entre de novo para gerar a senha.' })

  // quem pede responde pelas regras do banco com o proprio login, igual no app
  const comoQuemPede = createClient(url, anon, { ...SEM_SESSAO, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: quem, error: erroQuem } = await comoQuemPede.auth.getUser(token)
  if (erroQuem || !quem.user?.email) return resposta(401, { erro: 'Sessão expirada. Entre de novo.' })
  const { data: podeGerir } = await comoQuemPede.rpc('tem_permissao', { p_permissao: 'usuarios.editar' })
  if (podeGerir !== true) return resposta(403, { erro: 'Só quem pode editar usuários gera senha.' })

  let corpo: { email?: unknown }
  try {
    corpo = (await request.json()) as { email?: unknown }
  } catch {
    return resposta(400, { erro: 'Pedido inválido.' })
  }
  const email = String(corpo.email ?? '').trim().toLowerCase()
  if (!email.includes('@') || email.length > 200) return resposta(400, { erro: 'E-mail inválido.' })

  const admin = createClient(url, servico, SEM_SESSAO)

  // senha nao libera nada sozinha: sem acesso aprovado a pessoa cairia na fila
  const { data: acesso } = await admin.from('solicitacoes_acesso').select('status,nome').eq('email', email).maybeSingle()
  if (!acesso || acesso.status !== 'aprovado') {
    return resposta(400, { erro: 'Essa pessoa ainda não tem acesso aprovado. Aprove antes de gerar a senha.' })
  }

  const { data: alvoEhAdmin } = await admin.from('administradores').select('email').eq('email', email).maybeSingle()
  if (alvoEhAdmin) {
    const { data: euSouAdmin } = await comoQuemPede.rpc('eh_administrador')
    if (euSouAdmin !== true) return resposta(403, { erro: 'Só um administrador troca a senha de outro administrador.' })
  }

  const senha = gerarSenha()
  const { error: erroCriar } = await admin.auth.admin.createUser({
    email,
    password: senha,
    email_confirm: true,
    user_metadata: { name: acesso.nome || undefined },
  })
  if (!erroCriar) return resposta(200, { senha, email })
  if (!/already|registered|exists/i.test(erroCriar.message)) return resposta(500, { erro: erroCriar.message })

  // ja tem conta (entrou pela Microsoft ou esqueceu a senha): troca a senha dela
  let id: string | undefined
  for (let pagina = 1; pagina <= 20 && !id; pagina++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pagina, perPage: 1000 })
    if (error) return resposta(500, { erro: error.message })
    id = data.users.find((u) => u.email?.toLowerCase() === email)?.id
    if (data.users.length < 1000) break
  }
  if (!id) return resposta(404, { erro: 'Conta não encontrada.' })
  const { error: erroTrocar } = await admin.auth.admin.updateUserById(id, { password: senha, email_confirm: true })
  if (erroTrocar) return resposta(500, { erro: erroTrocar.message })
  return resposta(200, { senha, email })
}
