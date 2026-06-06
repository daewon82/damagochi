// Retro Pixel Tamagotchi Simulator — core game logic (v4: full original P1 fidelity)

export type GrowthStage =
  | 'EGG' | 'BABY' | 'TODDLER' | 'TEEN' | 'ADULT' | 'SECRET' | 'SENIOR' | 'DEAD';

export type CharacterId =
  | 'EGG'
  | 'SIROBEBI'    // BABY
  | 'MARU'        // TODDLER
  | 'TONGARI'     // TODDLER variant
  | 'HASHI'       // TODDLER variant
  | 'TAMA'        // TEEN (방치≤2)
  | 'KUCHITAMA'   // TEEN (방치>2)
  | 'MAME'        // ADULT 최상
  | 'GINJIRO'     // ADULT 우수
  | 'KUCHIPACHI'  // ADULT 보통
  | 'HASHIZO'     // ADULT (KUCHITAMA 루트)
  | 'GOJO'        // ADULT 불량
  | 'NYORO'       // ADULT 최하
  | 'OYAJI'       // SECRET 이스터에그
  | 'SENIOR_ALL'; // 노화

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
  hunger: number;       // 0~100
  affection: number;    // 0~100
  training: number;     // 0,25,50,75,100 — 훈육도 5단계
  weight: number;
  isSleeping: boolean;
  lightOn: boolean;
  isSick: boolean;
  sickStartAt: number;          // 질병 시작 시각 (ms) — 24h 경과 시 사망 [Fix 1]
  sickTreatmentsNeeded: number;
  sickTreatmentsGiven: number;
  poopCount: number;    // 0~4
  careMistakes: number;
  evolutionTicks: number;
  birthday: number;
  lastUpdate: number;
  nextPoopAt: number;
  nextPeriodicSickAt: number;
  isCalling: boolean;
  callStartAt: number;
  nextCallAt: number;
  fakeCallsLeft: number;
  nextLightMistakeAt: number;   // 조명 케어실수 타이머 [Fix 6]
  prevAdultId: CharacterId | null; // 노화 전 성인 캐릭터 ID (시니어 스프라이트용) [Fix 8]
  seniorAgeHours: number;
  deadAgeHours: number;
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

const POOP_INTERVAL_MS           = 3  * 60 * 60 * 1000;   // 3시간
const FAKE_CALL_INTERVAL_MS      = 7  * 24 * 60 * 60 * 1000; // 7일 (TEEN)
const TODDLER_CALL_INTERVAL_MS   = 4  * 24 * 60 * 60 * 1000; // 4일 (TODDLER)
const PERIODIC_SICK_INTERVAL_MS  = 3  * 24 * 60 * 60 * 1000; // 3일
const ILLNESS_DEATH_MS           = 24 * 60 * 60 * 1000;      // 24시간 방치 시 사망 [Fix 1]
const LIGHT_MISTAKE_INTERVAL_MS  = 60 * 60 * 1000;           // 조명 1시간마다 케어실수 [Fix 6]
const FAKE_CALL_TIMEOUT_MS       = 15 * 60 * 1000;           // 훈육 기회 타임아웃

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

const ADULT_LIFESPAN_DAYS: Partial<Record<CharacterId, number>> = {
  MAME: 730, GINJIRO: 600, KUCHIPACHI: 400,
  HASHIZO: 365, GOJO: 270, NYORO: 120, OYAJI: 365,
};

const SENIOR_LIFESPAN_DAYS: Partial<Record<CharacterId, number>> = {
  MAME: 1825, GINJIRO: 1460, KUCHIPACHI: 1095,
  HASHIZO: 1095, GOJO: 730, NYORO: 365, OYAJI: 730, SENIOR_ALL: 1095,
};

export const MIN_WEIGHT: Partial<Record<CharacterId, number>> = {
  EGG: 5, SIROBEBI: 5, MARU: 10, TONGARI: 10, HASHI: 10,
  TAMA: 15, KUCHITAMA: 15, MAME: 20, GINJIRO: 20,
  KUCHIPACHI: 25, HASHIZO: 20, GOJO: 25, NYORO: 20,
  OYAJI: 30, SENIOR_ALL: 20,
};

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

