'use client';

import { useState, useEffect, useRef } from 'react';
import { useTamagotchi } from '@/hooks/useTamagotchi';
import { useSound } from '@/hooks/useSound';
import { CharacterDisplay } from '@/components/tamagotchi/CharacterDisplay';
import { EventLog } from '@/components/tamagotchi/EventLog';
import { NameDialog } from '@/components/tamagotchi/NameDialog';
import {
  getStatusMessage, getStageName, getAgeHours, formatAgeHours,
  getEvolutionInfo,
  SLEEP_HOURS, MIN_WEIGHT,
  type TamagotchiStatus,
} from '@/lib/tamagotchi';
import { CHARACTER_INFO } from '@/lib/characters';
import Link from 'next/link';

// ── 메뉴 시스템 ───────────────────────────────────────────
type MenuAction = 'FEED' | 'SNACK' | 'GAME' | 'HEAL' | 'CLEAN' | 'LIGHT' | 'SLEEP' | 'TRAIN';

const MENU_ITEMS: { action: MenuAction; icon: string; label: string }[] = [
  { action: 'FEED',  icon: '🍙', label: '밥'  },
  { action: 'SNACK', icon: '🍬', label: '간식' },
  { action: 'GAME',  icon: '🎮', label: '게임' },
  { action: 'HEAL',  icon: '💊', label: '치료' },
  { action: 'CLEAN', icon: '🧹', label: '청소' },
  { action: 'LIGHT', icon: '💡', label: '조명' },
  { action: 'SLEEP', icon: '💤', label: '수면' },
  { action: 'TRAIN', icon: '📚', label: '훈육' },
];

// ── LCD 팔레트 ─────────────────────────────────────────────
const LCD_BG    = '#8b956d';
const LCD_DARK  = '#0f380f';
const LCD_FRAME = '#1c1c0e';

// ── 미니게임 ──────────────────────────────────────────────
type GamePhase = 'idle' | 'countdown' | 'show' | 'wait' | 'feedback' | 'result';
interface GameState {
  phase: GamePhase; round: number; totalRounds: number;
  score: number; direction: 'L' | 'R' | null; lastCorrect: boolean | null;
}
const INIT_GAME: GameState = {
  phase: 'idle', round: 0, totalRounds: 5, score: 0, direction: null, lastCorrect: null,
};

// ── 하트 표시 ─────────────────────────────────────────────
function Hearts({ value, max = 4, full = '■', empty = '□' }: {
  value: number; max?: number; full?: string; empty?: string;
}) {
  const filled = Math.round(clamp(value, 0, 100) / 25);
  return (
    <span style={{ letterSpacing: 1 }}>
      {full.repeat(filled)}{empty.repeat(max - filled)}
    </span>
  );
}
function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

// ── 스탯 바 ───────────────────────────────────────────────
function StatBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'rgba(0,0,0,0.3)' }}>
      <div className="h-full rounded-full transition-all duration-500"
        style={{ width: `${Math.round(clamp(value, 0, 100))}%`, background: color }} />
    </div>
  );
}

