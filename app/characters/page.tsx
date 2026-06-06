'use client';

import Link from 'next/link';
import { CharacterSprite } from '@/components/tamagotchi/CharacterDisplay';
import { CHARACTER_INFO, CHARACTER_SPRITES } from '@/lib/characters';
import type { CharacterId, GrowthStage } from '@/lib/tamagotchi';

const STAGE_ORDER: GrowthStage[] = ['EGG', 'BABY', 'TODDLER', 'TEEN', 'ADULT', 'SECRET', 'SENIOR'];

const STAGE_LABELS: Record<GrowthStage, string> = {
  EGG:     '1단계 · 알',
  BABY:    '2단계 · 아기',
  TODDLER: '3단계 · 어린이',
  TEEN:    '4단계 · 청소년',
  ADULT:   '5단계 · 성인',
  SECRET:  '★ 히든 캐릭터',
  SENIOR:  '6단계 · 노화',
  DEAD:    '영면',
};

const STAGE_COLORS: Record<GrowthStage, string> = {
  EGG:     '#d4a017',
  BABY:    '#e07070',
  TODDLER: '#70b870',
  TEEN:    '#7090e0',
  ADULT:   '#9060c0',
  SECRET:  '#c030c0',
  SENIOR:  '#808080',
  DEAD:    '#404040',
};

// 진화 경로 설명
const EVOLUTION_PATHS = [
  {
    title: '타마치 라인 (케어 양호)',
    color: '#4a9040',
    path: ['EGG', 'SIROBEBI', 'MARU', 'TAMA', 'MAME', 'GINJIRO', 'KUCHIPACHI'] as CharacterId[],
    notes: ['→', '→', '→ (방치≤2)', '→ (방치0+훈련≥80)', '→ (방치≤3)', '→ (방치>3)'],
  },
  {
    title: '쿠치타마치 라인 (케어 불량)',
    color: '#904040',
    path: ['EGG', 'SIROBEBI', 'MARU', 'KUCHITAMA', 'HASHIZO', 'GOJO', 'NYORO'] as CharacterId[],
    notes: ['→', '→', '→ (방치>2)', '→ (방치≤4)', '→ (방치≤7)', '→ (방치>7)'],
  },
];

