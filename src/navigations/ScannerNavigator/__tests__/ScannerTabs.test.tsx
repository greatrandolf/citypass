/**
 * ci-location-verification AC1: the scanner tab bar is Scanner · CI Location · Results · Account.
 * ci-location-role AC27–AC29: the tabs follow the roles (synthetic fakes only).
 */
import { fireEvent, renderRouter, screen, within } from 'expo-router/testing-library';

import { authService } from '@/services';
import { ACCOUNT_ROLES, type StaffUser } from '@/services/auth';

import { appRoutes } from '../../../../jest/app-routes';
import { TEST_CI, TEST_INSPECTOR, TEST_INSPECTOR_CI, type FakeAuthService } from '../../../../jest/fakes';

jest.mock('@/services/camera', () => ({
  ...jest.requireActual('@/services/camera'),
  isCameraAvailable: async () => true,
}));

const fakeAuth = authService as FakeAuthService;

type Node = { props: Record<string, unknown>; children: (Node | string)[] };

/** Every `name` prop under `node` (the SymbolView icons). */
function symbolNames(node: Node): unknown[] {
  const own = node.props.name && typeof node.props.name === 'object' ? [node.props.name] : [];
  return [...own, ...node.children.flatMap((child) => (typeof child === 'string' ? [] : symbolNames(child)))];
}

beforeEach(() => {
  fakeAuth.__reset();
  fakeAuth.__signInAs(TEST_INSPECTOR_CI);
});

const tabIds = () => screen.getAllByTestId(/^tab-/).map((t) => t.props.testID as string);

const SUPER_ADMIN: StaffUser = { id: 'super-test-1', name: 'Test Super', email: 'super@example.test', roles: [...ACCOUNT_ROLES] };

it('shows the four tabs in order; CI Location has its testID, title and icon', async () => {
  await renderRouter(appRoutes(), { initialUrl: '/' });
  expect(await screen.findByTestId('scanner-screen')).toBeOnTheScreen();
  const tabs = screen.getAllByTestId(/^tab-/).map((t) => t.props.testID);
  expect(tabs).toEqual(['tab-scanner', 'tab-ci-location', 'tab-results', 'tab-account']);
  const ci = screen.getByTestId('tab-ci-location') as unknown as Node & ReturnType<typeof screen.getByTestId>;
  expect(within(ci).getByText('CI Location')).toBeOnTheScreen();
  // The tab icon (expo-symbols is a plain View in Jest that keeps its props).
  expect(symbolNames(ci)).toContainEqual({ ios: 'mappin.and.ellipse', android: 'where_to_vote', web: 'where_to_vote' });
  await fireEvent.press(ci);
  expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
});

describe('tabs by role (ci-location-role D3)', () => {
  it('AC27: CI-only shows CI Location · Account and lands on /ci-location', async () => {
    fakeAuth.__signInAs(TEST_CI);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('ci-location-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/ci-location');
    expect(tabIds()).toEqual(['tab-ci-location', 'tab-account']);
    expect(screen.queryByTestId('tab-scanner')).toBeNull();
    expect(screen.queryByTestId('tab-results')).toBeNull();
  });

  it('AC28: inspector-only shows Scanner · Results · Account and lands on / with the viewfinder', async () => {
    fakeAuth.__signInAs(TEST_INSPECTOR);
    const r = await renderRouter(appRoutes(), { initialUrl: '/login' });
    expect(await screen.findByTestId('scanner-screen')).toBeOnTheScreen();
    expect(r.getPathname()).toBe('/');
    expect(await screen.findByTestId('viewfinder')).toBeOnTheScreen();
    expect(tabIds()).toEqual(['tab-scanner', 'tab-results', 'tab-account']);
  });

  it.each([
    ['inspector + CI', TEST_INSPECTOR_CI],
    ['an expanded Super Admin', SUPER_ADMIN],
  ])('AC29: %s shows all four tabs in order', async (_label, user) => {
    fakeAuth.__signInAs(user);
    await renderRouter(appRoutes(), { initialUrl: '/' });
    expect(await screen.findByTestId('scanner-screen')).toBeOnTheScreen();
    expect(tabIds()).toEqual(['tab-scanner', 'tab-ci-location', 'tab-results', 'tab-account']);
  });
});
