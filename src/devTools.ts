/**
 * The recognition debug screens: in development, and in the preview builds
 * used for testing (EXPO_PUBLIC_DEV_TOOLS in eas.json). Never in the store's.
 */
export const DEV_TOOLS = __DEV__ || process.env.EXPO_PUBLIC_DEV_TOOLS === '1';
