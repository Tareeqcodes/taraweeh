import { ENGINE } from './engine';
import type { Recognizer } from './Recognizer';
import { TilawaRecognizer } from './TilawaRecognizer';
import { TilawiRecognizer } from './TilawiRecognizer';

/** The one recognizer the app uses (see engine.ts). */
let instance: Recognizer | null = null;
export function getRecognizer(): Recognizer {
  if (!instance) instance = ENGINE === 'tilawa' ? new TilawaRecognizer() : new TilawiRecognizer();
  return instance;
}
