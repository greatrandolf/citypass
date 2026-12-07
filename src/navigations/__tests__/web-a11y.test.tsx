/**
 * sweeper-mobile-check-in AC-10 / AC-34 on the web (fix cycle 1, BUG-3 / BUG-4). The components are
 * rendered with react-native-web to HTML (its server rendering), so the test checks the ARIA and
 * tabindex attributes a browser and a screen reader actually get. (A native render folds `aria-*` into `accessibilityState`, so it cannot
 * tell whether the web gets the state; react-native-web 0.21 ignores `accessibilityState`.)
 */
import type { ReactElement } from 'react';

import { useDrawerStatus, type DrawerContentComponentProps } from 'expo-router/drawer';

import { ModulesDrawerContent } from '@/navigations/ModulesNavigator/ModulesDrawerContent';
import { DistrictPicker } from '@/screens/sweepers/RouteList/DistrictPicker';
import { StarRating } from '@/screens/sweepers/CheckIn/StarRating';

jest.mock('react-native', () => jest.requireActual('react-native-web'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }) }));
jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));
jest.mock('expo-router/drawer', () => ({ useDrawerStatus: jest.fn(() => 'closed') }));
jest.mock('@/hooks/use-auth', () => ({
  useAuth: () => ({
    status: 'signed-in',
    session: { user: { id: 'dual-test-1', name: 'Test Dual', email: 'dual@example.test', roles: ['inspector', 'streetSweeper'] } },
  }),
}));

const drawerStatus = useDrawerStatus as jest.MockedFunction<typeof useDrawerStatus>;

// react-dom ships no type declarations in this project (no @types/react-dom); only this function is used.
const { renderToStaticMarkup } = jest.requireActual<{ renderToStaticMarkup: (ui: ReactElement) => string }>('react-dom/server');

let html = '';
const render = (ui: ReactElement) => {
  html = renderToStaticMarkup(ui);
};
/** The opening tag of the element with `data-testid="id"`, with an attribute getter. */
const byTestId = (id: string) => {
  const tag = html.match(new RegExp(`<[a-z]+[^>]*\\sdata-testid="${id}"[^>]*>`))?.[0];
  if (!tag) throw new Error(`No element with testID ${id}`);
  return { getAttribute: (name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null };
};

const drawerProps = (activeRoute: '(scanner)' | 'sweepers') =>
  ({
    state: { index: 0, routes: [{ key: 'k', name: activeRoute }] },
    navigation: { closeDrawer: jest.fn() },
  }) as unknown as DrawerContentComponentProps;

describe('modules drawer on the web', () => {
  it('marks the active module with aria-selected (BUG-3)', () => {
    drawerStatus.mockReturnValue('open');
    render(<ModulesDrawerContent {...drawerProps('(scanner)')} />);
    expect(byTestId('module-scanner').getAttribute('aria-selected')).toBe('true');
    expect(byTestId('module-sweepers').getAttribute('aria-selected')).toBe('false');
  });

  it('when closed, is hidden from screen readers and its items leave the tab order; when open, neither (BUG-4)', () => {
    drawerStatus.mockReturnValue('closed');
    render(<ModulesDrawerContent {...drawerProps('(scanner)')} />);
    expect(byTestId('modules-drawer').getAttribute('aria-hidden')).toBe('true');
    expect(byTestId('module-scanner').getAttribute('tabindex')).toBe('-1');
    expect(byTestId('module-sweepers').getAttribute('tabindex')).toBe('-1');

    drawerStatus.mockReturnValue('open');
    render(<ModulesDrawerContent {...drawerProps('(scanner)')} />);
    expect(byTestId('modules-drawer').getAttribute('aria-hidden')).not.toBe('true');
    expect(byTestId('module-scanner').getAttribute('tabindex')).toBe('0');
    expect(byTestId('module-sweepers').getAttribute('tabindex')).toBe('0');
  });
});

it('district chips expose aria-checked (BUG-3)', () => {
  const districts = [
    { id: 'district-2', name: 'District 2' },
    { id: 'district-3', name: 'District 3' },
  ];
  render(<DistrictPicker districts={districts} selectedId="district-2" onSelect={jest.fn()} />);
  expect(byTestId('district-district-2').getAttribute('aria-checked')).toBe('true');
  expect(byTestId('district-district-3').getAttribute('aria-checked')).toBe('false');
});

it('stars expose aria-selected (BUG-3)', () => {
  render(<StarRating value={4} onChange={jest.fn()} />);
  expect(byTestId('star-4').getAttribute('aria-selected')).toBe('true');
  expect(byTestId('star-3').getAttribute('aria-selected')).toBe('false');
});