// ── 미니게임 오버레이 ─────────────────────────────────────
function MiniGameOverlay({ game, onGuess }: { game: GameState; onGuess: (d: 'L' | 'R') => void }) {
  const { phase, round, totalRounds, score, direction, lastCorrect } = game;
  const content = () => {
    if (phase === 'countdown') return (
      <div className="flex flex-col items-center gap-2">
        <div style={{ fontSize: 20 }}>🎮</div>
        <div style={{ fontSize: 11, fontWeight: 'bold' }}>준비!</div>
        <div style={{ fontSize: 8, opacity: 0.7 }}>이동=◀ / 선택=▶</div>
      </div>
    );
    if (phase === 'show' || phase === 'wait') return (
      <div className="flex flex-col items-center gap-1">
        <div style={{ fontSize: 8, opacity: 0.6 }}>{round + 1}/{totalRounds}</div>
        <div style={{ fontSize: 40, fontWeight: 'bold', opacity: phase === 'show' ? 1 : 0.2, transition: 'opacity 0.3s' }}>
          {direction === 'L' ? '◀' : '▶'}
        </div>
        <div style={{ fontSize: 8 }}>{phase === 'show' ? '빠르게 누르세요!' : '...'}</div>
      </div>
    );
    if (phase === 'feedback') return (
      <div className="flex flex-col items-center gap-1">
        <div style={{ fontSize: 26 }}>{lastCorrect ? '⭕' : '❌'}</div>
        <div style={{ fontSize: 9, fontWeight: 'bold' }}>{lastCorrect ? '정답!' : '틀렸어요!'}</div>
        <div style={{ fontSize: 8, opacity: 0.7 }}>점수: {score}</div>
      </div>
    );
    if (phase === 'result') {
      const won = score >= 3;
      return (
        <div className="flex flex-col items-center gap-1">
          <div style={{ fontSize: 20 }}>{won ? '🏆' : '😅'}</div>
          <div style={{ fontSize: 10, fontWeight: 'bold' }}>{won ? '게임 클리어!' : '게임 오버'}</div>
          <div style={{ fontSize: 9 }}>{score}/{totalRounds}점</div>
          {won && <div style={{ fontSize: 8, opacity: 0.8 }}>❤️+20 ⚖️-1</div>}
        </div>
      );
    }
    return null;
  };
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center z-10"
      style={{ background: LCD_BG, borderRadius: 6, color: LCD_DARK, fontFamily: 'monospace' }}>
      {phase !== 'result' && phase !== 'countdown' && (
        <div className="absolute top-2 left-0 right-0 flex justify-center gap-1">
          {Array.from({ length: totalRounds }).map((_, i) => (
            <div key={i} style={{
              width: 7, height: 7, borderRadius: '50%',
              background: i < score ? LCD_DARK : 'transparent',
              border: `1.5px solid ${LCD_DARK}`, opacity: i < round ? 1 : 0.4,
            }} />
          ))}
        </div>
      )}
      {content()}
      {(phase === 'show' || phase === 'wait') && (
        <div className="absolute bottom-2 left-0 right-0 flex justify-around" style={{ fontSize: 7, opacity: 0.5 }}>
          <span>이동=◀</span><span>선택=▶</span>
        </div>
      )}
    </div>
  );
}

// ── 수면 스케줄 레이블 ────────────────────────────────────
function sleepLabel(s: TamagotchiStatus): string {
  const sch = SLEEP_HOURS[s.id];
  if (!sch || s.stage === 'EGG' || s.stage === 'DEAD') return '';
  return `취침${sch.bed}:00 / 기상${sch.wake.toString().padStart(2,'0')}:00`;
}

// ── 진화 예측 ─────────────────────────────────────────────
function getPrediction(s: TamagotchiStatus): string | null {
  if (s.stage === 'TODDLER') {
    return s.careMistakes <= 2
      ? `타마치 (방치 ${s.careMistakes}회)`
      : `쿠치타마치 (방치 ${s.careMistakes}회)`;
  }
  if (s.stage === 'TEEN') {
    if (s.training === 0 && s.careMistakes <= 1) return '🎭 오야지치 (히든!)';
    if (s.id === 'TAMA') {
      if (s.training === 100 && s.careMistakes === 0) return '마메치 ★최상';
      if (s.training >= 75 && s.careMistakes <= 2)    return '긴지로치 ★우수';
      if (s.careMistakes <= 4)                         return '쿠치파치 ★보통';
      return '날롯치 ★하';
    } else {
      if (s.training >= 75) return '하시조치 ★우수';
      if (s.training >= 50) return '고조치 ★보통';
      return '날롯치 ★하';
    }
  }
  return null;
}

