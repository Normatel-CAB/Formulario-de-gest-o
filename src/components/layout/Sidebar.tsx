import { useEffect, useRef, useState, type ReactElement } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../../lib/cn'
import { useAuthStore } from '../../store/authStore'
import { useSettingsStore } from '../../store/settingsStore'
import { toast } from '../../store/toastStore'
import { PAPEL_LABELS, podeDecidirFicha, podeProgramar, type Papel, type Usuario } from '../../lib/types'
import { Logo } from '../ui/Logo'
import { BotaoInstalar } from '../pwa/InstalarApp'
import {
  ChevronIcon,
  CloseIcon,
  CollapseIcon,
  DashboardIcon,
  FormsIcon,
  HistoryIcon,
  LogoutIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
} from './navIcons'

interface NavChild {
  to: string
  label: string
  icon: (props: { className?: string }) => ReactElement
  roles?: Papel[]
  mostrar?: (usuario: Usuario) => boolean
}

interface NavGroup {
  key: string
  label: string
  icon: (props: { className?: string }) => ReactElement
  roles?: Papel[]
  to?: string
  children?: NavChild[]
}

const NAV: NavGroup[] = [
  { key: 'dashboard', to: '/dashboard', label: 'Dashboard', icon: DashboardIcon },
  {
    key: 'formularios',
    label: 'Formulários',
    icon: FormsIcon,
    children: [
      { to: '/novo', label: 'Nova Ficha', icon: PlusIcon, roles: ['administrador', 'operador'] },
      { to: '/historico', label: 'Histórico', icon: HistoryIcon },
      { to: '/aprovacoes', label: 'Aprovações', icon: ShieldIcon, mostrar: (u) => podeDecidirFicha(u) || podeProgramar(u) },
    ],
  },
  {
    key: 'administracao',
    label: 'Administração',
    icon: ShieldIcon,
    roles: ['administrador'],
    children: [
      { to: '/usuarios', label: 'Usuários', icon: UsersIcon },
      { to: '/administracao/cargos', label: 'Cargos', icon: ShieldIcon },
      { to: '/administracao/carteiras', label: 'Carteiras', icon: FormsIcon },
      { to: '/configuracoes', label: 'Configurações', icon: SettingsIcon },
    ],
  },
]

const COLLAPSE_STORAGE_KEY = 'gestao-integrada:sidebar-recolhida'

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/)
  const primeiras = partes.slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '')
  return primeiras.join('') || 'U'
}

