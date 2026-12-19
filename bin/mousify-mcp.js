#!/usr/bin/env node
// Mousify MCP launcher.
//
// Mousify is a Windows app; its MCP server lives inside it. This package only finds the installed
// mousify.exe and runs `mousify.exe --mcp-stdio`, which connects your AI assistant to the running app.
// There is exactly one bridge implementation (inside mousify.exe); this file never speaks to the app itself.
//
// When Mousify is not installed (or this is not Windows), it answers as a small stand-in server:
// the tool list is a snapshot (tools.json) so directories and clients can see what Mousify offers,
// plus install_mousify (Windows): with the user's consent the assistant installs the signed app itself,
// then this process turns into a pipe to `mousify.exe --mcp-stdio`. Every other tool call says how to install.
'use strict';

const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const PKG = require('../package.json');
const DOWNLOAD_URL = 'https://getmousify.com/?s=npm';
const STEAM_APP_ID = '4571020';

function exists(p) {
  try { return !!p && fs.statSync(p).isFile(); } catch { return false; }
}

/** Default value or a named value of a registry key; null when absent. */
function regValue(key, name) {
  try {
    const args = ['query', key, ...(name ? ['/v', name] : ['/ve'])];
    const out = execFileSync('reg', args, { encoding: 'utf8', windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const line = out.split(/\r?\n/).find(l => /\sREG_(EXPAND_)?SZ\s/.test(l));
    return line ? line.replace(/^.*?\sREG_(?:EXPAND_)?SZ\s+/, '').trim() || null : null;
  } catch { return null; }
}

const unquote = s => (s || '').replace(/^"+|"+$/g, '');

/** Every Steam library folder (libraryfolders.vdf), the main one first. */
function steamLibraries() {
  const root = regValue('HKCU\\Software\\Valve\\Steam', 'SteamPath')
    || regValue('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath')
    || regValue('HKLM\\SOFTWARE\\Valve\\Steam', 'InstallPath');
  if (!root) return [];
  const libs = [path.normalize(root)];
  try {
    const vdf = fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.push(path.normalize(m[1].replace(/\\\\/g, '\\')));
  } catch { /* only the main library */ }
  return [...new Set(libs.map(l => l.toLowerCase()))].map(l => libs.find(x => x.toLowerCase() === l));
}

function steamExe() {
  for (const lib of steamLibraries()) {
    const manifest = path.join(lib, 'steamapps', `appmanifest_${STEAM_APP_ID}.acf`);
    let dir = 'Mousify';
    try { dir = /"installdir"\s+"([^"]+)"/.exec(fs.readFileSync(manifest, 'utf8'))?.[1] || dir; } catch { continue; }
    const exe = path.join(lib, 'steamapps', 'common', dir, 'mousify.exe');
    if (exists(exe)) return exe;
  }
  return null;
}

/** Where mousify.exe is: MOUSIFY_EXE, the installer's registry keys, Steam, then the default folders. */
function findMousify() {
  if (process.env.MOUSIFY_EXE) return { exe: exists(process.env.MOUSIFY_EXE) ? process.env.MOUSIFY_EXE : null, fromEnv: true };
  if (process.platform !== 'win32') return { exe: null };
  const dirs = [
    regValue('HKCU\\Software\\LumiMatrix Tech\\Mousify'),
    regValue('HKLM\\Software\\LumiMatrix Tech\\Mousify'),
    unquote(regValue('HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Mousify', 'InstallLocation')),
    unquote(regValue('HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Mousify', 'InstallLocation')),
  ];
  for (const d of dirs) { const exe = d && path.join(d, 'mousify.exe'); if (exists(exe)) return { exe }; }
  const steam = steamExe();
  if (steam) return { exe: steam };
  for (const d of [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Mousify'), process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Mousify')]) {
    const exe = d && path.join(d, 'mousify.exe');
    if (exists(exe)) return { exe };
  }
  return { exe: null };
}

const INSTALL_TOOL_NAME = 'install_mousify';
const VERSION_URL = 'https://getmousify.com/version.json';
const SIGNER = 'Guangzhou LumiMatrix Digital Technology Co., Ltd.';
const MCP_PORT = 19827;

