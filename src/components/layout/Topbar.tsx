import { motion } from 'framer-motion'
import { useLocation } from 'react-router-dom'
import { ThemeToggle } from '../theme/ThemeToggle'
import { useSyncState } from '../../hooks/useSyncState'
import { useEntranceMotion } from '../../lib/motion'
import { cn } from '../../lib/cn'
import { ChevronIcon, MenuIcon } from './navIcons'

const SECAO: Record<string, string> = {
  dashboard: 'Dashboard',
  novo: 'Nova ficha',
  historico: 'Histórico',
  formulario: 'Ficha',
  aprovacoes: 'Aprovações',
  perfil: 'Meu perfil',
  administracao: 'Administração',
  usuarios: 'Usuários',
  cargos: 'Cargos',
  permissoes: 'Permissões',
  carteiras: 'Carteiras',
  configuracoes: 'Configurações',
}

// id de ficha na url vira "Editar" ou some, nao faz sentido mostrar o uuid na trilha
function montarTrilha(caminho: string) {
  const partes = caminho.split('/').filter(Boolean)
  const trilha: string[] = []
  partes.forEach((p, i) => {
    if (SECAO[p]) trilha.push(SECAO[p])
    else if (partes[i - 1] === 'novo') trilha[trilha.length - 1] = 'Editar ficha'
  })
  return trilha.length ? trilha : ['Início']
}

export function Topbar({ abrirMenu }: { abrirMenu: () => void }) {
  const { pathname } = useLocation()
  const { reduce } = useEntranceMotion()
  const sync = useSyncState()
  const trilha = montarTrilha(pathname)

  const status = sync.online
    ? sync.syncing
      ? 'Sincronizando…'
      : sync.pending > 0
        ? `${sync.pending} pendente(s)`
        : 'Online'
    : 'Offline'

  return (
    <motion.header
      initial={reduce ? false : { opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reduce ? 0 : 0.5, ease: 'easeOut' }}
      className="no-print safe-top sticky top-0 z-30 flex items-center gap-2.5 border-b border-hairline px-4 pb-3 lg:gap-3 lg:px-6"
      style={{ background: 'var(--sidebar-bg)' }}
    >
      <button
        type="button"
        onClick={abrirMenu}
        aria-label="Abrir menu"
        className="tap-target grid h-9 w-9 shrink-0 place-items-center rounded-md border border-hairline bg-surface text-txt-dim transition-colors hover:text-txt lg:hidden"
      >
        <MenuIcon className="h-[17px] w-[17px]" />
      </button>
      <nav aria-label="Trilha de navegação" className="flex min-w-0 items-center gap-1.5">
        {trilha.map((c, i) => (
          <span key={`${c}-${i}`} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <ChevronIcon className="h-3.5 w-3.5 shrink-0 text-txt-faint" />}
            <span className={i === trilha.length - 1 ? 'truncate text-[13px] font-semibold text-txt' : 'truncate text-[13px] text-txt-dim'}>{c}</span>
          </span>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2.5">
        <span
          className="hidden items-center gap-2 rounded-md border border-hairline bg-surface px-2.5 py-1.5 text-[11.5px] text-txt-dim sm:inline-flex"
          title={status}
        >
          <span className={cn('h-2 w-2 shrink-0 rounded-full', sync.online ? 'animate-brand-pulse bg-brand' : 'bg-viz-amber')} />
          {status}
        </span>
        <span
          className={cn('h-2.5 w-2.5 shrink-0 rounded-full sm:hidden', sync.online ? 'animate-brand-pulse bg-brand' : 'bg-viz-amber')}
          title={status}
        />
        <ThemeToggle />
      </div>
    </motion.header>
  )
}
