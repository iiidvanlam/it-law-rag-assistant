import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const apkPath = path.join(
  frontendDir,
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'LexIT-Android-debug.apk'
);
const isWin = process.platform === 'win32';
const PACKAGE_ID = 'vn.lexit.assistant';
const MAIN_ACTIVITY = `${PACKAGE_ID}/.MainActivity`;

function resolveAndroidSdk() {
  const candidates = [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk') : '',
    path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk'),
    path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    path.join(os.homedir(), 'Android', 'Sdk'),
  ].filter(Boolean);

  for (const dir of candidates) {
    if (fs.existsSync(dir)) return path.resolve(dir);
  }
  return '';
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function listOnlineDevices(adbBin) {
  const res = spawnSync(adbBin, ['devices'], { encoding: 'utf8' });
  if (res.status !== 0) return [];
  return String(res.stdout || '')
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.trim())
    .filter((line) => line && /\s+device$/.test(line))
    .map((line) => line.split(/\s+/)[0]);
}

function listAvds(emulatorBin) {
  const res = spawnSync(emulatorBin, ['-list-avds'], { encoding: 'utf8' });
  if (res.status !== 0) return [];
  return String(res.stdout || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

async function waitForBoot(adbBin, timeoutMs = 120_000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const devices = listOnlineDevices(adbBin);
    if (devices.length > 0) {
      const serial = devices[0];
      const bootRes = spawnSync(adbBin, ['-s', serial, 'shell', 'getprop', 'sys.boot_completed'], {
        encoding: 'utf8',
      });
      if (String(bootRes.stdout || '').trim() === '1') {
        return serial;
      }
    }
    await sleep(2500);
  }
  throw new Error('Máy ảo Android khởi động quá thời gian chờ (120 giây).');
}

async function main() {
  const sdkDir = resolveAndroidSdk();
  if (!sdkDir) {
    throw new Error('Không tìm thấy Android SDK. Hãy kiểm tra %LOCALAPPDATA%\\Android\\Sdk.');
  }

  const adbBin = path.join(sdkDir, 'platform-tools', isWin ? 'adb.exe' : 'adb');
  const emulatorBin = path.join(sdkDir, 'emulator', isWin ? 'emulator.exe' : 'emulator');

  if (!fs.existsSync(adbBin)) {
    throw new Error(`Không tìm thấy adb tại ${adbBin}`);
  }

  if (!fs.existsSync(apkPath)) {
    console.log('==> Chưa có file APK, tiến hành biên dịch tự động...');
    const buildRes = spawnSync(process.execPath, [path.join(__dirname, 'build-android.mjs')], {
      cwd: frontendDir,
      stdio: 'inherit',
    });
    if (buildRes.status !== 0) {
      throw new Error('Biên dịch APK thất bại.');
    }
  }

  // Đảm bảo adb server sẵn sàng
  spawnSync(adbBin, ['start-server'], { stdio: 'inherit' });

  let devices = listOnlineDevices(adbBin);
  let serial = devices[0] || '';

  if (!serial) {
    if (!fs.existsSync(emulatorBin)) {
      throw new Error(`Không tìm thấy Android Emulator tại ${emulatorBin}`);
    }
    const avds = listAvds(emulatorBin);
    if (avds.length === 0) {
      throw new Error('Chưa có máy ảo Android (AVD) nào. Hãy tạo AVD trong Android Studio trước.');
    }
    const preferredAvd = process.argv[2] || avds[0];
    const emulatorArgs = ['-avd', preferredAvd];
    if (process.argv.includes('--cold')) {
      emulatorArgs.push('-no-snapshot-load');
    }

    console.log(`==> Đang khởi động máy ảo Android "${preferredAvd}"...`);
    const child = spawn(emulatorBin, emulatorArgs, {
      cwd: path.dirname(emulatorBin),
      detached: true,
      stdio: 'ignore',
      env: {
        ...process.env,
        ANDROID_HOME: sdkDir,
        ANDROID_SDK_ROOT: sdkDir,
      },
    });
    child.unref();

    console.log('==> Đang chờ Android khởi động hoàn tất...');
    serial = await waitForBoot(adbBin, 120_000);
    console.log(`✓ Máy ảo đã sẵn sàng (${serial}).`);
  } else {
    console.log(`✓ Phát hiện thiết bị/máy ảo đang chạy: ${serial}`);
  }

  // Mở đường hầm USB cổng 8000 để điện thoại cắm cáp dùng trực tiếp http://127.0.0.1:8000
  spawnSync(adbBin, ['-s', serial, 'reverse', 'tcp:8000', 'tcp:8000'], { stdio: 'ignore' });

  console.log(`==> Đang cài đặt ${path.basename(apkPath)} lên ${serial}...`);
  const installRes = spawnSync(adbBin, ['-s', serial, 'install', '-r', apkPath], {
    stdio: 'inherit',
  });
  if (installRes.status !== 0) {
    throw new Error(`Cài đặt APK thất bại (exit code ${installRes.status ?? 'unknown'}).`);
  }

  console.log(`==> Đang mở ứng dụng LexIT (${MAIN_ACTIVITY})...`);
  const launchRes = spawnSync(
    adbBin,
    ['-s', serial, 'shell', 'am', 'start', '-W', '-n', MAIN_ACTIVITY],
    { stdio: 'inherit' }
  );
  if (launchRes.status !== 0) {
    throw new Error(`Không thể mở ứng dụng LexIT (exit code ${launchRes.status ?? 'unknown'}).`);
  }

  console.log('\n✓ Ứng dụng LexIT đã được cài đặt và mở trực tiếp trên máy ảo Android!');
}

main().catch((err) => {
  console.error(`\n[LỖI CHẠY ANDROID] ${err.message}`);
  process.exit(1);
});
