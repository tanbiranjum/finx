import * as FileSystem from 'expo-file-system/legacy'
import * as ImagePicker from 'expo-image-picker'

import { persistPhoto, resolveReceipt } from '@/lib/receipt'

/** Take a photo or choose some, and keep a copy of each. Returns the paths to store. */
export async function addNotePhotos(from: 'camera' | 'library'): Promise<string[]> {
  if (from === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return []
  const res =
    from === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 0.6 })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.6,
          allowsMultipleSelection: true,
        })
  if (res.canceled) return []
  const paths: string[] = []
  for (const asset of res.assets) paths.push(await persistPhoto(asset, 'notes'))
  return paths
}

/** Paths can come from a restored backup, so only files in these folders are ever deleted. */
export async function deleteNotePhotos(paths: string[]) {
  for (const path of paths) {
    if (/^(notes|warranty)\/[\w-]+\.\w+$/.test(path))
      await FileSystem.deleteAsync(resolveReceipt(path), { idempotent: true })
  }
}
