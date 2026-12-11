import { useState } from 'react'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { gerarSenhaProvisoria } from '../../lib/auth'
import { toast } from '../../store/toastStore'

// gera a senha e mostra uma vez so, pra quem administra passar pra pessoa
export function SenhaProvisoria({ email, nome, disabled }: { email: string; nome: string; disabled?: boolean }) {
  const [confirmando, setConfirmando] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [senha, setSenha] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  async function gerar() {
    setGerando(true)
    try {
      setSenha(await gerarSenhaProvisoria(email))
      setConfirmando(false)
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Senha não foi gerada',
        description: err instanceof Error ? err.message : undefined,
      })
    } finally {
      setGerando(false)
    }
  }

  async function copiar() {
    if (!senha) return
    await navigator.clipboard.writeText(senha)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 1500)
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        disabled={disabled}
        title="Para quem não consegue entrar pela Microsoft"
        onClick={() => setConfirmando(true)}
      >
        Senha provisória
      </Button>

      <Dialog
        open={confirmando}
        onClose={() => setConfirmando(false)}
        title={`Senha provisória para ${nome}?`}
        description="A senha anterior, se existia, deixa de valer. O login pela Microsoft continua funcionando e ninguém é desconectado."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
            <Button loading={gerando} onClick={() => void gerar()}>
              Gerar senha
            </Button>
          </>
        }
      />

      <Dialog
        open={Boolean(senha)}
        onClose={() => setSenha(null)}
        title="Senha gerada"
        description={`Passe para ${nome} (${email}). Ela aparece só agora. A pessoa entra com o e-mail e essa senha e troca em Meu Perfil.`}
        footer={
          <Button variant="ghost" onClick={() => setSenha(null)}>
            Fechar
          </Button>
        }
      >
        <div className="flex items-center gap-2 rounded-md border border-brand/40 bg-brand/10 px-3 py-2.5">
          <code className="flex-1 select-all font-mono text-[16px] tracking-wider text-txt">{senha}</code>
          <Button size="sm" variant="outline" onClick={() => void copiar()}>
            {copiado ? 'Copiado' : 'Copiar'}
          </Button>
        </div>
      </Dialog>
    </>
  )
}
