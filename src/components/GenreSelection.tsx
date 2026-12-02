import { useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { domains, type DojoDomain } from '../lib/dojoQuestions'

const domainKeys = Object.keys(domains) as DojoDomain[]

const previews = {
  arithmetic: { description: '足し算・引き算・掛け算・割り算を練習します。', example: '12 ＋ 7 はいくつ？' },
  geometry: { description: '三角形や四角形、円の面積や立体の体積を求めます。', example: '底辺6 cm、高さ4 cmの三角形の面積は？' },
  algebra: { description: '1次方程式・2次方程式・連立方程式を解きます。', example: '2x ＋ 3 = 11 を満たす x は？' },
  calculus: { description: '微分や定積分を使って、値・接線の傾き・面積などを求めます。', example: 'f(x) = x² のとき、x = 2 における接線の傾きは？' },
} satisfies Record<DojoDomain, { description: string; example: string }>

type DomainListProps = {
  availableDomains?: readonly DojoDomain[]
  selected: DojoDomain
  preview?: DojoDomain
  onPreview?: (domain: DojoDomain) => void
  onSelect: (domain: DojoDomain, touch: boolean) => void
}

export function DomainList({ availableDomains = domainKeys, selected, preview, onPreview, onSelect }: DomainListProps) {
  // Some browsers still dispatch click as MouseEvent after a touch pointer event.
  const touchPointer = useRef(false)

  function select(domain: DojoDomain, event: MouseEvent<HTMLButtonElement>) {
    const native = event.nativeEvent
    const touch = ('pointerType' in native && native.pointerType === 'touch')
      || (event.detail > 0 && touchPointer.current)
    touchPointer.current = false
    onSelect(domain, touch)
  }

  return (
    <section className="domain-setup" aria-labelledby="dojo-domain">
      <h3 id="dojo-domain">分野</h3>
      <div className="domain-options" role="group" aria-labelledby="dojo-domain">
        {availableDomains.map((domain) => (
          <button
            key={domain}
            type="button"
            aria-pressed={selected === domain}
            data-preview={preview === domain}
            onPointerEnter={(event) => {
              if (event.pointerType === 'mouse') onPreview?.(domain)
            }}
            onPointerDown={(event) => { touchPointer.current = event.pointerType === 'touch' }}
            onPointerCancel={() => { touchPointer.current = false }}
            onFocus={(event) => {
              if (event.currentTarget.matches(':focus-visible')) onPreview?.(domain)
            }}
            onClick={(event) => select(domain, event)}
          >
            {domains[domain]}
          </button>
        ))}
      </div>
    </section>
  )
}

type GenreSelectionProps = {
  availableDomains?: readonly DojoDomain[]
  domain: DojoDomain
  onSelect: (domain: DojoDomain) => void
  children?: ReactNode
}

export function GenreSelection({ availableDomains, domain, onSelect, children }: GenreSelectionProps) {
  const [preview, setPreview] = useState<DojoDomain | null>(null)
  const [tapped, setTapped] = useState<DojoDomain | null>(null)
  const visibleDomain = preview ?? domain
  const { description, example } = previews[visibleDomain]

  return (
    <div className="genre-layout">
      <DomainList
        availableDomains={availableDomains}
        selected={domain}
        preview={visibleDomain}
        onPreview={(selection) => {
          setPreview(selection)
          setTapped(null)
        }}
        onSelect={(selection, touch) => {
          setPreview(selection)
          if (touch && tapped !== selection) {
            setTapped(selection)
            return
          }
          setTapped(null)
          onSelect(selection)
        }}
      />
      <div className="genre-details">
        <section className="genre-preview" aria-live="polite" aria-atomic="true">
          <h3>{domains[visibleDomain]}</h3>
          <p>{description}</p>
          <h4>問題例</h4>
          <p>{example}</p>
          {tapped && <p>同じ分野をもう一度タップして選択</p>}
        </section>
        {children}
      </div>
    </div>
  )
}
