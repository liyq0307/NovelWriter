#!/usr/bin/env node
/**
 * 打包可分发目录：内置 Node 运行时 + 服务端 + 前端构建产物 + 平台启动脚本。
 * 用法：node scripts/package.mjs --platform darwin --arch arm64 [--version 0.1.0] [--out release] [--node /path/to/node]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_NAME = 'NovelWriter';
const SUPPORTED_PLATFORMS = new Set(['darwin', 'linux', 'win32']);
const SUPPORTED_ARCHS = new Set(['x64', 'arm64']);

function fail(message) {
  console.error(`[package] ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[token.slice(2)] = next;
      i++;
    } else {
      args[token.slice(2)] = true;
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const platform = String(args.platform || process.platform);
const arch = String(args.arch || process.arch);
const outDir = path.resolve(ROOT, typeof args.out === 'string' ? args.out : 'release');
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const version = String(args.version || rootPkg.version);
const nodeBin = path.resolve(ROOT, typeof args.node === 'string' ? args.node : process.execPath);

if (!SUPPORTED_PLATFORMS.has(platform)) fail(`不支持的平台：${platform}（可选 darwin / linux / win32）`);
if (!SUPPORTED_ARCHS.has(arch)) fail(`不支持的架构：${arch}（可选 x64 / arm64）`);

const clientDist = path.join(ROOT, 'client', 'dist');
const serverDir = path.join(ROOT, 'server');

if (!fs.existsSync(path.join(clientDist, 'index.html'))) fail('未找到 client/dist/index.html，请先执行：npm run build');
if (!fs.existsSync(path.join(serverDir, 'node_modules', 'express'))) {
  fail('未找到 server/node_modules/express，请先执行：npm --prefix server ci --omit=dev');
}
if (!fs.existsSync(nodeBin)) fail(`未找到 Node 可执行文件：${nodeBin}`);

function copyApp(appDir) {
  fs.mkdirSync(path.join(appDir, 'server'), { recursive: true });
  fs.cpSync(path.join(serverDir, 'src'), path.join(appDir, 'server', 'src'), { recursive: true });
  fs.copyFileSync(path.join(serverDir, 'package.json'), path.join(appDir, 'server', 'package.json'));
  fs.cpSync(path.join(serverDir, 'node_modules'), path.join(appDir, 'server', 'node_modules'), { recursive: true });

  fs.mkdirSync(path.join(appDir, 'client'), { recursive: true });
  fs.cpSync(clientDist, path.join(appDir, 'client', 'dist'), { recursive: true });

  fs.mkdirSync(path.join(appDir, 'runtime'), { recursive: true });
  const runtimeName = platform === 'win32' ? 'node.exe' : 'node';
  const runtimeDest = path.join(appDir, 'runtime', runtimeName);
  fs.copyFileSync(nodeBin, runtimeDest);
  if (platform !== 'win32') fs.chmodSync(runtimeDest, 0o755);
}

const MAC_LAUNCHER = `#!/bin/bash
set -u
DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$(cd "$DIR/../Resources/app" && pwd)"
export NW_HOME="\${NW_HOME:-$HOME/Library/Application Support/NovelWriter}"
export PORT="\${PORT:-4680}"
mkdir -p "$NW_HOME/data"
LOG="$NW_HOME/server.log"
URL="http://127.0.0.1:\${PORT}"

if curl -fsS "$URL/api/health" >/dev/null 2>&1; then
  open "$URL"
  exit 0
fi

"$APP_DIR/runtime/node" "$APP_DIR/server/src/index.js" >>"$LOG" 2>&1 &
SERVER_PID=$!
cleanup() { kill "$SERVER_PID" 2>/dev/null; }
trap cleanup EXIT
trap 'exit 0' TERM INT

READY=0
for _ in $(seq 1 75); do
  if curl -fsS "$URL/api/health" >/dev/null 2>&1; then
    READY=1
    break
  fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    break
  fi
  sleep 0.2
done

if [ "$READY" = "1" ]; then
  open "$URL"
else
  /usr/bin/osascript -e 'display alert "NovelWriter 启动失败" message "请检查端口是否被占用，日志位于 ~/Library/Application Support/NovelWriter/server.log"'
  exit 1
fi

wait "$SERVER_PID"
`;

const LINUX_LAUNCHER = `#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
export NW_HOME="\${NW_HOME:-\${XDG_DATA_HOME:-$HOME/.local/share}/NovelWriter}"
export PORT="\${PORT:-4680}"
mkdir -p "$NW_HOME/data"
URL="http://127.0.0.1:\${PORT}"

if command -v curl >/dev/null 2>&1 && curl -fsS "$URL/api/health" >/dev/null 2>&1; then
  echo "NovelWriter 已在运行：$URL"
  if [ -n "\${DISPLAY:-}\${WAYLAND_DISPLAY:-}" ] && command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  fi
  exit 0
fi

echo "NovelWriter 启动中：$URL （按 Ctrl+C 停止）"
if [ -n "\${DISPLAY:-}\${WAYLAND_DISPLAY:-}" ] && command -v xdg-open >/dev/null 2>&1; then
  (
    for _ in $(seq 1 75); do
      if command -v curl >/dev/null 2>&1 && curl -fsS "$URL/api/health" >/dev/null 2>&1; then
        xdg-open "$URL" >/dev/null 2>&1 || true
        break
      fi
      sleep 0.2
    done
  ) &
fi

exec "$DIR/runtime/node" "$DIR/server/src/index.js"
`;

const WINDOWS_LAUNCHER = `@echo off
setlocal
set "DIR=%~dp0"
if not defined NW_HOME set "NW_HOME=%APPDATA%\\NovelWriter"
if not defined PORT set "PORT=4680"
if not exist "%NW_HOME%\\data" mkdir "%NW_HOME%\\data"
curl -fsS "http://127.0.0.1:%PORT%/api/health" >nul 2>&1
if not errorlevel 1 (
  start "" "http://127.0.0.1:%PORT%"
  exit /b 0
)
echo NovelWriter: http://127.0.0.1:%PORT%
start "" /b powershell -NoProfile -Command "Start-Sleep -Milliseconds 1200; Start-Process 'http://127.0.0.1:%PORT%'"
"%DIR%runtime\\node.exe" "%DIR%server\\src\\index.js"
`;

function infoPlist() {
  const escaped = version.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleDisplayName</key>
  <string>${APP_NAME}</string>
  <key>CFBundleIdentifier</key>
  <string>com.novelwriter.app</string>
  <key>CFBundleVersion</key>
  <string>${escaped}</string>
  <key>CFBundleShortVersionString</key>
  <string>${escaped}</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>${APP_NAME}</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
`;
}

fs.mkdirSync(outDir, { recursive: true });

if (platform === 'darwin') {
  const appBundle = path.join(outDir, `${APP_NAME}.app`);
  fs.rmSync(appBundle, { recursive: true, force: true });
  const contents = path.join(appBundle, 'Contents');
  const macosDir = path.join(contents, 'MacOS');
  const resourcesApp = path.join(contents, 'Resources', 'app');
  fs.mkdirSync(macosDir, { recursive: true });
  fs.mkdirSync(resourcesApp, { recursive: true });
  copyApp(resourcesApp);
  const launcher = path.join(macosDir, APP_NAME);
  fs.writeFileSync(launcher, MAC_LAUNCHER);
  fs.chmodSync(launcher, 0o755);
  fs.writeFileSync(path.join(contents, 'Info.plist'), infoPlist());
  fs.writeFileSync(path.join(contents, 'PkgInfo'), 'APPL????');
  console.log(appBundle);
} else {
  const pkgName = `${APP_NAME}-${platform}-${arch}`;
  const pkgDir = path.join(outDir, pkgName);
  fs.rmSync(pkgDir, { recursive: true, force: true });
  fs.mkdirSync(pkgDir, { recursive: true });
  copyApp(pkgDir);
  if (platform === 'linux') {
    const launcher = path.join(pkgDir, 'start.sh');
    fs.writeFileSync(launcher, LINUX_LAUNCHER);
    fs.chmodSync(launcher, 0o755);
  } else {
    fs.writeFileSync(path.join(pkgDir, 'start.bat'), WINDOWS_LAUNCHER.replace(/\n/g, '\r\n'));
  }
  console.log(pkgDir);
}
