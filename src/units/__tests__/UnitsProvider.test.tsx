import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Pressable, Text } from 'react-native';

import type { Database } from '@/db/database';
import { kvGet, kvSet, KV } from '@/db/kv';
import { openTestDatabase } from '@/db/testing/nodeDb';

import { UnitsProvider } from '../UnitsProvider';
import { useUnits } from '../useUnits';

let mockDb: Database;
const mockLoadUnits = jest.fn();
const mockSaveUnits = jest.fn();

jest.mock('@/data/DataProvider', () => ({ useDatabase: () => mockDb }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/profile/profileApi', () => ({
  loadUnits: (...args: unknown[]) => mockLoadUnits(...args),
  saveUnits: (...args: unknown[]) => mockSaveUnits(...args),
}));

function Probe() {
  const { unit, setUnit } = useUnits();
  return (
    <>
      <Text>{`unit:${unit}`}</Text>
      <Pressable accessibilityLabel="Use lb" onPress={() => void setUnit('lb')} />
      <Pressable accessibilityLabel="Use kg" onPress={() => void setUnit('kg')} />
    </>
  );
}

const mount = (mirror: boolean) =>
  render(
    <UnitsProvider mirror={mirror}>
      <Probe />
    </UnitsProvider>,
  );

beforeEach(async () => {
  mockLoadUnits.mockReset().mockResolvedValue(null);
  mockSaveUnits.mockReset().mockResolvedValue(undefined);
  mockDb = await openTestDatabase();
});
afterEach(async () => {
  await mockDb.close();
});

describe('UnitsProvider', () => {
  it('starts on kilograms when nothing has been chosen', async () => {
    await mount(false);
    expect(await screen.findByText('unit:kg')).toBeTruthy();
  });

  it("uses the unit saved in this account's database", async () => {
    await kvSet(mockDb, KV.units, 'lb');
    await mount(true);
    expect(await screen.findByText('unit:lb')).toBeTruthy();
    // A choice already on this phone is never replaced by the server's copy.
    expect(mockLoadUnits).not.toHaveBeenCalled();
  });

  it('ignores a stored value that is not a unit', async () => {
    await kvSet(mockDb, KV.units, 'stone');
    await mount(false);
    expect(await screen.findByText('unit:kg')).toBeTruthy();
  });

  it('keeps a change on the phone and saves it to the server', async () => {
    await mount(true);
    await fireEvent.press(await screen.findByLabelText('Use lb'));
    expect(await screen.findByText('unit:lb')).toBeTruthy();
    expect(await kvGet(mockDb, KV.units)).toBe('lb');
    expect(mockSaveUnits).toHaveBeenCalledWith(expect.anything(), 'lb');
  });

  it('keeps the change on the phone only for the demo account', async () => {
    await mount(false);
    await fireEvent.press(await screen.findByLabelText('Use lb'));
    expect(await screen.findByText('unit:lb')).toBeTruthy();
    expect(await kvGet(mockDb, KV.units)).toBe('lb');
    expect(mockSaveUnits).not.toHaveBeenCalled();
    expect(mockLoadUnits).not.toHaveBeenCalled();
  });

  it('still switches when the server cannot be reached', async () => {
    mockSaveUnits.mockRejectedValue(new Error('No connection'));
    await mount(true);
    await fireEvent.press(await screen.findByLabelText('Use lb'));
    expect(await screen.findByText('unit:lb')).toBeTruthy();
    expect(await kvGet(mockDb, KV.units)).toBe('lb');
  });

  it("starts a new phone from the account's saved choice", async () => {
    mockLoadUnits.mockResolvedValue('lb');
    await mount(true);
    expect(await screen.findByText('unit:lb')).toBeTruthy();
    await waitFor(async () => expect(await kvGet(mockDb, KV.units)).toBe('lb'));
  });

  it('stays on kilograms on a new phone when the server cannot be reached', async () => {
    mockLoadUnits.mockRejectedValue(new Error('No connection'));
    await mount(true);
    expect(await screen.findByText('unit:kg')).toBeTruthy();
    expect(await kvGet(mockDb, KV.units)).toBeNull();
  });
});
