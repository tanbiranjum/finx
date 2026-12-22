import * as Sharing from 'expo-sharing'
import type { RefObject } from 'react'
import type { View } from 'react-native'
import { captureRef } from 'react-native-view-shot'

/** Save a view as a picture and open the share sheet. The view needs `collapsable={false}`. */
export async function shareImage(view: RefObject<View | null>): Promise<void> {
  const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile' })
  await Sharing.shareAsync(uri, { mimeType: 'image/png' })
}
