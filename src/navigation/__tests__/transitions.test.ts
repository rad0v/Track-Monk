import { morphTransition, screenTransition } from '../transitions';

describe('morph transition', () => {
  it('does not take vertical swipes, so the screen can scroll', () => {
    expect(morphTransition(false).gestureEnabled).toBe(false);
    expect(morphTransition(false).gestureDirection).toBeUndefined();
  });

  it('has no vertical swipe under Reduce Motion either (it falls back to a fade)', () => {
    expect(morphTransition(true).gestureDirection).toBeUndefined();
  });
});

describe('screen transition', () => {
  it('keeps the back swipe on ordinary screens', () => {
    expect(screenTransition(false).gestureEnabled).toBe(true);
  });
});
