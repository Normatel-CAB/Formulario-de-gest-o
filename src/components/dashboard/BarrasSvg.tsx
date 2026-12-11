// barras verticais em svg puro, mesmo desenho do grafico do painel KPI do planejamento
const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 0 })

export function BarrasSvg({
  rotulos,
  series,
  altura = 220,
}: {
  rotulos: string[]
  series: { nome: string; cor: string; valores: number[] }[]
  altura?: number
}) {
  const W = 640
  const H = altura
  const pl = 34
  const pr = 10
  const pt = 14
  const pb = 26
  const iw = W - pl - pr
  const ih = H - pt - pb
  const n = Math.max(1, rotulos.length)
  const mx = Math.max(1, ...series.flatMap((s) => s.valores))
  const passo = Math.pow(10, Math.floor(Math.log10(mx)))
  const topo = Math.max(4, Math.ceil(mx / passo) * passo)
  const grupo = iw / n
  const bw = Math.min(28, (grupo * 0.62) / series.length)
  const y = (v: number) => pt + ih - (v / topo) * ih

  return (
    <figure className="w-full">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={series.map((s) => s.nome).join(' e ')}>
        <defs>
          {series.map((s, k) => (
            <linearGradient key={k} id={`barra-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.cor} stopOpacity="1" />
              <stop offset="1" stopColor={s.cor} stopOpacity="0.45" />
            </linearGradient>
          ))}
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={pl} x2={W - pr} y1={y(topo * f)} y2={y(topo * f)} stroke="var(--grid)" strokeDasharray="3 3" />
            <text x={pl - 6} y={y(topo * f) + 3} textAnchor="end" fontSize="10" fill="var(--txt-faint)" className="tabular">
              {fmt(topo * f)}
            </text>
          </g>
        ))}
        {rotulos.map((r, i) => (
          <g key={r + i}>
            {series.map((s, k) => {
              const v = s.valores[i] ?? 0
              const x = pl + grupo * i + (grupo - bw * series.length) / 2 + k * bw
              return (
                <g key={s.nome}>
                  <rect x={x} y={y(v)} width={Math.max(1, bw - 2)} height={Math.max(0, pt + ih - y(v))} rx="3" fill={`url(#barra-${k})`}>
                    <title>{`${r} · ${s.nome}: ${fmt(v)}`}</title>
                  </rect>
                  {v > 0 && (
                    <text x={x + (bw - 2) / 2} y={y(v) - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--txt-dim)" className="tabular">
                      {fmt(v)}
                    </text>
                  )}
                </g>
              )
            })}
            <text x={pl + grupo * (i + 0.5)} y={H - 8} textAnchor="middle" fontSize="10" fill="var(--txt-faint)">
              {r}
            </text>
          </g>
        ))}
      </svg>
      {series.length > 1 && (
        <figcaption className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1 text-[11px] text-txt-dim">
          {series.map((s) => (
            <span key={s.nome} className="inline-flex items-center gap-1.5">
              <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.cor }} />
              {s.nome}
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  )
}

// barra de proporcao que cresce atras da linha, com um brilho passando uma vez
export function BarraProporcao({ pct, cor, atraso = 0 }: { pct: number; cor: string; atraso?: number }) {
  return (
    <span
      aria-hidden
      className="barra-proporcao pointer-events-none absolute inset-y-0 left-0 rounded-[10px]"
      style={{
        width: `${Math.max(0, Math.min(100, pct))}%`,
        background: `linear-gradient(90deg, ${cor}40, ${cor}0D)`,
        animationDelay: `${atraso}ms`,
      }}
    />
  )
}
