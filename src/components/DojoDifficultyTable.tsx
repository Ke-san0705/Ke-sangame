import { useRef } from 'react'
import { algebraOptions, calculusOptions, geometryOptions } from '../lib/dojoGenreOptions'
import { dojoQuestionRange } from '../lib/dojoQuestionRanges'
import { domains, type DojoDomain } from '../lib/dojoQuestions'
import { defaultMode, levels, operations, type PlayMode } from '../lib/gameMode'

const levelKeys = Object.keys(levels).map(Number) as PlayMode['level'][]
const operationKeys = Object.keys(operations) as PlayMode['operation'][]

const columnsByDomain = {
  arithmetic: operationKeys.map((operation) => ({
    label: operation === 'mix' ? operations.mix.symbol : operations[operation].label,
    mode: { operation },
  })),
  geometry: geometryOptions.map(([geometryMode, label]) => ({ label, mode: { geometryMode } })),
  algebra: algebraOptions.map(([algebraMode, label]) => ({ label, mode: { algebraMode } })),
  calculus: calculusOptions.map(([calculusMode, label]) => ({ label, mode: { calculusMode } })),
} satisfies Record<DojoDomain, readonly { label: string; mode: Partial<PlayMode> }[]>

const domainKeys = Object.keys(domains) as DojoDomain[]

export function DojoDifficultyTable() {
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button type="button" className="dojo-difficulty-button" aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}>
        難易度表
      </button>
      <dialog ref={dialog} className="difficulty-info dojo-difficulty-table" aria-labelledby="dojo-difficulty-table-title">
        <header>
          <h2 id="dojo-difficulty-table-title">難易度表</h2>
          <button type="button" onClick={() => dialog.current?.close()}>閉じる</button>
        </header>
        {domainKeys.map((domain) => {
          const columns = columnsByDomain[domain]
          const captionId = `dojo-difficulty-${domain}`

          return (
            <div key={domain} className="dojo-difficulty-scroll" data-domain={domain}
              role="region" aria-labelledby={captionId} tabIndex={0}>
              <table>
                <caption id={captionId}>{domains[domain]}</caption>
                <thead>
                  <tr>
                    <th scope="col">レベル</th>
                    {columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {levelKeys.map((level) => (
                    <tr key={level}>
                      <th scope="row">Lv.{level}</th>
                      {columns.map(({ label, mode }) => (
                        <td key={label}>{dojoQuestionRange({ ...defaultMode, ...mode, domain, level })}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </dialog>
    </>
  )
}
