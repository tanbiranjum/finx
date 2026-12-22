import { NativeModule, requireNativeModule } from 'expo';

import { type SmsListenerModuleEvents } from './SmsListener.types';

declare class SmsListenerModule extends NativeModule<SmsListenerModuleEvents> {
  /** PBKDF2-HMAC-SHA256, 32 bytes. `salt` is base64, the result is hex. */
  pbkdf2(password: string, salt: string, rounds: number): Promise<string>;
  /** Android only: false when Android may ring a reminder late. */
  canRingOnTime?(): boolean;
  /** Android only: open the page where the person can allow exact alarms. */
  askToRingOnTime(): void;
  /** Android only: a backup with photos. Photos are paths in the document folder, `key` is hex and locks them. */
  writeZip(to: string, text: string, photos: string[], key: string | null): Promise<void>;
  /** Android only: the text of such a backup, or null for any other file. */
  readZipText(from: string): Promise<string | null>;
  /** Android only: put the photos back. Returns how many could not be opened. */
  restoreZipPhotos(from: string, key: string | null): Promise<number>;
  /** Android only: stop the service that Android started for this SMS. */
  finishSms(startId: number): void;
}

// The native module only exists in a real build (dev client / release APK), not
// in Expo Go or on platforms without an implementation. Guard the lookup so the
// app still loads there — the SMS feature is simply inactive.
let native: SmsListenerModule | null = null;
try {
  native = requireNativeModule<SmsListenerModule>('SmsListener');
} catch {
  native = null;
}

export default native;
