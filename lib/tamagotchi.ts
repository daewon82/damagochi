// CLAUDE.md spec: Retro Pixel Tamagotchi Simulator — core types & game logic

export type GrowthStage =
  | 'EGG' | 'BABY' | 'TODDLER' | 'TEEN' | 'ADULT' | 'SECRET' | 'SENIOR' | 'DEAD';

export type CharacterId =
  | 'EGG'
  | 'SIROBEBI'    // 시로베비치 — BABY
  | 'MARU'        // 마루치    — TODDLER (모든 아기에서 자동 진화)
  | 'TONGARI'     // 톤가리치  — (보조 TODDLER, 이미지 전용)
  | 'HASHI'       // 해시치    — (보조 TODDLER, 이미지 전용)
  | 'TAMA'        // 타마치    — TEEN (방치 ≤2)
  | 'KUCHITAMA'   // 쿠치타마치 — TEEN (방치 >2)
  | 'MAME'        // 마메치    — ADULT 최상 (방치 0, 훈련 ≥80)
  | 'GINJIRO'     // 긴지로치  — ADULT 우수 (방치 ≤3)
  | 'KUCHIPACHI'  // 쿠치파치  — ADULT 보통 (방치 >3)
  | 'HASHIZO'     // 하시조치  — ADULT (KUCHITAMA 경로, 방치 ≤4)
  | 'GOJO'        // 고조치    — ADULT (방치 ≤7)
  | 'NYORO'       // 날롯치    — ADULT (방치 >7)
  | 'OYAJI'       // 오야지치  — SECRET 이스터에그
  | 'SENIOR_ALL'; // 오토치/오카치 — SENIOR

export type LogType =
  | 'feed' | 'play' | 'heal' | 'clean' | 'sleep' | 'train'
  | 'evolution' | 'sick' | 'poop' | 'death' | 'born';

export interface LogEntry {
  msg: string;
  ts: number;
  type: LogType;
}

export interface TamagotchiStatus {
  id: CharacterId;
  name: string;
  stage: GrowthStage;
  hunger: number;        // 0~100: 100=배부름, 0=굶주림 → 0이 되면 위험
  affection: number;     // 0~100: 100=행복,   0=스트레스
  training: number;      // 0~100
  isSleeping: boolean;
  isSick: boolean;
  poopCount: number;     // 0~4
  careMistakes: number;  // 방치 누적
  evolutionTicks: number;
  birthday: number;      // ms timestamp
  lastUpdate: number;    // ms timestamp
  nextPoopAt: number;    // ms timestamp
  generation: number;
  log: LogEntry[];
}

// 1 tick = 10 seconds  /  1일 = 8,640 틱
const TICKS: Partial<Record<GrowthStage, number>> = {
  EGG:     25_920,   // 3일  — 알 부화
  BABY:    86_400,   // 10일 — 아기→어린이
  TODDLER: 86_400,   // 10일 — 어린이→청소년
  TEEN:    259_200,  // 30일 — 청소년→성인
};

// 성인 진입: EGG(3d)+BABY(10d)+TODDLER(10d)+TEEN(30d) = 생후 53일
// ADULT → SENIOR: 성인 2년 후 → 생후 783일 = 18,792시간
// SENIOR → DEAD:  노화 5년 후 → 생후 2,608일 = 62,592시간
const SENIOR_AGE_HOURS = 18_792;  // 783일 × 24
const DEAD_AGE_HOURS   = 62_592;  // 2,608일 × 24

const POOP_INTERVAL_MS = 4 * 60 * 60 * 1000; // 4시간마다 응가

export function createPet(name: string, generation = 1): TamagotchiStatus {
  const now = Date.now();
  return {
    id: 'EGG',
    name,
    stage: 'EGG',
    hunger: 80,
    affection: 80,
    training: 0,
    isSleeping: false,
    isSick: false,
    poopCount: 0,
    careMistakes: 0,
    evolutionTicks: TICKS.EGG!,
    birthday: now,
    lastUpdate: now,
    nextPoopAt: now + POOP_INTERVAL_MS,
    generation,
    log: [{ msg: `✨ ${name}이(가) 탄생했어요! 알에서 깨어나길 기다리는 중...`, ts: now, type: 'born' }],
  };
}

