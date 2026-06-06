'use client';

import { useState } from 'react';
import type { TamagotchiStatus } from '@/lib/tamagotchi';
import { CHARACTER_INFO, CHARACTER_SPRITES, getImagePath, GHOST_IMAGE, SENIOR_SPRITE_MAP, type Px } from '@/lib/characters';

// GameBoy LCD 팔레트
const LCD_BG   = '#8b956d';
const LCD_DARK = '#0f380f';
const LCD_MID  = '#306230';

function getColor(px: Px): string {
  switch (px) {
    case 1: case 2: case 4: case 5: return LCD_DARK;
    case 3: case 6: case 8:          return LCD_MID;
    case 7:                           return '#5c0000';
    default:                          return 'transparent';
  }
}

// 픽셀 아트 SVG 스프라이트
function PixelSprite({ spriteKey, pixelSize = 6 }: { spriteKey: string; pixelSize?: number }) {
  const grid = CHARACTER_SPRITES[spriteKey] ?? CHARACTER_SPRITES['baby_a'];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 12;
  return (
    <svg
      width={cols * pixelSize}
      height={rows * pixelSize}
      style={{ imageRendering: 'pixelated', display: 'block' }}
    >
      {grid.map((row, r) =>
        row.map((px, c) =>
          px !== 0 ? (
            <rect
              key={`${r}-${c}`}
              x={c * pixelSize}
              y={r * pixelSize}
              width={pixelSize}
              height={pixelSize}
              fill={getColor(px as Px)}
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

// 이미지 파일 우선 → 없으면 픽셀아트 폴백
function CharacterImage({ spriteKey, imgSrc, size, alt }: {
  spriteKey: string;
  imgSrc: string;
  size: number;
  alt: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const pixelSize = Math.max(3, Math.floor(size / 12));

  if (!imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imgSrc}
        alt={alt}
        style={{
          maxWidth: size,
          maxHeight: size,
          width: 'auto',
          height: 'auto',
          imageRendering: 'pixelated',
          display: 'block',
        }}
        onError={() => setImgFailed(true)}
      />
    );
  }

  return <PixelSprite spriteKey={spriteKey} pixelSize={pixelSize} />;
}

function getSpriteKey(s: TamagotchiStatus): string {
  if (s.stage === 'DEAD')   return 'dead';
  if (s.isSleeping)         return 'sleep';
  if (s.isSick)             return 'sick';
  // [Fix 8] 노화 단계: 이전 성인 캐릭터별 시니어 스프라이트
  if (s.stage === 'SENIOR' && s.prevAdultId) {
    return SENIOR_SPRITE_MAP[s.prevAdultId] ?? 'elder_good';
  }
  return CHARACTER_INFO[s.id]?.spriteKey ?? 'baby_a';
}

interface Props {
  state: TamagotchiStatus;
  size?: number;
}

export function CharacterDisplay({ state, size = 72 }: Props) {
  const isDead      = state.stage === 'DEAD';
  const isEgg       = state.stage === 'EGG';
  const isHappy     = state.affection > 70 && state.hunger > 60 && !state.isSick;
  const isNeglected = state.hunger < 20 || state.affection < 20 || state.poopCount >= 3;

  const animClass = isDead
    ? 'opacity-50'
    : state.isSleeping
      ? 'animate-pulse'
      : isHappy
        ? 'animate-bounce'
        : isNeglected
          ? 'animate-shake'
          : 'animate-float';

  const spriteKey = getSpriteKey(state);
  const imgSrc = state.isSleeping || state.isSick
    ? ''                          // 수면/질병 = 픽셀아트 오버레이만
    : isDead
      ? GHOST_IMAGE               // 사망 = ghost.png
      : getImagePath(state.id);   // 일반 = 캐릭터 이미지

  const altText = CHARACTER_INFO[state.id]?.name ?? state.id;

  return (
    <div
      className={`flex items-center justify-center ${animClass}`}
      style={{ width: size, height: size }}
    >
      {imgSrc ? (
        <CharacterImage
          spriteKey={spriteKey}
          imgSrc={imgSrc}
          size={size}
          alt={altText}
        />
      ) : (
        <PixelSprite spriteKey={spriteKey} pixelSize={Math.max(3, Math.floor(size / 12))} />
      )}
    </div>
  );
}

// 도감용: 픽셀아트만 표시
export function CharacterSprite({ spriteKey, size = 72 }: { spriteKey: string; size?: number }) {
  const pixelSize = Math.max(3, Math.floor(size / 12));
  return (
    <div
      className="flex items-center justify-center"
      style={{
        background: LCD_BG,
        border: `3px solid ${LCD_DARK}`,
        borderRadius: 6,
        width: size + 16,
        height: size + 16,
      }}
    >
      <PixelSprite spriteKey={spriteKey} pixelSize={pixelSize} />
    </div>
  );
}
