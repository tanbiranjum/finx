import * as FileSystem from 'expo-file-system/legacy'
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

/** Copy a photo into this folder of the app. Returns the relative path. */
export async function persistPhoto(
  asset: ImagePicker.ImagePickerAsset,
  folder: 'receipts' | 'notes' = 'receipts',
): Promise<string> {
  const dir = `${FileSystem.documentDirectory}${folder}/`
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {})
  const ext = asset.uri.split('.').pop()?.split('?')[0] || 'jpg'
  const rel = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
  await FileSystem.copyAsync({ from: asset.uri, to: `${FileSystem.documentDirectory}${rel}` })
  return rel // store relative; resolve with resolveReceipt() when loading
}

export async function pickReceiptFromLibrary(): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) return null
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 })
  if (res.canceled || !res.assets?.[0]) return null
  return persistPhoto(res.assets[0])
}

export async function captureReceiptPhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync()
  if (!perm.granted) return null
  const res = await ImagePicker.launchCameraAsync({ quality: 0.6 })
  if (res.canceled || !res.assets?.[0]) return null
  return persistPhoto(res.assets[0])
}