function shouldBeSleeping(id: CharacterId, nowMs: number): boolean {
  const sch = SLEEP_HOURS[id];
  if (!sch) return false;
  const hour = new Date(nowMs).getHours();
  return sch.bed > sch.wake
    ? (hour >= sch.bed || hour < sch.wake)
    : (hour >= sch.bed && hour < sch.wake);
}

// ── 진화 ──────────────────────────────────────────────────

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
      // Fix 4: BABY→TODDLER 단계에서 준비 (아직 훈육 없음, TODDLER 진화 시 부여)
      msg = `${s.name}이(가) 알에서 깨어났어요! 🐣`;
      break;

    case 'BABY':
      nextId = 'MARU';
      nextStage = 'TODDLER';
      nextTicks = TICKS.TODDLER!;
      // Fix 4: TODDLER 단계 훈육 기회 2회 (4일 간격)
      newFakeLeft = 2;
      newNextCall = now + TODDLER_CALL_INTERVAL_MS;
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
        const adultDays  = ADULT_LIFESPAN_DAYS[nextId] ?? 400;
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
      newPeriodicSick = now + 12 * 24 * 3600 * 1000;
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
    sickStartAt: newSickNeeded > 0 ? now : s.sickStartAt, // 진화 시 질병 타이머 시작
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
    hunger, affection, weight, training, isSleeping, lightOn,
    isSick, sickTreatmentsNeeded, sickTreatmentsGiven, sickStartAt,
    poopCount, careMistakes, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isCalling, callStartAt, nextCallAt, fakeCallsLeft,
    nextLightMistakeAt,
  } = s;
  const logs: LogEntry[] = [];
  const prevHunger = hunger;

  // ① 자동 수면 스케줄
  if (s.stage !== 'EGG') {
    const sleeping = shouldBeSleeping(s.id, now);
    if (sleeping && !isSleeping) {
      isSleeping = true;
      lightOn = true; // 취침 시작 → 플레이어가 꺼야 함
      nextLightMistakeAt = now + LIGHT_MISTAKE_INTERVAL_MS;
      logs.push({ msg: `${s.name}이(가) 잠들었어요 💤 불을 꺼주세요!`, ts: now, type: 'sleep' });
    } else if (!sleeping && isSleeping) {
      isSleeping = false;
      lightOn = false;
      logs.push({ msg: `${s.name}이(가) 일어났어요! ☀️`, ts: now, type: 'sleep' });
    }
  }

  // ② [Fix 6] 수면 중 조명 방치 → 케어실수 (1시간마다)
  if (isSleeping && lightOn && now >= nextLightMistakeAt) {
    careMistakes++;
    nextLightMistakeAt = now + LIGHT_MISTAKE_INTERVAL_MS;
    logs.push({ msg: `💡 불을 끄지 않아 케어 실수! (${careMistakes}회 누적)`, ts: now, type: 'light' });
  }

  // ③ 스탯 감소/회복
  if (!isSleeping) {
    hunger    = clamp(hunger    - 0.015, 0, 100);
    affection = clamp(affection - 0.012, 0, 100);
  } else {
    hunger    = clamp(hunger    - 0.005, 0, 100);
    affection = clamp(affection + (lightOn ? 0 : 0.008), 0, 100); // 조명 방해 시 회복 없음
  }
  if (poopCount > 0)                 affection = clamp(affection - 0.005, 0, 100);
  if (weight > minWeight(s.id) + 20) affection = clamp(affection - 0.005, 0, 100);

  // ④ [Fix 2] hunger=0 도달 시 즉시 질병 발생
  if (prevHunger > 0 && hunger <= 0 && !isSick && s.stage !== 'EGG') {
    isSick = true;
    sickStartAt = now;
    sickTreatmentsNeeded = rand1to(2);
    sickTreatmentsGiven = 0;
    careMistakes++;
    logs.push({ msg: `💀 ${s.name}이(가) 굶어 쓰러졌어요! 빨리 치료해주세요!`, ts: now, type: 'sick' });
  }

  // ⑤ [Fix 1] 질병 24시간 방치 → 사망
  if (isSick && sickStartAt > 0 && (now - sickStartAt) >= ILLNESS_DEATH_MS) {
    return {
      ...s,
      stage: 'DEAD',
      isSick: false,
      lastUpdate: now,
      log: addLog(s.log, `💀 ${s.name}이(가) 병을 치료받지 못해 세상을 떠났어요...`, now, 'death'),
    };
  }

  // ⑥ [Fix 4] 가짜 호출 (TEEN + TODDLER)
  if (
    (s.stage === 'TEEN' || s.stage === 'TODDLER') &&
    !isCalling && fakeCallsLeft > 0 &&
    !isSleeping && !isSick && hunger > 50 && affection > 50 && now >= nextCallAt
  ) {
    isCalling = true;
    callStartAt = now;
    fakeCallsLeft--;
    nextCallAt = now + (s.stage === 'TODDLER' ? TODDLER_CALL_INTERVAL_MS : FAKE_CALL_INTERVAL_MS);
    logs.push({ msg: `📚 ${s.name}이(가) 이유 없이 떼를 써요! 꾸짖을 기회!`, ts: now, type: 'discipline' });
  }

  // ⑦ [Fix 5] 훈육 기회 타임아웃 → 훈육도 감소
  if (isCalling && (now - callStartAt) >= FAKE_CALL_TIMEOUT_MS) {
    isCalling = false;
    training = Math.max(0, training - 25);
    logs.push({ msg: `훈육 기회를 놓쳤어요! 훈육도 하락 📉 (현재 ${training}%)`, ts: now, type: 'discipline' });
  }

  // ⑧ 케어 실수 카운트 (배고픔 위험선 + 응가 방치)
  if (prevHunger >= 25 && hunger < 25) careMistakes++;

  // ⑨ 응가 생성
  if (now >= nextPoopAt && poopCount < 4) {
    poopCount++;
    nextPoopAt = now + POOP_INTERVAL_MS;
    logs.push({ msg: `${s.name}이(가) 응가했어요! 💩 청소해주세요!`, ts: now, type: 'poop' });
  }

  // ⑩ 응가 방치 → 질병 (Fix 3: poopCount 기반 차등 확률)
  if (!isSleeping && !isSick && s.stage !== 'EGG') {
    const poopChance =
      poopCount >= 4 ? 0.05  :  // 4개 쌓이면 5%/틱 (≒ 약 3~5분 내 확실)
      poopCount >= 3 ? 0.01  :  // 3개 → 1%/틱
      poopCount  > 0 ? 0.0002 : // 1~2개 → 0.02%/틱 (희박)
      0;
    if (poopChance > 0 && Math.random() < poopChance) {
      isSick = true;
      sickStartAt = now;
      sickTreatmentsNeeded = rand1to(2);
      sickTreatmentsGiven = 0;
      if (poopCount >= 3) careMistakes++; // 3개 이상 방치는 케어 실수
      logs.push({ msg: `${s.name}이(가) 응가 때문에 아파요! 💊 청소와 치료!`, ts: now, type: 'sick' });
    }
  }

  // ⑪ 정기 질병 (ADULT/SECRET/SENIOR)
  const isAdult = s.stage === 'ADULT' || s.stage === 'SECRET' || s.stage === 'SENIOR';
  if (isAdult && !isSick && now >= nextPeriodicSickAt) {
    isSick = true;
    sickStartAt = now;
    sickTreatmentsNeeded = rand1to(2);
    sickTreatmentsGiven = 0;
    nextPeriodicSickAt += PERIODIC_SICK_INTERVAL_MS;
    logs.push({ msg: `${s.name}이(가) 갑자기 아파요! 💊 치료해주세요!`, ts: now, type: 'sick' });
  }

  // ⑫ 진화 틱 카운트다운
  const tickable = s.stage === 'EGG' || s.stage === 'BABY' || s.stage === 'TODDLER' || s.stage === 'TEEN';
  if (tickable) evolutionTicks = Math.max(0, evolutionTicks - 1);

  let state: TamagotchiStatus = {
    ...s,
    hunger, affection, weight, training, isSleeping, lightOn,
    isSick, sickTreatmentsNeeded, sickTreatmentsGiven, sickStartAt,
    poopCount, careMistakes, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isCalling, callStartAt, nextCallAt, fakeCallsLeft,
    nextLightMistakeAt,
    lastUpdate: now,
    log: logs.length ? mergeLogs(logs, s.log) : s.log,
  };

  // ⑬ 틱 기반 진화
  if (tickable && evolutionTicks === 0) {
    state = runEvolution(state, now);
  }

  // ⑭ 나이 기반 노화 (Fix 8: prevAdultId 저장)
  const age = getAgeHours(state, now);
  if (state.stage === 'ADULT' && age >= state.seniorAgeHours) {
    state = {
      ...state,
      id: 'SENIOR_ALL',
      stage: 'SENIOR',
      prevAdultId: state.id, // [Fix 8] 노화 전 캐릭터 기억
      log: addLog(state.log, `👴 ${state.name}이(가) 노화했어요...`, now, 'evolution'),
    };
  }
  if (state.stage === 'SECRET' && age >= state.seniorAgeHours) {
    state = {
      ...state,
      id: 'SENIOR_ALL',
      stage: 'SENIOR',
      prevAdultId: state.id,
      log: addLog(state.log, `👴 오야지치가 노화했어요...`, now, 'evolution'),
    };
  }

  // ⑮ 사망 (나이 기반)
  if (state.stage === 'SENIOR' && (age >= state.deadAgeHours || state.hunger <= 0)) {
    state = {
      ...state,
      stage: 'DEAD',
      log: addLog(state.log, `😢 ${state.name}이(가) 무지개 다리를 건넜어요...`, now, 'death'),
    };
  }

  return state;
}

