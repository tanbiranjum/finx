import * as DocumentPicker from 'expo-document-picker'
import { File } from 'expo-file-system'
import * as FileSystem from 'expo-file-system/legacy'
import * as Sharing from 'expo-sharing'
import { Platform } from 'react-native'

import { type BackupData, exportData, getSetting, importData, setSetting } from '@/db/repo'
import { strings } from '@/i18n'
import { type BackupKey, LOCKED_KEY, loadBackupKey, lockText, MissingKeyError, saveBackupKey } from '@/lib/backup-lock'
import { loadPreferences } from '@/lib/preferences'
import SmsListener from '../../modules/sms-listener'

const { StorageAccessFramework: SAF } = FileSystem

export const BACKUP_KEYS = {
  dir: 'export_dir', // remembered folder uri (Android)
  auto: 'auto_backup',
  autoAt: 'auto_backup_at',
  autoError: 'auto_backup_error',
} as const

/** Settings key: whether this phone was asked for exact alarms. Another phone has to be asked again. */
export const ALARM_ASKED_KEY = 'exact_alarm_asked'

const WEEK = 7 * 24 * 60 * 60 * 1000
const KEEP = 4
/** Every photo the data points to. Read from the text, so a new tool with photos is included by itself. */
export const photosIn = (json: string) => [
  ...new Set(json.match(/\b(?:notes|receipts|warranty|avatars)\/[\w-]+\.\w+/g) ?? []),
]

/** Only files FinX made by itself. " (1)" is added by Android when a name is taken. */
const AUTO_FILE = /^finx-auto-\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}( \(\d+\))?\.(json|zip)$/

export type ExportResult = { method: 'saved' | 'shared'; name: string }

type BackupFile = { name: string; type: string; write: (uri: string) => Promise<void> }

/** A file with all data, locked when a backup password is set. With photos it is a zip, otherwise plain JSON. */
async function backupFile(prefix: string, data: BackupData): Promise<BackupFile> {
  const key = await loadBackupKey()
  const json = JSON.stringify(data, null, 2)
  const iso = new Date(data.exportedAt).toISOString()
  const stamp = `${iso.slice(0, 10)}_${iso.slice(11, 19).replace(/:/g, '-')}`
  const text = key ? await lockText(json, key) : json
  const photos = photosIn(json)
  if (SmsListener && Platform.OS === 'android' && photos.length) {
    const native = SmsListener
    const write = (uri: string) => native.writeZip(uri, text, photos, key?.key ?? null)
    return { name: `${prefix}-${stamp}.zip`, type: 'application/zip', write }
  }
  const write = (uri: string) => FileSystem.writeAsStringAsync(uri, text)
  return { name: `${prefix}-${stamp}.json`, type: 'application/json', write }
}

async function writeToFolder(dir: string, { name, type, write }: BackupFile): Promise<string> {
  const uri = await SAF.createFileAsync(dir, name, type)
  try {
    await write(uri)
    return uri
  } catch (error) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {}) // no half-written files
    throw error
  }
}

/** Ask for the backup folder and remember it. False if the person cancels. */
export async function pickBackupFolder(): Promise<boolean> {
  // Start in Documents: Android opens its picker on a page where no folder can be chosen.
  const start = (await getSetting(BACKUP_KEYS.dir)) || SAF.getUriForDirectoryInRoot('Documents')
  const perm = await SAF.requestDirectoryPermissionsAsync(start)
  if (!perm.granted) return false
  await setSetting(BACKUP_KEYS.dir, perm.directoryUri)
  return true
}

/**
 * Save all data as a backup.
 * - Android: into a folder the user picks once, remembered.
 * - iOS / web, or if no folder is picked: share sheet.
 */
export async function exportBackupFile(): Promise<ExportResult> {
  const file = await backupFile('finx-backup', await exportData())

  if (Platform.OS === 'android') {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!(await getSetting(BACKUP_KEYS.dir)) && !(await pickBackupFolder())) break
      try {
        await writeToFolder((await getSetting(BACKUP_KEYS.dir)) ?? '', file)
        return { method: 'saved', name: file.name }
      } catch {
        await setSetting(BACKUP_KEYS.dir, '') // stale permission: clear and ask again
      }
    }
  }
  return share(file)
}

/** Send a backup through the phone's share sheet. */
export async function shareBackupFile(): Promise<ExportResult> {
  return share(await backupFile('finx-backup', await exportData()))
}

async function share({ name, type, write }: BackupFile): Promise<ExportResult> {
  const file = new File(FileSystem.cacheDirectory + name)
  if (file.exists) file.delete()
  file.create()
  await write(file.uri)
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: type,
      dialogTitle: strings(loadPreferences().lang).backup.send,
      UTI: type === 'application/zip' ? 'public.zip-archive' : 'public.json',
    })
  }
  return { method: 'shared', name }
}

/** A clock that was moved back must not stop backups, so a future date counts as due. */
export function backupDue(lastAt: number, now = Date.now()): boolean {
  return now - lastAt >= WEEK || lastAt > now
}

