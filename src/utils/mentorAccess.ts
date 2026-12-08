export const DEFAULT_MENTOR_PIN = '17';
const LEGACY_MENTOR_PIN_STORAGE_KEY = 'renderia_mentor_pin_v1';
const MENTOR_PIN_HASH_STORAGE_KEY = 'renderia_mentor_pin_hash_v2';
const MENTOR_LOCK_STORAGE_KEY = 'renderia_mentor_lock_v1';

export const MAX_PIN_ATTEMPTS = 5;
export const PIN_LOCKOUT_MS = 15_000;

export interface PinLockState {
  failedAttempts: number;
  lockedUntilMs: number;
}

interface StoredPinHashRecord {
  v: 2;
  salt: string;
  hash: string;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function getSafeStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

// Synchronous pure-TS SHA-256 so local PIN verification works identically in browser & Node tests without storing plaintext.
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256HexSync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return Array.from(h)
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

function generatePinSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

function hashPinWithSalt(pin: string, salt: string): string {
  return sha256HexSync(`renderia-mentor-pin-v2:${salt}:${pin}`);
}

function migrateLegacyPlaintextPin(s: StorageLike): StoredPinHashRecord | null {
  try {
    const legacy = (s.getItem(LEGACY_MENTOR_PIN_STORAGE_KEY) || '').trim();
    if (legacy.length >= 2) {
      const salt = generatePinSalt();
      const record: StoredPinHashRecord = {
        v: 2,
        salt,
        hash: hashPinWithSalt(legacy, salt),
      };
      s.setItem(MENTOR_PIN_HASH_STORAGE_KEY, JSON.stringify(record));
      s.removeItem(LEGACY_MENTOR_PIN_STORAGE_KEY);
      return record;
    }
    s.removeItem(LEGACY_MENTOR_PIN_STORAGE_KEY);
  } catch {
    // ignore
  }
  return null;
}

function readStoredPinHashRecord(storage?: StorageLike): StoredPinHashRecord | null {
  const s = getSafeStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(MENTOR_PIN_HASH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPinHashRecord>;
      if (parsed.v === 2 && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed as StoredPinHashRecord;
      }
    }
  } catch {
    // ignore malformed
  }
  return migrateLegacyPlaintextPin(s);
}

export function hasCustomMentorPin(storage?: StorageLike): boolean {
  return Boolean(readStoredPinHashRecord(storage));
}

export function setStoredMentorPin(
  newPin: string,
  storage?: StorageLike,
): { ok: boolean; error?: string } {
  const clean = newPin.trim();
  if (clean.length < 2 || clean.length > 16) {
    return { ok: false, error: 'PIN-код должен содержать от 2 до 16 символов.' };
  }
  const s = getSafeStorage(storage);
  if (s) {
    try {
      const salt = generatePinSalt();
      const record: StoredPinHashRecord = {
        v: 2,
        salt,
        hash: hashPinWithSalt(clean, salt),
      };
      s.setItem(MENTOR_PIN_HASH_STORAGE_KEY, JSON.stringify(record));
      s.removeItem(LEGACY_MENTOR_PIN_STORAGE_KEY);
    } catch {
      return { ok: false, error: 'Не удалось сохранить код в локальном хранилище браузера.' };
    }
  }
  return { ok: true };
}

export function getPinLockState(
  nowMs = Date.now(),
  storage?: StorageLike,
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

export function clearPinFailures(storage?: StorageLike): void {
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
  storage?: StorageLike,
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

  const candidate = inputPin.trim();
  const storedRecord = readStoredPinHashRecord(storage);
  const matches = storedRecord
    ? hashPinWithSalt(candidate, storedRecord.salt) === storedRecord.hash
    : candidate === DEFAULT_MENTOR_PIN;

  if (matches) {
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
