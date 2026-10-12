import { fireEvent, render, screen } from '@testing-library/react-native';

import { tabBarHeight, tabForPath, TabBar } from '../ui/TabBar';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

describe('tab routes', () => {
  it('knows which address belongs to which tab', async () => {
    expect(tabForPath('/')).toBe('workout');
    expect(tabForPath('/analysis')).toBe('analysis');
    expect(tabForPath('/profile')).toBe('profile');
  });

  it('treats every other screen as a focused flow', async () => {
    for (const path of ['/add-exercise', '/finish', '/session/abc', '/exercise/1', '/gallery']) {
      expect(tabForPath(path)).toBeNull();
    }
  });

  it('reserves the bar height plus the bottom safe area', async () => {
    expect(tabBarHeight(34)).toBe(62 + 34 + 1);
    expect(tabBarHeight(0)).toBe(62 + 8 + 1); // at least 8px under the bar
  });
});

describe('TabBar', () => {
  it('selects another tab by its address', async () => {
    const onSelect = jest.fn();
    await render(<TabBar active="workout" visible onSelect={onSelect} />);
    fireEvent.press(screen.getByLabelText('Analysis'));
    expect(onSelect).toHaveBeenCalledWith('/analysis');
  });

  it('does nothing when the active tab is pressed again', async () => {
    const onSelect = jest.fn();
    await render(<TabBar active="profile" visible onSelect={onSelect} />);
    fireEvent.press(screen.getByLabelText('Profile'));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('is hidden from touch and screen readers while a focused flow is open', async () => {
    await render(<TabBar active="workout" visible={false} onSelect={() => {}} />);
    expect(screen.queryByLabelText('Workout')).toBeNull();
    expect(screen.queryByLabelText('Analysis')).toBeNull();
  });

  it('is fully available on a tab screen', async () => {
    await render(<TabBar active="workout" visible onSelect={() => {}} />);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });
});