export function getAgeHours(s: TamagotchiStatus, now: number): number {
  return (now - s.birthday) / 3_600_000;
}

function runEvolution(s: TamagotchiStatus, now: number): TamagotchiStatus {
  let nextId: CharacterId = s.id;
  let nextStage: GrowthStage = s.stage;
  let nextTicks = 9999;
  let msg = '';

  switch (s.stage) {
    case 'EGG':
      nextId = 'SIROBEBI';
      nextStage = 'BABY';
      nextTicks = TICKS.BABY!;
      msg = `${s.name}이(가) 알에서 깨어났어요! 🐣`;
      break;

    case 'BABY':
      nextId = 'MARU';
      nextStage = 'TODDLER';
      nextTicks = TICKS.TODDLER!;
      msg = `${s.name}이(가) 어린이로 자랐어요! 🌱`;
      break;

    case 'TODDLER':
      nextId = s.careMistakes <= 2 ? 'TAMA' : 'KUCHITAMA';
      nextStage = 'TEEN';
      nextTicks = TICKS.TEEN!;
      msg = `${s.name}이(가) 청소년이 됐어요! → ${nextId === 'TAMA' ? '타마치' : '쿠치타마치'}`;
      break;

    case 'TEEN': {
      if (s.id === 'TAMA') {
        if (s.careMistakes === 0 && s.training >= 80) nextId = 'MAME';
        else if (s.careMistakes <= 3)                  nextId = 'GINJIRO';
        else                                            nextId = 'KUCHIPACHI';
      } else {
        if (s.careMistakes <= 4)      nextId = 'HASHIZO';
        else if (s.careMistakes <= 7) nextId = 'GOJO';
        else                          nextId = 'NYORO';
      }
      nextStage = 'ADULT';
      const adultNames: Partial<Record<CharacterId, string>> = {
        MAME: '마메치', GINJIRO: '긴지로치', KUCHIPACHI: '쿠치파치',
        HASHIZO: '하시조치', GOJO: '고조치', NYORO: '날롯치',
      };
      msg = `✨ ${s.name}이(가) 어른이 됐어요! → ${adultNames[nextId] ?? nextId}`;
      break;
    }

    default:
      return s;
  }

  return {
    ...s,
    id: nextId,
    stage: nextStage,
    evolutionTicks: nextTicks,
    log: addLog(s.log, msg, now, 'evolution'),
  };
}