// ── 벌크 감소 (오프라인 정산) ─────────────────────────────

function bulkDecay(s: TamagotchiStatus, ticks: number, startTime: number): TamagotchiStatus {
  let {
    hunger, affection, poopCount, evolutionTicks, nextPoopAt, nextPeriodicSickAt,
    isSick, sickTreatmentsNeeded, sickTreatmentsGiven, sickStartAt,
  } = s;
  const endTime = startTime + ticks * 10_000;
  const logs: LogEntry[] = [];

  // 평균 수면 비율 반영 (11/24 수면, 13/24 깨어있음)
  const avgHunger = 0.0107;
  const avgAff    = -0.003;
  hunger    = clamp(hunger    - avgHunger * ticks, 0, 100);
  affection = clamp(affection + avgAff    * ticks, 0, 100);

  // [Fix 2] 오프라인 중 굶어서 질병
  if (hunger <= 0 && !isSick) {
    isSick = true;
    sickStartAt = endTime;
    sickTreatmentsNeeded = 2;
    sickTreatmentsGiven = 0;
    logs.push({ msg: `💀 ${s.name}이(가) 굶어 쓰러졌어요!`, ts: endTime, type: 'sick' });
  }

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
    sickStartAt = nextPeriodicSickAt; // [Fix 1] 질병 시작 시각 기록
    sickTreatmentsNeeded = 2;
    sickTreatmentsGiven = 0;
    logs.push({ msg: `${s.name}이(가) 아파요! 💊`, ts: nextPeriodicSickAt, type: 'sick' });
    nextPeriodicSickAt += PERIODIC_SICK_INTERVAL_MS;
  }

  const tickable = s.stage === 'EGG' || s.stage === 'BABY' || s.stage === 'TODDLER' || s.stage === 'TEEN';
  if (tickable) evolutionTicks = Math.max(0, evolutionTicks - ticks);

  return {
    ...s, hunger, affection, poopCount, evolutionTicks, nextPoopAt,
    nextPeriodicSickAt, isSick, sickTreatmentsNeeded, sickTreatmentsGiven, sickStartAt,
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

    // [Fix 1] 오프라인 중 질병 사망 체크
    if (cur.isSick && cur.sickStartAt > 0 && (t - cur.sickStartAt) >= ILLNESS_DEATH_MS) {
      cur = {
        ...cur, stage: 'DEAD',
        log: addLog(cur.log, `💀 ${cur.name}이(가) 병으로 세상을 떠났어요...`, t, 'death'),
      };
      break;
    }

    const age = getAgeHours(cur, t);
    if (cur.stage === 'ADULT' && age >= cur.seniorAgeHours) {
      cur = {
        ...cur, id: 'SENIOR_ALL', stage: 'SENIOR',
        prevAdultId: cur.id, // [Fix 8]
        log: addLog(cur.log, `👴 ${cur.name}이(가) 노화했어요...`, t, 'evolution'),
      };
    }
    if (cur.stage === 'SECRET' && age >= cur.seniorAgeHours) {
      cur = {
        ...cur, id: 'SENIOR_ALL', stage: 'SENIOR',
        prevAdultId: cur.id,
        log: addLog(cur.log, `👴 오야지치가 노화했어요...`, t, 'evolution'),
      };
    }
    if (cur.stage === 'SENIOR' && (age >= cur.deadAgeHours || cur.hunger <= 0)) {
      cur = {
        ...cur, stage: 'DEAD',
        log: addLog(cur.log, `😢 ${cur.name}이(가) 무지개 다리를 건넜어요...`, t, 'death'),
      };
    }
  }

  return { ...cur, lastUpdate: now };
}

