'use client';

import { useState, useEffect, useRef } from 'react';
import { useTamagotchi } from '@/hooks/useTamagotchi';
import { CharacterDisplay } from '@/components/tamagotchi/CharacterDisplay';
import { EventLog } from '@/components/tamagotchi/EventLog';
import { NameDialog } from '@/components/tamagotchi/NameDialog';
import {
  getStatusMessage, getStageName, getAgeHours, formatAgeHours,
  type TamagotchiStatus,
} from '@/lib/tamagotchi';
import { CHARACTER_INFO } from '@/lib/characters';
import Link from 'next/link';

// ── 메뉴 시스템 ──────────────────────────────────────────
type MenuAction = 'FEED' | 'SNACK' | 'GAME' | 'HEAL' | 'CLEAN' | 'SLEEP' | 'TRAIN';

const MENU_ITEMS: { action: MenuAction; icon: string; label: string }[] = [
  { action: 'FEED',  icon: '🍙', label: '밥' },
  { action: 'SNACK', icon: '🍬', label: '간식' },
  { action: 'GAME',  icon: '🎮', label: '게임' },
  { action: 'HEAL',  icon: '💊', label: '치료' },
  { action: 'CLEAN', icon: '🧹', label: '청소' },
  { action: 'SLEEP', icon: '💤', label: '수면' },
  { action: 'TRAIN', icon: '📚', label: '훈련' },
];

// ── LCD 팔레트 ────────────────────────────────────────────
const LCD_BG   = '#8b956d';
const LCD_DARK = '#0f380f';
const LCD_FRAME = '#1c1c0e';

// ── 미니게임 상태 ─────────────────────────────────────────
type GamePhase = 'idle' | 'countdown' | 'show' | 'wait' | 'feedback' | 'result';

interface GameState {
  phase: GamePhase;
  round: number;       // 0-based
  totalRounds: number;
  score: number;
  direction: 'L' | 'R' | null;
  lastCorrect: boolean | null;
}

const INITIAL_GAME: GameState = {
  phase: 'idle', round: 0, totalRounds: 5, score: 0,
  direction: null, lastCorrect: null,
};

// ── 스탯 바 ───────────────────────────────────────────────
function StatBar({ value, max = 100, color }: { value: number; max?: number; color: string }) {
  const pct = Math.round((value / max) * 100);
  return (
    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'rgba(0,0,0,0.3)' }}>
      <div
        className="h-full rounded-full transition-all duration-500"
        style={{ width: `${pct}%`, background: color }}
      />
    </div>
  );
}