export function applyTick(s: TamagotchiStatus, now: number): TamagotchiStatus {
  if (s.stage === 'DEAD') return s;

  let { hunger, affection, training, isSick, poopCount, careMistakes, evolutionTicks, nextPoopAt } = s;
  const logs: LogEntry[] = [];
  const prevHunger = hunger;
  const prevPoopCount = poopCount;

  if (!s.isSleeping) {
    // 하루(8640틱) × 0.03 = 259 → 배고픔 약 12시간마다 밥 1회 필요
    hunger    = clamp(hunger    - 0.03,  0, 100);
    affection = clamp(affection - 0.015, 0, 100);

    if (poopCount > 0) {
      affection = clamp(affection - 0.01, 0, 100); // 응가 방치 패널티
    }

    // 응가 방치 → 질병 (틱당 0.05% 확률)
    if (poopCount > 0 && !isSick && Math.random() < 0.0005) {
      isSick = true;
      logs.push({ msg: `${s.name}이(가) 아파요! 빨리 치료해 주세요! 💊`, ts: now, type: 'sick' });
    }

    // 방치 횟수: 임계값 교차 시 +1 (5분에 1회 이하로 제한)
    if (prevHunger >= 20 && hunger < 20) careMistakes++;
    if (prevPoopCount < 3 && poopCount >= 3) careMistakes++;

    // 응가 생성
    if (now >= nextPoopAt && poopCount < 4) {
      poopCount   = Math.min(4, poopCount + 1);
      nextPoopAt  = now + POOP_INTERVAL_MS;
      logs.push({ msg: `${s.name}이(가) 응가했어요! 💩 청소해주세요!`, ts: now, type: 'poop' });
    }
  } else {
    hunger    = clamp(hunger    - 0.015, 0, 100);
    affection = clamp(affection + 0.05,  0, 100);
  }

  const tickable = s.stage === 'EGG' || s.stage === 'BABY' || s.stage === 'TODDLER' || s.stage === 'TEEN';
  if (tickable) {
    evolutionTicks = Math.max(0, evolutionTicks - 1);
  }

  let state: TamagotchiStatus = {
    ...s, hunger, affection, training, isSick, poopCount, careMistakes,
    evolutionTicks, nextPoopAt, lastUpdate: now,
    log: logs.length ? mergeLogs(logs, s.log) : s.log,
  };

  // 틱 기반 진화 트리거
  if (tickable && evolutionTicks === 0) {
    state = runEvolution(state, now);
  }

  // 나이 기반 진화 (ADULT → SECRET or SENIOR)
  const age = getAgeHours(state, now);

  if (state.stage === 'ADULT') {
    if (state.id === 'MAME' && state.careMistakes >= 5 && state.poopCount >= 2) {
      state = {
        ...state,
        id: 'OYAJI',
        stage: 'SECRET',
        log: addLog(state.log, `🎭 히든 캐릭터! ${state.name}이(가) 오야지치로 변했어요!`, now, 'evolution'),
      };
    } else if (age >= SENIOR_AGE_HOURS) {
      state = {
        ...state,
        id: 'SENIOR_ALL',
        stage: 'SENIOR',
        log: addLog(state.log, `👴 ${state.name}이(가) 노화했어요...`, now, 'evolution'),
      };
    }
  }

  // 사망 조건: SENIOR(age≥26일 or hunger=0), SECRET(age≥26일)
  if (state.stage === 'SENIOR' || state.stage === 'SECRET') {
    if (age >= DEAD_AGE_HOURS || state.hunger === 0) {
      state = {
        ...state,
        stage: 'DEAD',
        log: addLog(state.log, `😢 ${state.name}이(가) 무지개 다리를 건넜어요...`, now, 'death'),
      };
    }
  }

  return state;
}

// 수학적 벌크 스탯 감소 (장기 오프라인 정산용)
function bulkDecay(s: TamagotchiStatus, ticks: number, startTime: number): TamagotchiStatus {
  let { hunger, affection, poopCount, evolutionTicks, nextPoopAt } = s;
  const endTime = startTime + ticks * 10_000;
  const logs: LogEntry[] = [];

  if (!s.isSleeping) {
    hunger    = clamp(hunger    - 0.03  * ticks, 0, 100);
    affection = clamp(affection - 0.015 * ticks, 0, 100);
    if (poopCount > 0) affection = clamp(affection - 0.01 * ticks, 0, 100);
  } else {
    hunger    = clamp(hunger    - 0.015 * ticks, 0, 100);
    affection = clamp(affection + 0.05  * ticks, 0, 100);
  }

  // 응가 누적 (4시간마다 1개, 최대 4개)
  let p = nextPoopAt;
  while (p <= endTime && poopCount < 4) {
    poopCount++;
    logs.push({ msg: `${s.name}이(가) 응가했어요! 💩 청소해주세요!`, ts: p, type: 'poop' });
    p += POOP_INTERVAL_MS;
  }
  nextPoopAt = p;

  const isTickable = ['EGG', 'BABY', 'TODDLER', 'TEEN'].includes(s.stage);
  if (isTickable) evolutionTicks = Math.max(0, evolutionTicks - ticks);

  return {
    ...s, hunger, affection, poopCount, evolutionTicks, nextPoopAt,
    log: logs.length ? mergeLogs(logs, s.log) : s.log,
  };
}

