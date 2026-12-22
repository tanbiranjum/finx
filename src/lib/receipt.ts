import * as FileSystem from 'expo-file-system/legacy'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as ImagePicker from 'expo-image-picker'

/**
 * Let the user pick a receipt photo (from library or camera) and persist a copy
 * into document storage. Returns the saved file uri, or null if cancelled/denied.
 * Unlike avatars, receipts keep their original aspect ratio.
 */
/**
 * Resolve a stored receipt value to a loadable uri. New receipts are stored as
 * a path RELATIVE to the document directory (e.g. `receipts/123.jpg`) because
 * the absolute document-directory prefix is not stable across installs / Expo
 * Go sessions. Legacy absolute values (file:// or /...) are returned unchanged.
 */
export function resolveReceipt(stored: string): string {
  if (stored.startsWith('file://') || stored.startsWith('/')) return stored
  return `${FileSystem.documentDirectory}${stored}`
}

const LONG_SIDE = 2000

/** A smaller copy, still sharp enough to read a receipt. Backups hold every photo, so size matters. */
async function shrink(uri: string): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).renderAsync()
  const { width, height } = image
  const size = width > height ? { width: LONG_SIDE } : { height: LONG_SIDE }
  const small =
    Math.max(width, height) > LONG_SIDE ? await ImageManipulator.manipulate(image).resize(size).renderAsync() : image
  return (await small.saveAsync({ compress: 0.7, format: SaveFormat.JPEG })).uri
}

export type PhotoFolder = 'receipts' | 'notes' | 'warranty'

/** Copy a photo into this folder of the app. Returns the relative path. */
export async function persistPhoto(asset: { uri: string }, folder: PhotoFolder = 'receipts'): Promise<string> {
  const dir = `${FileSystem.documentDirectory}${folder}/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {})
  // A photo too big for the phone's memory is kept as it is.
  const from = await shrink(asset.uri).catch(() => asset.uri)
  const ext = from.match(/\.(\w{2,5})$/)?.[1] ?? 'jpg'
  const rel = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  await FileSystem.copyAsync({ from, to: `${FileSystem.documentDirectory}${rel}` })
  if (from !== asset.uri) await FileSystem.deleteAsync(from, { idempotent: true }).catch(() => {})
  return rel // store relative; resolve with resolveReceipt() when loading
}

export async function pickReceiptFromLibrary(folder?: PhotoFolder): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) return null
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 })
  if (res.canceled || !res.assets?.[0]) return null
  return persistPhoto(res.assets[0], folder)
}

export async function captureReceiptPhoto(folder?: PhotoFolder): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync()
  if (!perm.granted) return null
  const res = await ImagePicker.launchCameraAsync({ quality: 0.6 })
  if (res.canceled || !res.assets?.[0]) return null
  return persistPhoto(res.assets[0], folder)
}
