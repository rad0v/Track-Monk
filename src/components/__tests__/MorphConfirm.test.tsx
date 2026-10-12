import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet, type TextStyle } from 'react-native';

import { MorphConfirm } from '@/components/ui/MorphConfirm';
import { TextButton } from '@/components/ui/Button';
import { colors } from '@/theme/tokens';

const setup = async (onConfirm = jest.fn().mockResolvedValue(undefined)) => {
  await render(
    <MorphConfirm
      label="Discard workout"
      question="Delete all 3 sets?"
      confirmLabel="Discard"
      onConfirm={onConfirm}
    />,
  );
  return onConfirm;
};

const colorOf = (node: { props: { style?: unknown } }) =>
  StyleSheet.flatten(node.props.style as TextStyle)?.color;

describe('MorphConfirm', () => {
  it('shows the discard button in red', async () => {
    await setup();
    const label = screen.getByText('Discard workout');
    expect(colorOf(label)).toBe(colors.error);
  });

  it('opens a confirmation, and Keep brings the discard button back', async () => {
    await setup();
    await fireEvent.press(screen.getByLabelText('Discard workout'));
    expect(screen.getByText('Delete all 3 sets?')).toBeTruthy();
    expect(screen.queryByLabelText('Discard workout')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Keep'));
    expect(screen.queryByText('Delete all 3 sets?')).toBeNull();
    expect(screen.getByLabelText('Discard workout')).toBeTruthy();
  });

  it('can be opened and kept again and again, and the button is always there', async () => {
    await setup();
    for (let i = 0; i < 3; i++) {
      await fireEvent.press(screen.getByLabelText('Discard workout'));
      await fireEvent.press(screen.getByLabelText('Keep'));
      expect(screen.getByLabelText('Discard workout')).toBeTruthy();
    }
  });

  it('only discards when Discard is pressed', async () => {
    const onConfirm = await setup();
    await fireEvent.press(screen.getByLabelText('Discard workout'));
    await fireEvent.press(screen.getByLabelText('Keep'));
    expect(onConfirm).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Discard workout'));
    await fireEvent.press(screen.getByLabelText('Discard'));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
  });
});

describe('TextButton', () => {
  it('is red when it deletes something', async () => {
    await render(<TextButton label="Delete set 2" destructive onPress={() => {}} />);
    expect(colorOf(screen.getByText('Delete set 2'))).toBe(colors.error);
  });

  it('is white by default and grey when muted', async () => {
    await render(
      <>
        <TextButton label="Edit" onPress={() => {}} />
        <TextButton label="Cancel" muted onPress={() => {}} />
      </>,
    );
    expect(colorOf(screen.getByText('Edit'))).toBe(colors.textPrimary);
    expect(colorOf(screen.getByText('Cancel'))).toBe(colors.textMuted);
  });
});