export function Sidebar({ mobileOpen, setMobileOpen }: { mobileOpen: boolean; setMobileOpen: (v: boolean) => void }) {
  const usuario = useAuthStore((s) => s.usuario)
  const sair = useAuthStore((s) => s.sair)
  const setLogo = useSettingsStore((s) => s.setLogo)
  const location = useLocation()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)

  const [recolhida, setRecolhida] = useState(() => localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1')
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set())

  /**
   * Grupo em pré-visualização pelo mouse.
   *
   * O hover ADIANTA a abertura; o clique é quem fixa, e volta a valer quando o
   * cursor sai. No celular não existe hover, então a guarda de ponteiro fino
   * desliga tudo e o clique continua sendo o único caminho — é onde o app é
   * usado em obra.
   */
  const [emHover, setEmHover] = useState<string | null>(null)
  const [ponteiroFino, setPonteiroFino] = useState(false)
  const timerHover = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => {
    setPonteiroFino(window.matchMedia('(hover: hover) and (pointer: fine)').matches)
    return () => clearTimeout(timerHover.current)
  }, [])

  // 120ms para abrir ignora a passagem de raspão. 260ms para fechar evita o
  // menu sumir quando o cursor corta o canto descendo para um subitem.
  function aoEntrarNoGrupo(key: string) {
    if (!ponteiroFino || recolhida) return
    clearTimeout(timerHover.current)
    timerHover.current = setTimeout(() => setEmHover(key), 120)
  }

  function aoSairDoGrupo() {
    if (!ponteiroFino) return
    clearTimeout(timerHover.current)
    timerHover.current = setTimeout(() => setEmHover(null), 260)
  }

  const visiveis = NAV.filter((l) => !l.roles || (usuario && l.roles.includes(usuario.papel)))
  const podeEditarLogo = usuario?.papel === 'administrador'

  useEffect(() => {
    const abertos = new Set<string>()
    for (const item of visiveis) {
      if (item.children?.some((c) => location.pathname === c.to)) abertos.add(item.key)
    }
    setExpandidos((prev) => new Set([...prev, ...abertos]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  function alternarColapso() {
    setRecolhida((v) => {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, !v ? '1' : '0')
      return !v
    })
  }

  function alternarExpansao(key: string) {
    if (recolhida) {
      setRecolhida(false)
      localStorage.setItem(COLLAPSE_STORAGE_KEY, '0')
    }
    setExpandidos((prev) => {
      const novo = new Set(prev)
      if (novo.has(key)) novo.delete(key)
      else novo.add(key)
      return novo
    })
  }

  async function handleLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const dataUrl = await fileToDataUrl(file)
    await setLogo(dataUrl)
    toast({ variant: 'success', title: 'Logo atualizada com sucesso' })
  }

  function sairDoSistema() {
    sair()
    navigate('/login', { replace: true })
    toast({ variant: 'success', title: 'Sessão encerrada' })
  }

  function renderNav(compacta: boolean) {
    return (
      <ul className="space-y-0.5 px-2">
        {visiveis.map((item) => {
          const Icon = item.icon
          const temFilhos = Boolean(item.children?.length)
          const expandido = emHover === item.key || expandidos.has(item.key)
          const filhosVisiveis = item.children?.filter((c) => usuario && (!c.roles || c.roles.includes(usuario.papel)) && (!c.mostrar || c.mostrar(usuario))) ?? []
          const ativo =
            (item.to && location.pathname === item.to) || filhosVisiveis.some((c) => location.pathname === c.to)

          // O grupo hospeda o anel de luz. `--beam-fill` precisa ser a cor
          // OPACA da sidebar: `--sidebar-bg` é translúcida e deixaria o
          // degradê vazar por dentro do miolo.
          const hospedaAnel = temFilhos && !compacta && ponteiroFino

          return (
            <li
              key={item.key}
              className={cn('relative rounded-md', hospedaAnel && 'beam-host')}
              style={hospedaAnel ? ({ '--beam-fill': 'var(--sidebar-solid)' } as React.CSSProperties) : undefined}
              onMouseEnter={temFilhos ? () => aoEntrarNoGrupo(item.key) : undefined}
              onMouseLeave={temFilhos ? aoSairDoGrupo : undefined}
            >
              {hospedaAnel && <span className="beam" aria-hidden />}
              <div className={cn(hospedaAnel && 'beam-content')}>
              {item.to && !temFilhos ? (
                <NavLink
                  to={item.to}
                  end
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center gap-2.5 rounded-md px-2.5 py-2.5 text-[12.5px] font-medium transition-all duration-200 ease-smooth',
                      compacta && 'justify-center px-0',
                      isActive
                        ? 'bg-gradient-to-r from-brand to-[#3D9142] font-semibold text-white shadow-brand-sm ring-1 ring-inset ring-white/10'
                        : 'text-txt-dim hover:translate-x-0.5 hover:bg-surface-2 hover:text-txt',
                    )
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!compacta && <span className="truncate">{item.label}</span>}
                  {compacta && (
                    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-hairline bg-surface-solid px-2.5 py-1.5 text-[11.5px] font-medium text-txt opacity-0 shadow-glass transition-opacity duration-150 group-hover:opacity-100">
                      {item.label}
                    </span>
                  )}
                </NavLink>
              ) : (
                <button
                  type="button"
                  onClick={() => alternarExpansao(item.key)}
                  aria-expanded={expandido}
                  className={cn(
                    'group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2.5 text-[12.5px] font-semibold transition-colors duration-200',
                    compacta && 'justify-center px-0',
                    ativo ? 'bg-surface-2 text-txt' : 'text-txt-dim hover:bg-surface-2 hover:text-txt',
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!compacta && (
                    <>
                      <span className="flex-1 truncate text-left">{item.label}</span>
                      <ChevronIcon className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-200', expandido && 'rotate-90')} />
                    </>
                  )}
                  {compacta && (
                    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-hairline bg-surface-solid px-2.5 py-1.5 text-[11.5px] font-medium text-txt opacity-0 shadow-glass transition-opacity duration-150 group-hover:opacity-100">
                      {item.label}
                    </span>
                  )}
                </button>
              )}

              {temFilhos && !compacta && (
                <div
                  className={cn(
                    'grid overflow-hidden transition-[grid-template-rows] duration-200 ease-out',
                    expandido ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
                  )}
                >
                  <ul className={cn('ml-3.5 min-h-0 space-y-0.5 border-l border-hairline pl-3 transition-[padding] duration-200', expandido ? 'py-1' : 'border-transparent py-0')}>
                    {filhosVisiveis.map((child) => {
                      const ChildIcon = child.icon
                      return (
                        <li key={child.to}>
                          <NavLink
                            to={child.to}
                            className={({ isActive }) =>
                              cn(
                                'relative flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[12.5px] transition-all duration-200',
                                isActive
                                  ? 'bg-gradient-to-r from-brand to-[#3D9142] font-semibold text-white shadow-brand-sm ring-1 ring-inset ring-white/10'
                                  : 'text-txt-dim hover:translate-x-0.5 hover:bg-surface-2 hover:text-txt',
                              )
                            }
                          >
                            <ChildIcon className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{child.label}</span>
                          </NavLink>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
              </div>
            </li>
          )
        })}
      </ul>
    )
  }

  function renderFooter(compacta: boolean) {
    if (!usuario) return null
    const linha = cn(
      'group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[12.5px] transition-colors duration-200',
      compacta && 'justify-center px-0',
    )
    return (
      <div className="mt-auto grid gap-1 border-t border-hairline px-2 pt-3 pb-2">
        <div className={cn('flex items-center gap-2.5 px-2.5 py-1.5', compacta && 'justify-center px-0')}>
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-gradient-to-br from-viz-teal to-brand text-[11px] font-bold text-[#06210B]">
            {iniciais(usuario.nome)}
          </span>
          {!compacta && (
            <div className="min-w-0">
              <b className="block truncate text-[12px] font-semibold text-txt">{usuario.nome}</b>
              <span className="block truncate text-[10.5px] text-txt-faint">{usuario.cargoNome || PAPEL_LABELS[usuario.papel]}</span>
            </div>
          )}
        </div>
        {!compacta && <BotaoInstalar className="mx-2.5 justify-self-start" />}
        <NavLink
          to="/perfil"
          title="Meu perfil"
          className={({ isActive }) => cn(linha, isActive ? 'text-txt' : 'text-txt-dim', 'hover:bg-surface-2 hover:text-txt')}
        >
          <UserIcon className="h-[15px] w-[15px] shrink-0" />
          {!compacta && 'Meu perfil'}
        </NavLink>
        <button type="button" onClick={sairDoSistema} title="Sair" className={cn(linha, 'text-txt-dim hover:bg-viz-red/10 hover:text-viz-red')}>
          <LogoutIcon className="h-[15px] w-[15px] shrink-0" />
          {!compacta && 'Sair'}
        </button>
      </div>
    )
  }

  function renderMarca(compacta: boolean) {
    return (
      <div className={cn('flex items-center gap-3 px-2 pb-4 pt-1.5', compacta && 'justify-center px-0')}>
        <div className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-md border border-hairline bg-surface-2">
          <Logo className="h-[26px] w-[26px]" />
        </div>
        {!compacta && (
          <div className="min-w-0">
            <strong className="block truncate text-[14px] font-semibold tracking-[0.01em] text-txt">Normatel</strong>
            <span className="block text-[10.5px] uppercase tracking-[0.09em] text-txt-dim">Avaliação de serviços</span>
          </div>
        )}
      </div>
    )
  }

  function renderLogo(compacta: boolean) {
    return (
      <div className="relative shrink-0 px-1.5 pt-3">
        <button
          type="button"
          onClick={() => podeEditarLogo && inputRef.current?.click()}
          className={cn('group relative block w-full text-left', !podeEditarLogo && 'cursor-default')}
          title={podeEditarLogo ? 'Clique para alterar a logo da empresa' : 'Logo da empresa'}
        >
          {renderMarca(compacta)}
          {podeEditarLogo && (
            <span className="absolute left-2 top-1.5 hidden h-[38px] w-[38px] items-center justify-center rounded-md bg-black/60 text-[8px] font-medium text-white group-hover:flex">
              Alterar
            </span>
          )}
        </button>
        {podeEditarLogo && <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleLogo} />}
      </div>
    )
  }

  function rotuloSecao(compacta: boolean) {
    if (compacta) return null
    return <div className="px-4.5 pb-1.5 pt-1 text-[9.5px] font-bold uppercase tracking-[0.14em] text-txt-faint">Ficha de avaliação</div>
  }

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 animate-fade-in" onClick={() => setMobileOpen(false)} />
          <aside className="safe-top safe-bottom animate-slide-up absolute inset-y-0 left-0 flex w-[268px] flex-col border-r border-hairline shadow-glass" style={{ background: 'var(--sidebar-solid)' }}>
            <div className="relative shrink-0 px-1.5 pt-3">
              {renderMarca(false)}
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="tap-target absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md border border-hairline bg-surface-2 text-txt-dim hover:text-txt"
                aria-label="Fechar menu"
              >
                <CloseIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto pb-3" aria-label="Navegação principal">
              {rotuloSecao(false)}
              {renderNav(false)}
            </nav>
            {renderFooter(false)}
          </aside>
        </div>
      )}

      <aside
        className={cn(
          'safe-top safe-bottom relative z-40 hidden h-dvh shrink-0 flex-col border-r border-hairline transition-[width] duration-300 ease-smooth lg:flex',
          recolhida ? 'w-[4.5rem]' : 'w-[252px]',
        )}
        style={{ background: 'var(--sidebar-bg)' }}
        aria-label="Navegação principal"
      >
        {renderLogo(recolhida)}
        <nav className="flex-1 overflow-y-auto pb-3">
          {rotuloSecao(recolhida)}
          {renderNav(recolhida)}
        </nav>
        {renderFooter(recolhida)}
        <button
          type="button"
          onClick={alternarColapso}
          className="flex items-center justify-center gap-2 border-t border-hairline px-3 py-3 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-txt-faint transition-colors hover:bg-surface-2 hover:text-txt"
          aria-label={recolhida ? 'Expandir menu lateral' : 'Recolher menu lateral'}
        >
          <CollapseIcon className={cn('h-4 w-4 shrink-0 transition-transform duration-200', recolhida && 'rotate-180')} />
          {!recolhida && <span>Recolher menu</span>}
        </button>
      </aside>
    </>
  )
}
