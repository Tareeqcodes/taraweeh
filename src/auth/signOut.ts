/**
 * What other parts of the app tidy up when the user signs out. They add
 * themselves here, so signing in doesn't have to know about them.
 */
const tidy: (() => Promise<void>)[] = [];

export const onSignOut = (f: () => Promise<void>) => void tidy.push(f);

export async function whenSigningOut() {
  for (const f of tidy) await f().catch(() => {});
}