// ── 마이그레이션 ──────────────────────────────────────────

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
    sickStartAt: 0,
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
    nextLightMistakeAt: now + LIGHT_MISTAKE_INTERVAL_MS,
    prevAdultId: null,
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
    sickStartAt: 0,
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
    nextLightMistakeAt: now + LIGHT_MISTAKE_INTERVAL_MS,
    prevAdultId: null,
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
    isCalling: false,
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
    isSick:               cured ? false : true,
    sickStartAt:          cured ? 0 : s.sickStartAt, // 완치 시 타이머 리셋
    sickTreatmentsGiven:  cured ? 0 : given,
    sickTreatmentsNeeded: cured ? 0 : s.sickTreatmentsNeeded,
    log: addLog(
      s.log,
      cured ? `✨ ${s.name}이(가) 다 나았어요!` : `💊 약을 줬어요 (${given}/${s.sickTreatmentsNeeded}회)`,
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
    nextLightMistakeAt: sleeping ? now + LIGHT_MISTAKE_INTERVAL_MS : s.nextLightMistakeAt,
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
    log: addLog(s.log, newLight ? `💡 불을 켰어요` : `💡 불을 껐어요 🌙`, now, 'light'),
  };
}

// [Fix 7] 꾸짖기: 진짜 배고플 때 꾸짖으면 패널티
export function scoldPet(s: TamagotchiStatus): TamagotchiStatus {
  if (s.stage === 'DEAD') return s;
  const now = Date.now();

  // 진짜 배고픔 상태에서 꾸짖기 → 애정 감소 패널티
  if (!s.isCalling && s.hunger < 25) {
    return {
      ...s,
      affection: clamp(s.affection - 20, 0, 100),
      log: addLog(s.log, `❌ 배가 고팠는데 꾸짖었어요! ${s.name}이(가) 상처받았어요...`, now, 'discipline'),
    };
  }

  // 가짜 호출이 아닌 평상시에는 효과 없음
  if (!s.isCalling) return s;

  // 올바른 훈육: 가짜 호출에 꾸짖기
  const newTraining = Math.min(100, s.training + 25);
  return {
    ...s,
    training: newTraining,
    isCalling: false,
    log: addLog(s.log, `📚 꾸짖었어요! 훈육도 ${newTraining}%`, now, 'discipline'),
  };
}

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
  if (s.stage === 'DEAD')          return '무지개 다리를 건넜어요...';
  if (s.stage === 'EGG')           return '알에서 깨어나길 기다리는 중... 🥚';
  if (s.isCalling)                 return '📚 훈육할 기회예요! 꾸짖어 주세요!';
  if (s.lightOn && s.isSleeping)   return '💡 불을 꺼주세요! 잠을 못 자요!';
  if (s.isSick) {
    const prog = s.sickTreatmentsNeeded > 0
      ? ` (${s.sickTreatmentsGiven}/${s.sickTreatmentsNeeded})` : '';
    const sickMs = s.sickStartAt > 0 ? Date.now() - s.sickStartAt : 0;
    const urgency = sickMs > 12 * 3600 * 1000 ? ' ⚠️위험!' : '';
    return `아파요! 약을 주세요! 🤒${prog}${urgency}`;
  }
  const minW = MIN_WEIGHT[s.id] ?? 10;
  if (s.weight > minW + 20)        return '과체중이에요! 게임으로 운동해요 ⚖️';
  if (s.isSleeping)                return '쿨쿨 자고 있어요 💤';
  if (s.poopCount >= 3)            return '너무 더러워요! 청소해주세요! 💩';
  if (s.hunger < 20)               return '배가 너무 고파요! 밥 주세요! 🍙';
  if (s.hunger < 40)               return '배가 고파요...';
  if (s.affection < 20)            return '너무 슬퍼요... 놀아주세요! 😢';
  if (s.affection < 40)            return '심심해요. 놀아주세요 🎮';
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
  if (hours < 1)           return `${Math.floor(hours * 60)}분`;
  if (hours < 24)          return `${Math.floor(hours)}시간`;
  if (hours < 24 * 365)   return `${Math.floor(hours / 24)}일`;
  return `${(hours / (24 * 365)).toFixed(1)}년`;
}

