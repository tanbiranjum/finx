import * as FileSystem from 'expo-file-system/legacy'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'

/** Make a PDF on the phone and open the share sheet. It goes nowhere until the user picks an app. */
export async function sharePdf(html: string, name: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 })
  const named = `${FileSystem.cacheDirectory}${name}`
  await FileSystem.deleteAsync(named, { idempotent: true })
  await FileSystem.moveAsync({ from: uri, to: named })
  await Sharing.shareAsync(named, { mimeType: 'application/pdf', UTI: '.pdf' })
}
