import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { AuthLayout } from './AuthLayout'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Field'
import { useAuthStore } from '../../store/authStore'

/**
 * Entrada: conta Microsoft ou e-mail e senha.
 *
 * A senha é do Supabase Auth, a mesma conta em qualquer aparelho. Ela nasce
 * como senha provisória que o administrador gera em Usuários, pra quem não
 * consegue entrar pela Microsoft. As contas locais antigas (IndexedDB, uma por
 * navegador) não voltam.
 *
 * Quem não tem acesso ainda entra normalmente, gera a solicitação sozinho e cai
 * na tela de espera.
 */
export function Login() {
  const acesso = useAuthStore((s) => s.acesso)
  const usuario = useAuthStore((s) => s.usuario)
  const entrarComMicrosoft = useAuthStore((s) => s.entrarComMicrosoft)
  const entrarComSenha = useAuthStore((s) => s.entrarComSenha)

  const [carregando, setCarregando] = useState(false)
  const [entrandoComSenha, setEntrandoComSenha] = useState(false)
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')

  // Voltou ao login com um pedido em aberto: a tela de espera é o lugar certo.
  if (acesso) return <Navigate to="/acesso" replace />
  if (usuario) return <Navigate to="/" replace />

  async function onSenha(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    setEntrandoComSenha(true)
    try {
      await entrarComSenha(email, senha)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível entrar.')
    } finally {
      setEntrandoComSenha(false)
    }
  }

  async function onMicrosoft() {
    setErro('')
    setCarregando(true)
    try {
      await entrarComMicrosoft()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível entrar com a Microsoft.')
      setCarregando(false)
    }
  }

  return (
    <AuthLayout title="Bem-vindo de volta" subtitle="Fichas de avaliação, aprovações e programação dos serviços.">
      {erro && (
        <p
          className="mb-5 rounded-md border border-viz-red/25 bg-viz-red/10 px-3 py-2 text-[12.5px] text-viz-red"
          role="alert"
        >
          {erro}
        </p>
      )}

      <Button type="button" size="lg" className="h-12 w-full" onClick={onMicrosoft} disabled={carregando}>
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 21 21" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="9" height="9" fill="#F25022" />
          <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
          <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
          <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
        {carregando ? 'Redirecionando…' : 'Entrar com Microsoft'}
      </Button>

      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[0.1em] text-txt-faint">
        <span className="h-px flex-1 bg-hairline" />
        ou com senha
        <span className="h-px flex-1 bg-hairline" />
      </div>

      <form onSubmit={onSenha} className="space-y-2.5">
        <Input
          type="email"
          required
          autoComplete="username"
          placeholder="seu.email@normatel.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label="E-mail"
        />
        <Input
          type="password"
          required
          autoComplete="current-password"
          placeholder="Senha"
          value={senha}
          onChange={(e) => setSenha(e.target.value)}
          aria-label="Senha"
        />
        <Button type="submit" variant="outline" size="lg" className="h-11 w-full" loading={entrandoComSenha}>
          Entrar com e-mail e senha
        </Button>
      </form>

      <div className="mt-6 rounded-md border border-hairline bg-surface-2 px-3 py-3">
        <p className="text-[11.5px] leading-relaxed text-txt-dim">
          Pela Microsoft, e-mail <b className="font-semibold">@normatel.com.br</b> tem acesso liberado na
          hora. Sem senha ou esqueceu? Peça uma senha provisória ao administrador e troque em Meu Perfil.
        </p>
      </div>

      <p className="mt-5 text-center text-[11px] text-txt-faint">
        Preencher a ficha também é por aqui. Entre com a conta da Normatel para registrar e acompanhar
        os seus envios.
      </p>
    </AuthLayout>
  )
}
