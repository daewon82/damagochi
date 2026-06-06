'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import * as T from '@/lib/tamagotchi';
import { loadPet, savePet } from '@/lib/storage';

type Action =
  | { type: 'TICK'; now: number }
  | { type: 'INIT'; state: T.TamagotchiStatus }
  | { type: 'FEED_MEAL' }
  | { type: 'FEED_SNACK' }
  | { type: 'PLAY' }
  | { type: 'HEAL' }
  | { type: 'CLEAN' }
  | { type: 'TOGGLE_SLEEP' }
  | { type: 'TOGGLE_LIGHT' }
  | { type: 'SCOLD' }
  | { type: 'REWARD_GAME'; won: boolean }
  | { type: 'NEW_GAME'; name: string }
  | { type: 'REVIVE'; name: string; generation: number };

function reducer(state: T.TamagotchiStatus, action: Action): T.TamagotchiStatus {
  switch (action.type) {
    case 'INIT':         return action.state;
    case 'TICK':         return T.applyTick(state, action.now);
    case 'FEED_MEAL':    return T.feedMeal(state);
    case 'FEED_SNACK':   return T.feedSnack(state);
    case 'PLAY':         return T.playWith(state);
    case 'HEAL':         return T.healSick(state);
    case 'CLEAN':        return T.cleanPoop(state);
    case 'TOGGLE_SLEEP': return T.toggleSleep(state);
    case 'TOGGLE_LIGHT': return T.toggleLight(state);
    case 'SCOLD':        return T.scoldPet(state);
    case 'REWARD_GAME':  return T.rewardGame(state, action.won);
    case 'NEW_GAME':     return T.createPet(action.name);
    case 'REVIVE':       return T.createPet(action.name, action.generation);
    default:             return state;
  }
}

const PLACEHOLDER = T.createPet('');

export function useTamagotchi() {
  const [state, dispatch] = useReducer(reducer, PLACEHOLDER);
  const [ready, setReady] = useState(false);
  const saveRef = useRef(false);

  // 로컬스토리지 로드 + 마이그레이션 + 오프라인 정산
  useEffect(() => {
    const saved = loadPet();
    if (saved) {
      const ts = Date.now();
      dispatch({ type: 'INIT', state: T.catchUp(T.migrateStatus(saved, ts), ts) });
    }
    setReady(true);
  }, []);

  // 상태 변경마다 저장
  useEffect(() => {
    if (!saveRef.current) { saveRef.current = true; return; }
    if (ready) savePet(state);
  }, [state, ready]);

  // 10초 게임 틱
  useEffect(() => {
    const id = setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), 10_000);
    return () => clearInterval(id);
  }, []);

  const actions = {
    feedMeal:    useCallback(() => dispatch({ type: 'FEED_MEAL' }),    []),
    feedSnack:   useCallback(() => dispatch({ type: 'FEED_SNACK' }),   []),
    play:        useCallback(() => dispatch({ type: 'PLAY' }),         []),
    heal:        useCallback(() => dispatch({ type: 'HEAL' }),         []),
    clean:       useCallback(() => dispatch({ type: 'CLEAN' }),        []),
    toggleSleep: useCallback(() => dispatch({ type: 'TOGGLE_SLEEP' }), []),
    toggleLight: useCallback(() => dispatch({ type: 'TOGGLE_LIGHT' }), []),
    scold:       useCallback(() => dispatch({ type: 'SCOLD' }),        []),
    rewardGame:  useCallback((won: boolean) => dispatch({ type: 'REWARD_GAME', won }), []),
    newGame:     useCallback((name: string) => dispatch({ type: 'NEW_GAME', name }), []),
    revive:      useCallback((name: string, generation: number) =>
      dispatch({ type: 'REVIVE', name, generation }), []),
  };

  return { state, actions, ready };
}
