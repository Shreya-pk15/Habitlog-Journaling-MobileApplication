/**
 * App Lock utility — PIN hashing, verification, timing, and biometric auth.
 *
 * Storage layout (all in SecureStore):
 *   app_lock_enabled      : "true" | "false"
 *   app_lock_pin_hash     : "<salt>:<sha256hex>"   (PBKDF2-style using expo-crypto)
 *   app_lock_lock_after   : "0" | "60" | "300"     (seconds; 0 = immediately)
 *   app_lock_last_active  : "<epoch ms string>"
 *
 * PIN hash format:  <16-byte hex salt>:<sha256(salt + pin)>
 * We use SHA-256 (available in expo-crypto) with a random salt — no raw PIN is stored.
 */

import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';

// ─── Keys ─────────────────────────────────────────────────────────────────────

const KEY_ENABLED = 'app_lock_enabled';
const KEY_PIN_HASH = 'app_lock_pin_hash';
const KEY_LOCK_AFTER = 'app_lock_lock_after';
const KEY_LAST_ACTIVE = 'app_lock_last_active';

// ─── Types ────────────────────────────────────────────────────────────────────

export type LockAfterSeconds = 0 | 60 | 300;
export const LOCK_AFTER_OPTIONS: { label: string; value: LockAfterSeconds }[] = [
  { label: 'Immediately', value: 0 },
  { label: 'After 1 minute', value: 60 },
  { label: 'After 5 minutes', value: 300 },
];

// ─── PIN hashing ──────────────────────────────────────────────────────────────

/**
 * Generates a random 16-byte hex salt.
 */
async function generateSalt(): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(16);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Hashes a PIN with a given salt using SHA-256.
 * Returns "<salt>:<hash>" string suitable for storage.
 */
export async function hashPin(pin: string, salt?: string): Promise<string> {
  const s = salt ?? (await generateSalt());
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    s + pin
  );
  return `${s}:${hash}`;
}

/**
 * Verifies a PIN against a stored hash string ("<salt>:<hash>").
 */
export async function verifyPin(pin: string, storedHash: string): Promise<boolean> {
  const colonIdx = storedHash.indexOf(':');
  if (colonIdx === -1) return false;
  const salt = storedHash.slice(0, colonIdx);
  const expected = storedHash.slice(colonIdx + 1);
  const actual = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    salt + pin
  );
  return actual === expected;
}

// ─── SecureStore helpers ──────────────────────────────────────────────────────

export async function isLockEnabled(): Promise<boolean> {
  try {
    const val = await SecureStore.getItemAsync(KEY_ENABLED);
    return val === 'true';
  } catch {
    return false;
  }
}

export async function setLockEnabled(enabled: boolean): Promise<void> {
  await SecureStore.setItemAsync(KEY_ENABLED, enabled ? 'true' : 'false');
}

export async function getStoredPinHash(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(KEY_PIN_HASH);
  } catch {
    return null;
  }
}

export async function storePinHash(hash: string): Promise<void> {
  await SecureStore.setItemAsync(KEY_PIN_HASH, hash);
}

export async function clearPinHash(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY_PIN_HASH);
}

export async function getLockAfter(): Promise<LockAfterSeconds> {
  try {
    const val = await SecureStore.getItemAsync(KEY_LOCK_AFTER);
    const n = parseInt(val ?? '0', 10);
    if (n === 0 || n === 60 || n === 300) return n as LockAfterSeconds;
    return 0;
  } catch {
    return 0;
  }
}

export async function setLockAfter(seconds: LockAfterSeconds): Promise<void> {
  await SecureStore.setItemAsync(KEY_LOCK_AFTER, String(seconds));
}

export async function recordLastActive(): Promise<void> {
  try {
    await SecureStore.setItemAsync(KEY_LAST_ACTIVE, String(Date.now()));
  } catch {
    // best-effort
  }
}

export async function getLastActive(): Promise<number> {
  try {
    const val = await SecureStore.getItemAsync(KEY_LAST_ACTIVE);
    return val ? parseInt(val, 10) : 0;
  } catch {
    return 0;
  }
}

// ─── Lock timing ──────────────────────────────────────────────────────────────

/**
 * Returns true if the app should be locked right now.
 * Uses the stored last-active timestamp and lock-after setting.
 */
export async function shouldLockNow(): Promise<boolean> {
  const enabled = await isLockEnabled();
  if (!enabled) return false;

  const pinHash = await getStoredPinHash();
  if (!pinHash) return false; // lock enabled but no PIN set — shouldn't happen

  const lockAfter = await getLockAfter();
  if (lockAfter === 0) return true; // "immediately" → always lock on background

  const lastActive = await getLastActive();
  if (lastActive === 0) return true; // never recorded → lock

  const elapsedMs = Date.now() - lastActive;
  return elapsedMs >= lockAfter * 1000;
}

/**
 * Pure (synchronous) version for use in tests — takes explicit values.
 */
export function shouldLockNowSync(params: {
  enabled: boolean;
  hasPinHash: boolean;
  lockAfterSeconds: LockAfterSeconds;
  lastActiveMs: number;
  nowMs: number;
}): boolean {
  const { enabled, hasPinHash, lockAfterSeconds, lastActiveMs, nowMs } = params;
  if (!enabled || !hasPinHash) return false;
  if (lockAfterSeconds === 0) return true;
  if (lastActiveMs === 0) return true;
  return nowMs - lastActiveMs >= lockAfterSeconds * 1000;
}

// ─── Biometrics ───────────────────────────────────────────────────────────────

export async function isBiometricsAvailable(): Promise<boolean> {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) return false;
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    return isEnrolled;
  } catch {
    return false;
  }
}

export async function authenticateWithBiometrics(): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Unlock Habitlog',
      cancelLabel: 'Use PIN',
      disableDeviceFallback: true, // we handle PIN ourselves
    });
    return result.success;
  } catch {
    return false;
  }
}

// ─── Reset (forgotten PIN) ────────────────────────────────────────────────────

/**
 * Removes all lock-related keys from SecureStore.
 * Called when the user confirms "reset app". Does NOT delete the database —
 * that is handled by the UI after confirming data-loss warning.
 */
export async function clearAllLockData(): Promise<void> {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(KEY_ENABLED),
    SecureStore.deleteItemAsync(KEY_PIN_HASH),
    SecureStore.deleteItemAsync(KEY_LOCK_AFTER),
    SecureStore.deleteItemAsync(KEY_LAST_ACTIVE),
  ]);
}

