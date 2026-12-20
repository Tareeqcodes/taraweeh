/**
 * Which engine listens. Tilawa (on-device, MIT, see TilawaRecognizer) follows
 * the recitation for everyone; our own Tilawi model stays in the code, and
 * this one line switches back to it (its 104 MB of files then download again).
 */
export const ENGINE = 'tilawa' as 'tilawa' | 'tilawi';
