// Retro Pixel Tamagotchi Simulator — core game logic (v3: full original mechanics)

export type GrowthStage =
  | 'EGG' | 'BABY' | 'TODDLER' | 'TEEN' | 'ADULT' | 'SECRET' | 'SENIOR' | 'DEAD';

export type CharacterId =
  | 'EGG'
  | 'SIROBEBI'    // 시로베비치 — BABY
  | 'MARU'        // 마루치    — TODDLER
  | 'TONGARI'     // 톤가리치  — TODDLER variant
  | 'HASHI'       // 해시치    — TODDLER variant
  | 'TAMA'        // 타마치    — TEEN (방치≤2)
  | 'KUCHITAMA'   // 쿠치타마치 — TEEN (방치>2)
  | 'MAME'        // 마메치    — ADULT 최상 (훈육100%+방치0)
  | 'GINJIRO'     // 긴지로치  — ADULT 우수
  | 'KUCHIPACHI'  // 쿠치파치  — ADULT 보통
  | 'HASHIZO'     // 하시조치  — ADULT (KUCHITAMA, 훈육양호)
  | 'GOJO'        // 고조치    — ADULT (훈육중간)
  | 'NYORO'       // 날롯치    — ADULT 최하 (방치 심함)
  | 'OYAJI'       // 오야지치  — SECRET (훈육0+케어양호 이스터에그)
  | 'SENIOR_ALL'; // 노화 캐릭터

export type LogType =
  | 'feed' | 'play' | 'heal' | 'clean' | 'sleep' | 'discipline' | 'light'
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
  hunger: number;       // 0~100 (25 단위로 ■□□□ 하트 표시)
  affection: number;    // 0~100
  training: number;     // 0,25,50,75,100 — 훈육도
  weight: number;       // 체중 (MIN_WEIGHT~99)
  isSleeping: boolean;
  lightOn: boolean;     // 수면 중 조명 켜짐 (true = 수면 방해)
  isSick: boolean;
  sickTreatmentsNeeded: number;  // 완치까지 필요한 치료 횟수 (1~3)
  sickTreatmentsGiven: number;   // 지금까지 치료 횟수
  poopCount: number;    // 0~4
  careMistakes: number;
  evolutionTicks: number;
  birthday: number;     // ms timestamp
  lastUpdate: number;   // ms timestamp
  nextPoopAt: number;   // ms timestamp
  nextPeriodicSickAt: number;  // 다음 정기 질병 ms
  isCalling: boolean;          // 가짜 호출 중 (훈육 기회)
  callStartAt: number;         // 호출 시작 ms
  nextCallAt: number;          // 다음 가짜 호출 ms
  fakeCallsLeft: number;       // 이번 단계 남은 훈육 기회 (0~4)
  seniorAgeHours: number;      // SENIOR 진입 나이 (캐릭터별)
  deadAgeHours: number;        // 사망 나이 (캐릭터별)
  generation: number;
  log: LogEntry[];
}

// ── 상수 ──────────────────────────────────────────────────

// 1 tick = 10초 / 1일 = 8,640틱
const TICKS: Partial<Record<GrowthStage, number>> = {
  EGG:     25_920,   // 3일
  BABY:    86_400,   // 10일
  TODDLER: 86_400,   // 10일
  TEEN:    259_200,  // 30일
};

const POOP_INTERVAL_MS       = 3 * 60 * 60 * 1000;   // 3시간마다 응가 (원작)
const FAKE_CALL_INTERVAL_MS  = 7 * 24 * 60 * 60 * 1000; // 7일마다 훈육 기회 (TEEN 30일 중 4번)
const PERIODIC_SICK_INTERVAL_MS = 3 * 24 * 60 * 60 * 1000; // 성인 이후 3일마다 정기 질병

// 캐릭터별 취침/기상 시간 (24시간제) — 원작 P1 기반
export const SLEEP_HOURS: Record<CharacterId, { bed: number; wake: number }> = {
  EGG:        { bed: 22, wake: 8  },
  SIROBEBI:   { bed: 20, wake: 9  },
  MARU:       { bed: 20, wake: 9  },
  TONGARI:    { bed: 20, wake: 9  },
  HASHI:      { bed: 20, wake: 9  },
  TAMA:       { bed: 21, wake: 9  },
  KUCHITAMA:  { bed: 21, wake: 9  },
  MAME:       { bed: 22, wake: 9  },
  GINJIRO:    { bed: 22, wake: 9  },
  KUCHIPACHI: { bed: 22, wake: 9  },
  HASHIZO:    { bed: 22, wake: 9  },
  GOJO:       { bed: 22, wake: 9  },
  NYORO:      { bed: 22, wake: 9  },
  OYAJI:      { bed: 22, wake: 9  },
  SENIOR_ALL: { bed: 21, wake: 10 },
};

