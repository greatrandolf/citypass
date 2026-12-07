/**
 * Bundles the ML Kit Latin text-recognition model into the Android app.
 *
 * `expo-text-extractor` depends only on `com.google.android.gms:play-services-mlkit-text-recognition`,
 * the unbundled ("thin") client: the model is a Google Play services module downloaded on demand,
 * and until it is on the device every `process()` call fails with "Waiting for the text
 * recognition module to be downloaded". `com.google.mlkit:text-recognition` adds the model, native
 * library and a local Dynamite module descriptor; ML Kit then uses this local ("thick") module, so
 * OCR works on first use, offline. It depends on the unbundled artifact itself (for the shared API
 * classes), so it is added alongside it rather than substituted for it.
 *
 * Applied at prebuild (EAS / `expo prebuild`), so the generated `android/` never needs hand edits.
 */
const { withAppBuildGradle } = require('expo/config-plugins');

/** Latest stable bundled Latin model; its POM depends on play-services-mlkit-text-recognition 19.0.1 (same as expo-text-extractor 2.0.0). */
const BUNDLED_TEXT_RECOGNITION = 'com.google.mlkit:text-recognition:16.0.1';
const MARKER = '// @generated with-bundled-text-recognition';

/** Adds the bundled model dependency to the app's build.gradle. Idempotent. */
function addBundledTextRecognition(contents) {
  if (contents.includes(MARKER)) return contents;
  const match = contents.match(/^dependencies\s*\{[^\n]*\n/m);
  if (!match) throw new Error('with-bundled-text-recognition: no dependencies block in android/app/build.gradle');
  const at = match.index + match[0].length;
  const line = `    ${MARKER}\n    implementation("${BUNDLED_TEXT_RECOGNITION}")\n`;
  return contents.slice(0, at) + line + contents.slice(at);
}

function withBundledTextRecognition(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('with-bundled-text-recognition: only a Groovy app build.gradle is supported');
    }
    cfg.modResults.contents = addBundledTextRecognition(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withBundledTextRecognition;
module.exports.BUNDLED_TEXT_RECOGNITION = BUNDLED_TEXT_RECOGNITION;
module.exports.addBundledTextRecognition = addBundledTextRecognition;
