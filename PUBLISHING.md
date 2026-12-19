# Maintainers: publishing

1. `node scripts/snapshot-tools.mjs` (Mousify running, MCP Server on) when the app's tools changed.
2. Bump `version` in `package.json`, `.claude-plugin/plugin.json`, `server.json` (`version` and `packages[0].version`) — all the same.
3. `npm publish --access public` (needs 2FA).
4. MCP Registry: from this folder,
   `mcp-publisher login dns --domain getmousify.com --private-key "$(tr -d ' \r\n' < <hex key file>)"` then `mcp-publisher publish`.
   The npm package must be published first: the registry checks that its `mcpName` matches.

Versions here follow this launcher, not the Mousify app: the launcher runs whatever Mousify is installed,
so an app release does not need a new npm / registry version unless the tool list or docs changed.

## WorkBuddy 连接器

WorkBuddy 要求锁版本:`workbuddy/mcp.json` 的 args 写死 `@getmousify/mcp@<版本>`,`runtime` 必须是对象 `{"type":"node","version":">=18.0.0"}`。发新版后改这里 + `connector-meta.json` 的 version,重打 zip,在开放平台重新提交审核。
