#!/usr/bin/env node
/**
 * Forwards the Firebase emulator ports (Auth 9099, Functions 5001, Storage 9199) from every
 * connected Android device or emulator to this computer with `adb reverse`, so an app loaded from
 * Metro over USB (`localhost:<port>`) reaches the emulators at 127.0.0.1 too.
 * See emulatorHost() in src/services/firebase/config.ts. Warns instead of failing when adb is missing.
 */
const { execFileSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');

const PORTS = [9099, 5001, 9199];

function findAdb() {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(require('node:os').homedir(), 'Library/Android/sdk');
  const candidate = path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
  return existsSync(candidate) ? candidate : 'adb';
}

const adb = findAdb();
let devices;
try {
  devices = execFileSync(adb, ['devices'], { encoding: 'utf8' })
    .split('\n')
    .slice(1)
    .map((line) => line.trim().split(/\s+/))
    .filter(([serial, state]) => serial && state === 'device')
    .map(([serial]) => serial);
} catch {
  console.warn('[emulators] adb not found; skipping port forwarding.');
  process.exit(0);
}

if (devices.length === 0) console.warn('[emulators] No Android device connected; nothing forwarded.');
for (const serial of devices) {
  for (const port of PORTS) execFileSync(adb, ['-s', serial, 'reverse', `tcp:${port}`, `tcp:${port}`]);
  console.log(`[emulators] ${serial}: forwarded ${PORTS.join(', ')} to this computer.`);
}
