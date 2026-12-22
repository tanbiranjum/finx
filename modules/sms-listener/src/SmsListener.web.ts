import { registerWebModule, NativeModule } from 'expo';

import { type SmsListenerModuleEvents } from './SmsListener.types';

// Web has no SMS access; this stub never emits.
class SmsListenerModule extends NativeModule<SmsListenerModuleEvents> {
  async pbkdf2(password: string, salt: string, rounds: number): Promise<string> {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(atob(salt), (c) => c.charCodeAt(0)), iterations: rounds },
      key,
      256
    );
    return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
  }
}

export default registerWebModule(SmsListenerModule, 'SmsListener');
