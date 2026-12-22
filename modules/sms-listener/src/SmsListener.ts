import { NativeModule, requireNativeModule } from 'expo';

import { type SmsListenerModuleEvents } from './SmsListener.types';

declare class SmsListenerModule extends NativeModule<SmsListenerModuleEvents> {
  /** PBKDF2-HMAC-SHA256, 32 bytes. `salt` is base64, the result is hex. */
  pbkdf2(password: string, salt: string, rounds: number): Promise<string>;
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
