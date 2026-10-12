import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import type { WeightUnit } from '@/units/units';

import { DetailsBlock } from '../DetailsBlock';

const saved = { bodyweightKg: 82.5, heightCm: 178 };

type Props = React.ComponentProps<typeof DetailsBlock>;

/** Props for the block, with the callbacks typed as mocks so tests can check them. */
const setup = (over: Partial<Props> = {}) => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const onRetry = jest.fn();
  const onUnitChange = jest.fn();
  return {
    name: 'Arjun Kapoor',
    profile: saved,
    loadError: null,
    unit: 'kg',
    ...over,
    onRetry,
    onSave,
    onUnitChange,
  } as Props & {
    onSave: jest.Mock;
    onRetry: jest.Mock;
    onUnitChange: jest.Mock;
  };
};

const field = (label: string) => screen.getByLabelText(label);
const saveButton = () => screen.getByLabelText('Save');

describe('DetailsBlock', () => {
  it('shows the saved name, bodyweight and height with their units', async () => {
    await render(<DetailsBlock {...setup()} />);
    expect(field('Name').props.value).toBe('Arjun Kapoor');
    expect(field('Bodyweight').props.value).toBe('82.5');
    expect(field('Height').props.value).toBe('178');
    expect(screen.getAllByText('kg')).toHaveLength(2); // the unit switch and the field's suffix
    expect(screen.getByText('cm')).toBeTruthy();
  });

  it('only enables Save once something has changed', async () => {
    await render(<DetailsBlock {...setup()} />);
    expect(saveButton().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(field('Bodyweight'), '83');
    expect(saveButton().props.accessibilityState.disabled).toBe(false);
  });

  it('saves the changed values, then shows Saved', async () => {
    const p = setup();
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Bodyweight'), '84,5');
    await fireEvent.press(saveButton());
    await waitFor(() =>
      expect(p.onSave).toHaveBeenCalledWith({
        name: 'Arjun Kapoor',
        profile: { bodyweightKg: 84.5, heightCm: 178 },
      }),
    );
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(field('Bodyweight').props.value).toBe('84.5');
  });

  it('can clear bodyweight and height', async () => {
    const p = setup();
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Bodyweight'), '');
    await fireEvent.changeText(field('Height'), '');
    await fireEvent.press(saveButton());
    await waitFor(() =>
      expect(p.onSave).toHaveBeenCalledWith({
        name: 'Arjun Kapoor',
        profile: { bodyweightKg: null, heightCm: null },
      }),
    );
  });

  it('explains a bad value next to its field and does not save', async () => {
    const p = setup();
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Bodyweight'), '8250');
    await fireEvent.press(saveButton());
    expect(await screen.findByText('Enter 20 to 500 kg.')).toBeTruthy();
    expect(p.onSave).not.toHaveBeenCalled();
  });

  it('asks for a name', async () => {
    const p = setup();
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Name'), '  ');
    await fireEvent.press(saveButton());
    expect(await screen.findByText('Enter your name.')).toBeTruthy();
    expect(p.onSave).not.toHaveBeenCalled();
  });

  it('shows why a save failed and keeps what was typed', async () => {
    const p = setup();
    p.onSave.mockRejectedValue(
      new Error('No connection to the server. Check your internet and try again.'),
    );
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Height'), '180');
    await fireEvent.press(saveButton());
    expect(await screen.findByText(/No connection to the server/)).toBeTruthy();
    expect(field('Height').props.value).toBe('180');
    expect(screen.queryByText('Saved')).toBeNull();
  });

  it('is locked while the saved values load, so they cannot be overwritten', async () => {
    await render(<DetailsBlock {...setup({ profile: null })} />);
    expect(field('Bodyweight').props.editable).toBe(false);
    expect(saveButton().props.accessibilityState.disabled).toBe(true);
  });

  it('offers a retry when loading failed, and stays locked', async () => {
    const p = setup({ profile: null, loadError: 'No connection to the server.' });
    await render(<DetailsBlock {...p} />);
    expect(screen.getByText("Couldn't load your details")).toBeTruthy();
    expect(field('Name').props.editable).toBe(false);
    await fireEvent.press(screen.getByLabelText('Try again'));
    expect(p.onRetry).toHaveBeenCalled();
  });

  it('is read-only for the demo account', async () => {
    await render(<DetailsBlock {...setup({ readOnly: true })} />);
    expect(screen.getByText('Demo account')).toBeTruthy();
    expect(field('Name').props.editable).toBe(false);
    expect(screen.queryByLabelText('Save')).toBeNull();
  });

  it('shows and saves bodyweight in pounds, storing kilograms', async () => {
    const p = setup({ unit: 'lb' });
    await render(<DetailsBlock {...p} />);
    expect(field('Bodyweight').props.value).toBe('181.88'); // 82.5 kg
    expect(screen.getAllByText('lb')).toHaveLength(2);
    await fireEvent.changeText(field('Bodyweight'), '185');
    await fireEvent.press(saveButton());
    await waitFor(() => expect(p.onSave).toHaveBeenCalled());
    const { profile } = p.onSave.mock.calls[0]![0] as { profile: typeof saved };
    expect(profile.bodyweightKg).toBeCloseTo(83.9146, 3);
    expect(profile.heightCm).toBe(178);
  });

  it('names the pound range when the weight is out of range', async () => {
    await render(<DetailsBlock {...setup({ unit: 'lb' })} />);
    await fireEvent.changeText(field('Bodyweight'), '40');
    await fireEvent.press(saveButton());
    expect(await screen.findByText('Enter 45 to 1102 lb.')).toBeTruthy();
  });

  it('keeps the exact saved bodyweight when only the name changes', async () => {
    // 82.5 kg shows as 181.88 lb; converting that back would save 82.5 as 82.4995.
    const p = setup({ unit: 'lb' });
    await render(<DetailsBlock {...p} />);
    await fireEvent.changeText(field('Name'), 'Arjun K');
    await fireEvent.press(saveButton());
    await waitFor(() =>
      expect(p.onSave).toHaveBeenCalledWith({
        name: 'Arjun K',
        profile: { bodyweightKg: 82.5, heightCm: 178 },
      }),
    );
  });

  it('switches the unit and carries a bodyweight being typed across', async () => {
    function Harness() {
      const [unit, setUnit] = useState<WeightUnit>('kg');
      return <DetailsBlock {...setup({ unit })} unit={unit} onUnitChange={setUnit} />;
    }
    await render(<Harness />);
    await fireEvent.changeText(field('Bodyweight'), '90');
    await fireEvent.press(screen.getByLabelText('lb'));
    expect(field('Bodyweight').props.value).toBe('198.42');
    await fireEvent.press(screen.getByLabelText('kg'));
    expect(field('Bodyweight').props.value).toBe('90');
  });

  it('shows the saved bodyweight in the new unit when nothing was typed', async () => {
    function Harness() {
      const [unit, setUnit] = useState<WeightUnit>('kg');
      return <DetailsBlock {...setup({ unit })} unit={unit} onUnitChange={setUnit} />;
    }
    await render(<Harness />);
    expect(field('Bodyweight').props.value).toBe('82.5');
    await fireEvent.press(screen.getByLabelText('lb'));
    expect(field('Bodyweight').props.value).toBe('181.88');
    // Switching units alone is not an edit.
    expect(saveButton().props.accessibilityState.disabled).toBe(true);
  });

  it('lets the demo account switch units even though its details are read-only', async () => {
    const p = setup({ readOnly: true });
    await render(<DetailsBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('lb'));
    expect(p.onUnitChange).toHaveBeenCalledWith('lb');
  });
});
