import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { AuthMessage } from '@/auth/clerkFlows';

import { EmailBlock } from '../EmailBlock';

// The sign-in SDK is not needed to render the block; only its error check is used.
jest.mock('@clerk/expo', () => ({ isClerkAPIResponseError: () => false }));

type Props = React.ComponentProps<typeof EmailBlock>;

/** Props for the block, with the callbacks typed as mocks so tests can check them. */
const setup = (over: Partial<Props> = {}) => {
  const onSend = jest.fn().mockResolvedValue(undefined);
  const onResend = jest.fn().mockResolvedValue(undefined);
  const onConfirm = jest.fn().mockResolvedValue(undefined);
  return { email: 'arjun@example.com', ...over, onSend, onResend, onConfirm } as Props & {
    onSend: jest.Mock;
    onResend: jest.Mock;
    onConfirm: jest.Mock;
  };
};

const field = (label: string) => screen.getByLabelText(label);

describe('EmailBlock', () => {
  it('shows the account email and offers to change it', async () => {
    await render(<EmailBlock {...setup()} />);
    expect(screen.getByText('arjun@example.com')).toBeTruthy();
    expect(screen.getByLabelText('Change')).toBeTruthy();
  });

  it('offers to add an email for an account created with a phone number', async () => {
    await render(<EmailBlock {...setup({ email: null })} />);
    expect(screen.getByText('No email yet')).toBeTruthy();
    expect(screen.getByLabelText('Add email')).toBeTruthy();
  });

  it('cannot be changed on the demo account', async () => {
    await render(<EmailBlock {...setup({ readOnly: true })} />);
    expect(screen.queryByLabelText('Change')).toBeNull();
  });

  it('rejects an invalid address without sending a code', async () => {
    const p = setup({ email: null });
    await render(<EmailBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('Add email'));
    await fireEvent.changeText(field('Email'), 'not-an-email');
    await fireEvent.press(screen.getByLabelText('Send code'));
    expect(await screen.findByText('Enter a valid email address.')).toBeTruthy();
    expect(p.onSend).not.toHaveBeenCalled();
  });

  it('sends a code, takes it, and shows the new email as updated', async () => {
    const p = setup({ email: null });
    await render(<EmailBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('Add email'));
    await fireEvent.changeText(field('Email'), ' new@example.com ');
    await fireEvent.press(screen.getByLabelText('Send code'));
    await waitFor(() => expect(p.onSend).toHaveBeenCalledWith('new@example.com'));

    expect(await screen.findByText(/We emailed a code to/)).toBeTruthy();
    expect(screen.getByText('new@example.com')).toBeTruthy();
    await fireEvent.changeText(field('Code'), '123456');
    await fireEvent.press(screen.getByLabelText('Confirm email'));
    await waitFor(() => expect(p.onConfirm).toHaveBeenCalledWith('123456'));
    expect(await screen.findByText('Email updated')).toBeTruthy();
  });

  it('keeps the code step open and explains a wrong code', async () => {
    const p = setup();
    p.onConfirm.mockRejectedValue(
      new AuthMessage('That code is incorrect. Check it and try again.', 'code'),
    );
    await render(<EmailBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('Change'));
    await fireEvent.changeText(field('New email'), 'new@example.com');
    await fireEvent.press(screen.getByLabelText('Send code'));
    await fireEvent.changeText(await screen.findByLabelText('Code'), '000000');
    await fireEvent.press(screen.getByLabelText('Confirm email'));
    expect(await screen.findByText('That code is incorrect. Check it and try again.')).toBeTruthy();
    expect(screen.queryByText('Email updated')).toBeNull();
  });

  it('shows why a code could not be sent', async () => {
    const p = setup();
    p.onSend.mockRejectedValue(
      new AuthMessage('An account with this email exists. Sign in instead.', 'email'),
    );
    await render(<EmailBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('Change'));
    await fireEvent.changeText(field('New email'), 'taken@example.com');
    await fireEvent.press(screen.getByLabelText('Send code'));
    expect(
      await screen.findByText('An account with this email exists. Sign in instead.'),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Code')).toBeNull();
  });

  it('can send a new code, and cancel back to the current email', async () => {
    const p = setup();
    await render(<EmailBlock {...p} />);
    await fireEvent.press(screen.getByLabelText('Change'));
    await fireEvent.changeText(field('New email'), 'new@example.com');
    await fireEvent.press(screen.getByLabelText('Send code'));
    await fireEvent.press(await screen.findByLabelText('Send a new code'));
    await waitFor(() => expect(p.onResend).toHaveBeenCalled());
    expect(await screen.findByText('Code sent')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Use a different email'));
    await fireEvent.press(await screen.findByLabelText('Cancel'));
    expect(screen.getByText('arjun@example.com')).toBeTruthy();
  });
});