// ── 미니게임 LCD 오버레이 ─────────────────────────────────
function MiniGameOverlay({
  game,
  onGuess,
}: {
  game: GameState;
  onGuess: (dir: 'L' | 'R') => void;
}) {
  const { phase, round, totalRounds, score, direction, lastCorrect } = game;

  const renderContent = () => {
    if (phase === 'countdown') {
      return (
        <div className="flex flex-col items-center gap-2">
          <div style={{ fontSize: 22 }}>🎮</div>
          <div style={{ fontSize: 11, fontWeight: 'bold' }}>준비!</div>
          <div style={{ fontSize: 9, opacity: 0.7 }}>이동=왼쪽 / 선택=오른쪽</div>
        </div>
      );
    }
    if (phase === 'show' || phase === 'wait') {
      return (
        <div className="flex flex-col items-center gap-2">
          <div style={{ fontSize: 9, opacity: 0.7 }}>{round + 1} / {totalRounds}</div>
          <div
            className="flex items-center justify-center"
            style={{
              fontSize: 36,
              fontWeight: 'bold',
              opacity: phase === 'show' ? 1 : 0.3,
              transition: 'opacity 0.3s',
            }}
          >
            {direction === 'L' ? '◀' : '▶'}
          </div>
          <div style={{ fontSize: 9 }}>
            {phase === 'show' ? '빠르게 누르세요!' : '...'}
          </div>
        </div>
      );
    }
    if (phase === 'feedback') {
      return (
        <div className="flex flex-col items-center gap-2">
          <div style={{ fontSize: 28 }}>{lastCorrect ? '⭕' : '❌'}</div>
          <div style={{ fontSize: 10, fontWeight: 'bold' }}>
            {lastCorrect ? '정답!' : '틀렸어요!'}
          </div>
          <div style={{ fontSize: 9, opacity: 0.7 }}>점수: {score}</div>
        </div>
      );
    }
    if (phase === 'result') {
      const won = score >= 3;
      return (
        <div className="flex flex-col items-center gap-1">
          <div style={{ fontSize: 22 }}>{won ? '🏆' : '😅'}</div>
          <div style={{ fontSize: 11, fontWeight: 'bold' }}>
            {won ? '게임 클리어!' : '게임 오버'}
          </div>
          <div style={{ fontSize: 10 }}>{score} / {totalRounds} 점</div>
          {won && <div style={{ fontSize: 9, opacity: 0.8 }}>❤️+20 📚+5</div>}
        </div>
      );
    }
    return null;
  };

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center z-10"
      style={{
        background: LCD_BG,
        borderRadius: 6,
        color: LCD_DARK,
        fontFamily: 'monospace',
      }}
    >
      {/* 상단 스코어 바 */}
      {phase !== 'result' && phase !== 'countdown' && (
        <div className="absolute top-2 left-0 right-0 flex justify-center gap-1">
          {Array.from({ length: totalRounds }).map((_, i) => (
            <div
              key={i}
              style={{
                width: 8, height: 8,
                borderRadius: '50%',
                background: i < score ? LCD_DARK : 'transparent',
                border: `1.5px solid ${LCD_DARK}`,
                opacity: i < round ? 1 : 0.5,
              }}
            />
          ))}
        </div>
      )}
      {renderContent()}
      {/* 조작 힌트 */}
      {(phase === 'show' || phase === 'wait') && (
        <div
          className="absolute bottom-2 left-0 right-0 flex justify-around"
          style={{ fontSize: 8, opacity: 0.6 }}
        >
          <span>이동=◀</span>
          <span>선택=▶</span>
        </div>
      )}
    </div>
  );
}

