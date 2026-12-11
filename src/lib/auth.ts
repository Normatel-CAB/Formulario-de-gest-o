import type { Papel, Usuario } from './types'
import { AcessoPendenteError, AcessoRejeitadoError, registrarAcesso } from './acesso'
import { nomeDoCargo, permissoesDoCargo } from './cargos'
import { PROJETOS_PADRAO } from './types'
import { supabase } from './supabase'
import { obterUsuarioPorEmail, obterUsuarioPorId, salvarCredencial, salvarUsuarioLocal } from './db'

const SESSAO_STORAGE_KEY = 'gestao-integrada:sessao-usuario-id'

/**
 * Contas que entram como administrador ao logar com a Microsoft.
 *
 * O papel de quem chega pela Microsoft é decidido aqui porque a base de usuários
 * vive no dispositivo (IndexedDB): sem esta lista, o primeiro acesso de cada
 * celular/navegador cairia como `visualizador` e não haveria ninguém com
 * permissão para promover a si mesmo. Para dar acesso de administrador a mais
 * alguém, acrescente o e-mail (em minúsculas) abaixo.
 */
export const EMAILS_ADMINISTRADORES = ['gabriel.cruz@normatel.com.br'] as const

export function ehEmailAdministrador(email: string) {
  return EMAILS_ADMINISTRADORES.includes(email.trim().toLowerCase() as (typeof EMAILS_ADMINISTRADORES)[number])
}

async function gerarSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function hashSenha(senha: string, salt: string) {
  const encoder = new TextEncoder()
  const data = encoder.encode(`${salt}:${senha}`)
  const buffer = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('')
}

export class AuthError extends Error {}

export interface DadosCadastro {
  nome: string
  email: string
  cpf: string
  matricula: string
  cargo: string
  projeto: string
  senha: string
}

export async function cadastrarUsuario(dados: DadosCadastro, papel: Papel = 'operador'): Promise<Usuario> {
  const existente = await obterUsuarioPorEmail(dados.email)
  if (existente) throw new AuthError('Já existe uma conta com este e-mail.')

  const id = crypto.randomUUID()
  const salt = await gerarSalt()
  const hash = await hashSenha(dados.senha, salt)
  const usuario: Usuario = {
    id,
    nome: dados.nome,
    email: dados.email.toLowerCase(),
    cpf: dados.cpf,
    matricula: dados.matricula,
    cargo: dados.cargo,
    permissoes: [],
    papel,
    projeto: dados.projeto,
    status: 'ativo',
    criadoEm: new Date().toISOString(),
  }
  await salvarUsuarioLocal(usuario)
  await salvarCredencial({ usuarioId: id, hash, salt })
  return usuario
}

/** Para onde a Microsoft devolve o navegador depois do consentimento.
    Precisa estar na lista de "Redirect URLs" do Supabase (Authentication →
    URL Configuration) e nas "Redirect URIs" do app no Azure. */
export function urlRetornoMicrosoft() {
  // A raiz é a ficha, que é o que a maioria vem fazer. Quem administra chega ao
  // painel pelo menu. Manter o retorno em "/" também evita depender de mais um
  // caminho na lista de Redirect URLs do Supabase.
  return `${window.location.origin}/`
}

export async function iniciarLoginMicrosoft(): Promise<void> {
  if (!supabase) {
    throw new AuthError(
      'Login com Microsoft indisponível: o arquivo .env com VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY não foi carregado.',
    )
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'azure',
    options: {
      redirectTo: urlRetornoMicrosoft(),
      // `offline_access` é o que garante o refresh token; sem ele a sessão
      // morre em minutos e o usuário é jogado de volta para o login.
      scopes: 'openid profile email offline_access',
      queryParams: { prompt: 'select_account' },
    },
  })
  if (error) throw new AuthError(traduzirErroOAuth(error.message))
}

/** Mensagens do provedor são em inglês e técnicas; aqui viram algo acionável. */
function traduzirErroOAuth(mensagem: string) {
  const m = mensagem.toLowerCase()
  if (m.includes('provider is not enabled')) {
    return 'O provedor Azure/Microsoft não está habilitado no Supabase. Ative-o em Authentication → Providers.'
  }
  if (m.includes('redirect') || m.includes('not allowed')) {
    return 'Este endereço não está autorizado a receber o retorno do login. Cadastre-o em Authentication → URL Configuration no Supabase.'
  }
  return mensagem
}

/** Erro devolvido pelo provedor na própria URL de retorno (?error=…). */
export function lerErroRetornoOAuth(): string | null {
  const busca = new URLSearchParams(window.location.search)
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const erro = busca.get('error_description') || busca.get('error') || hash.get('error_description') || hash.get('error')
  return erro ? traduzirErroOAuth(decodeURIComponent(erro.replace(/\+/g, ' '))) : null
}

