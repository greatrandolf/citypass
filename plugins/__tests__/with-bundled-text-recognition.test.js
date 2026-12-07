/**
 * The config plugin that bundles the ML Kit Latin text-recognition model into the Android app, so
 * card OCR works on first use without Google Play services downloading the model.
 */
const {
  BUNDLED_TEXT_RECOGNITION,
  addBundledTextRecognition,
} = require('../with-bundled-text-recognition');

const APP_BUILD_GRADLE = `apply plugin: "com.android.application"

android {
    namespace 'com.dolfsupreme.citypass'
}

dependencies {
    // The version of react-native is set by the React Native Gradle Plugin
    implementation("com.facebook.react:react-android")
}
`;

describe('with-bundled-text-recognition', () => {
  it('adds the bundled ML Kit text-recognition artifact to the app dependencies', () => {
    const out = addBundledTextRecognition(APP_BUILD_GRADLE);
    expect(BUNDLED_TEXT_RECOGNITION).toBe('com.google.mlkit:text-recognition:16.0.1');
    expect(out).toContain(`implementation("${BUNDLED_TEXT_RECOGNITION}")`);
    // Inside the dependencies block, before the existing entries.
    const deps = out.indexOf('dependencies {');
    expect(out.indexOf(BUNDLED_TEXT_RECOGNITION)).toBeGreaterThan(deps);
    expect(out.indexOf(BUNDLED_TEXT_RECOGNITION)).toBeLessThan(out.indexOf('react-android'));
    // No substitution: the bundled artifact depends on the unbundled API jar itself.
    expect(out).not.toContain('dependencySubstitution');
  });

  it('is idempotent', () => {
    const once = addBundledTextRecognition(APP_BUILD_GRADLE);
    expect(addBundledTextRecognition(once)).toBe(once);
    expect(once.split(BUNDLED_TEXT_RECOGNITION)).toHaveLength(2);
  });

  it('fails loudly when the dependencies block is missing', () => {
    expect(() => addBundledTextRecognition('android {}\n')).toThrow('dependencies');
  });
});
