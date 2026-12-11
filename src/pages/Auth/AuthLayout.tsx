import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ThemeToggle } from '../../components/theme/ThemeToggle'
import { AppBackground } from '../../components/layout/AppBackground'
import { Card } from '../../components/ui/Card'
import { Logo } from '../../components/ui/Logo'
import { useEntranceMotion } from '../../lib/motion'

// tela unica igual ao login do planejamento: fundo do app, marca em cima e o card no meio
export function AuthLayout({ children, title, subtitle }: { children: ReactNode; title: string; subtitle?: string }) {
  const { reduce } = useEntranceMotion()

  const rise = (delay = 0) => ({
    initial: reduce ? false : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: reduce ? 0 : 0.5, ease: 'easeOut' as const, delay },
  })

  return (
    <>
      <AppBackground />
      <div className="absolute right-5 top-5 z-[2]">
        <ThemeToggle />
      </div>
      <main className="relative z-[1] flex min-h-screen flex-col items-center justify-center px-6 py-16">
        <div className="w-full max-w-sm">
          <motion.div className="mb-8 flex flex-col items-center gap-3 text-center" {...rise()}>
            <div className="grid h-12 w-12 place-items-center rounded-md border border-hairline bg-surface-2">
              <Logo className="h-8 w-8 drop-shadow-[0_0_10px_var(--brand-glow)]" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-txt">Normatel · Engenharia</div>
              <div className="text-xs text-txt-dim">Ficha Técnica de Avaliação de Serviços</div>
            </div>
          </motion.div>

          <motion.div {...rise(0.1)}>
            <Card className="p-6 sm:p-8">
              <div className="text-center">
                <span className="chip">Avaliação de atividades</span>
                <h1 className="mt-3 text-xl font-semibold tracking-tight text-txt">{title}</h1>
                {subtitle && <p className="mt-1.5 text-sm text-txt-dim">{subtitle}</p>}
              </div>
              <div className="mt-6">{children}</div>
            </Card>
          </motion.div>

          <p className="mt-6 text-center text-xs text-txt-faint">Acesso restrito a colaboradores da Normatel.</p>
        </div>
      </main>
    </>
  )
}
