export const DEFAULT_MENTOR_PIN = '17';
const MENTOR_PIN_STORAGE_KEY = 'renderia_mentor_pin_v1';
const MENTOR_LOCK_STORAGE_KEY = 'renderia_mentor_lock_v1';

export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15_000;

export interface PinLockState {
  failedAttempts: number;
  lockedUntilMs: number;
}

function getSafeStorage(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function getStoredMentorPin(
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): string {
  const s = getSafeStorage(storage);
  if (!s) return DEFAULT_MENTOR_PIN;
  try {
    const val = (s.getItem(MENTOR_PIN_STORAGE_KEY) || '').trim();
    return val.length >= 2 ? val : DEFAULT_MENTOR_PIN;
  } catch {
    return DEFAULT_MENTOR_PIN;
  }
}

export function setStoredMentorPin(
  newPin: string,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): { ok: boolean; error?: string } {
  const clean = newPin.trim();
  if (clean.length < 2 || clean.length > 16) {
    return { ok: false, error: 'PIN-код должен содержать от 2 до 16 символов.' };
  }
  const s = getSafeStorage(storage);
  if (s) {
    try {
      s.setItem(MENTOR_PIN_STORAGE_KEY, clean);
    } catch {
      return { ok: false, error: 'Не удалось сохранить код в локальном хранилище браузера.' };
    }
  }
  return { ok: true };
}

export function getPinLockState(
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): PinLockState {
  const s = getSafeStorage(storage);
  if (!s) return { failedAttempts: 0, lockedUntilMs: 0 };
  try {
    const raw = s.getItem(MENTOR_LOCK_STORAGE_KEY);
    if (!raw) return { failedAttempts: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<PinLockState>;
    const lockedUntilMs = Number(parsed.lockedUntilMs || 0);
    if (lockedUntilMs > 0 && nowMs >= lockedUntilMs) {
      s.removeItem(MENTOR_LOCK_STORAGE_KEY);
      return { failedAttempts: 0, lockedUntilMs: 0 };
    }
    return {
      failedAttempts: Number(parsed.failedAttempts || 0),
      lockedUntilMs,
    };
  } catch {
    return { failedAttempts: 0, lockedUntilMs: 0 };
  }
}

export function clearPinFailures(
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): void {
  const s = getSafeStorage(storage);
  if (!s) return;
  try {
    s.removeItem(MENTOR_LOCK_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function verifyMentorPinAttempt(
  inputPin: string,
  nowMs = Date.now(),
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
): {
  ok: boolean;
  locked: boolean;
  remainingSeconds: number;
  attemptsLeft: number;
  error?: string;
} {
  const lockState = getPinLockState(nowMs, storage);
  if (lockState.lockedUntilMs > nowMs) {
    const remainingSeconds = Math.ceil((lockState.lockedUntilMs - nowMs) / 1000);
    return {
      ok: false,
      locked: true,
      remainingSeconds,
      attemptsLeft: 0,
      error: `Слишком много неверных попыток. Подожди ${remainingSeconds} сек.`,
    };
  }

  const expected = getStoredMentorPin(storage);
  if (inputPin.trim() === expected) {
    clearPinFailures(storage);
    return {
      ok: true,
      locked: false,
      remainingSeconds: 0,
      attemptsLeft: MAX_PIN_ATTEMPTS,
    };
  }

  const nextAttempts = lockState.failedAttempts + 1;
  const shouldLock = nextAttempts >= MAX_PIN_ATTEMPTS;
  const nextState: PinLockState = {
    failedAttempts: nextAttempts,
    lockedUntilMs: shouldLock ? nowMs + PIN_LOCKOUT_MS : 0,
  };
  const s = getSafeStorage(storage);
  if (s) {
    try {
      s.setItem(MENTOR_LOCK_STORAGE_KEY, JSON.stringify(nextState));
    } catch {
      // ignore
    }
  }

  if (shouldLock) {
    const remainingSeconds = Math.ceil(PIN_LOCKOUT_MS / 1000);
    return {
      ok: false,
      locked: true,
      remainingSeconds,
      attemptsLeft: 0,
      error: `Превышено число попыток. Повтор через ${remainingSeconds} сек.`,
    };
  }

  const attemptsLeft = MAX_PIN_ATTEMPTS - nextAttempts;
  return {
    ok: false,
    locked: false,
    remainingSeconds: 0,
    attemptsLeft,
    error: `Неверный код. Осталось попыток: ${attemptsLeft}.`,
  };
}
