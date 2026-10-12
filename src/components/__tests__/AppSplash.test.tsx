import { render, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';

import { AppSplash, shouldShowSplash, SPLASH_DURATION_MS } from '../AppSplash';

jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(() => Promise.resolve()) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

describe('startup splash', () => {
  it('runs for a fixed 1.2 seconds', async () => {
    expect(SPLASH_DURATION_MS).toBe(1200);
  });

  it('stays up until its time is up and the app is ready', async () => {
    expect(shouldShowSplash(false, true)).toBe(true); // too early, still loading
    expect(shouldShowSplash(false, false)).toBe(true); // too early, but ready
    expect(shouldShowSplash(true, true)).toBe(true); // time is up, still loading: never blank
    expect(shouldShowSplash(true, false)).toBe(false); // time is up and ready: go
  });

  it('takes over from the native splash as soon as it is on screen', async () => {
    await render(<AppSplash />);
    expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
  });

  it('shows the logo wordmark', async () => {
    await render(<AppSplash />);
    expect(screen.getByText('TRACK-MONK')).toBeTruthy();
    expect(screen.getByLabelText('Track-Monk')).toBeTruthy();
  });
});
