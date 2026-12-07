import { fireEvent, render, screen } from '@testing-library/react-native';

import { Colors } from '@/constants/theme';

import { Badge } from '../Badge';
import { Banner } from '../Banner';
import { BrandMark } from '../BrandMark';
import { Button, variantColors } from '../Button';
import { Card } from '../Card';
import { ICONS } from '../Icon';
import { InitialsAvatar, initialsOf } from '../InitialsAvatar';
import { TextField } from '../TextField';

describe('Button', () => {
  it('presses, and is disabled and busy while loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Check" onPress={onPress} icon="check" />);
    await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await rerender(<Button label="Check" loading loadingLabel="Checking" onPress={onPress} />);
    const busy = screen.getByRole('button', { name: 'Checking' });
    expect(busy).toBeDisabled();
    expect(busy).toBeBusy();
    await fireEvent.press(busy);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('meets the 44 px minimum height', async () => {
    await render(<Button label="Go" />);
    expect(screen.getByRole('button', { name: 'Go' })).toHaveStyle({ minHeight: 44 });
  });

  it('warning, danger and danger-outline use the status tokens', () => {
    const t = Colors.light;
    expect(variantColors('warning', t)).toMatchObject({ bg: t.warning, fg: t.onWarning });
    expect(variantColors('danger', t)).toMatchObject({ bg: t.error, fg: t.onError });
    expect(variantColors('danger-outline', t)).toMatchObject({ fg: t.error, border: t.error });
  });
});

describe('TextField', () => {
  it('is labelled, announces errors and runs the trailing action', async () => {
    const onAction = jest.fn();
    await render(
      <TextField
        label="Vendor ID"
        value=""
        onChangeText={() => undefined}
        error="Required"
        trailingAction={{ icon: 'close', label: 'Clear ID', onPress: onAction }}
      />,
    );
    expect(screen.getByLabelText('Vendor ID')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    await fireEvent.press(screen.getByRole('button', { name: 'Clear ID' }));
    expect(onAction).toHaveBeenCalled();
  });
});

describe('Banner and Badge', () => {
  it('error banners use the alert role and can be dismissed', async () => {
    const onDismiss = jest.fn();
    await render(<Banner variant="error" message="Nope" onDismiss={onDismiss} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Nope');
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(onDismiss).toHaveBeenCalled();
  });

  it('success banners are not alerts', async () => {
    await render(<Banner variant="success" message="Done" />);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Done')).toBeOnTheScreen();
  });

  it('badge exposes its label', async () => {
    await render(<Badge variant="success" label="Inspector" accessibilityLabel="Role: Inspector" />);
    expect(screen.getByLabelText('Role: Inspector')).toBeOnTheScreen();
  });
});

describe('InitialsAvatar, Card, BrandMark and icons', () => {
  it('derives initials', async () => {
    expect(initialsOf(' testa  de la vendora ')).toBe('TV');
    expect(initialsOf('Cher')).toBe('C');
    expect(initialsOf('')).toBe('');
  });

  it('"LAST, FIRST" names use the first given-name initial, then the surname initial', () => {
    expect(initialsOf('VENDORA, TESTA DE LA')).toBe('TV');
    expect(initialsOf('  Mikeson,  echo  ')).toBe('EM');
    expect(initialsOf('DELTA-FOX, ALPHA BRAVO')).toBe('AD');
    expect(initialsOf('SOLO,')).toBe('S');
    expect(initialsOf(', GIVEN')).toBe('G');
  });

  it('renders the avatar', async () => {
    await render(<InitialsAvatar name="Echo Mike" />);
    expect(screen.getByText('EM')).toBeOnTheScreen();
    expect(screen.getByLabelText('Echo Mike (no photo)')).toBeOnTheScreen();
  });

  it('card uses the lowest surface and outline-variant border', async () => {
    await render(<Card testID="card" />);
    expect(screen.getByTestId('card')).toHaveStyle({
      backgroundColor: Colors.light.surfaceContainerLowest,
      borderColor: Colors.light.outlineVariant,
    });
  });

  it('the seal is labelled only when asked', async () => {
    await render(<BrandMark accessibilityLabel="Cebu City seal" />);
    expect(screen.getByRole('image', { name: 'Cebu City seal' })).toBeOnTheScreen();
  });

  it('maps every scanner icon to a Material symbol', () => {
    for (const name of ['qr-code-scanner', 'fact-check', 'verified', 'gpp-bad', 'sync-problem', 'no-accounts'] as const) {
      expect(ICONS[name].material).toMatch(/^[a-z_]+$/);
    }
  });
});