// ── 진화 진행 정보 ─────────────────────────────────────────

export interface EvolutionInfo {
  label: string;
  remaining: string;
  progressPct: number;
  isUrgent: boolean;
}

export function getEvolutionInfo(s: TamagotchiStatus, now: number): EvolutionInfo | null {
  if (s.stage === 'DEAD') return null;

  const fmtMs = (ms: number): string => {
    const t = Math.max(0, Math.floor(ms));
    const d = Math.floor(t / 86_400_000);
    const h = Math.floor((t % 86_400_000) / 3_600_000);
    const m = Math.floor((t % 3_600_000) / 60_000);
    if (d > 0) return `${d}일 ${h}시간`;
    if (h > 0) return `${h}시간 ${m}분`;
    return `${m}분`;
  };

  const STAGE_MAX: Partial<Record<GrowthStage, number>> = {
    EGG: 25_920, BABY: 86_400, TODDLER: 86_400, TEEN: 259_200,
  };

  const maxTicks = STAGE_MAX[s.stage];
  if (maxTicks !== undefined) {
    const remainMs = s.evolutionTicks * 10_000;
    const pct = Math.round(clamp((maxTicks - s.evolutionTicks) / maxTicks, 0, 1) * 100);
    return { label: '진화까지', remaining: fmtMs(remainMs), progressPct: pct, isUrgent: pct >= 90 };
  }

  if (s.stage === 'ADULT' || s.stage === 'SECRET') {
    const ageH = getAgeHours(s, now);
    const remainH = s.seniorAgeHours - ageH;
    const adultStartH = ADULT_START_DAYS * 24;
    const totalH = Math.max(1, s.seniorAgeHours - adultStartH);
    const pct = Math.round(clamp((ageH - adultStartH) / totalH, 0, 1) * 100);
    return { label: '노화까지', remaining: fmtMs(remainH * 3_600_000), progressPct: pct, isUrgent: remainH < 24 * 30 };
  }

  if (s.stage === 'SENIOR') {
    const ageH = getAgeHours(s, now);
    const remainH = s.deadAgeHours - ageH;
    const totalH = Math.max(1, s.deadAgeHours - s.seniorAgeHours);
    const pct = Math.round(clamp((ageH - s.seniorAgeHours) / totalH, 0, 1) * 100);
    return { label: '영면까지', remaining: fmtMs(remainH * 3_600_000), progressPct: pct, isUrgent: remainH < 24 * 30 };
  }

  return null;
}
