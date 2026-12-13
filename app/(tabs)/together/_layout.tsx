/** Together's own screens keep the tab bar: the map, then a circle. */
import { Stack } from 'expo-router';
import { night } from '../../../src/ui/tokens';

export default function TogetherLayout() {
  return <Stack screenOptions={{ headerShown: false, statusBarStyle: 'light', animation: 'fade', contentStyle: { backgroundColor: night.bg } }} />;
}