// ── LCD 화면 내용 ─────────────────────────────────────────
function LcdContent({
  state,
  selectedMenu,
  tick,
  game,
  onGuess,
}: {
  state: TamagotchiStatus;
  selectedMenu: MenuAction | null;
  tick: number;
  game: GameState;
  onGuess: (dir: 'L' | 'R') => void;
}) {
  const age = getAgeHours(state, Date.now());
  const charInfo = CHARACTER_INFO[state.id];

  const blink = tick % 2 === 0;
  const alertHunger   = state.hunger < 30 && blink;
  const alertSick     = state.isSick && blink;
  const alertPoop     = state.poopCount > 0 && blink;
  const alertSleeping = state.isSleeping;

  const showGame = game.phase !== 'idle';

  return (
    <div
      className="lcd-scanlines relative flex flex-col"
      style={{
        background: LCD_BG,
        borderRadius: 6,
        padding: '10px 10px 8px',
        minHeight: 200,
        fontFamily: 'monospace',
        color: LCD_DARK,
        imageRendering: 'pixelated',
        overflow: 'hidden',
      }}
    >
      {/* 미니게임 오버레이 */}
      {showGame && <MiniGameOverlay game={game} onGuess={onGuess} />}

      {/* ── 상단: 아이콘 메뉴 바 */}
      <div className="flex items-center justify-around mb-2" style={{ minHeight: 24 }}>
        {MENU_ITEMS.map((item) => {
          const isSelected = selectedMenu === item.action;
          return (
            <div
              key={item.action}
              className="flex flex-col items-center"
              style={{ opacity: selectedMenu ? (isSelected ? 1 : 0.2) : 0.45, transition: 'opacity 0.15s' }}
            >
              <span style={{ fontSize: 14, lineHeight: 1 }}>{item.icon}</span>
              {isSelected && (
                <div style={{ width: 3, height: 3, background: LCD_DARK, borderRadius: '50%', marginTop: 1 }} />
              )}
            </div>
          );
        })}
      </div>

      {/* ── 경고 아이콘 */}
      <div className="flex justify-between px-1 mb-1" style={{ fontSize: 11, minHeight: 16 }}>
        <span style={{ opacity: alertHunger ? 1 : 0 }}>🍙</span>
        <span style={{ opacity: alertSick ? 1 : 0 }}>💊</span>
        <span style={{ opacity: alertSleeping ? 1 : 0 }}>💤</span>
        <span style={{ opacity: alertPoop ? 1 : 0 }}>💩</span>
      </div>

      {/* ── 캐릭터 + 응가 */}
      <div className="flex-1 flex flex-col items-center justify-center gap-1">
        <CharacterDisplay state={state} size={72} />
        {state.poopCount > 0 && (
          <div className="flex gap-0.5" style={{ fontSize: 11 }}>
            {'💩'.repeat(Math.min(state.poopCount, 4))}
          </div>
        )}
      </div>

      {/* ── 이름 / 나이 / 단계 */}
      <div className="text-center mt-1 space-y-0.5">
        <div className="font-bold" style={{ fontSize: 13, letterSpacing: '0.08em' }}>
          {state.name || '???'}
          <span style={{ fontSize: 10, marginLeft: 5, opacity: 0.7 }}>
            {charInfo ? charInfo.name : getStageName(state.stage)}
          </span>
        </div>
        <div style={{ fontSize: 9, opacity: 0.75 }}>
          {getStageName(state.stage)} · {formatAgeHours(age)} · {state.generation}세대
        </div>
      </div>

      {/* ── 스탯 바 3개 */}
      <div className="mt-2 space-y-1 px-1">
        <div className="flex items-center gap-1">
          <span style={{ fontSize: 9, opacity: 0.8, width: 14 }}>🍙</span>
          <StatBar value={state.hunger}    color="#2d5a1b" />
        </div>
        <div className="flex items-center gap-1">
          <span style={{ fontSize: 9, opacity: 0.8, width: 14 }}>❤️</span>
          <StatBar value={state.affection} color="#5a1b2d" />
        </div>
        <div className="flex items-center gap-1">
          <span style={{ fontSize: 9, opacity: 0.8, width: 14 }}>📚</span>
          <StatBar value={state.training}  color="#1b2d5a" />
        </div>
      </div>

      {/* ── 상태 메시지 */}
      <div className="text-center mt-2 px-1" style={{ fontSize: 9, opacity: 0.85, lineHeight: 1.4 }}>
        {getStatusMessage(state)}
      </div>

      {/* ── 선택된 메뉴 바 */}
      {selectedMenu && !showGame && (
        <div
          className="absolute inset-x-0 bottom-0 text-center"
          style={{ background: LCD_DARK, color: LCD_BG, fontSize: 10, padding: '3px 0' }}
        >
          {MENU_ITEMS.find(m => m.action === selectedMenu)?.icon}{' '}
          {MENU_ITEMS.find(m => m.action === selectedMenu)?.label}
          {' '}— 선택으로 실행 / 취소로 닫기
        </div>
      )}
    </div>
  );
}