// 캐릭터별 성인 생활 기간 (일, ADULT 단계 진입 후)
const ADULT_LIFESPAN_DAYS: Partial<Record<CharacterId, number>> = {
  MAME: 730, GINJIRO: 600, KUCHIPACHI: 400,
  HASHIZO: 365, GOJO: 270, NYORO: 120, OYAJI: 365,
};

// 캐릭터별 노화 생활 기간 (일, SENIOR 단계 진입 후)
const SENIOR_LIFESPAN_DAYS: Partial<Record<CharacterId, number>> = {
  MAME: 1825, GINJIRO: 1460, KUCHIPACHI: 1095,
  HASHIZO: 1095, GOJO: 730, NYORO: 365, OYAJI: 730, SENIOR_ALL: 1095,
};

// 캐릭터별 최소 체중
export const MIN_WEIGHT: Partial<Record<CharacterId, number>> = {
  EGG: 5, SIROBEBI: 5, MARU: 10, TONGARI: 10, HASHI: 10,
  TAMA: 15, KUCHITAMA: 15, MAME: 20, GINJIRO: 20,
  KUCHIPACHI: 25, HASHIZO: 20, GOJO: 25, NYORO: 20,
  OYAJI: 30, SENIOR_ALL: 20,
};

// 성인 단계 시작일 (EGG3+BABY10+TODDLER10+TEEN30 = 53일)
const ADULT_START_DAYS = 53;

// ── 유틸리티 ──────────────────────────────────────────────

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function addLog(log: LogEntry[], msg: string, ts: number, type: LogType): LogEntry[] {
  return [{ msg, ts, type }, ...log.slice(0, 49)];
}

function mergeLogs(newLogs: LogEntry[], existing: LogEntry[]): LogEntry[] {
  return [...newLogs, ...existing].slice(0, 50);
}

function rand1to(n: number): number {
  return 1 + Math.floor(Math.random() * n);
}

export function getAgeHours(s: TamagotchiStatus, now: number): number {
  return (now - s.birthday) / 3_600_000;
}

function minWeight(id: CharacterId): number {
  return MIN_WEIGHT[id] ?? 10;
}

// 현재 시간이 수면 구간인지 확인
function shouldBeSleeping(id: CharacterId, nowMs: number): boolean {
  const sch = SLEEP_HOURS[id];
  if (!sch) return false;
  const hour = new Date(nowMs).getHours();
  // bed > wake: 자정 걸침 (예: bed=22, wake=9 → 22:00~09:00)
  return sch.bed > sch.wake
    ? (hour >= sch.bed || hour < sch.wake)
    : (hour >= sch.bed && hour < sch.wake);
}

// ── 진화 ─────────────────────────────────────────────────

