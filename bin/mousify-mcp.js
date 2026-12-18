#!/usr/bin/env node
// Mousify MCP launcher.
//
// Mousify is a Windows app; its MCP server lives inside it. This package only finds the installed
// mousify.exe and runs `mousify.exe --mcp-stdio`, which connects your AI assistant to the running app.
// There is exactly one bridge implementation (inside mousify.exe); this file never speaks to the app itself.
//
// When Mousify is not installed (or this is not Windows), it answers as a small stand-in server:
// the tool list is a snapshot (tools.json) so directories and clients can see what Mousify offers,
// and every tool call returns how to install it.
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

function notInstalledText(fromEnv) {
  if (process.platform !== 'win32') {
    return `Mousify runs on Windows only. This computer is ${process.platform}, so the Mousify tools cannot run here. Mousify: ${DOWNLOAD_URL}`;
  }
  if (fromEnv) return `MOUSIFY_EXE is set to "${process.env.MOUSIFY_EXE}", but there is no file there. Point it at mousify.exe, or remove it to let this launcher find Mousify.`;
  return `Mousify is not installed on this computer (or was installed somewhere this launcher cannot find). Install Mousify for Windows from ${DOWNLOAD_URL} (or Steam), open it, turn on Settings → General → "MCP Server", then restart your AI assistant. If it is installed in an unusual place, set MOUSIFY_EXE to the full path of mousify.exe.`;
}

/** Stand-in server: speaks newline-delimited JSON-RPC (MCP stdio transport). */
function standIn(reason) {
  let tools = [];
  try { tools = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tools.json'), 'utf8')).tools || []; } catch { /* list stays empty */ }
  const send = msg => process.stdout.write(JSON.stringify(msg) + '\n');
  const rl = readline.createInterface({ input: process.stdin });
  rl.on('line', line => {
    let req;
    try { req = JSON.parse(line); } catch { return send({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
    if (req.id === undefined || req.id === null) return; // notification
    const ok = result => send({ jsonrpc: '2.0', id: req.id, result });
    switch (req.method) {
      case 'initialize':
        return ok({
          protocolVersion: req.params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'mousify', title: 'Mousify', version: PKG.version },
          instructions: `Mousify turns Windows screen and game recordings into narrated videos. It is not available right now: ${reason}`,
        });
      case 'ping': return ok({});
      case 'tools/list': return ok({ tools });
      case 'tools/call': return ok({ isError: true, content: [{ type: 'text', text: reason }] });
      case 'resources/list': return ok({ resources: [] });
      case 'prompts/list': return ok({ prompts: [] });
      default: return send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: `Method not found: ${req.method}` } });
    }
  });
  rl.on('close', () => process.exit(0));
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
module.exports = { findMousify, steamExe, steamLibraries, regValue };
