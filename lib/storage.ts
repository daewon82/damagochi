import type { TamagotchiStatus } from './tamagotchi';

const KEY = 'damaguchi-v2';

export function loadPet(): TamagotchiStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as TamagotchiStatus) : null;
  } catch {
    return null;
  }
}

export function savePet(state: TamagotchiStatus): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // storage unavailable
  }
}

export function clearPet(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(KEY);
}