function runEvolution(s: TamagotchiStatus, now: number): TamagotchiStatus {
  let nextId: CharacterId = s.id;
  let nextStage: GrowthStage = s.stage;
  let nextTicks = 9_999_999;
  let msg = '';
  let newSenior = s.seniorAgeHours;
  let newDead = s.deadAgeHours;
  let newFakeLeft = s.fakeCallsLeft;
  let newNextCall = s.nextCallAt;
  let newSickNeeded = 0;
  let newPeriodicSick = s.nextPeriodicSickAt;

  switch (s.stage) {
    case 'EGG':
      nextId = 'SIROBEBI';
      nextStage = 'BABY';
      nextTicks = TICKS.BABY!;
      newSickNeeded = 1;
      newFakeLeft = 4;
      newNextCall = now + FAKE_CALL_INTERVAL_MS;
      msg = `${s.name}이(가) 알에서 깨어났어요! 🐣 조금 아파요...`;
      break;

    case 'BABY':
      nextId = 'MARU';
      nextStage = 'TODDLER';
      nextTicks = TICKS.TODDLER!;
      newSickNeeded = 1;
      msg = `${s.name}이(가) 어린이로 자랐어요! 🌱 몸이 나빠졌어요...`;
      break;

    case 'TODDLER':
      nextId = s.careMistakes <= 2 ? 'TAMA' : 'KUCHITAMA';
      nextStage = 'TEEN';
      nextTicks = TICKS.TEEN!;
      newSickNeeded = rand1to(2);
      newFakeLeft = 4;
      newNextCall = now + FAKE_CALL_INTERVAL_MS;
      msg = `${s.name}이(가) 청소년이 됐어요! → ${nextId === 'TAMA' ? '타마치' : '쿠치타마치'}`;
      break;

    case 'TEEN': {
      // 이스터에그: 훈육 0% + 케어 양호 = 오야지치
      if (s.training === 0 && s.careMistakes <= 1) {
        nextId = 'OYAJI';
        nextStage = 'SECRET';
        newSenior = (ADULT_START_DAYS + 365) * 24;
        newDead = (ADULT_START_DAYS + 365 + 730) * 24;
        msg = `🎭 훈육을 전혀 안 받은 ${s.name}이(가) 오야지치로! 비밀 캐릭터!`;
      } else if (s.id === 'TAMA') {
        if (s.training === 100 && s.careMistakes === 0) nextId = 'MAME';
        else if (s.training >= 75 && s.careMistakes <= 2) nextId = 'GINJIRO';
        else if (s.careMistakes <= 4) nextId = 'KUCHIPACHI';
        else nextId = 'NYORO';
      } else {
        if (s.training >= 75) nextId = 'HASHIZO';
        else if (s.training >= 50) nextId = 'GOJO';
        else nextId = 'NYORO';
      }

      if (nextStage !== 'SECRET') {
        nextStage = 'ADULT';
        const adultDays = ADULT_LIFESPAN_DAYS[nextId] ?? 400;
        const seniorDays = SENIOR_LIFESPAN_DAYS[nextId] ?? 1095;
        newSenior = (ADULT_START_DAYS + adultDays) * 24;
        newDead   = newSenior + seniorDays * 24;
        const adultNames: Partial<Record<CharacterId, string>> = {
          MAME: '마메치', GINJIRO: '긴지로치', KUCHIPACHI: '쿠치파치',
          HASHIZO: '하시조치', GOJO: '고조치', NYORO: '날롯치',
        };
        msg = `✨ ${s.name}이(가) 어른이 됐어요! → ${adultNames[nextId] ?? nextId}`;
      }

      newSickNeeded = rand1to(3);
      newFakeLeft = 0;
      newPeriodicSick = now + 12 * 24 * 3600 * 1000; // 12일 후 첫 정기 질병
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
    isSick: newSickNeeded > 0,
    sickTreatmentsNeeded: newSickNeeded,
    sickTreatmentsGiven: 0,
    fakeCallsLeft: newFakeLeft,
    nextCallAt: newNextCall,
    seniorAgeHours: newSenior,
    deadAgeHours: newDead,
    nextPeriodicSickAt: newPeriodicSick,
    log: addLog(s.log, msg, now, 'evolution'),
  };
}

// ── 틱 처리 ──────────────────────────────────────────────

export function applyTick(s: TamagotchiStatus, now: number): TamagotchiStatus {
  if (s.stage === 'DEAD') return s;

  let {
    hunger, affection, weight, isSleeping, lightOn,
    isSick, sickTreatmentsNeeded, sickTreatmentsGiven,
    poopCount, careMistakes, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isCalling, callStartAt, nextCallAt, fakeCallsLeft,
  } = s;
  const logs: LogEntry[] = [];
  const prevHunger = hunger;
  const prevPoop   = poopCount;

  // 1) 자동 수면 스케줄 (EGG/DEAD 제외)
  if (s.stage !== 'EGG') {
    const sleeping = shouldBeSleeping(s.id, now);
    if (sleeping && !isSleeping) {
      isSleeping = true;
      lightOn    = true; // 자동 취침 — 조명 꺼야 함
      logs.push({ msg: `${s.name}이(가) 잠들었어요 💤 불을 꺼주세요!`, ts: now, type: 'sleep' });
    } else if (!sleeping && isSleeping) {
      isSleeping = false;
      lightOn    = false;
      logs.push({ msg: `${s.name}이(가) 일어났어요! ☀️`, ts: now, type: 'sleep' });
    }
  }

  // 2) 스탯 감소/회복
  if (!isSleeping) {
    hunger    = clamp(hunger    - 0.015, 0, 100);
    affection = clamp(affection - 0.012, 0, 100);
  } else {
    hunger    = clamp(hunger    - 0.005, 0, 100);
    affection = clamp(affection + (lightOn ? 0 : 0.008), 0, 100); // 조명 방해 시 회복 없음
  }
  if (poopCount > 0)                       affection = clamp(affection - 0.005, 0, 100);
  if (weight > minWeight(s.id) + 20)       affection = clamp(affection - 0.005, 0, 100);

  // 3) 가짜 호출 생성 (TEEN 단계만, 훈육 기회)
  if (
    s.stage === 'TEEN' && !isCalling && fakeCallsLeft > 0 &&
    !isSleeping && !isSick && hunger > 50 && affection > 50 && now >= nextCallAt
  ) {
    isCalling   = true;
    callStartAt = now;
    fakeCallsLeft--;
    nextCallAt  = now + FAKE_CALL_INTERVAL_MS;
    logs.push({ msg: `📚 ${s.name}이(가) 이유없이 떼를 써요! 꾸짖기 기회!`, ts: now, type: 'discipline' });
  }

  // 4) 가짜 호출 무시 (15분 방치 → 훈육 기회 소멸, care mistake 없음)
  if (isCalling && (now - callStartAt) >= 15 * 60 * 1000) {
    isCalling = false;
    logs.push({ msg: `훈육 기회를 놓쳤어요... 훈육도가 오르지 않아요.`, ts: now, type: 'discipline' });
  }

  // 5) 케어 실수
  if (prevHunger >= 25 && hunger < 25) careMistakes++;
  if (prevPoop < 3 && poopCount >= 3)  careMistakes++;

  // 6) 응가 생성
  if (now >= nextPoopAt && poopCount < 4) {
    poopCount++;
    nextPoopAt = now + POOP_INTERVAL_MS;
    logs.push({ msg: `${s.name}이(가) 응가했어요! 💩 청소해주세요!`, ts: now, type: 'poop' });
  }

  // 7) 응가 방치 → 질병 (0.01% 확률)
  if (!isSleeping && poopCount > 0 && !isSick && Math.random() < 0.0001) {
    isSick = true;
    sickTreatmentsNeeded = rand1to(2);
    sickTreatmentsGiven  = 0;
    logs.push({ msg: `${s.name}이(가) 응가 때문에 아파요! 💊`, ts: now, type: 'sick' });
  }

  // 8) 정기 질병 (ADULT/SECRET/SENIOR)
  const isAdult = s.stage === 'ADULT' || s.stage === 'SECRET' || s.stage === 'SENIOR';
  if (isAdult && !isSick && now >= nextPeriodicSickAt) {
    isSick = true;
    sickTreatmentsNeeded = rand1to(2);
    sickTreatmentsGiven  = 0;
    nextPeriodicSickAt  += PERIODIC_SICK_INTERVAL_MS;
    logs.push({ msg: `${s.name}이(가) 갑자기 아파요! 💊 치료해주세요!`, ts: now, type: 'sick' });
  }

  // 9) evolutionTicks 카운트다운
  const tickable = s.stage === 'EGG' || s.stage === 'BABY' || s.stage === 'TODDLER' || s.stage === 'TEEN';
  if (tickable) evolutionTicks = Math.max(0, evolutionTicks - 1);

  let state: TamagotchiStatus = {
    ...s,
    hunger, affection, weight, isSleeping, lightOn,
    isSick, sickTreatmentsNeeded, sickTreatmentsGiven,
    poopCount, careMistakes, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isCalling, callStartAt, nextCallAt, fakeCallsLeft,
    lastUpdate: now,
    log: logs.length ? mergeLogs(logs, s.log) : s.log,
  };

  // 10) 틱 기반 진화
  if (tickable && evolutionTicks === 0) {
    state = runEvolution(state, now);
  }

  // 11) 나이 기반 진화 (ADULT → SENIOR)
  const age = getAgeHours(state, now);
  if ((state.stage === 'ADULT') && age >= state.seniorAgeHours) {
    state = {
      ...state,
      id: 'SENIOR_ALL',
      stage: 'SENIOR',
      log: addLog(state.log, `👴 ${state.name}이(가) 노화했어요...`, now, 'evolution'),
    };
  }

  // SECRET(OYAJI) → SENIOR 체크
  if (state.stage === 'SECRET' && age >= state.seniorAgeHours) {
    state = {
      ...state,
      id: 'SENIOR_ALL',
      stage: 'SENIOR',
      log: addLog(state.log, `👴 오야지치가 노화했어요...`, now, 'evolution'),
    };
  }

  // 12) 사망
  if (state.stage === 'SENIOR') {
    if (age >= state.deadAgeHours || state.hunger <= 0) {
      state = {
        ...state,
        stage: 'DEAD',
        log: addLog(state.log, `😢 ${state.name}이(가) 무지개 다리를 건넜어요...`, now, 'death'),
      };
    }
  }

  return state;
}

// ── 벌크 감소 (오프라인 정산용) ───────────────────────────

function bulkDecay(s: TamagotchiStatus, ticks: number, startTime: number): TamagotchiStatus {
  let { hunger, affection, poopCount, evolutionTicks, nextPoopAt, nextPeriodicSickAt,
        isSick, sickTreatmentsNeeded, sickTreatmentsGiven } = s;
  const endTime = startTime + ticks * 10_000;
  const logs: LogEntry[] = [];

  // 평균 수면 비율 반영 (11/24 수면, 13/24 깨어있음)
  const avgHunger = 0.0107; // (13/24)*0.015+(11/24)*0.005
  const avgAff    = -0.003; // (13/24)*(-0.012)+(11/24)*(0.008), 실제로 약간 감소
  hunger    = clamp(hunger    - avgHunger * ticks, 0, 100);
  affection = clamp(affection + avgAff    * ticks, 0, 100);

  // 응가 누적
  let p = nextPoopAt;
  while (p <= endTime && poopCount < 4) {
    poopCount++;
    logs.push({ msg: `${s.name}이(가) 응가했어요! 💩`, ts: p, type: 'poop' });
    p += POOP_INTERVAL_MS;
  }
  nextPoopAt = p;

  // 정기 질병 (ADULT/SECRET/SENIOR)
  const isAdult = s.stage === 'ADULT' || s.stage === 'SECRET' || s.stage === 'SENIOR';
  while (isAdult && !isSick && endTime >= nextPeriodicSickAt) {
    isSick = true;
    sickTreatmentsNeeded = 2;
    sickTreatmentsGiven  = 0;
    logs.push({ msg: `${s.name}이(가) 아파요! 💊`, ts: nextPeriodicSickAt, type: 'sick' });
    nextPeriodicSickAt += PERIODIC_SICK_INTERVAL_MS;
  }

  const tickable = s.stage === 'EGG' || s.stage === 'BABY' || s.stage === 'TODDLER' || s.stage === 'TEEN';
  if (tickable) evolutionTicks = Math.max(0, evolutionTicks - ticks);

  return {
    ...s, hunger, affection, poopCount, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isSick, sickTreatmentsNeeded, sickTreatmentsGiven,
    log: logs.length ? mergeLogs(logs, s.log) : s.log,
  };
}

// ── 오프라인 정산 ─────────────────────────────────────────

export function catchUp(state: TamagotchiStatus, now: number): TamagotchiStatus {
  if (state.stage === 'DEAD') return { ...state, lastUpdate: now };

  const TICK_MS = 10_000;
  const elapsed = now - state.lastUpdate;
  let remainingTicks = Math.floor(elapsed / TICK_MS);
  if (remainingTicks <= 0) return { ...state, lastUpdate: now };

  let cur = { ...state };
  let t = state.lastUpdate;

  while (remainingTicks > 0 && cur.stage !== 'DEAD') {
    const isTickable =
      cur.stage === 'EGG' || cur.stage === 'BABY' ||
      cur.stage === 'TODDLER' || cur.stage === 'TEEN';

    if (isTickable) {
      const consume = Math.min(remainingTicks, cur.evolutionTicks || 1);
      cur = bulkDecay(cur, consume, t);
      t += consume * TICK_MS;
      remainingTicks -= consume;
      if (cur.evolutionTicks <= 0) cur = runEvolution(cur, t);
    } else {
      cur = bulkDecay(cur, remainingTicks, t);
      t += remainingTicks * TICK_MS;
      remainingTicks = 0;
    }

    const age = getAgeHours(cur, t);
    if (cur.stage === 'ADULT' && age >= cur.seniorAgeHours) {
      cur = { ...cur, id: 'SENIOR_ALL', stage: 'SENIOR',
        log: addLog(cur.log, `👴 ${cur.name}이(가) 노화했어요...`, t, 'evolution') };
    }
    if (cur.stage === 'SECRET' && age >= cur.seniorAgeHours) {
      cur = { ...cur, id: 'SENIOR_ALL', stage: 'SENIOR',
        log: addLog(cur.log, `👴 오야지치가 노화했어요...`, t, 'evolution') };
    }
    if (cur.stage === 'SENIOR' && (age >= cur.deadAgeHours || cur.hunger <= 0)) {
      cur = { ...cur, stage: 'DEAD',
        log: addLog(cur.log, `😢 ${cur.name}이(가) 무지개 다리를 건넜어요...`, t, 'death') };
    }
  }

  return { ...cur, lastUpdate: now };
}

// ── 마이그레이션 (구버전 데이터 호환) ─────────────────────

export function migrateStatus(s: Partial<TamagotchiStatus>, now: number): TamagotchiStatus {
  return {
    id:         'EGG',
    name:       '',
    stage:      'EGG',
    hunger:     80,
    affection:  80,
    training:   0,
    weight:     20,
    isSleeping: false,
    lightOn:    false,
    isSick:     false,
    sickTreatmentsNeeded: 0,
    sickTreatmentsGiven:  0,
    poopCount:  0,
    careMistakes: 0,
    evolutionTicks: TICKS.EGG!,
    birthday:   now,
    lastUpdate: now,
    nextPoopAt: now + POOP_INTERVAL_MS,
    nextPeriodicSickAt: now + 65 * 24 * 3600 * 1000,
    isCalling:   false,
    callStartAt: 0,
    nextCallAt:  now + FAKE_CALL_INTERVAL_MS,
    fakeCallsLeft: 4,
    seniorAgeHours: 18_792,
    deadAgeHours:   62_592,
    generation: 1,
    log: [],
    ...s,
  } as TamagotchiStatus;
}

// ── 액션 함수 ─────────────────────────────────────────────

function canAct(s: TamagotchiStatus): boolean {
  return s.stage !== 'DEAD' && s.stage !== 'EGG' && !s.isSleeping;
}

export function createPet(name: string, generation = 1): TamagotchiStatus {
  const now = Date.now();
  return {
    id: 'EGG',
    name,
    stage: 'EGG',
    hunger: 80,
    affection: 80,
    training: 0,
    weight: 5,
    isSleeping: false,
    lightOn: false,
    isSick: false,
    sickTreatmentsNeeded: 0,
    sickTreatmentsGiven: 0,
    poopCount: 0,
    careMistakes: 0,
    evolutionTicks: TICKS.EGG!,
    birthday: now,
    lastUpdate: now,
    nextPoopAt: now + POOP_INTERVAL_MS,
    nextPeriodicSickAt: now + 65 * 24 * 3600 * 1000,
    isCalling: false,
    callStartAt: 0,
    nextCallAt: now + FAKE_CALL_INTERVAL_MS,
    fakeCallsLeft: 4,
    seniorAgeHours: 18_792,
    deadAgeHours:   62_592,
    generation,
    log: [{ msg: `✨ ${name}이(가) 탄생했어요! 알에서 깨어나길 기다리는 중...`, ts: now, type: 'born' }],
  };
}

export function feedMeal(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  return {
    ...s,
    hunger: clamp(s.hunger + 30, 0, 100),
    weight: clamp(s.weight + 1, minWeight(s.id), 99),
    isCalling: false, // 진짜 배고팠다면 호출 해제
    log: addLog(s.log, `${s.name}에게 밥을 먹였어요! 🍙 체중 +1`, now, 'feed'),
  };
}

export function feedSnack(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  const overweight = s.weight >= minWeight(s.id) + 20;
  return {
    ...s,
    hunger:    clamp(s.hunger    + 15, 0, 100),
    affection: clamp(s.affection + 10, 0, 100),
    weight:    clamp(s.weight    +  2, minWeight(s.id), 99),
    log: addLog(
      s.log,
      `${s.name}에게 간식을 줬어요! 🍬 체중 +2${overweight ? ' ⚠️과체중 주의' : ''}`,
      now, 'feed'
    ),
  };
}

export function playWith(s: TamagotchiStatus): TamagotchiStatus {
  if (!canAct(s) || s.isSick) return s;
  const now = Date.now();
  return {
    ...s,
    affection: clamp(s.affection + 20, 0, 100),
    isCalling: false,
    log: addLog(s.log, `${s.name}과(와) 놀았어요! 🎮`, now, 'play'),
  };
}

export function healSick(s: TamagotchiStatus): TamagotchiStatus {
  if (!s.isSick || s.stage === 'DEAD') return s;
  const now = Date.now();
  const given = s.sickTreatmentsGiven + 1;
  const cured = given >= s.sickTreatmentsNeeded;
  return {
    ...s,
    isSick:                cured ? false : true,
    sickTreatmentsGiven:   cured ? 0 : given,
    sickTreatmentsNeeded:  cured ? 0 : s.sickTreatmentsNeeded,
    log: addLog(
      s.log,
      cured
        ? `✨ ${s.name}이(가) 다 나았어요!`
        : `💊 약을 줬어요 (${given}/${s.sickTreatmentsNeeded}회)`,
      now, 'heal'
    ),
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
    lightOn: sleeping ? true : false,
    log: addLog(
      s.log,
      sleeping ? `${s.name}이(가) 잠들었어요 💤 불을 꺼주세요!` : `${s.name}이(가) 일어났어요! ☀️`,
      now, 'sleep'
    ),
  };
}

export function toggleLight(s: TamagotchiStatus): TamagotchiStatus {
  if (s.stage === 'DEAD') return s;
  const now = Date.now();
  const newLight = !s.lightOn;
  return {
    ...s,
    lightOn: newLight,
    log: addLog(
      s.log,
      newLight ? `💡 불을 켰어요` : `💡 불을 껐어요 🌙`,
      now, 'light'
    ),
  };
}

export function scoldPet(s: TamagotchiStatus): TamagotchiStatus {
  if (!s.isCalling) return s;
  const now = Date.now();
  const newTraining = Math.min(100, s.training + 25);
  return {
    ...s,
    training:  newTraining,
    isCalling: false,
    log: addLog(s.log, `📚 꾸짖었어요! 훈육도 ${newTraining}%`, now, 'discipline'),
  };
}

// 하위 호환 — trainPet은 scoldPet으로 redirect
export function trainPet(s: TamagotchiStatus): TamagotchiStatus {
  return scoldPet(s);
}

export function rewardGame(s: TamagotchiStatus, won: boolean): TamagotchiStatus {
  if (!canAct(s)) return s;
  const now = Date.now();
  if (won) {
    return {
      ...s,
      affection: clamp(s.affection + 20, 0, 100),
      weight:    clamp(s.weight    -  1, minWeight(s.id), 99),
      log: addLog(s.log, `🎮 게임에서 이겼어요! ${s.name}이(가) 신나했어요! ❤️+20 ⚖️-1`, now, 'play'),
    };
  }
  return {
    ...s,
    log: addLog(s.log, `🎮 게임에서 졌어요... 다음엔 이길 거예요!`, now, 'play'),
  };
}

// ── 상태 메시지 ───────────────────────────────────────────

export function getStatusMessage(s: TamagotchiStatus): string {
  if (s.stage === 'DEAD')       return '무지개 다리를 건넜어요...';
  if (s.stage === 'EGG')        return '알에서 깨어나길 기다리는 중... 🥚';
  if (s.isCalling)              return '📚 훈육할 기회예요! 꾸짖어 주세요!';
  if (s.lightOn && s.isSleeping) return '💡 불을 꺼주세요! 잠을 못 자요!';
  if (s.isSick) {
    const prog = s.sickTreatmentsNeeded > 0
      ? ` (${s.sickTreatmentsGiven}/${s.sickTreatmentsNeeded})` : '';
    return `아파요! 약을 주세요! 🤒${prog}`;
  }
  if (s.weight > minWeight(s.id) + 20) return '과체중이에요! 게임으로 운동해요 ⚖️';
  if (s.isSleeping)             return '쿨쿨 자고 있어요 💤';
  if (s.poopCount >= 3)         return '너무 더러워요! 청소해주세요! 💩';
  if (s.hunger < 20)            return '배가 너무 고파요! 밥 주세요! 🍙';
  if (s.hunger < 40)            return '배가 고파요...';
  if (s.affection < 20)         return '너무 슬퍼요... 놀아주세요! 😢';
  if (s.affection < 40)         return '심심해요. 놀아주세요 🎮';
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
  if (hours < 1)  return `${Math.floor(hours * 60)}분`;
  if (hours < 24) return `${Math.floor(hours)}시간`;
  if (hours < 24 * 365) return `${Math.floor(hours / 24)}일`;
  return `${(hours / (24 * 365)).toFixed(1)}년`;
}