// ── 기기 버튼 ─────────────────────────────────────────────
function DeviceButton({
  label, color, shadowColor, onClick, size = 44,
}: {
  label: string; color: string; shadowColor: string;
  onClick: () => void; size?: number;
}) {
  return (
    <button
      onClick={onClick}
      className="device-btn flex items-center justify-center select-none"
      style={{
        width: size, height: size, borderRadius: '50%',
        background: color, border: `2px solid ${shadowColor}`,
        boxShadow: `0 4px 0 ${shadowColor}, 0 6px 10px rgba(0,0,0,0.35)`,
        color: 'white', fontSize: 10, fontWeight: 'bold',
        fontFamily: 'sans-serif', outline: 'none',
      }}
    >
      {label}
    </button>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────
export default function Home() {
  const { state, actions, ready } = useTamagotchi();
  const [selectedMenu, setSelectedMenu] = useState<MenuAction | null>(null);
  const [showNameDialog, setShowNameDialog] = useState(false);
  const [isRevive, setIsRevive] = useState(false);
  const [tick, setTick] = useState(0);
  const [showLog, setShowLog] = useState(false);
  const [game, setGame] = useState<GameState>(INITIAL_GAME);
  const gameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const id = setInterval(() => setTick(n => n + 1), 600);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (ready && !state.name) {
      setIsRevive(false);
      setShowNameDialog(true);
    }
  }, [ready, state.name]);

  // 미니게임 타이머 정리
  useEffect(() => {
    return () => { if (gameTimerRef.current) clearTimeout(gameTimerRef.current); };
  }, []);

  // ── 미니게임 로직 ──────────────────────────────────────
  function startGame() {
    setGame({ ...INITIAL_GAME, phase: 'countdown' });
    gameTimerRef.current = setTimeout(() => showNextRound(0, 0), 1200);
  }

  function showNextRound(round: number, score: number) {
    const dir: 'L' | 'R' = Math.random() > 0.5 ? 'L' : 'R';
    setGame(g => ({ ...g, phase: 'show', round, score, direction: dir }));
    // 1초 후 direction 숨기기 (wait phase)
    gameTimerRef.current = setTimeout(() => {
      setGame(g => ({ ...g, phase: 'wait' }));
      // 추가 1.5초 후 시간 초과 = 틀림
      gameTimerRef.current = setTimeout(() => {
        handleGuessResult(round, score, false);
      }, 1500);
    }, 1000);
  }

  function handleGuess(dir: 'L' | 'R') {
    setGame(g => {
      if (g.phase !== 'show' && g.phase !== 'wait') return g;
      if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
      const correct = dir === g.direction;
      const newScore = g.score + (correct ? 1 : 0);
      const newRound = g.round + 1;
      const done = newRound >= g.totalRounds;

      const next: GameState = {
        ...g, phase: 'feedback', score: newScore,
        lastCorrect: correct, round: newRound,
      };

      gameTimerRef.current = setTimeout(() => {
        if (done) {
          setGame(prev => ({ ...prev, phase: 'result' }));
          actions.rewardGame(newScore >= 3);
          gameTimerRef.current = setTimeout(() => {
            setGame(INITIAL_GAME);
            setSelectedMenu(null);
          }, 2500);
        } else {
          showNextRound(newRound, newScore);
        }
      }, 900);

      return next;
    });
  }

  function handleGuessResult(round: number, score: number, correct: boolean) {
    const newScore = score + (correct ? 1 : 0);
    const newRound = round + 1;
    const done = newRound >= 5;
    setGame(g => ({ ...g, phase: 'feedback', score: newScore, lastCorrect: correct, round: newRound }));
    gameTimerRef.current = setTimeout(() => {
      if (done) {
        setGame(prev => ({ ...prev, phase: 'result' }));
        actions.rewardGame(newScore >= 3);
        gameTimerRef.current = setTimeout(() => {
          setGame(INITIAL_GAME);
          setSelectedMenu(null);
        }, 2500);
      } else {
        showNextRound(newRound, newScore);
      }
    }, 900);
  }

  // ── 버튼 핸들러 ──────────────────────────────────────────
  function handleA() {
    // 미니게임 중: 이동 = 왼쪽 선택
    if (game.phase === 'show' || game.phase === 'wait') {
      handleGuess('L');
      return;
    }
    if (state.stage === 'DEAD') return;
    if (!selectedMenu) {
      setSelectedMenu(MENU_ITEMS[0].action);
    } else {
      const idx = MENU_ITEMS.findIndex(m => m.action === selectedMenu);
      setSelectedMenu(MENU_ITEMS[(idx + 1) % MENU_ITEMS.length].action);
    }
  }

  function handleB() {
    // 미니게임 중: 선택 = 오른쪽 선택
    if (game.phase === 'show' || game.phase === 'wait') {
      handleGuess('R');
      return;
    }
    if (!selectedMenu) return;
    switch (selectedMenu) {
      case 'FEED':  actions.feedMeal();    break;
      case 'SNACK': actions.feedSnack();   break;
      case 'GAME':
        if (game.phase === 'idle') startGame();
        return; // 메뉴 닫지 않음 (게임 시작)
      case 'HEAL':  actions.heal();        break;
      case 'CLEAN': actions.clean();       break;
      case 'SLEEP': actions.toggleSleep(); break;
      case 'TRAIN': actions.train();       break;
    }
    setSelectedMenu(null);
  }

  function handleC() {
    if (game.phase !== 'idle') {
      // 게임 강제 종료
      if (gameTimerRef.current) clearTimeout(gameTimerRef.current);
      setGame(INITIAL_GAME);
    }
    setSelectedMenu(null);
  }

  function handleRevive() { setIsRevive(true); setShowNameDialog(true); }
  function handleNewGame() { setIsRevive(false); setShowNameDialog(true); }
  function handleNameConfirm(name: string) {
    setShowNameDialog(false);
    if (isRevive) actions.revive(name, state.generation + 1);
    else actions.newGame(name);
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: '#1a1a2e' }}>
        <div className="font-mono text-yellow-300 animate-pulse">LOADING...</div>
      </div>
    );
  }

  const deviceColor      = state.stage === 'DEAD' ? '#6b6b6b' : state.stage === 'SECRET' ? '#8B4C8C' : '#FFD700';
  const deviceColorDark  = state.stage === 'DEAD' ? '#444'    : state.stage === 'SECRET' ? '#5a1f5e' : '#c8a000';
  const deviceColorLight = state.stage === 'DEAD' ? '#999'    : state.stage === 'SECRET' ? '#d070d8' : '#fff7b0';

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-start py-4 px-2"
      style={{ background: 'linear-gradient(160deg, #1a1a2e 0%, #16213e 60%, #0f3460 100%)' }}
    >
      {/* 상단 타이틀 */}
      <div className="flex items-center gap-3 mb-4 w-full max-w-sm justify-between">
        <div className="font-mono text-yellow-300 text-lg font-bold tracking-widest">DAMAGUCHI</div>
        <div className="flex gap-2">
          <Link href="/characters">
            <button className="font-mono text-xs text-blue-300 hover:text-blue-100 transition-colors border border-blue-500/40 rounded px-2 py-1">
              도감
            </button>
          </Link>
          {state.stage === 'DEAD' ? (
            <button onClick={handleRevive} className="font-mono text-xs text-green-300 hover:text-green-100 transition-colors border border-green-500/40 rounded px-2 py-1">
              부활 ↺
            </button>
          ) : (
            <button onClick={handleNewGame} className="font-mono text-xs text-gray-300 hover:text-gray-100 transition-colors border border-gray-500/40 rounded px-2 py-1">
              새 게임
            </button>
          )}
        </div>
      </div>

      {/* ── 다마고치 기기 본체 */}
      <div className="flex flex-col items-center select-none">

        {/* 체인 고리 */}
        <div style={{
          width: 18, height: 24,
          border: `3px solid ${deviceColorDark}`,
          borderRadius: '50% 50% 0 0', borderBottom: 'none',
          background: 'transparent',
        }} />

        {/* 기기 본체 — 계란형 */}
        <div style={{
          width: 280,
          background: `linear-gradient(150deg, ${deviceColorLight} 0%, ${deviceColor} 45%, ${deviceColorDark} 100%)`,
          borderRadius: '48% 48% 40% 40% / 44% 44% 54% 54%',
          padding: '28px 20px 36px',
          boxShadow: `0 8px 32px rgba(0,0,0,0.5), 0 2px 0 ${deviceColorLight} inset, 0 -2px 0 ${deviceColorDark} inset`,
          border: `3px solid ${deviceColorDark}`,
          position: 'relative',
        }}>
          {/* 브랜드 */}
          <div className="text-center font-mono font-bold mb-3" style={{ fontSize: 10, color: deviceColorDark, letterSpacing: '0.2em', opacity: 0.7 }}>
            ★ DAMAGUCHI ★
          </div>

          {/* LCD 프레임 */}
          <div style={{
            background: LCD_FRAME, borderRadius: 10, padding: 6,
            boxShadow: 'inset 0 3px 8px rgba(0,0,0,0.8), 0 2px 4px rgba(0,0,0,0.4)',
          }}>
            <LcdContent
              state={state} selectedMenu={selectedMenu}
              tick={tick} game={game} onGuess={handleGuess}
            />
          </div>

          {/* 데코 선 */}
          <div className="flex justify-center gap-2 my-4">
            <div style={{ width: 32, height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.4 }} />
            <div style={{ width: 8,  height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.6 }} />
            <div style={{ width: 32, height: 3, borderRadius: 2, background: deviceColorDark, opacity: 0.4 }} />
          </div>

          {/* ── 3 버튼 */}
          <div className="flex items-center justify-around px-4">
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="이동" color="#e05050" shadowColor="#8b1a1a" onClick={handleA} size={44} />
              <span style={{ fontSize: 8, color: deviceColorDark, opacity: 0.7 }}>
                {(game.phase === 'show' || game.phase === 'wait') ? '◀ 왼쪽' : '메뉴 이동'}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="선택" color="#5050e0" shadowColor="#1a1a8b" onClick={handleB} size={52} />
              <span style={{ fontSize: 8, color: deviceColorDark, opacity: 0.7 }}>
                {(game.phase === 'show' || game.phase === 'wait') ? '▶ 오른쪽' : '실행'}
              </span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <DeviceButton label="취소" color="#e05050" shadowColor="#8b1a1a" onClick={handleC} size={44} />
              <span style={{ fontSize: 8, color: deviceColorDark, opacity: 0.7 }}>닫기</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 하단 정보 패널 */}
      <div className="w-full max-w-sm mt-4 space-y-2">

        {/* 퀵 버튼 */}
        <div className="rounded-xl p-3" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <div className="font-mono text-xs text-yellow-200/60 mb-2">빠른 조작</div>
          <div className="grid grid-cols-7 gap-1">
            {MENU_ITEMS.map(item => {
              let disabled = state.stage === 'DEAD' || state.stage === 'EGG';
              if (!disabled && state.isSleeping && ['FEED','SNACK','GAME','TRAIN'].includes(item.action)) disabled = true;
              if (!disabled && item.action === 'HEAL' && !state.isSick) disabled = true;
              if (!disabled && item.action === 'CLEAN' && state.poopCount === 0) disabled = true;
              if (!disabled && item.action === 'GAME' && state.isSick) disabled = true;

              return (
                <button
                  key={item.action}
                  disabled={disabled}
                  onClick={() => {
                    switch (item.action) {
                      case 'FEED':  actions.feedMeal();    break;
                      case 'SNACK': actions.feedSnack();   break;
                      case 'GAME':  startGame();           break;
                      case 'HEAL':  actions.heal();        break;
                      case 'CLEAN': actions.clean();       break;
                      case 'SLEEP': actions.toggleSleep(); break;
                      case 'TRAIN': actions.train();       break;
                    }
                  }}
                  className="flex flex-col items-center gap-0.5 rounded-lg py-1.5 transition-all"
                  style={{
                    background: disabled ? 'rgba(255,255,255,0.02)' : 'rgba(255,255,255,0.08)',
                    border: '1px solid rgba(255,255,255,0.1)',
                    opacity: disabled ? 0.3 : 1,
                    cursor: disabled ? 'not-allowed' : 'pointer',
                  }}
                >
                  <span style={{ fontSize: 16 }}>{item.icon}</span>
                  <span className="font-mono" style={{ fontSize: 8, color: '#ddd' }}>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 게임 안내 (게임 메뉴 선택됐을 때) */}
        {selectedMenu === 'GAME' && game.phase === 'idle' && (
          <div className="rounded-xl p-3 font-mono" style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,200,0,0.3)', fontSize: 10, color: '#ffd700' }}>
            🎮 방향 맞추기 게임 — 5라운드 중 3점 이상 시 ❤️+20<br/>
            <span style={{ opacity: 0.7 }}>이동=◀왼쪽 / 선택=▶오른쪽 / 선택 버튼으로 게임 시작</span>
          </div>
        )}

        {/* 활동 로그 */}
        <div className="rounded-xl overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
          <button
            onClick={() => setShowLog(v => !v)}
            className="w-full flex items-center justify-between px-3 py-2"
          >
            <span className="font-mono text-xs text-yellow-200/60">활동 기록</span>
            <span className="font-mono text-xs text-yellow-200/40">{showLog ? '▲' : '▼'}</span>
          </button>
          {showLog && (
            <div className="px-3 pb-3">
              <EventLog log={state.log} />
            </div>
          )}
        </div>

        {/* 방치 경고 */}
        {state.careMistakes >= 3 && state.stage !== 'DEAD' && (
          <div className="text-center font-mono rounded-lg py-1" style={{ fontSize: 10, background: 'rgba(220,30,30,0.15)', color: '#ff8888', border: '1px solid rgba(220,30,30,0.3)' }}>
            ⚠ 방치 횟수: {state.careMistakes}회 — 진화에 영향을 줍니다
          </div>
        )}

        <p className="text-center font-mono" style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)' }}>
          데이터는 브라우저에 저장됩니다 · 탭을 닫아도 시간은 계속 흐릅니다
        </p>
      </div>

      <NameDialog
        open={showNameDialog}
        onConfirm={handleNameConfirm}
        isRevive={isRevive}
        generation={isRevive ? state.generation + 1 : 1}
      />
    </div>
  );
}
