import { EducationHome, EducationNav, type EducationTab } from './components/Education'
import { showSmash } from './lib/modeVisibility'
import { algebraOptions, calculusOptions, geometryOptions } from './lib/dojoGenreOptions'
import { standalone, useInstallGuide } from './lib/useInstallGuide'
import { dailyMode, finishDaily } from './lib/daily'
import { LearningScreen } from './components/LearningScreen'
import { ShareResultButton } from './components/ShareResultButton'
import type { PlayAbortReason } from './lib/usePlayAbort'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { useMenuNavigation } from './lib/useMenuNavigation'
import { readAutoConfirm, saveAutoConfirm } from './lib/autoConfirm'
import { AbortGameButton } from './components/AbortGameButton'
import { GameScreen, type GameResult } from './components/GameScreen'
import { RankingRegistration } from './components/RankingRegistration'
import { rankingConfigured, submitPlayRanking, type PlayRankingResult, type RankingMode, type SmashRankingStats } from './lib/ranking'
import { RankingScreen } from './components/RankingScreen'
import { ResultScreen } from './components/ResultScreen'
import { readPersonalBestCurve, savePersonalBest } from './lib/personalBest'
import { SetsunaScreen } from './components/SetsunaScreen'
import { defaultSetsunaDifficulty } from './lib/setsunaConfig'
import { TopScreen } from './components/TopScreen'
import {
  defaultMode, operations, readGamePresentation, saveGamePresentation, type GameMode, type PlayMode,
} from './lib/gameMode'
import { createSoundEffects, readMuted, readVolume, saveMuted, saveVolume } from './lib/soundEffects'
import { readReplayRecords, saveHuntResult } from './lib/replayRecords'
import { domains, dojoQuestionGenerators, type DojoDomain } from './lib/dojoQuestions'
import { defaultScoreAttackLevel, getScoreAttackDay, scoreAttackRules } from './lib/scoreAttack'
import type { QuestionMode } from './lib/question-generator'

const questionModes = {
  add: 'addition',
  subtract: 'subtraction',
  multiply: 'multiplication',
  divide: 'division',
  mix: 'mix',
} satisfies Record<GameMode['operation'], QuestionMode>

type Screen =
  | { name: 'top' | 'genre' | 'learning'; diagnose?: boolean }
  | { name: 'setup'; abortReason?: PlayAbortReason }
  | { name: 'setsuna'; attempt: number; rematch: boolean }
  | { name: 'game'; mode: PlayMode; skipCountdown: boolean; daily: boolean; bestCurve?: number[]; scoreAttackDay?: string }
  | { name: 'result'; mode: PlayMode; result: GameResult; daily?: ReturnType<typeof finishDaily>; personalBest?: ReturnType<typeof savePersonalBest>; playedOnline: boolean; scoreAttackDay?: string }
  | { name: 'huntResult'; mode: PlayMode; koCount: number; stats: SmashRankingStats }

type RankingView = { mode: RankingMode; scoreAttackDomain?: DojoDomain; scoreAttackLevel?: PlayMode['level'] }

