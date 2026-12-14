import { GridSpotlight } from './GridSpotlight'

/**
 * Camadas de fundo do app: halos radiais + grade sutil que desaparece para baixo,
 * mais dois orbes desfocados. Tudo decorativo (pointer-events: none) e fixo,
 * então não interfere no scroll do conteúdo.
 *
 * O <GridSpotlight> é a única parte interativa: acende a grade ao redor do cursor.
 */
export function AppBackground() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0">
        <div
          className="absolute inset-0 transition-[background] duration-500"
          style={{
            background: `
              radial-gradient(900px 520px at 12% -8%,  var(--halo-1), transparent 62%),
              radial-gradient(800px 500px at 88% 4%,   var(--halo-2), transparent 60%),
              radial-gradient(1100px 700px at 60% 108%, var(--halo-3), transparent 66%),
              var(--bg)
            `,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `
              linear-gradient(var(--grid) 1px, transparent 1px),
              linear-gradient(90deg, var(--grid) 1px, transparent 1px)
            `,
            backgroundSize: '104px 104px',
            maskImage: 'linear-gradient(180deg, #000 0%, transparent 78%)',
            WebkitMaskImage: 'linear-gradient(180deg, #000 0%, transparent 78%)',
          }}
        />
      </div>

      {/* orbes em degrade radial e nao com blur(90px): o filtro gerava uma textura enorme
          e pesava em notebook e celular fraco. o desenho fica praticamente igual */}
      <div
        className="pointer-events-none fixed -top-[250px] left-[calc(10%-90px)] z-0 h-[640px] w-[640px] opacity-[0.16]"
        style={{ background: 'radial-gradient(circle, var(--brand) 0%, var(--brand) 22%, transparent 70%)' }}
        aria-hidden
      />
      <div
        className="pointer-events-none fixed top-[calc(33%-90px)] -right-[218px] z-0 h-[560px] w-[560px] opacity-[0.12]"
        style={{ background: 'radial-gradient(circle, var(--viz-teal) 0%, var(--viz-teal) 22%, transparent 70%)' }}
        aria-hidden
      />

      <GridSpotlight />
    </>
  )
}