/**
 * The automatic backups to delete so that four are left. Never a file saved by
 * hand, and never `justMade`, even if a wrong clock gave other files later dates.
 */
export function oldAutoFiles(uris: string[], justMade: string): string[] {
  const nameOf = (uri: string) => decodeURIComponent(uri).split(/[/:]/).pop() ?? ''
  return uris
    .filter((uri) => AUTO_FILE.test(nameOf(uri)) && nameOf(uri) !== nameOf(justMade))
    .sort((a, b) => (nameOf(a) < nameOf(b) ? 1 : -1))
    .slice(KEEP - 1)
}

let running: Promise<void> | null = null

/**
 * Make the weekly backup if it is due. Never opens a picker; problems are shown in Settings.
 * `photos: false` is for an SMS: Android gives that 30 seconds, and a big file could be cut off.
 */
export function runAutoBackup({ force = false, photos = true } = {}): Promise<void> {
  running ??= autoBackup(force, photos).finally(() => {
    running = null
  })
  return running
}

async function autoBackup(force: boolean, photos: boolean): Promise<void> {
  if (Platform.OS !== 'android' || (await getSetting(BACKUP_KEYS.auto)) !== '1') return
  if (!force && !backupDue(Number(await getSetting(BACKUP_KEYS.autoAt)))) return
  const data = await exportData()
  if (!data.wallets.length) return // an empty app must not push out good backups
  if (!photos && photosIn(JSON.stringify(data)).length) return // when the app is opened next

  try {
    const dir = await getSetting(BACKUP_KEYS.dir)
    if (!dir) throw new Error('No folder')
    const made = await writeToFolder(dir, await backupFile('finx-auto', data))
    await setSetting(BACKUP_KEYS.autoAt, String(data.exportedAt))
    await setSetting(BACKUP_KEYS.autoError, '')
    try {
      for (const uri of oldAutoFiles(await SAF.readDirectoryAsync(dir), made)) await FileSystem.deleteAsync(uri)
    } catch {
      // The new backup is safe. Old files are tidied next time.
    }
  } catch (error) {
    await setSetting(BACKUP_KEYS.autoError, error instanceof MissingKeyError ? 'password' : 'folder')
  }
}

/** The picked file, kept until its photos are restored. The person may first have to type the password. */
let photoFile: string | null = null

async function dropPhotoFile() {
  if (photoFile) await FileSystem.deleteAsync(photoFile, { idempotent: true }).catch(() => {})
  photoFile = null
}

/** Pick a backup and return its parsed contents (null if cancelled). */
export async function pickBackupFile(): Promise<unknown | null> {
  // Read a cached copy: the reader only accepts file:// and the phone's own
  // storage, so a file picked from Drive or Downloads would fail directly.
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true })
  if (res.canceled || !res.assets?.[0]) return null

  await dropPhotoFile()
  photoFile = res.assets[0].uri // only the copy
  try {
    const zipped = Platform.OS === 'android' ? await SmsListener?.readZipText(photoFile) : null
    const data = JSON.parse(zipped ?? (await FileSystem.readAsStringAsync(photoFile)))
    if (!zipped) await dropPhotoFile()
    return data
  } catch (error) {
    await dropPhotoFile()
    throw error
  }
}

/**
 * Replace all data with a backup. The backup also replaces every setting, so
 * this phone's own backup settings are put back: opening an old file must not
 * quietly turn off weekly backups or the password.
 */
export async function restoreBackup(raw: unknown, key?: BackupKey) {
  const keep = [BACKUP_KEYS.dir, BACKUP_KEYS.auto]
  const before = await Promise.all(keep.map(getSetting))
  const asked = await getSetting(ALARM_ASKED_KEY)
  const saved = await loadBackupKey().catch(() => null)
  const wasLocked = saved !== null || (await getSetting(LOCKED_KEY)) === '1'

  const counts = await importData(raw)
  // The data is in. A photo that cannot be read must not undo that, so it is only counted.
  let lostPhotos = 0
  if (photoFile && SmsListener) {
    lostPhotos = await SmsListener.restoreZipPhotos(photoFile, key?.key ?? null).catch(() => 1)
    await dropPhotoFile()
  }
  // Also those that were already gone when the backup was made, or a file without photos.
  let missing = 0
  for (const path of photosIn(JSON.stringify(raw)))
    if (!(await FileSystem.getInfoAsync(FileSystem.documentDirectory + path)).exists) missing++
  lostPhotos = Math.max(lostPhotos, missing)

  for (const [i, k] of keep.entries()) if (before[i]) await setSetting(k, before[i])
  await setSetting(ALARM_ASKED_KEY, asked ?? '')
  await setSetting(BACKUP_KEYS.autoAt, '0') // back up the restored data soon
  await setSetting(BACKUP_KEYS.autoError, '')
  // Set the flag first: if the key is missing or cannot be saved, backups stop
  // and ask for the password. They are never saved unlocked.
  if (wasLocked || key) await setSetting(LOCKED_KEY, '1')
  if (!saved && key) await saveBackupKey(key).catch(() => {}) // the password this file was locked with
  await runAutoBackup()
  return { ...counts, lostPhotos }
}