function subscribeOnline(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

const isOnline = () => navigator.onLine

export function App({ visitCount }: { visitCount?: Promise<number | null> }) {
  const [visitors, setVisitors] = useState<number | null>(null)
  useEffect(() => {
    void visitCount?.then(setVisitors)
  }, [visitCount])

  const [autoConfirm, setAutoConfirm] = useState(readAutoConfirm)
  const [muted, setMuted] = useState(readMuted)
  const [volume, setVolume] = useState(readVolume)
  const [sound] = useState(() => createSoundEffects(volume))
  useEffect(() => sound.dispose, [sound])

  const playPanel = useRef<HTMLDivElement>(null)
  const [appMode] = useState(standalone)
  const installGuide = useInstallGuide()
  const [presentation, setPresentation] = useState(() => {
    const saved = readGamePresentation()
    return !showSmash && saved === 'monster' ? 'calculation' : saved
  })
  const [setsunaDifficulty, setSetsunaDifficulty] = useState(defaultSetsunaDifficulty)
  const [scoreAttackLevel, setScoreAttackLevel] = useState(defaultScoreAttackLevel)
  const [mode, setMode] = useState<PlayMode>(defaultMode)
  const [screen, setScreen] = useState<Screen>({ name: 'top' })
  useLayoutEffect(() => {
    if (screen.name === 'game') playPanel.current?.scrollIntoView?.({ block: 'start' })
  }, [screen])
  const [ranking, setRanking] = useState<RankingView | null>(null)
  const rankingOrigin = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (!ranking && rankingOrigin.current) {
      rankingOrigin.current.focus()
      rankingOrigin.current = null
    }
  }, [ranking])

  const openRanking = (view: RankingView) => {
    rankingOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setRanking(view)
  }

  const online = useSyncExternalStore(subscribeOnline, isOnline)
  const playedOnline = useRef(false)
  useEffect(() => {
    const markOffline = () => { playedOnline.current = false }
    window.addEventListener('offline', markOffline)
    return () => window.removeEventListener('offline', markOffline)
  }, [])

  const startGame = (gameMode: PlayMode, skipCountdown = false, dailyDay?: string) => {
    if (!dojoQuestionGenerators[gameMode.domain ?? 'arithmetic']) return
    if (!muted) sound.unlock()
    playedOnline.current = isOnline()
    setScreen({
      name: 'game', mode: gameMode, skipCountdown, daily: !!dailyDay,
      bestCurve: dailyDay || presentation === 'monster' ? undefined : readPersonalBestCurve(gameMode),
      scoreAttackDay: gameMode.scoreAttack ? dailyDay ?? getScoreAttackDay() : undefined,
    })
  }
  const scoreAttackMode = { ...scoreAttackRules, domain: mode.domain, level: scoreAttackLevel }
  const hasGenreStep = presentation === 'monster'
  const goBack = () => setScreen({ name: 'top' })
  const activeTab = appMode && (screen.name === 'top' || screen.name === 'learning'
    ? screen.name : screen.name === 'setup' && presentation !== 'monster' && presentation)

  function selectTab(tab: EducationTab) {
    if (tab === 'top' || tab === 'learning') setScreen({ name: tab })
    else {
      setPresentation(tab)
      setScreen({ name: 'setup' })
    }
  }

  const abortGame = (abortReason?: PlayAbortReason) => {
    sound.play('silence')
    if (screen.name === 'game' && screen.daily) return goBack()
    setScreen({ name: 'setup', abortReason })
  }
  // Unmount gameplay and clear its timers before another blur or visibilitychange can arrive.
  const abortActivePlay = (reason: PlayAbortReason) => flushSync(() => abortGame(reason))
  const huntResultMenu = useMenuNavigation({
    onRanking: () => openRanking({ mode: 'smash' }),
    initial: '.result-replay', defaultEnter: true, enabled: screen.name === 'huntResult', onBack: goBack,
  })

  const startSetsuna = (attempt = 0, rematch = false) => {
    if (!muted) sound.unlock()
    setScreen({ name: 'setsuna', attempt, rematch })
  }

  const renderPlayRegistration = (result: PlayRankingResult) =>
    rankingConfigured() ? (
      <RankingRegistration
        submit={(nickname) => submitPlayRanking(result, nickname)}
        online={online}
        onViewRanking={() => openRanking({ mode: result.mode })}
      />
    ) : null

  return (
    <>
      <div hidden={ranking !== null} className={activeTab ? 'education-shell' : undefined}>
        {renderScreen()}
        {activeTab && <EducationNav active={activeTab} select={selectTab} />}
      </div>
      {ranking && (
        <RankingScreen
          initialMode={ranking.mode}
          initialScoreAttackDomain={ranking.scoreAttackDomain}
          initialScoreAttackLevel={ranking.scoreAttackLevel}
          online={online}
          onKeyboardBack={() => setRanking(null)}
          onBack={() => {
            rankingOrigin.current = null
            setRanking(null)
            goBack()
          }}
        />
      )}
    </>
  )

  function renderScreen() {
    if (activeTab === 'top') return <EducationHome diagnose={screen.name === 'top' && screen.diagnose} onRanking={() => openRanking({ mode: 'smash' })} />
    if (screen.name === 'learning') return <LearningScreen onBack={goBack}
      diagnose={appMode ? () => setScreen({ name: 'top', diagnose: true }) : undefined} />
    if (screen.name === 'setsuna') {
      return (
        <SetsunaScreen
          key={screen.attempt}
          onRanking={() => openRanking({ mode: 'setsuna' })}
          difficulty={setsunaDifficulty}
          onBack={goBack}
          onAbort={() => abortGame()}
          onPlayAbort={abortActivePlay}
          rematch={screen.rematch}
          renderRanking={(score, stats) => renderPlayRegistration({ mode: 'setsuna', score, stats })}
          onReplay={() => startSetsuna(screen.attempt + 1, screen.rematch)}
          autoConfirm={autoConfirm}
          onSound={muted ? undefined : sound.play}
        />
      )
    }

    if (screen.name === 'game') {
      const gameMode = screen.mode
      const game = (
        <div className="game-with-abort">
          <AbortGameButton onAbort={() => abortGame()} />
          <GameScreen
            daily={screen.daily}
            showMonsterBattle={!screen.daily && presentation === 'monster'}
            domain={gameMode.domain}
            scoreAttackDay={screen.scoreAttackDay}
            geometryMode={gameMode.geometryMode}
            algebraMode={gameMode.algebraMode}
            calculusMode={gameMode.calculusMode}
            level={gameMode.level}
            mode={questionModes[gameMode.operation]}
            duration={gameMode.duration}
            skipCountdown={screen.skipCountdown}
            bestCurve={screen.bestCurve}
            autoConfirm={autoConfirm}
            onSound={muted ? undefined : sound.play}
            onPlayAbort={abortActivePlay}
            onFinish={(result) => {
              if (result.huntKoCount !== undefined && result.smashRankingStats) {
                saveHuntResult(result.huntKoCount)
                setScreen({ name: 'huntResult', mode: gameMode, koCount: result.huntKoCount, stats: result.smashRankingStats })
                return
              }
              const daily = screen.daily && screen.scoreAttackDay ? finishDaily(screen.scoreAttackDay, result.score) : undefined
              const personalBest = daily ? undefined : savePersonalBest(
                gameMode, result.score, result.paceCurve,
              )
              setScreen({
                name: 'result', mode: gameMode, result, personalBest, daily,
                scoreAttackDay: screen.scoreAttackDay,
                playedOnline: playedOnline.current && isOnline(),
              })
            }}
          />
        </div>
      )
      return !screen.daily && presentation === 'calculation' ? renderDojo(gameMode, game) : game
    }

    if (screen.name === 'huntResult') {
      return (
        <main ref={huntResultMenu} className="result-screen" data-mode="monster">
          <h1>{screen.koCount.toLocaleString('ja-JP')}体撃破しました</h1>
          <div className="result-actions">
            <button type="button" className="result-replay" onClick={() => startGame(screen.mode, true)}>もう1回</button>
            <button type="button" className="result-back" onClick={goBack}>モード選択に戻る</button>
            <ShareResultButton mode="monster" score={screen.koCount + '体撃破'} />
          </div>
          {renderPlayRegistration({ mode: 'smash', score: screen.koCount, stats: screen.stats })}
        </main>
      )
    }

    if (screen.name === 'result') {
      return (
        <ResultScreen
          result={screen.result}
          personalBest={screen.personalBest}
          daily={screen.daily}
          mode={screen.mode}
          scoreAttackDay={screen.scoreAttackDay}
          playedOnline={screen.playedOnline}
          online={online}
          onViewRanking={() => openRanking({
            mode: 'scoreAttack', scoreAttackDomain: screen.mode.domain, scoreAttackLevel: screen.mode.level,
          })}
          onReplay={() => startGame(screen.mode, true, screen.daily ? screen.scoreAttackDay : undefined)}
          onBack={goBack}
        />
      )
    }

    if (screen.name === 'setup' && presentation === 'calculation') return renderDojo(mode)
    return renderMenu()
  }

  function renderDojo(settings: PlayMode, game?: React.ReactNode) {
    const domain = settings.domain ?? 'arithmetic'
    const kind = domain === 'geometry' ? geometryOptions.find(([key]) => key === settings.geometryMode)?.[1]
      : domain === 'algebra' ? algebraOptions.find(([key]) => key === settings.algebraMode)?.[1]
      : domain === 'calculus' ? calculusOptions.find(([key]) => key === settings.calculusMode)?.[1]
      : operations[settings.operation].label
    return (
      <div className="dojo-layout">
        {renderMenu()}
        <div ref={playPanel} className="dojo-play">
          <div className="dojo-summary">
            {domains[domain]}・{kind ?? 'MIX'}・Lv.{settings.level}・{settings.duration === 'accuracy' ? '正確' : settings.duration + '秒'}
          </div>
          {game ?? (dojoQuestionGenerators[domain] && (
            <GameScreen key={JSON.stringify(settings)} {...settings} mode={questionModes[settings.operation]}
              preview skipCountdown autoConfirm={autoConfirm} onFinish={() => {}} />
          ))}
        </div>
      </div>
    )
  }

  function renderMenu() {
    return (
      <TopScreen
        playing={screen.name === 'game'}
        installGuide={installGuide}
        onDaily={() => startGame(dailyMode, false, getScoreAttackDay())}
        visitors={visitors}
        mode={presentation === 'scoreAttack' ? scoreAttackMode : mode}
        replayRecords={readReplayRecords()}
        presentation={presentation}
        showSettings={screen.name !== 'top'}
        abortReason={screen.name === 'setup' ? screen.abortReason : undefined}
        chooseGenre={screen.name === 'genre'}
        onBack={() => {
          if (screen.name === 'setup' && hasGenreStep) setScreen({ name: 'genre' })
          else goBack()
        }}
        onDomainChange={(domain) => {
          if (presentation !== 'monster') setMode({ ...mode, domain })
          if (screen.name === 'genre') setScreen({ name: 'setup' })
        }}
        setsunaDifficulty={setsunaDifficulty}
        onSetsunaDifficultyChange={setSetsunaDifficulty}
        onSetsunaRematch={() => startSetsuna(0, true)}
        onPresentationChange={(selection) => {
          setPresentation(selection)
          saveGamePresentation(selection)
          setScreen(selection === 'monster' ? { name: 'genre' } : { name: 'setup' })
        }}
        volume={volume}
        onVolumeChange={(value) => {
          setVolume(value)
          sound.setVolume(value)
          saveVolume(value)
        }}
        autoConfirm={autoConfirm}
        onAutoConfirmChange={(enabled) => {
          setAutoConfirm(enabled)
          saveAutoConfirm(enabled)
        }}
        muted={muted}
        onToggleMute={() => {
          setMuted(!muted)
          saveMuted(!muted)
          if (!muted) sound.play('silence')
        }}
        onModeChange={presentation === 'scoreAttack' ? (selection) => setScoreAttackLevel(selection.level) : setMode}
        onStart={() => {
          if (presentation === 'setsuna') startSetsuna()
          else if (presentation === 'scoreAttack') startGame(scoreAttackMode)
          else startGame(presentation === 'monster' ? { ...mode, domain: 'arithmetic' } : mode)
        }}
        onLearning={() => setScreen({ name: 'learning' })}
        onRanking={() => openRanking({ mode: 'smash' })}
      />
    )
  }
}
