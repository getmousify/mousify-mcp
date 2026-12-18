// Refresh tools.json from a running Mousify (MCP Server on): node scripts/snapshot-tools.mjs
// tools.json is only served when Mousify is not installed, so directories can still list the tools.
import { writeFileSync } from 'node:fs';
const URL_ = 'http://127.0.0.1:19827/mcp';
const post = async (body, sid) => fetch(URL_, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(sid ? { 'Mcp-Session-Id': sid } : {}) },
  body: JSON.stringify(body),
});
const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'snapshot', version: '0' } } });
const sid = init.headers.get('mcp-session-id');
const version = (await init.json()).result.serverInfo.version;
const { result } = await (await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, sid)).json();
writeFileSync(new URL('../tools.json', import.meta.url), JSON.stringify({
  mousifyVersion: version,
  note: 'Snapshot of the tools Mousify for Windows exposes, served only when the app is not installed so directories can list them. Refresh with: node scripts/snapshot-tools.mjs',
  tools: result.tools,
}, null, 1));
console.log(`tools.json: ${result.tools.length} tools from Mousify ${version}`);