export default function CharactersPage() {
  // 스테이지별로 그룹화
  const grouped = STAGE_ORDER.reduce<Record<GrowthStage, CharacterId[]>>((acc, stage) => {
    acc[stage] = (Object.entries(CHARACTER_INFO) as [CharacterId, typeof CHARACTER_INFO[CharacterId]][])
      .filter(([, info]) => info.stage === stage)
      .map(([id]) => id);
    return acc;
  }, {} as Record<GrowthStage, CharacterId[]>);

  return (
    <div
      className="min-h-screen py-6 px-4"
      style={{ background: 'linear-gradient(160deg, #1a1a2e 0%, #16213e 60%, #0f3460 100%)' }}
    >
      <div className="mx-auto max-w-3xl space-y-8">

        {/* 헤더 */}
        <div className="flex items-center gap-4">
          <Link href="/">
            <button className="font-mono text-xs text-blue-300 hover:text-blue-100 border border-blue-500/40 rounded px-3 py-1.5">
              ← 게임으로
            </button>
          </Link>
          <div>
            <h1 className="font-mono text-xl font-bold text-yellow-300 tracking-widest">
              다마고치 진화 도감
            </h1>
            <p className="font-mono text-xs text-white/40 mt-0.5">
              알에서 히든/노화까지 모든 진화 패턴
            </p>
          </div>
        </div>

        {/* 전체 캐릭터 그리드 (스테이지별) */}
        {STAGE_ORDER.map(stage => {
          const ids = grouped[stage];
          if (!ids || ids.length === 0) return null;
          return (
            <section key={stage}>
              <h2
                className="font-mono text-sm font-bold mb-3 px-1"
                style={{ color: STAGE_COLORS[stage] }}
              >
                {STAGE_LABELS[stage]}
              </h2>
              <div className="flex flex-wrap gap-3">
                {ids.map(id => {
                  const info = CHARACTER_INFO[id];
                  return (
                    <div
                      key={id}
                      className="flex flex-col items-center gap-2 rounded-xl p-3"
                      style={{
                        background: 'rgba(255,255,255,0.05)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        minWidth: 100,
                      }}
                    >
                      <CharacterSprite spriteKey={info.spriteKey} size={60} />
                      <div className="text-center">
                        <div className="font-mono text-xs font-bold text-white/90">{info.name}</div>
                        <div className="font-mono text-[9px] text-white/40">{info.jaName}</div>
                      </div>
                      {info.description && (
                        <div
                          className="text-center font-mono"
                          style={{ fontSize: 8, color: 'rgba(255,255,255,0.3)', lineHeight: 1.4, maxWidth: 96 }}
                        >
                          {info.description}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* 진화 경로 다이어그램 */}
        <section>
          <h2 className="font-mono text-sm font-bold text-yellow-300 mb-3">진화 경로</h2>
          <div className="space-y-4">
            {EVOLUTION_PATHS.map(({ title, color, path, notes }) => (
              <div
                key={title}
                className="rounded-xl p-4"
                style={{ background: 'rgba(255,255,255,0.05)', border: `1px solid ${color}40` }}
              >
                <div className="font-mono text-xs font-bold mb-3" style={{ color }}>
                  {title}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {path.map((id, i) => {
                    const info = CHARACTER_INFO[id];
                    if (!info) return null;
                    return (
                      <div key={id} className="flex items-center gap-1">
                        <div className="flex flex-col items-center">
                          <CharacterSprite spriteKey={info.spriteKey} size={40} />
                          <span className="font-mono text-[8px] text-white/50 mt-0.5">{info.name}</span>
                        </div>
                        {i < path.length - 1 && (
                          <div className="flex flex-col items-center">
                            <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.3)' }}>→</span>
                            {notes[i] && (
                              <span
                                className="font-mono"
                                style={{ fontSize: 7, color: 'rgba(255,255,255,0.25)', maxWidth: 48, textAlign: 'center', lineHeight: 1.2 }}
                              >
                                {notes[i].replace('→ ', '')}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 상태 오버레이 */}
        <section>
          <h2 className="font-mono text-sm font-bold text-yellow-300 mb-3">상태 오버레이</h2>
          <div className="flex gap-3">
            {(['sleep', 'sick', 'dead'] as const).map(key => (
              <div
                key={key}
                className="flex flex-col items-center gap-2 rounded-xl p-3"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}
              >
                <CharacterSprite spriteKey={key} size={52} />
                <span className="font-mono text-[10px] text-white/50">
                  {key === 'sleep' ? '수면 💤' : key === 'sick' ? '질병 💊' : '사망 👻'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* 스탯 관리 */}
        <section
          className="rounded-xl p-4"
          style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}
        >
          <h2 className="font-mono text-sm font-bold text-yellow-300 mb-3">스탯 관리 항목</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[
              { icon: '🍙', name: '배고픔', desc: '밥으로 채워주기, 0이 되면 위험' },
              { icon: '❤️', name: '애정', desc: '놀아주기로 높이기, 0이면 스트레스' },
              { icon: '💩', name: '청결', desc: '응가 최대 4개, 방치 시 질병 유발' },
              { icon: '💊', name: '건강', desc: '아플 때 약 주기' },
              { icon: '📚', name: '훈련', desc: '훈련도 ≥80 + 방치 0 = 마메치 진화' },
              { icon: '🌙', name: '취침', desc: '수면 중 배고픔 감소 속도 저하' },
            ].map(({ icon, name, desc }) => (
              <div key={name} className="flex gap-2 items-start">
                <span style={{ fontSize: 18 }}>{icon}</span>
                <div>
                  <div className="font-mono text-xs text-white/80">{name}</div>
                  <div className="font-mono" style={{ fontSize: 9, color: 'rgba(255,255,255,0.35)', lineHeight: 1.4 }}>{desc}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <p className="text-center font-mono" style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)' }}>
          원작: 반다이(Bandai) 다마고치 1996 · DAMAGUCHI 팬 프로젝트
        </p>
      </div>
    </div>
  );
}
