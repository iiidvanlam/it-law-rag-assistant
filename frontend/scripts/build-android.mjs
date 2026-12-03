import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.resolve(__dirname, '..');
const androidDir = path.join(frontendDir, 'android');
const isWin = process.platform === 'win32';

function readJavaMajorVersion(javaHome) {
  if (!javaHome) return null;
  const javaBin = path.join(javaHome, 'bin', isWin ? 'java.exe' : 'java');
  if (!fs.existsSync(javaBin)) return null;
  try {
    const res = spawnSync(javaBin, ['-version'], { encoding: 'utf8' });
    const out = `${res.stdout || ''}\n${res.stderr || ''}`;
    const m = out.match(/version\s+"(\d+)(?:\.(\d+))?/);
    if (!m) return null;
    const first = Number(m[1]);
    return first === 1 && m[2] ? Number(m[2]) : first;
  } catch {
    return null;
  }
}

function findCompatibleJdk() {
  const candidates = [];
  if (process.env.LEXIT_JAVA_HOME) candidates.push(process.env.LEXIT_JAVA_HOME);
  if (process.env.JAVA_HOME) candidates.push(process.env.JAVA_HOME);

  const homeDir = os.homedir();
  const scanRoots = [
    path.join(homeDir, '.jdks'),
    'C:\\Program Files\\Java',
    'C:\\Program Files\\Eclipse Adoptium',
    'C:\\Program Files\\Microsoft',
    'C:\\Program Files\\Android\\Android Studio\\jbr',
  ];

  for (const root of scanRoots) {
    if (!fs.existsSync(root)) continue;
    if (fs.existsSync(path.join(root, 'bin', isWin ? 'java.exe' : 'java'))) {
      candidates.push(root);
      continue;
    }
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          candidates.push(path.join(root, entry.name));
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  }

  const verified = [];
  const seen = new Set();
  for (const dir of candidates) {
    const resolved = path.resolve(dir);
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const major = readJavaMajorVersion(resolved);
    if (major && major >= 17 && major <= 21) {
      verified.push({ dir: resolved, major });
    }
  }

  verified.sort((a, b) => b.major - a.major);
  return verified[0] || null;
}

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
    if (fs.existsSync(dir)) {
      return path.resolve(dir);
    }
  }
  return '';
}

function ensureLocalProperties(sdkDir) {
  const localPropsPath = path.join(androidDir, 'local.properties');
  const escapedSdk = sdkDir.replace(/\\/g, '\\\\').replace(/:/g, '\\:');
  fs.writeFileSync(localPropsPath, `sdk.dir=${escapedSdk}\n`, 'utf8');
}

function runStep(label, command, args, options = {}) {
  console.log(`\n==> ${label}`);
  const result = isWin
    ? spawnSync([command.includes(' ') ? `"${command}"` : command, ...args].join(' '), {
        stdio: 'inherit',
        shell: true,
        ...options,
      })
    : spawnSync(command, args, {
        stdio: 'inherit',
        ...options,
      });
  if (result.status !== 0) {
    throw new Error(`${label} thất bại (exit code ${result.status ?? 'unknown'}).`);
  }
}

function main() {
  if (!fs.existsSync(androidDir)) {
    throw new Error('Không tìm thấy thư mục frontend/android. Hãy chạy "npx cap add android" trước.');
  }

  const jdk = findCompatibleJdk();
  if (!jdk) {
    throw new Error(
      'Không tìm thấy JDK 17–21 tương thích với Gradle. Hãy cài JDK 21 hoặc đặt biến LEXIT_JAVA_HOME.'
    );
  }

  const sdkDir = resolveAndroidSdk();
  if (!sdkDir) {
    throw new Error('Không tìm thấy Android SDK. Hãy đặt biến ANDROID_HOME trỏ tới thư mục SDK.');
  }

  console.log(`Sử dụng JDK ${jdk.major}: ${jdk.dir}`);
  console.log(`Sử dụng Android SDK: ${sdkDir}`);
  ensureLocalProperties(sdkDir);

  const buildEnv = {
    ...process.env,
    JAVA_HOME: jdk.dir,
    ANDROID_HOME: sdkDir,
    ANDROID_SDK_ROOT: sdkDir,
    PATH: `${path.join(jdk.dir, 'bin')}${path.delimiter}${path.join(sdkDir, 'platform-tools')}${path.delimiter}${process.env.PATH || ''}`,
  };

  runStep('1/3 Build giao diện Web (Vite)', 'npm', ['run', 'build'], {
    cwd: frontendDir,
    env: buildEnv,
  });

  runStep('2/3 Đồng bộ Capacitor Android', 'npx', ['cap', 'sync', 'android'], {
    cwd: frontendDir,
    env: buildEnv,
  });

  const gradlew = isWin ? path.join(androidDir, 'gradlew.bat') : path.join(androidDir, 'gradlew');
  runStep('3/3 Biên dịch file cài đặt Android (.apk)', gradlew, ['assembleDebug', '--no-daemon'], {
    cwd: androidDir,
    env: buildEnv,
  });

  const rawApk = path.join(androidDir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  const namedApk = path.join(
    androidDir,
    'app',
    'build',
    'outputs',
    'apk',
    'debug',
    'LexIT-Android-debug.apk'
  );

  if (!fs.existsSync(rawApk)) {
    throw new Error(`Không tìm thấy file APK đầu ra tại ${rawApk}`);
  }

  fs.copyFileSync(rawApk, namedApk);
  const sizeMb = (fs.statSync(namedApk).size / (1024 * 1024)).toFixed(2);
  console.log(`\n✓ Đã xuất thành công file APK (${sizeMb} MB):`);
  console.log(`  - ${rawApk}`);
  console.log(`  - ${namedApk}`);
}

try {
  main();
} catch (err) {
  console.error(`\n[LỖI BUILD ANDROID] ${err.message}`);
  process.exit(1);
}