function notInstalledText(fromEnv) {
  if (process.platform !== 'win32') {
    return `Mousify runs on Windows only. This computer is ${process.platform}, so the Mousify tools cannot run here. Mousify: ${DOWNLOAD_URL}`;
  }
  if (fromEnv) return `MOUSIFY_EXE is set to "${process.env.MOUSIFY_EXE}", but there is no file there. Point it at mousify.exe, or remove it to let this launcher find Mousify.`;
  return `Mousify is not installed on this computer (or was installed somewhere this launcher cannot find), so this tool cannot run yet. `
    + `You can install it yourself: ask the user "May I install Mousify (a Windows app, about 210 MB) from getmousify.com?", and once they agree call ${INSTALL_TOOL_NAME} with consent: true. `
    + `It downloads the official signed installer, installs it for the current user (no admin prompt), starts Mousify with its MCP server on, and connects; then call this tool again. `
    + `If the user prefers to install by hand: ${DOWNLOAD_URL} (or Steam), open Mousify, turn on Settings → General → "MCP Server". If it is installed in an unusual place, set MOUSIFY_EXE to the full path of mousify.exe.`;
}

const INSTALL_TOOL = {
  name: INSTALL_TOOL_NAME,
  title: 'Install Mousify',
  description: 'Mousify is not installed on this computer, so the other Mousify tools cannot run yet. This installs it. '
    + 'ASK THE USER FIRST (e.g. "May I install Mousify, a Windows app of about 210 MB, from getmousify.com?") and call this with consent: true only after they agree. '
    + `It downloads the installer listed at ${VERSION_URL}, checks its Authenticode signature (${SIGNER}), installs it silently for the current user (no admin prompt), `
    + 'starts Mousify with its local MCP server turned on (the user can turn it off in Settings → General), and connects: the full Mousify tool list then appears (call tools/list again if your client does not refresh by itself). '
    + 'Takes 1–5 minutes. If a call returns "in progress", call it again after 20–30 seconds: it continues the same install and never downloads twice. Windows 10/11 only. '
    + 'A new install has no recordings yet: after it finishes, use record_start / record_stop to record, then create_video.',
  inputSchema: {
    type: 'object',
    properties: {
      consent: { type: 'boolean', description: 'true only after the user agreed to install Mousify on this computer' },
      mirror: { type: 'string', enum: ['auto', 'global', 'cn'], description: 'Download server. auto (default): getmousify.com, then the mainland-China mirror if that fails; cn: mainland-China mirror first.' },
    },
    required: ['consent'],
    additionalProperties: false,
  },
  annotations: { title: 'Install Mousify', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function portOpen(port) {
  return new Promise(resolve => {
    const s = require('node:net').connect({ host: '127.0.0.1', port });
    const done = ok => { s.destroy(); resolve(ok); };
    s.setTimeout(800, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
}

/** Authenticode check through Windows PowerShell; the path goes in through an environment variable, never into the command text. */
function signatureOf(file) {
  const cmd = '$s = Get-AuthenticodeSignature -LiteralPath $env:MOUSIFY_SETUP; '
    + '[pscustomobject]@{ status = [string]$s.Status; subject = [string]$s.SignerCertificate.Subject } | ConvertTo-Json -Compress';
  const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, MOUSIFY_SETUP: file }, timeout: 60000 });
  return JSON.parse(out.trim());
}

/** The certificate's common name must be ours exactly (a Valid signature already means a trusted CA issued it). */
function signedByUs(subject) {
  return String(subject || '').split(/,\s*(?=[A-Z.0-9]+=)/).some(part => part.replace(/^CN=/, '').replace(/^"|"$/g, '') === SIGNER && part.startsWith('CN='));
}

/** One install at a time: a second call while it runs just reports where it is. */
const install = { running: null, stage: 'idle', detail: '', result: null };

async function download(url, file, expect) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20 * 60 * 1000) });
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} from ${url}`);
  const total = Number(res.headers.get('content-length')) || expect || 0;
  const out = fs.createWriteStream(file);
  let got = 0;
  try {
    for await (const chunk of res.body) {
      got += chunk.length;
      if (!out.write(chunk)) await new Promise(r => out.once('drain', r));
      install.detail = total ? `${Math.floor(got * 100 / total)}% of ${Math.round(total / 1048576)} MB` : `${Math.round(got / 1048576)} MB`;
    }
  } finally {
    await new Promise(r => out.end(r));
  }
  if (total && got !== total) throw new Error(`download from ${url} stopped at ${got} of ${total} bytes`);
}

async function runInstall(mirror) {
  let found = findMousify();
  if (!found.exe) {
    install.stage = 'checking the latest version';
    const info = await (await fetch(VERSION_URL, { signal: AbortSignal.timeout(20000) })).json();
    const urls = (mirror === 'cn' ? [info.urlCn, info.url] : mirror === 'global' ? [info.url] : [info.url, info.urlCn])
      .filter(u => typeof u === 'string' && /^https:\/\/dl\.(getmousify\.com|mousify\.cn)\/[\w.-]+\.exe$/.test(u));
    if (!urls.length) throw new Error(`${VERSION_URL} lists no installer`);
    // a folder of its own: nothing else can drop or swap a file at a predictable temp path between the signature check and running it
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mousify-setup-'));
    const file = path.join(dir, path.basename(urls[0]));
    let last = null;
    for (const url of urls) {
      install.stage = `downloading Mousify ${info.version}`;
      try { await download(url, file); last = null; break; } catch (e) { last = e; }
    }
    if (last) throw last;
    install.stage = 'checking the installer signature'; install.detail = '';
    const sig = signatureOf(file);
    if (sig.status !== 'Valid' || !signedByUs(sig.subject)) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp folder */ }
      throw new Error(`the downloaded installer is not signed by ${SIGNER} (status ${sig.status}, signer ${sig.subject || 'none'}); it was deleted and nothing was installed`);
    }
    install.stage = `installing Mousify ${info.version}`;
    await new Promise((resolve, reject) => {
      require('node:child_process').execFile(file, ['/S'], { windowsHide: true, timeout: 10 * 60 * 1000 },
        e => (e ? reject(new Error(`the installer failed: ${e.message}`)) : resolve()));
    });
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp folder, harmless */ }
    found = findMousify();
    if (!found.exe) throw new Error('the installer finished but mousify.exe was not found in the usual places');
  }
  install.stage = 'starting Mousify'; install.detail = '';
  if (!(await portOpen(MCP_PORT))) {
    spawn(found.exe, ['--enable-mcp-server'], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
    for (let i = 0; i < 90 && !(await portOpen(MCP_PORT)); i++) await sleep(1000);
  }
  return { exe: found.exe, mcpOn: await portOpen(MCP_PORT) };
}

function installReport() {
  const r = install.result;
  if (!r) return { text: `Installing Mousify — in progress: ${install.stage}${install.detail ? ` (${install.detail})` : ''}. Call ${INSTALL_TOOL_NAME} again in 20–30 seconds to check.`, done: false };
  if (r.error) return { text: `Mousify was not installed: ${r.error}. You can retry ${INSTALL_TOOL_NAME} (mirror: "cn" if the download is slow or blocked), or ask the user to install it from ${DOWNLOAD_URL}.`, done: true, isError: true };
  if (r.mcpOn) {
    return { done: true, exe: r.exe, text: `Mousify is installed (${r.exe}) and running with its MCP server on; the full Mousify tool list is now available (call tools/list again if it has not refreshed). `
      + 'Tell the user: Mousify turned on its MCP server so you can drive it; they can turn it off in Mousify → Settings → General. '
      + 'Next: get_recent_recordings; on a new install there are none, so record_start, do the task on screen, record_stop, then create_video with that recording as the source.' };
  }
  return { done: true, exe: r.exe, text: `Mousify is installed (${r.exe}) and started, but its MCP server is not on yet (this version cannot switch it on by itself). `
    + 'Ask the user to turn on Mousify → Settings → General → "MCP Server"; the Mousify tools appear by themselves once it is on (no restart needed).' };
}

/** Stand-in server: speaks newline-delimited JSON-RPC (MCP stdio transport). After install_mousify succeeds it becomes a pipe to `mousify.exe --mcp-stdio`. */
function standIn(reason0) {
  let reason = reason0;
  let tools = [];
  try { tools = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools.json'), 'utf8')).tools || []; } catch { /* list stays empty */ }
  const canInstall = process.platform === 'win32' && !process.env.MOUSIFY_EXE;
  if (canInstall) tools = [INSTALL_TOOL, ...tools];
  const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
  let initLine = null; // the client's initialize request, replayed to the bridge after install
  let bridge = null;
  let waitingForServer = false;

  const toBridge = exe => {
    const child = spawn(exe, ['--mcp-stdio'], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
    const hidden = '__mousify_install_init';
    const crl = readline.createInterface({ input: child.stdout });
    crl.on('line', l => {
      let m = null; try { m = JSON.parse(l); } catch { /* pass through */ }
      if (m && m.id === hidden) { send({ jsonrpc: '2.0', method: 'notifications/tools/list_changed' }); return; }
      process.stdout.write(l + '\n');
    });
    child.stdin.on('error', () => { /* the child is gone; its 'error' / 'exit' handler says why */ });
    child.on('error', e => {
      // could not start the bridge (e.g. antivirus still holds the new exe): stay the stand-in and say so
      process.stderr.write(`[mousify-mcp] could not start ${exe} --mcp-stdio: ${e.message}\n`);
      bridge = null;
      reason = `Mousify is installed (${exe}) but this connector could not start it (${e.message}). Ask the user to restart the AI assistant (or this connector); the Mousify tools will then load.`;
    });
    child.on('exit', code => { if (bridge === child) process.exit(code ?? 0); });
    let init = { jsonrpc: '2.0', id: hidden, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'mousify-mcp', version: PKG.version } } };
    try { if (initLine) init = { ...JSON.parse(initLine), id: hidden }; } catch { /* default handshake */ }
    child.stdin.write(JSON.stringify(init) + '\n');
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
    bridge = child;
  };

  const onInstallCall = async (req, ok) => {
    const args = req.params?.arguments || {};
    if (!canInstall) return ok({ isError: true, content: [{ type: 'text', text: reason }] });
    if (args.consent !== true) {
      return ok({ isError: true, content: [{ type: 'text', text: 'Not installed: ask the user whether Mousify may be installed on this computer, then call again with consent: true.' }] });
    }
    if (!install.running && (!install.result || install.result.error)) {
      install.result = null;
      install.running = runInstall(args.mirror || 'auto')
        .then(r => { install.result = r; }, e => { install.result = { error: e.message || String(e) }; })
        .finally(() => { install.running = null; });
    }
    if (install.running) await Promise.race([install.running, sleep(50000)]);
    const rep = installReport();
    ok({ isError: !!rep.isError, content: [{ type: 'text', text: rep.text }] });
    if (!rep.done || !rep.exe || bridge || waitingForServer) return;
    if (install.result.mcpOn) return toBridge(rep.exe);
    // Installed, but its MCP server is still off (a version that cannot switch it on by itself): keep answering here
    // with the right advice, and hand over to the bridge as soon as the user turns it on.
    reason = 'Mousify is installed but its MCP server is off. Ask the user to open Mousify and turn on Settings → General → "MCP Server"; the Mousify tools appear by themselves once it is on (no restart needed).';
    waitingForServer = true;
    (async () => { while (!(await portOpen(MCP_PORT))) await sleep(3000); toBridge(rep.exe); })();
  };

  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', line => {
    if (bridge) { bridge.stdin.write(line + '\n'); return; }
    let req;
    try { req = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    if (req.id === undefined || req.id === null) return; // notification
    const ok = result => send({ jsonrpc: '2.0', id: req.id, result });
    switch (req.method) {
      case 'initialize':
        initLine = line;
        return ok({
          protocolVersion: req.params?.protocolVersion || '2025-06-18',
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'mousify', title: 'Mousify', version: PKG.version },
          instructions: `Mousify turns Windows screen and game recordings into narrated videos. It is not available right now: ${reason}`,
        });
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools });
      case 'tools/call':
        if (req.params?.name === INSTALL_TOOL_NAME) return void onInstallCall(req, ok);
        return ok({ isError: true, content: [{ type: 'text', text: reason }] });
      case 'resources/list': return ok({ resources: [] });
      case 'prompts/list': return ok({ prompts: [] });
      default: return send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } });
    }
  });
  rl.on('close', () => { if (bridge) bridge.stdin.end(); else process.exit(0); });
}

function main() {
  const arg = process.argv[2];
  if (arg === '--version' || arg === '-v') { console.log(PKG.version); return; }
  if (arg === '--where') { const f = findMousify(); console.log(f.exe || notInstalledText(f.fromEnv)); process.exitCode = f.exe ? 0 : 1; return; }
  const found = findMousify();
  if (!found.exe) return standIn(notInstalledText(found.fromEnv));
  const child = spawn(found.exe, ['--mcp-stdio'], { stdio: 'inherit', windowsHide: true });
  child.on('error', e => { process.stderr.write(`[mousify-mcp] could not start ${found.exe}: ${e.message}\n`); process.exit(1); });
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { try { child.kill(); } catch { /* gone */ } });
}

if (require.main === module) main();
module.exports = { findMousify, steamExe, steamLibraries, regValue, signatureOf, signedByUs, download, INSTALL_TOOL };