// ── LCD 메인 컨텐츠 ────────────────────────────────────────
function LcdContent({
  state, selectedMenu, tick, game, onGuess,
}: {
  state: TamagotchiStatus; selectedMenu: MenuAction | null;
  tick: number; game: GameState; onGuess: (d: 'L' | 'R') => void;
}) {
  const age     = getAgeHours(state, Date.now());
  const charInfo = CHARACTER_INFO[state.id];
  const blink   = tick % 2 === 0;

  const alertHunger  = state.hunger < 30 && blink;
  const alertSick    = state.isSick && blink;
  const alertSleeping = state.isSleeping;
  const alertPoop    = state.poopCount > 0 && blink;
  const alertLight   = state.lightOn && state.isSleeping && blink;
  const alertCall    = state.isCalling && blink;

  const showGame = game.phase !== 'idle';
  const minW = MIN_WEIGHT[state.id] ?? 10;
  const overweight = state.weight > minW + 20;

  // 훈육도 표시 (0~4 단계)
  const discLevel = Math.round(state.training / 25);

  // [Fix 1] 질병 사망 타이머 (24시간 중 경과 비율)
  const ILLNESS_DEATH_MS = 24 * 60 * 60 * 1000;
  const sickElapsed = state.isSick && state.sickStartAt > 0 ? Date.now() - state.sickStartAt : 0;
  const sickDangerPct = Math.min(100, (sickElapsed / ILLNESS_DEATH_MS) * 100);
  const sickIsCritical = sickDangerPct > 50;

  return (
    <div className="lcd-scanlines relative flex flex-col"
      style={{
        background: LCD_BG, borderRadius: 6, padding: '8px 10px 6px',
        minHeight: 210, fontFamily: 'monospace', color: LCD_DARK,
        imageRendering: 'pixelated', overflow: 'hidden',
      }}>
      {showGame && <MiniGameOverlay game={game} onGuess={onGuess} />}

      {/* 메뉴 아이콘 바 */}
      <div className="flex items-center justify-around mb-1" style={{ minHeight: 22 }}>
        {MENU_ITEMS.map(item => {
          const isSel = selectedMenu === item.action;
          const isAlert = item.action === 'TRAIN' && state.isCalling && blink;
          return (
            <div key={item.action} className="flex flex-col items-center"
              style={{
                opacity: selectedMenu ? (isSel ? 1 : 0.2) : (isAlert ? 1 : 0.4),
                transition: 'opacity 0.15s',
                filter: isAlert ? 'brightness(1.5)' : 'none',
              }}>
              <span style={{ fontSize: 12, lineHeight: 1 }}>{item.icon}</span>
              {isSel && <div style={{ width: 3, height: 3, background: LCD_DARK, borderRadius: '50%', marginTop: 1 }} />}
            </div>
          );
        })}
      </div>

      {/* 경고 아이콘 */}
      <div className="flex justify-between px-0.5 mb-1" style={{ fontSize: 10, minHeight: 14 }}>
        <span style={{ opacity: alertHunger ? 1 : 0 }}>🍙</span>
        <span style={{ opacity: alertSick ? 1 : 0 }}>💊</span>
        <span style={{ opacity: alertLight ? 1 : 0 }}>💡</span>
        <span style={{ opacity: alertSleeping ? 1 : 0 }}>💤</span>
        <span style={{ opacity: alertPoop ? 1 : 0 }}>💩</span>
        <span style={{ opacity: alertCall ? 1 : 0 }}>❗</span>
      </div>

      {/* 캐릭터 */}
      <div className="flex-1 flex flex-col items-center justify-center gap-0.5">
        <CharacterDisplay state={state} size={68} />
        {state.poopCount > 0 && (
          <div className="flex gap-0.5" style={{ fontSize: 10 }}>
            {'💩'.repeat(Math.min(state.poopCount, 4))}
          </div>
        )}
      </div>

      {/* 이름 / 나이 / 단계 */}
      <div className="text-center mt-1">
        <div style={{ fontSize: 12, fontWeight: 'bold', letterSpacing: '0.06em' }}>
          {state.name || '???'}
          <span style={{ fontSize: 9, marginLeft: 4, opacity: 0.65 }}>
            {charInfo ? charInfo.name : getStageName(state.stage)}
          </span>
        </div>
        <div style={{ fontSize: 8, opacity: 0.6, marginTop: 1 }}>
          {getStageName(state.stage)} · {formatAgeHours(age)} · {state.generation}세대
        </div>
      </div>

      {/* 스탯 바 */}
      <div className="mt-1.5 space-y-0.5 px-1">
        <div className="flex items-center gap-1">
          <span style={{ fontSize: 8, width: 12 }}>🍙</span>
          <StatBar value={state.hunger} color="#2d5a1b" />
        </div>
        <div className="flex items-center gap-1">
          <span style={{ fontSize: 8, width: 12 }}>❤️</span>
          <StatBar value={state.affection} color="#5a1b2d" />
        </div>
        {/* [Fix 1] 질병 사망 위험도 바 */}
        {state.isSick && sickElapsed > 0 && (
          <div className="flex items-center gap-1">
            <span style={{ fontSize: 8, width: 12 }}>💊</span>
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: 'rgba(0,0,0,0.3)' }}>
              <div className="h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${sickDangerPct}%`,
                  background: sickIsCritical ? '#cc2200' : '#cc7700',
                  animation: sickIsCritical ? 'pulse 0.8s infinite' : 'none',
                }} />
            </div>
            <span style={{ fontSize: 7, width: 20, textAlign: 'right', color: sickIsCritical ? '#cc2200' : LCD_DARK }}>
              {sickIsCritical ? '위험!' : `${Math.round(sickDangerPct)}%`}
            </span>
          </div>
        )}
      </div>

      {/* 하트 + 훈육 + 체중 */}
      <div className="flex items-center justify-between px-1 mt-1"
        style={{ fontSize: 8, opacity: 0.8 }}>
        <span title="배고픔 하트">
          <Hearts value={state.hunger} />
        </span>
        <span title="애정 하트" style={{ marginLeft: 2 }}>
          <Hearts value={state.affection} />
        </span>
        <span title="훈육도" style={{ marginLeft: 4, color: discLevel >= 3 ? LCD_DARK : '#6a7a5a' }}>
          {'▲'.repeat(discLevel)}{'△'.repeat(4 - discLevel)}
        </span>
        <span title="체중" style={{ marginLeft: 4, color: overweight ? '#8b1a00' : LCD_DARK }}>
          ⚖️{state.weight}
        </span>
      </div>

      {/* 상태 메시지 */}
      <div className="text-center mt-1 px-1"
        style={{ fontSize: 8, opacity: 0.85, lineHeight: 1.4, minHeight: 12 }}>
        {getStatusMessage(state)}
      </div>

      {/* 선택 메뉴 바 */}
      {selectedMenu && !showGame && (
        <div className="absolute inset-x-0 bottom-0 text-center"
          style={{ background: LCD_DARK, color: LCD_BG, fontSize: 9, padding: '2px 0' }}>
          {MENU_ITEMS.find(m => m.action === selectedMenu)?.icon}{' '}
          {MENU_ITEMS.find(m => m.action === selectedMenu)?.label}
          {' '}— 선택 실행 / 취소 닫기
        </div>
      )}
    </div>
  );
}

