// Claude GUI Launcher
// Usage: node launch.js
const { execSync, spawn } = require('child_process');
const { existsSync } = require('fs');
const path = require('path');

const ROOT = __dirname;
const BIN = path.join(ROOT, 'node_modules', '.bin');
const TSC = path.join(BIN, 'tsc.cmd');
const VITE = path.join(BIN, 'vite.cmd');
const ELECTRON = path.join(BIN, 'electron.cmd');

function run(cmd, args, label) {
  console.log(`[${label}] Running...`);
  try {
    execSync(`"${cmd}" ${args.join(' ')}`, {
      cwd: ROOT,
      stdio: 'inherit',
      windowsHide: true,
    });
    console.log(`[${label}] OK`);
    return true;
  } catch (e) {
    console.error(`[${label}] FAILED`);
    return false;
  }
}

function main() {
  console.log('');
  console.log('========================================');
  console.log('       Claude GUI - Launcher');
  console.log('========================================');
  console.log('');

  // 1. Check node_modules
  if (!existsSync(path.join(ROOT, 'node_modules'))) {
    console.log('[1/3] Installing dependencies...');
    try {
      execSync('npm install', { cwd: ROOT, stdio: 'inherit' });
    } catch (e) {
      console.error('ERROR: npm install failed');
      process.exit(1);
    }
  }
  console.log('[OK] Dependencies ready');

  // 2. Compile TypeScript
  console.log('[2/3] Compiling TypeScript...');
  if (!run(TSC, ['-p', 'tsconfig.main.json'], 'main')) process.exit(1);
  if (!run(TSC, ['-p', 'tsconfig.preload.json'], 'preload')) process.exit(1);

  // 3. Build renderer (always rebuild so renderer source changes take effect)
  console.log('[3/3] Building renderer...');
  if (!run(VITE, ['build'], 'renderer')) process.exit(1);
  console.log('[OK] Renderer ready');

  // 4. Launch
  console.log('');
  console.log('Starting Claude GUI...');
  console.log('');

  const child = spawn(ELECTRON, [ROOT], {
    cwd: ROOT,
    stdio: 'ignore',
    shell: true,
    windowsHide: false,
  });

  child.on('error', (err) => {
    console.error('ERROR:', err.message);
    process.exit(1);
  });

  child.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(`Electron exited with code ${code}`);
    }
  });

  // Allow launcher to exit while electron keeps running
  child.unref();

  console.log('App launched. This window will close in 2 seconds.');
  setTimeout(() => process.exit(0), 2000);
}

main();
