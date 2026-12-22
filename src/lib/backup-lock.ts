import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, getRandomBytes } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

import { getSetting, setSetting } from '@/db/repo'
import { asciiDigits } from '@/lib/format'
import { pbkdf2 } from '../../modules/sms-listener'

/** Settings flag. It outlives the key, so a lost key never means a silently unlocked backup. */
export const LOCKED_KEY = 'backup_locked'
const STORE_KEY = 'finx_backup_key'
const ROUNDS = 600_000

export const MIN_PASSWORD = 8

/** A key made from the backup password. The password itself is never stored. */
export type BackupKey = { key: string; salt: string; rounds: number }
export type LockedFile = { app: 'finx'; locked: 1; rounds: number; salt: string; data: string }

/** The backup password is on, but its key is gone or unreadable on this phone. */
export class MissingKeyError extends Error {}

/** Same password whether typed with Bangla or English digits, on any keyboard. */
export function normalizePassword(password: string): string {
  return asciiDigits(password).normalize('NFC')
}

export async function makeKey(password: string, salt?: string, rounds = ROUNDS): Promise<BackupKey> {
  const useSalt = salt ?? btoa(String.fromCharCode(...getRandomBytes(16)))
  return { key: await pbkdf2(normalizePassword(password), useSalt, rounds), salt: useSalt, rounds }
}

export function isLockedFile(x: unknown): x is LockedFile {
  const f = x as Partial<LockedFile> | null
  return !!f && f.app === 'finx' && f.locked === 1
}

async function decrypt(file: LockedFile, key: string): Promise<string> {
  const aes = await AESEncryptionKey.import(key, 'hex')
  // Bytes, not text: the types allow base64 text here, but on Android it throws.
  const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0))
  return new TextDecoder().decode(await aesDecryptAsync(AESSealedData.fromCombined(bytes), aes))
}

/** Lock a text, then open it again in memory to prove the file will work. */
export async function lockText(text: string, k: BackupKey): Promise<string> {
  const aes = await AESEncryptionKey.import(k.key, 'hex')
  const sealed = await aesEncryptAsync(new TextEncoder().encode(text), aes)
  const file: LockedFile = {
    app: 'finx',
    locked: 1,
    rounds: k.rounds,
    salt: k.salt,
    data: await sealed.combined('base64'),
  }
  if ((await decrypt(file, k.key)) !== text) throw new Error('The locked backup did not open again.')
  return JSON.stringify(file)
}

/** Open a locked file. Throws on a wrong password or a damaged file. */
export async function unlockFile(file: LockedFile, password: string): Promise<{ data: unknown; key: BackupKey }> {
  const { rounds, salt, data } = file
  // The limits stop a bad file from freezing the app or bringing in a weak key.
  if (!Number.isInteger(rounds) || rounds < 100_000 || rounds > 5_000_000) throw new Error('Bad rounds')
  if (typeof salt !== 'string' || typeof data !== 'string') throw new Error('Bad file')
  const key = await makeKey(password, salt, rounds)
  return { data: JSON.parse(await decrypt(file, key.key)), key }
}

/** The key for new backups, or null when backups have no password. */
export async function loadBackupKey(): Promise<BackupKey | null> {
  try {
    const saved = await SecureStore.getItemAsync(STORE_KEY)
    if (saved) return JSON.parse(saved)
  } catch {
    throw new MissingKeyError()
  }
  if ((await getSetting(LOCKED_KEY)) === '1') throw new MissingKeyError()
  return null
}

export async function saveBackupKey(key: BackupKey): Promise<void> {
  await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(key))
  await setSetting(LOCKED_KEY, '1')
}

export async function removeBackupKey(): Promise<void> {
  await SecureStore.deleteItemAsync(STORE_KEY)
  await setSetting(LOCKED_KEY, '0')
}
