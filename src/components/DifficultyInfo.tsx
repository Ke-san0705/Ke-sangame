import { useRef } from 'react'
import { levels, type PlayMode } from '../lib/gameMode'
import { domains } from '../lib/dojoQuestions'
import { dojoQuestionRange } from '../lib/dojoQuestionRanges'
import type { Level } from '../lib/question-generator'
import { basePointsByLevel, missPenalty } from '../lib/score'

const levelKeys = Object.keys(levels).map(Number) as Level[]

export function DifficultyInfo({ mode }: { mode: PlayMode }) {
  const title = '遊び方・出題範囲'
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <>
      <button
        type="button"
        className="difficulty-info-button"
        aria-haspopup="dialog"
        aria-label={title}
        onClick={() => dialog.current?.showModal()}
      >
        ？
      </button>
      <dialog ref={dialog} className="difficulty-info" aria-labelledby="difficulty-info-title">
        <header>
          <h2 id="difficulty-info-title">{title}</h2>
          <button type="button" onClick={() => dialog.current?.close()}>閉じる</button>
        </header>

        <section>
          <h3>{domains[mode.domain ?? 'arithmetic']} Lv.{mode.level} {levels[mode.level]}</h3>
          <p>{dojoQuestionRange(mode)}</p>
        </section>

        <h3>スコア計算</h3>
        <p>正解数 × 基本点 × 正確率係数 × コンボ係数を四捨五入し、ミス減点を引きます。</p>
        <dl>
          <dt>基本点</dt>
          <dd>{levelKeys.map((level) => `Lv.${level} ${basePointsByLevel[level]}点`).join(' ／ ')}</dd>
          <dt>正確率係数</dt>
          <dd>100%は1.2倍、90%以上100%未満は1.1倍、90%未満は1.0倍。</dd>
          <dt>コンボ係数</dt>
          <dd>最大コンボ0〜4は1.0倍。5コンボごとに＋0.1倍（上限1.5倍）。</dd>
          <dt>ミス減点</dt>
          <dd>不正解・パス1回につき{missPenalty}点。</dd>
        </dl>
      </dialog>
    </>
  )
}
