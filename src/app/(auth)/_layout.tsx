import { Stack } from 'expo-router/js-stack';

import { useReducedMotion } from '@/motion/useMotion';
import { screenTransition } from '@/navigation/transitions';

export default function AuthLayout() {
  const reduced = useReducedMotion();
  return <Stack screenOptions={screenTransition(reduced)} initialRouteName="sign-in" />;
}
