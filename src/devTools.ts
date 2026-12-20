/**
 * The recognition debug screens: in development builds, or a build made with
 * EXPO_PUBLIC_DEV_TOOLS=1. The preview APK is shared with people, so it has
 * none, and neither do the store's.
 */
export const DEV_TOOLS = __DEV__ || process.env.EXPO_PUBLIC_DEV_TOOLS === '1';