/**
 * Reage ao término do login Microsoft.
 *
 * Não basta chamar getSession() uma vez na inicialização: quando o navegador
 * volta da Microsoft, o supabase-js ainda está trocando o código pela sessão.
 * Quem esperava só pelo getSession via a tela de login de novo. Aqui ficamos
 * ouvindo o SIGNED_IN e avisamos o app quando a sessão realmente existir.
 */
export interface ResultadoSessaoMicrosoft {
  usuario: Usuario | null
  erro?: unknown
}

export function observarSessaoMicrosoft(ao: (resultado: ResultadoSessaoMicrosoft) => void): () => void {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((evento) => {
    if (evento !== 'SIGNED_IN' && evento !== 'INITIAL_SESSION' && evento !== 'TOKEN_REFRESHED') return
    void sincronizarSessaoMicrosoft()
      .then((usuario) => ao({ usuario }))
      // O erro tem que subir: "aguardando aprovação" e "acesso recusado" chegam
      // por aqui, e engoli-los devolveria a pessoa ao login sem explicação.
      .catch((erro) => ao({ usuario: null, erro }))
  })
  return () => data.subscription.unsubscribe()
}

/**
 * Resolve o login Microsoft contra a fila de aprovação.
 *
 * O caminho é sempre o mesmo, sem cadastro manual: a conta autentica na
 * Microsoft, o app consulta a solicitação daquele e-mail e decide.
 *
 *  - não existe solicitação → abre uma pendente e barra o acesso
 *  - pendente               → barra o acesso (tela de espera)
 *  - rejeitado              → barra o acesso, com o motivo
 *  - aprovado               → cria/atualiza a conta local com o papel aprovado
 *
 * Os e-mails de `EMAILS_ADMINISTRADORES` passam direto: alguém precisa poder
 * entrar para aprovar o primeiro pedido.
 */
let sincronizacaoEmAndamento: Promise<Usuario | null> | null = null

// login com senha e o SIGNED_IN chegam juntos, e duas rodadas criavam o usuario local duas vezes (indice unico de e-mail)
export function sincronizarSessaoMicrosoft(): Promise<Usuario | null> {
  sincronizacaoEmAndamento ??= sincronizar().finally(() => {
    sincronizacaoEmAndamento = null
  })
  return sincronizacaoEmAndamento
}

async function sincronizar(): Promise<Usuario | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  const conta = data.session?.user
  const email = conta?.email?.toLowerCase()
  if (!email) return null

  const admin = ehEmailAdministrador(email)
  const meta = (conta?.user_metadata ?? {}) as Record<string, string>
  const nome = meta.name || meta.full_name || email.split('@')[0]

  let papelAprovado: Papel = 'visualizador'
  let projetoAprovado = PROJETOS_PADRAO[0] as string
  let cargoAprovado = 'visualizador'

  if (admin) {
    papelAprovado = 'administrador'
    cargoAprovado = 'administrador'
  } else {
    // Uma falha de rede aqui não pode virar "acesso liberado". Se não deu para
    // registrar, o login não passa.
    const acesso = await registrarAcesso(nome).catch(() => {
      throw new AuthError('Não foi possível verificar seu acesso agora. Tente novamente em instantes.')
    })

    if (!acesso) throw new AcessoPendenteError()
    if (acesso.status === 'pendente') throw new AcessoPendenteError()
    if (acesso.status === 'rejeitado') throw new AcessoRejeitadoError()

    papelAprovado = acesso.papel
    cargoAprovado = acesso.cargo || acesso.papel
    projetoAprovado = acesso.projeto || projetoAprovado
  }

  // As permissões vêm do cargo, no banco. Se a consulta falhar, a sessão
  // segue com a lista vazia: menos botão na tela é um erro seguro, e as
  // policies continuam valendo do lado de lá de qualquer jeito.
  const permissoes = await permissoesDoCargo(cargoAprovado).catch(() => [] as string[])
  const cargoNome = await nomeDoCargo(cargoAprovado)

  const existente = await obterUsuarioPorEmail(email)
  if (existente) {
    if (existente.status === 'inativo') throw new AuthError('Este usuário está desativado. Contate o administrador.')
    const atualizado: Usuario = {
      ...existente,
      // Cargo, papel e permissões vêm sempre da decisão gravada no banco, nunca
      // do que estava salvo no aparelho. Sem isso, promover alguém a Planejador
      // não teria efeito para quem já tinha entrado uma vez naquele navegador.
      papel: papelAprovado,
      cargo: cargoAprovado,
      cargoNome,
      permissoes,
      projeto: existente.projeto || projetoAprovado,
      ultimoAcesso: new Date().toISOString(),
    }
    await salvarUsuarioLocal(atualizado)
    return atualizado
  }

  const usuario: Usuario = {
    id: crypto.randomUUID(),
    nome,
    email,
    cpf: '',
    matricula: '',
    cargo: cargoAprovado,
    cargoNome,
    permissoes,
    papel: papelAprovado,
    projeto: projetoAprovado,
    status: 'ativo',
    criadoEm: new Date().toISOString(),
    ultimoAcesso: new Date().toISOString(),
  }
  await salvarUsuarioLocal(usuario)
  return usuario
}