// 오프라인 방치 정산 — 장기간도 수학적으로 고속 처리
export function catchUp(state: TamagotchiStatus, now: number): TamagotchiStatus {
  if (state.stage === 'DEAD') return { ...state, lastUpdate: now };

  const TICK_MS = 10_000;
  const elapsed = now - state.lastUpdate;
  let remainingTicks = Math.floor(elapsed / TICK_MS);
  if (remainingTicks <= 0) return { ...state, lastUpdate: now };

  let cur = { ...state };
  let t = state.lastUpdate;

  while (remainingTicks > 0 && cur.stage !== 'DEAD') {
    const isTickable = ['EGG', 'BABY', 'TODDLER', 'TEEN'].includes(cur.stage);

    if (isTickable) {
      // 다음 진화까지의 틱 수만 처리
      const consume = Math.min(remainingTicks, cur.evolutionTicks || 1);
      cur = bulkDecay(cur, consume, t);
      t += consume * TICK_MS;
      remainingTicks -= consume;

      if (cur.evolutionTicks <= 0) {
        cur = runEvolution(cur, t);
      }
    } else {
      // ADULT/SECRET/SENIOR: 나이 기반이므로 수학적 일괄 처리
      cur = bulkDecay(cur, remainingTicks, t);
      t += remainingTicks * TICK_MS;
      remainingTicks = 0;
    }

    // 나이 기반 진화 체크
    const age = getAgeHours(cur, t);
    if (cur.stage === 'ADULT') {
      if (cur.id === 'MAME' && cur.careMistakes >= 5 && cur.poopCount >= 2) {
        cur = { ...cur, id: 'OYAJI', stage: 'SECRET',
          log: addLog(cur.log, `🎭 히든 캐릭터! ${cur.name}이(가) 오야지치로 변했어요!`, t, 'evolution') };
      } else if (age >= SENIOR_AGE_HOURS) {
        cur = { ...cur, id: 'SENIOR_ALL', stage: 'SENIOR',
          log: addLog(cur.log, `👴 ${cur.name}이(가) 노화했어요...`, t, 'evolution') };
      }
    }
    if (cur.stage === 'SENIOR' || cur.stage === 'SECRET') {
      if (age >= DEAD_AGE_HOURS || cur.hunger <= 0) {
        cur = { ...cur, stage: 'DEAD',
          log: addLog(cur.log, `😢 ${cur.name}이(가) 무지개 다리를 건넜어요...`, t, 'death') };
      }
    }
  }

  return { ...cur, lastUpdate: now };
}

// ── 액션 함수 ────────────────────────────────────────────

function canAct(s: TamagotchiStatus): boolean {
  return s.stage !== 'DEAD' && s.stage !== 'EGG' && !s.isSleeping;
}

export function feedMeal(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  return {
    ...s,
    hunger: clamp(s.hunger + 30, 0, 100),
    log: addLog(s.log, `${s.name}에게 밥을 먹였어요! 🍙`, now, 'feed'),
  };
}

export function playWith(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s) || s.isSick) return s;
  const now = Date.now();
  return {
    ...s,
    affection: clamp(s.affection + 20, 0, 100),
    training: clamp(s.training + 3, 0, 100),
    log: addLog(s.log, `${s.name}과(와) 놀았어요! 🎮`, now, 'play'),
  };
}

export function healSick(s: TamagotchiStatus): TamagotchiStatus {
  if (!s.isSick || s.stage === 'DEAD') return s;
  const now = Date.now();
  return {
    ...s,
    isSick: false,
    affection: clamp(s.affection - 10, 0, 100),
    log: addLog(s.log, `${s.name}에게 약을 줬어요! 💊 빨리 나아요~`, now, 'heal'),
  };
}

