/**
 * sweeper-mobile-check-in NEW-1 (fix cycle 2). On the web, react-native-drawer-layout's `Overlay`
 * stays mounted while the drawer is closed: a transparent, full-screen "Close drawer" button that
 * only turns off pointer events, so it kept `tabindex="0"` and was a keyboard tab stop for every
 * signed-in user. `global.css` hides it (`visibility: hidden` also removes it from the tab order)
 * while its wrapper is `aria-hidden`, i.e. while the drawer is closed. This renders the library's web
 * `Overlay.js` with react-native-web to HTML and checks its computed style under the app's stylesheet
 * in a jsdom document (a separate `JSDOM`, because the jest-expo setup cannot run in the jsdom environment).
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { JSDOM } from 'jsdom';
import type { ComponentType, ReactElement } from 'react';

jest.mock('react-native', () => jest.requireActual('react-native-web'));

const ROOT = join(__dirname, '../../..');
// The web file itself: Jest resolves `react-native-drawer-layout` for a native platform.
const { Overlay } = jest.requireActual<{ Overlay: ComponentType<{ open: boolean; onPress: () => void }> }>(
  join(ROOT, 'node_modules/react-native-drawer-layout/lib/module/views/Overlay.js'),
);
const { renderToStaticMarkup } = jest.requireActual<{ renderToStaticMarkup: (ui: ReactElement) => string }>('react-dom/server');

const css = readFileSync(join(ROOT, 'src/global.css'), 'utf8');

/** The overlay's "Close drawer" button and its computed `visibility`. */
function mount(open: boolean) {
  const markup = renderToStaticMarkup(<Overlay open={open} onPress={() => undefined} />);
  const { window } = new JSDOM(`<!doctype html><html><head><style>${css}</style></head><body>${markup}</body></html>`);
  const button = window.document.querySelector('[aria-label="Close drawer"]');
  if (!button) throw new Error('No "Close drawer" overlay rendered');
  return { button, visibility: window.getComputedStyle(button).visibility };
}

it('the closed overlay is hidden, so it is not a tab stop', () => {
  const { button, visibility } = mount(false);
  expect(button.parentElement?.getAttribute('aria-hidden')).toBe('true');
  expect(visibility).toBe('hidden');
});

it('the open overlay stays visible and can be focused to close the drawer', () => {
  const { button, visibility } = mount(true);
  expect(button.getAttribute('tabindex')).toBe('0');
  expect(visibility).toBe('visible');
});
