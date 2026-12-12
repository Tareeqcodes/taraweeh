import type { Recognizer } from './Recognizer';
import { TilawiRecognizer } from './TilawiRecognizer';

/**
 * The one recognizer the app uses. Swap to `new WhisperRecognizer()` here if
 * Tilawi fails the day-1 gate; nothing else changes.
 */
let instance: Recognizer | null = null;
export function getRecognizer(): Recognizer {
  if (!instance) instance = new TilawiRecognizer();
  return instance;
}