export function cleanPoop(s: TamagotchiStatus): TamagotchiStatus {
  if (s.poopCount === 0 || s.stage === 'DEAD') return s;
  const now = Date.now();
  return {
    ...s,
    poopCount: 0,
    log: addLog(s.log, `응가를 깨끗이 치웠어요! 🧹`, now, 'clean'),
  };
}

export function toggleSleep(s: TamagotchiStatus): TamagotchiStatus {
  if (s.stage === 'DEAD' || s.stage === 'EGG') return s;
  const now = Date.now();
  const sleeping = !s.isSleeping;
  return {
    ...s,
    isSleeping: sleeping,
    log: addLog(
      s.log,
      sleeping ? `${s.name}이(가) 잠들었어요 💤` : `${s.name}이(가) 일어났어요! ☀️`,
      now,
      'sleep',
    ),
  };
}

export function trainPet(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  return {
    ...s,
    training: clamp(s.training + 10, 0, 100),
    affection: clamp(s.affection - 5, 0, 100),
    log: addLog(s.log, `${s.name}을(를) 훈련시켰어요! 📚 훈련도 +10`, now, 'train'),
  };
}

export function feedSnack(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  return {
    ...s,
    hunger:    clamp(s.hunger    + 15, 0, 100),
    affection: clamp(s.affection + 10, 0, 100),
    log: addLog(s.log, `${s.name}에게 간식을 줬어요! 🍬 맛있어요~`, now, 'feed'),
  };
}

export function rewardGame(s: TamagotchiStatus, won: boolean): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  if (won) {
    return {
      ...s,
      affection: clamp(s.affection + 20, 0, 100),
      training:  clamp(s.training  +  5, 0, 100),
      log: addLog(s.log, `🎮 게임에서 이겼어요! ${s.name}이(가) 신나했어요! ❤️+20`, now, 'play'),
    };
  }
  return {
    ...s,
    log: addLog(s.log, `🎮 게임에서 졌어요... 다음엔 이길 거예요!`, now, 'play'),
  };
}

export function getStatusMessage(s: TamagotchiStatus): string {
  if (s.stage === 'DEAD')        return '무지개 다리를 건넜어요...';
  if (s.stage === 'EGG')         return '알에서 깨어나길 기다리는 중... 🥚';
  if (s.isSleeping)              return '쿨쿨 자고 있어요 💤';
  if (s.isSick)                  return '아파요! 약을 주세요! 🤒';
  if (s.poopCount >= 3)          return '너무 더러워요! 청소해주세요! 💩';
  if (s.hunger < 20)             return '배가 너무 고파요! 밥 주세요! 🍙';
  if (s.hunger < 40)             return '배가 고파요...';
  if (s.affection < 20)          return '너무 슬퍼요... 놀아주세요! 😢';
  if (s.affection < 40)          return '심심해요. 놀아주세요 🎮';
  if (s.affection > 75 && s.hunger > 60) return '행복해요! 오늘도 즐거워요 😊';
  return '잘 지내고 있어요 😌';
}

export function getStageName(stage: GrowthStage): string {
  const names: Record<GrowthStage, string> = {
    EGG: '알', BABY: '아기', TODDLER: '어린이', TEEN: '청소년',
    ADULT: '성인', SECRET: '히든', SENIOR: '노화', DEAD: '영면',
  };
  return names[stage];
}

export function formatAgeHours(hours: number): string {
  if (hours < 1)   return `${Math.floor(hours * 60)}분`;
  if (hours < 24)  return `${Math.floor(hours)}시간`;
  return `${Math.floor(hours / 24)}일`;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function addLog(log: LogEntry[], msg: string, ts: number, type: LogType): LogEntry[] {
  return [{ msg, ts, type }, ...log.slice(0, 49)];
}

function mergeLogs(newLogs: LogEntry[], existing: LogEntry[]): LogEntry[] {
  return [...newLogs, ...existing].slice(0, 50);
}
