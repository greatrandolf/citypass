import { fireEvent, render, screen } from '@testing-library/react-native';

import { IconButton } from '../IconButton';

describe('IconButton', () => {
  it('has an accessible name, presses, and is a 44 x 44 target', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="flashlight-on" label="Turn flashlight on" onPress={onPress} />);
    const button = screen.getByRole('button', { name: 'Turn flashlight on' });
    expect(button).toHaveStyle({ width: 44, height: 44 });
    await fireEvent.press(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is busy and disabled while loading, named by loadingLabel', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon="flashlight-on" label="Turn flashlight on" loading loadingLabel="Switching flashlight…" onPress={onPress} />);
    const busy = screen.getByRole('button', { name: 'Switching flashlight…' });
    expect(busy).toBeBusy();
    expect(busy).toBeDisabled();
    await fireEvent.press(busy);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('supports the link role and a disabled hint', async () => {
    await render(<IconButton icon="arrow-back" label="Back to Scanner" role="link" disabled accessibilityHint="Nothing to go back to" />);
    const link = screen.getByRole('link', { name: 'Back to Scanner' });
    expect(link).toBeDisabled();
    expect(link).toHaveProp('accessibilityHint', 'Nothing to go back to');
  });
});
