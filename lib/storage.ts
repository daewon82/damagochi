import type { TamagotchiStatus } from './tamagotchi';

const KEY        = 'damaguchi-v3';
const KEY_LEGACY = 'damaguchi-v2';

export function loadPet(): TamagotchiStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(KEY_LEGACY);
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
  localStorage.removeItem(KEY_LEGACY);
}
