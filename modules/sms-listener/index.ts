import SmsListener from './src/SmsListener';
export { type SmsReceivedEvent } from './src/SmsListener.types';

/** True when a working native SMS listener is available (real Android build). */
export const isSmsListenerAvailable = SmsListener !== null;

/** Subscribe to incoming SMS. Returns a subscription with `.remove()`. */
export function addSmsListener(cb: (event: { sender: string; body: string }) => void) {
  if (!SmsListener) return { remove() {} };
  return SmsListener.addListener('onSmsReceived', cb);
}

/** Turn a password into a 32-byte key (hex). Slow on purpose, so guessing is slow too. */
export async function pbkdf2(password: string, saltBase64: string, rounds: number): Promise<string> {
  if (!SmsListener) throw new Error('Not available in this build.');
  return SmsListener.pbkdf2(password, saltBase64, rounds);
}

/** Tell Android that the work for this SMS is done, so it does not stay awake for it. */
export function finishSms(startId?: number) {
  if (startId !== undefined) SmsListener?.finishSms(startId);
}

export default SmsListener;
