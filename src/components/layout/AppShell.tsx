import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { AppBackground } from './AppBackground'

// mesmo esqueleto do planejamento: sidebar fixa, topbar com a trilha e so o main rola
export function AppShell({ children }: { children: ReactNode }) {
  const [menuAberto, setMenuAberto] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  // o scroll agora e do main e nao da janela, entao trocar de tela precisa voltar pro topo na mao
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
    setMenuAberto(false)
  }, [pathname])

  return (
    <>
      <AppBackground />
      <div className="relative z-10 flex h-dvh overflow-hidden">
        <Sidebar mobileOpen={menuAberto} setMobileOpen={setMenuAberto} />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <Topbar abrirMenu={() => setMenuAberto(true)} />
          <main ref={mainRef} className="flex-1 overflow-y-auto px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-7">
            <div className="mx-auto max-w-6xl">{children}</div>
          </main>
        </div>
      </div>
    </>
  )
}