// ── 기기 버튼 ─────────────────────────────────────────────
function DeviceButton({ label, color, shadowColor, onClick, size = 44 }: {
  label: string; color: string; shadowColor: string; onClick: () => void; size?: number;
}) {
  return (
    <button onClick={onClick}
      className="device-btn flex items-center justify-center select-none"
      style={{
        width: size, height: size, borderRadius: '50%',
        background: color, border: `2px solid ${shadowColor}`,
        boxShadow: `0 4px 0 ${shadowColor}, 0 6px 10px rgba(0,0,0,0.35)`,
        color: 'white', fontSize: 10, fontWeight: 'bold',
        fontFamily: 'sans-serif', outline: 'none',
      }}>
      {label}
    </button>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────
export default function Home() {
  const { state, actions, ready } = useTamagotchi();
  const { play } = useSound();
  const [selectedMenu, setSelectedMenu] = useState<MenuAction | null>(null);
  const [showNameDialog, setShowNameDialog] = useState(false);
  const [isRevive, setIsRevive] = useState(false);
  const [tick, setTick] = useState(0);
  const [showLog, setShowLog] = useState(false);
  const [game, setGame] = useState<GameState>(INIT_GAME);
  const gameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevCallingRef = useRef(false);
  const prevStageRef = useRef<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setTick(n => n + 1), 600);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (ready && !state.name) { setIsRevive(false); setShowNameDialog(true); }
  }, [ready, state.name]);

  useEffect(() => { return () => { if (gameTimerRef.current) clearTimeout(gameTimerRef.current); }; }, []);

  // 가짜 호출 발생 시 자동으로 훈육 메뉴 선택
  useEffect(() => {
    if (state.isCalling && !prevCallingRef.current) {
      setSelectedMenu('TRAIN');
    }
    prevCallingRef.current = state.isCalling;
  }, [state.isCalling]);

  // 진화/사망 효과음
  useEffect(() => {
    if (!ready) return;
    if (prevStageRef.current === null) { prevStageRef.current = state.stage; return; }
    if (prevStageRef.current !== state.stage) {
      play(state.stage === 'DEAD' ? 'death' : 'evolve');
      prevStageRef.current = state.stage;
    }
  }, [state.stage, ready, play]);

  // ── 미니게임 ─────────────────────────────────────────────
  function startGame() {
    play('gameStart');
    setGame({ ...INIT_GAME, phase: 'countdown' });
    gameTimerRef.current = setTimeout(() => nextRound(0, 0), 1200);
  }

  function nextRound(round: number, score: number) {
    const dir: 'L' | 'R' = Math.random() > 0.5 ? 'L' : 'R';
    setGame(g => ({ ...g, phase: 'show', round, score, direction: dir }));
    gameTimerRef.current = setTimeout(() => {
      setGame(g => ({ ...g, phase: 'wait' }));
      gameTimerRef.current = setTimeout(() => resolveRound(round, score, false, dir), 1500);
    }, 1000);
  }

  function handleGuess(dir: 'L' | 'R') {
    if (game.phase !== 'show' && game.phase !== 'wait') return;
    if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
    const correct = dir === game.direction;
    const ns = game.score + (correct ? 1 : 0);
    const nr = game.round + 1;
    const done = nr >= game.totalRounds;
    play(correct ? 'gameCorrect' : 'gameWrong');
    setGame(g => ({ ...g, phase: 'feedback', score: ns, lastCorrect: correct, round: nr }));
    gameTimerRef.current = setTimeout(() => {
      if (done) {
        setGame(p => ({ ...p, phase: 'result' }));
        actions.rewardGame(ns >= 3);
        play(ns >= 3 ? 'gameWin' : 'gameOver');
        gameTimerRef.current = setTimeout(() => { setGame(INIT_GAME); setSelectedMenu(null); }, 2500);
      } else nextRound(nr, ns);
    }, 900);
  }

  function resolveRound(round: number, score: number, correct: boolean, _dir: 'L' | 'R') {
    const ns = score + (correct ? 1 : 0);
    const nr = round + 1;
    play(correct ? 'gameCorrect' : 'gameWrong');
    setGame(g => ({ ...g, phase: 'feedback', score: ns, lastCorrect: correct, round: nr }));
    gameTimerRef.current = setTimeout(() => {
      if (nr >= 5) {
        setGame(p => ({ ...p, phase: 'result' }));
        actions.rewardGame(ns >= 3);
        play(ns >= 3 ? 'gameWin' : 'gameOver');
        gameTimerRef.current = setTimeout(() => { setGame(INIT_GAME); setSelectedMenu(null); }, 2500);
      } else nextRound(nr, ns);
    }, 900);
  }

  // ── 버튼 핸들러 ──────────────────────────────────────────
  function handleA() {
    play('button');
    if (game.phase === 'show' || game.phase === 'wait') { handleGuess('L'); return; }
    if (state.stage === 'DEAD') return;
    if (state.isCalling && !selectedMenu) { setSelectedMenu('TRAIN'); return; }
    if (!selectedMenu) setSelectedMenu(MENU_ITEMS[0].action);
    else {
      const idx = MENU_ITEMS.findIndex(m => m.action === selectedMenu);
      setSelectedMenu(MENU_ITEMS[(idx + 1) % MENU_ITEMS.length].action);
    }
  }

  function handleB() {
    if (game.phase === 'show' || game.phase === 'wait') { handleGuess('R'); return; }
    if (!selectedMenu) return;
    switch (selectedMenu) {
      case 'FEED':  actions.feedMeal();    play('feed');   break;
      case 'SNACK': actions.feedSnack();   play('snack');  break;
      case 'GAME':
        if (game.phase === 'idle') { startGame(); return; }
        return;
      case 'HEAL':  actions.heal();        play('heal');   break;
      case 'CLEAN': actions.clean();       play('clean');  break;
      case 'LIGHT': actions.toggleLight(); play('light');  break;
      case 'SLEEP': actions.toggleSleep(); play('sleep');  break;
      case 'TRAIN':
        actions.scold(); play('scold'); // [Fix 7] 내부에서 isCalling 여부로 분기
        break;
    }
    setSelectedMenu(null);
  }

  function handleC() {
    play('cancel');
    if (game.phase !== 'idle') {
      if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
      setGame(INIT_GAME);
    }
    setSelectedMenu(null);
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: '#1a1a2e' }}>
        <div className="font-mono text-yellow-300 animate-pulse">LOADING...</div>
      </div>
    );
  }

  const isDead   = state.stage === 'DEAD';
  const isSecret = state.stage === 'SECRET';
  const deviceColor      = isDead ? '#6b6b6b' : isSecret ? '#8B4C8C' : '#FFD700';
  const deviceColorDark  = isDead ? '#444'    : isSecret ? '#5a1f5e' : '#c8a000';
  const deviceColorLight = isDead ? '#999'    : isSecret ? '#d070d8' : '#fff7b0';

  // 수면 스케줄 텍스트
  const sleepInfo = sleepLabel(state);

  // 진화 진행 정보
  const evoInfo    = getEvolutionInfo(state, Date.now());
  const prediction = getPrediction(state);

  return (
    <div className="flex min-h-screen flex-col items-center justify-start py-4 px-2"
      style={{ background: 'linear-gradient(160deg, #1a1a2e 0%, #16213e 60%, #0f3460 100%)' }}>

      {/* 타이틀 */}
      <div className="flex items-center gap-3 mb-4 w-full max-w-sm justify-between">
        <div className="font-mono text-yellow-300 text-lg font-bold tracking-widest">DAMAGUCHI</div>
        <div className="flex gap-2">
          <Link href="/characters">
            <button className="font-mono text-xs text-blue-300 hover:text-blue-100 transition-colors border border-blue-500/40 rounded px-2 py-1">도감</button>
          </Link>
          {isDead ? (
            <button onClick={() => { setIsRevive(true); setShowNameDialog(true); }}
              className="font-mono text-xs text-green-300 hover:text-green-100 transition-colors border border-green-500/40 rounded px-2 py-1">
              부활 ↺
            </button>
          ) : (
            <button onClick={() => { setIsRevive(false); setShowNameDialog(true); }}
              className="font-mono text-xs text-gray-300 hover:text-gray-100 transition-colors border border-gray-500/40 rounded px-2 py-1">
              새 게임
            </button>
          )}
        </div>
      </div>

      {/* 훈육 호출 배너 */}
      {state.isCalling && (
        <div className="w-full max-w-sm mb-2 text-center font-mono rounded-lg py-1.5 animate-bounce"
          style={{ background: 'rgba(255,200,0,0.15)', border: '1px solid rgba(255,200,0,0.5)', fontSize: 11, color: '#ffd700' }}>
          📚 훈육 기회! 이동버튼으로 훈육 메뉴 선택 → 선택버튼으로 꾸짖기
        </div>
      )}

      {/* 조명 알림 배너 */}
      {state.lightOn && state.isSleeping && (
        <div className="w-full max-w-sm mb-2 text-center font-mono rounded-lg py-1.5"
          style={{ background: 'rgba(255,150,0,0.15)', border: '1px solid rgba(255,150,0,0.4)', fontSize: 11, color: '#ffb040' }}>
          💡 조명 메뉴에서 불을 꺼주세요! 잠을 방해하고 있어요
        </div>
      )}

      {/* 기기 본체 */}
      <div className="flex flex-col items-center select-none">
        <div style={{ width: 18, height: 24, border: `3px solid ${deviceColorDark}`, borderRadius: '50% 50% 0 0', borderBottom: 'none', background: 'transparent' }} />

        <div style={{
          width: 290,
          background: `linear-gradient(150deg, ${deviceColorLight} 0%, ${deviceColor} 45%, ${deviceColorDark} 100%)`,
          borderRadius: '48% 48% 40% 40% / 44% 44% 54% 54%',
          padding: '26px 20px 34px',
          boxShadow: `0 8px 32px rgba(0,0,0,0.5), 0 2px 0 ${deviceColorLight} inset, 0 -2px 0 ${deviceColorDark} inset`,
          border: `3px solid ${deviceColorDark}`,
          position: 'relative',
        }}>
          <div className="text-center font-mono font-bold mb-2"
            style={{ fontSize: 9, color: deviceColorDark, letterSpacing: '0.2em', opacity: 0.7 }}>
            ★ DAMAGUCHI ★
          </div>

          <div style={{ background: LCD_FRAME, borderRadius: 10, padding: 6, boxShadow: 'inset 0 3px 8px rgba(0,0,0,0.8), 0 2px 4px rgba(0,0,0,0.4)' }}>
            <LcdContent state={state} selectedMenu={selectedMenu} tick={tick} game={game} onGuess={handleGuess} />
          </div>

          <div className="flex justify-center gap-2 my-3">
            <div style={{ width: 32, height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.4 }} />
            <div style={{ width: 8,  height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.6 }} />
            <div style={{ width: 32, height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.4 }} />
          </div>

          <div className="flex items-center justify-around px-4">
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="이동" color="#e05050" shadowColor="#8b1a1a" onClick={handleA} size={44} />
              <span style={{ fontSize: 7, color: deviceColorDark, opacity: 0.7 }}>
                {(game.phase === 'show' || game.phase === 'wait') ? '◀ 왼쪽' : '메뉴 이동'}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="선택" color="#5050e0" shadowColor="#1a1a8b" onClick={handleB} size={52} />
              <span style={{ fontSize: 7, color: deviceColorDark, opacity: 0.7 }}>
                {(game.phase === 'show' || game.phase === 'wait') ? '▶ 오른쪽' : '실행'}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="취소" color="#e05050" shadowColor="#8b1a1a" onClick={handleC} size={44} />
              <span style={{ fontSize: 7, color: deviceColorDark, opacity: 0.7 }}>닫기</span>
            </div>
          </div>
        </div>
      </div>

      {/* 하단 패널 */}
      <div className="w-full max-w-sm mt-4 space-y-2">

        {/* 퀵 버튼 */}
        <div className="rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div className="font-mono text-xs text-yellow-200/60 mb-2">빠른 조작</div>
          <div className="grid grid-cols-8 gap-1">
            {MENU_ITEMS.map(item => {
              let disabled = isDead || state.stage === 'EGG';
              let highlight = false;
              if (!disabled) {
                if (state.isSleeping && ['FEED','SNACK','GAME'].includes(item.action)) disabled = true;
                if (item.action === 'HEAL' && !state.isSick) disabled = true;
                if (item.action === 'CLEAN' && state.poopCount === 0) disabled = true;
                if (item.action === 'GAME' && state.isSick) disabled = true;
                // [Fix 7] TRAIN: 배고플 때(danger) 또는 호출중(opportunity) 모두 활성화
                // TRAIN은 비활성화하지 않음 — 잘못 누르면 scoldPet이 패널티 처리
                if (item.action === 'LIGHT' && state.lightOn && state.isSleeping) highlight = true;
                if (item.action === 'TRAIN' && state.isCalling) highlight = true;
              }
              const treatLabel = item.action === 'HEAL' && state.isSick
                ? `${state.sickTreatmentsGiven}/${state.sickTreatmentsNeeded}` : null;
              // [Fix 7] 배고플 때 TRAIN 누르면 패널티 → 주황 경고
              const isTrainDanger = item.action === 'TRAIN' && !state.isCalling && state.hunger < 25 && !disabled;

              return (
                <button key={item.action} disabled={disabled}
                  onClick={() => {
                    switch (item.action) {
                      case 'FEED':  actions.feedMeal();    play('feed');   break;
                      case 'SNACK': actions.feedSnack();   play('snack');  break;
                      case 'GAME':  startGame();                           break;
                      case 'HEAL':  actions.heal();        play('heal');   break;
                      case 'CLEAN': actions.clean();       play('clean');  break;
                      case 'LIGHT': actions.toggleLight(); play('light');  break;
                      case 'SLEEP': actions.toggleSleep(); play('sleep');  break;
                      case 'TRAIN': actions.scold(); play('scold'); break; // [Fix 7]
                    }
                  }}
                  className="flex flex-col items-center gap-0.5 rounded-lg py-1 transition-all"
                  style={{
                    background: highlight ? 'rgba(255,160,0,0.2)' : isTrainDanger ? 'rgba(220,60,0,0.2)' : disabled ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.08)',
                    border: highlight ? '1px solid rgba(255,160,0,0.5)' : isTrainDanger ? '1px solid rgba(220,60,0,0.5)' : '1px solid rgba(255,255,255,0.1)',
                    opacity: disabled ? 0.25 : 1,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                  }}>
                  <span style={{ fontSize: 14 }}>{item.icon}</span>
                  <span className="font-mono" style={{ fontSize: 7, color: '#ddd' }}>
                    {treatLabel ?? item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 성장 진행 */}
        {evoInfo && !isDead && (
          <div className="rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <div className="flex items-center justify-between mb-2">
              <span className="font-mono text-xs text-yellow-200/60">성장 진행</span>
              <span className="font-mono text-xs" style={{ color: evoInfo.isUrgent ? '#ff8888' : 'rgba(255,255,255,0.55)' }}>
                {evoInfo.label}&nbsp;<strong>{evoInfo.remaining}</strong>
              </span>
            </div>
            <div className="h-2 w-full rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
              <div className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${evoInfo.progressPct}%`,
                  background: evoInfo.isUrgent
                    ? 'linear-gradient(90deg,#dd3333,#ff7777)'
                    : state.stage === 'SENIOR'
                    ? 'linear-gradient(90deg,#996666,#cc9999)'
                    : state.stage === 'ADULT' || state.stage === 'SECRET'
                    ? 'linear-gradient(90deg,#3366aa,#6699dd)'
                    : 'linear-gradient(90deg,#2d7a3e,#4db860)',
                }} />
            </div>
            <div className="flex items-center justify-between mt-1">
              <span className="font-mono" style={{ fontSize: 8, color: 'rgba(255,255,255,0.3)' }}>
                {getStageName(state.stage)} 단계
              </span>
              <span className="font-mono" style={{ fontSize: 8, color: 'rgba(255,255,255,0.35)' }}>
                {evoInfo.progressPct}%
              </span>
            </div>
            {prediction && (
              <div className="mt-1.5 pt-1.5 font-mono" style={{ borderTop: '1px solid rgba(255,255,255,0.08)', fontSize: 9, color: '#88aacc' }}>
                예상 진화 → {prediction}
              </div>
            )}
          </div>
        )}

        {/* 수면 스케줄 + 게임 안내 */}
        <div className="grid grid-cols-2 gap-2">
          {sleepInfo && (
            <div className="rounded-lg px-2 py-1.5 font-mono"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', fontSize: 9, color: 'rgba(255,255,255,0.5)' }}>
              💤 자동수면<br/>
              <span style={{ color: 'rgba(255,255,255,0.7)' }}>{sleepInfo}</span>
            </div>
          )}
          {selectedMenu === 'GAME' && game.phase === 'idle' && (
            <div className="rounded-lg px-2 py-1.5 font-mono col-span-2"
              style={{ background: 'rgba(255,200,0,0.07)', border: '1px solid rgba(255,200,0,0.2)', fontSize: 9, color: '#ffd700' }}>
              🎮 방향 맞추기 · 5라운드 중 3점↑ → ❤️+20 ⚖️-1 · 이동=◀ 선택=▶
            </div>
          )}
        </div>

        {/* 활동 로그 */}
        <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <button onClick={() => setShowLog(v => !v)}
            className="w-full flex items-center justify-between px-3 py-2">
            <span className="font-mono text-xs text-yellow-200/60">활동 기록</span>
            <span className="font-mono text-xs text-yellow-200/40">{showLog ? '▲' : '▼'}</span>
          </button>
          {showLog && <div className="px-3 pb-3"><EventLog log={state.log} /></div>}
        </div>

        {/* 방치 경고 */}
        {state.careMistakes >= 3 && !isDead && (
          <div className="text-center font-mono rounded-lg py-1"
            style={{ fontSize: 10, background: 'rgba(220,30,30,0.15)', color: '#ff8888', border: '1px solid rgba(220,30,30,0.3)' }}>
            ⚠ 방치 {state.careMistakes}회 — 나쁜 캐릭터로 진화할 수 있어요
          </div>
        )}

        <p className="text-center font-mono" style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)' }}>
          데이터는 브라우저에 저장됩니다 · 탭을 닫아도 시간은 계속 흐릅니다
        </p>
      </div>

      <NameDialog
        open={showNameDialog}
        onConfirm={(name) => {
          setShowNameDialog(false);
          if (isRevive) actions.revive(name, state.generation + 1);
          else actions.newGame(name);
        }}
        isRevive={isRevive}
        generation={isRevive ? state.generation + 1 : 1}
      />
    </div>
  );
}