export function iniciarSessao(usuarioId: string, lembrar = true) {
  const storage = lembrar ? localStorage : sessionStorage
  storage.setItem(SESSAO_STORAGE_KEY, usuarioId)
}

export function encerrarSessao() {
  localStorage.removeItem(SESSAO_STORAGE_KEY)
  sessionStorage.removeItem(SESSAO_STORAGE_KEY)
  // Sem isso a sessão do Supabase sobrevive ao logout e o próximo carregamento
  // reautentica o usuário sozinho pela conta Microsoft.
  void supabase?.auth.signOut()
}

export async function obterUsuarioDaSessao(): Promise<Usuario | null> {
  const id = localStorage.getItem(SESSAO_STORAGE_KEY) ?? sessionStorage.getItem(SESSAO_STORAGE_KEY)
  if (!id) return null
  const usuario = await obterUsuarioPorId(id)
  return usuario ?? null
}

/**
 * Login com e-mail e senha, pra quem não consegue entrar pela Microsoft.
 *
 * A senha nasce provisória, gerada pelo administrador em Usuários, e a pessoa
 * troca em Meu Perfil. Depois do login o caminho é o mesmo da Microsoft: o
 * SIGNED_IN chega no observarSessaoMicrosoft e a fila de acesso decide.
 */
export async function entrarComSenha(email: string, senha: string): Promise<void> {
  if (!supabase) throw new AuthError('Login indisponível: o Supabase não foi configurado.')
  const e = email.trim().toLowerCase()
  if (!e.includes('@') || !senha) throw new AuthError('Preencha o e-mail e a senha.')
  const { error } = await supabase.auth.signInWithPassword({ email: e, password: senha })
  if (!error) return
  const m = error.message
  if (/invalid/i.test(m)) throw new AuthError('E-mail ou senha errados. Sem senha ainda? Peça uma senha provisória ao administrador.')
  if (/not confirmed/i.test(m)) throw new AuthError('Esta conta ainda não foi confirmada. Peça uma senha provisória ao administrador.')
  if (/logins are disabled|provider is not enabled/i.test(m))
    throw new AuthError('O login com senha não está ligado no sistema. Avise o administrador (Supabase › Authentication › Email).')
  if (/rate|too many/i.test(m)) throw new AuthError('Muitas tentativas. Espere alguns minutos e tente de novo.')
  throw new AuthError(m)
}

/** Troca a senha da conta logada. O login pela Microsoft continua valendo. */
export async function trocarMinhaSenha(senha: string): Promise<void> {
  if (!supabase) throw new AuthError('Troca de senha indisponível: o Supabase não foi configurado.')
  if (senha.length < 8 || senha.length > 72) throw new AuthError('A senha precisa ter de 8 a 72 caracteres.')
  const { error } = await supabase.auth.updateUser({ password: senha })
  if (!error) return
  const m = error.message
  if (/reauth|recent/i.test(m)) throw new AuthError('Por segurança, saia e entre de novo antes de trocar a senha.')
  if (/same|different/i.test(m)) throw new AuthError('A senha nova precisa ser diferente da atual.')
  if (/weak|short|characters/i.test(m)) throw new AuthError('Senha fraca. Use letras e números, com pelo menos 8 caracteres.')
  throw new AuthError(m)
}

/** Pede à função da Vercel (api/senha-provisoria.ts) uma senha provisória pra conta. */
export async function gerarSenhaProvisoria(email: string): Promise<string> {
  if (!supabase) throw new AuthError('Indisponível sem o Supabase configurado.')
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new AuthError('Sua sessão expirou. Entre de novo.')
  let resposta: Response
  try {
    resposta = await fetch('/api/senha-provisoria', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ email }),
    })
  } catch {
    throw new AuthError('Sem conexão com o servidor. Tente de novo.')
  }
  const corpo = (await resposta.json().catch(() => ({}))) as { senha?: string; erro?: string }
  if (!resposta.ok || !corpo.senha) {
    throw new AuthError(corpo.erro || 'Não foi possível gerar a senha. No ambiente local isso só funciona com vercel dev.')
  }
  return corpo.senha
}
