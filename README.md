<p align="center"><img src="assets/icon-128.png" width="96" alt="Mousify"></p>

# Mousify MCP

**Turn Windows screen and game recordings into narrated videos — from your AI assistant.**

[Mousify](https://getmousify.com/?s=github) is a Windows screen recorder and AI video editor. This repository connects it to AI assistants over the [Model Context Protocol](https://modelcontextprotocol.io): Claude (Desktop and Code), ChatGPT Codex, Cursor, VS Code, Windsurf, WorkBuddy and any other MCP client.

Ask your assistant things like:

- "Turn my latest recording into a 60-second tutorial with narration."
- "Record what you are about to build, then make a short demo video of it."
- "What happened in this World of Warcraft recording? Write the narration yourself and render it."

Mousify records more than pixels: clicks, windows, typed text and (for supported games) the game's own logs. So the assistant — or Mousify's own AI director — writes narration from **what actually happened**, then Mousify voices it, adds captions and smart zoom, and renders an .mp4. Everything runs on your PC.

> 中文说明见 [README.zh-CN.md](README.zh-CN.md)。

## Requirements

- Windows 10 or 11 with **Mousify installed** — [getmousify.com](https://getmousify.com/?s=github) or [Steam](https://store.steampowered.com/app/4571020/). The free version (from getmousify.com) makes full AI videos from 5 different recordings (redoing the same one doesn't count) and watermarks every video; Pro removes both limits and unlocks extras such as cursor trails and click sounds, applying cursors you create, the magnifier and the keystroke display.
- In Mousify: **Settings → General → MCP Server (let AI agents drive the editor)** turned on.
- Node.js 18+ only if you use the `npx` setup below. The direct setup needs nothing else.

## Setup

### Easiest: let Mousify do it

In Mousify, **Settings → General → Hook up your AI assistants → Hook up**. It registers Mousify with Codex, Claude Code, Claude Desktop, VS Code, Cursor and Windsurf on this PC (existing entries are left alone; files are backed up first). Restart the assistant.

### Claude Code

```bash
claude mcp add mousify -- npx -y @getmousify/mcp
```

Or install it as a plugin (adds the Mousify skills too):

```
/plugin marketplace add getmousify/mousify-mcp
/plugin install mousify@mousify
```

### Claude Desktop, Cursor, Windsurf (`mcpServers` JSON)

```json
{
  "mcpServers": {
    "mousify": { "command": "npx", "args": ["-y", "@getmousify/mcp"] }
  }
}
```

No Node.js? Point straight at the app instead (the default install folder is shown; Steam installs to `steamapps\common\Mousify`):

```json
{
  "mcpServers": {
    "mousify": { "command": "C:\\Users\\YOU\\AppData\\Local\\Mousify\\mousify.exe", "args": ["--mcp-stdio"] }
  }
}
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "mousify": { "type": "stdio", "command": "npx", "args": ["-y", "@getmousify/mcp"] }
  }
}
```

### Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.mousify]
command = "npx"
args = ["-y", "@getmousify/mcp"]
```

### Clients that speak HTTP

While Mousify is running with the MCP Server on, it also listens at `http://127.0.0.1:19827/mcp` (Streamable HTTP). Use that only for clients **running on the same PC**: cloud "connectors" (for example Claude's Settings → Connectors) connect from the cloud and cannot reach your computer.

If a client reports that it cannot start `npx`, use `"command": "cmd", "args": ["/c", "npx", "-y", "@getmousify/mcp"]`.

## How it works

`@getmousify/mcp` is a small launcher. It finds the installed `mousify.exe` (installer registry keys, then Steam, then the default folders; or `MOUSIFY_EXE` if you set it) and runs `mousify.exe --mcp-stdio`, which connects the assistant to the running app. If Mousify is not installed, the launcher still answers with the list of Mousify tools plus one more, `install_mousify`: after the user agrees, the assistant can install Mousify itself — the launcher downloads the installer listed at getmousify.com/version.json, checks that it is signed by Guangzhou LumiMatrix Digital Technology Co., Ltd., installs it for the current user (no admin prompt), starts it with its MCP server on (the user can turn it off in Settings → General) and connects, so the full tool list appears without restarting the assistant.

Check what it finds:

```bash
npx -y @getmousify/mcp --where
```

## Tools

The main ones (43 in Mousify 1.1.7):

| Tool | What it does |
|---|---|
| `get_recent_recordings` | Finds recordings to work on |
| `get_recording_facts` | What happened in a recording, as facts with source times: clicks, typed text, windows; for World of Warcraft the quest log, combat log and quest text |
| `create_video` | One call from a recording to a finished, narrated .mp4 — or bring your own script and Mousify voices it (no AI key needed) |
| `get_video_status` | Progress and result of `create_video` |
| `get_frame` | Looks at any moment of the recording |
| `record_start` / `record_stop` / `mark_milestone` | Lets the assistant record its own work |
| `get_timeline` / `apply_ops` / `undo` | Hand edits on the timeline open in the editor |
| `review_cut` / `check_film` | Checks captions, reading speed, gaps and audio before you ship |
| `export` / `get_output_frame` | Renders the file and inspects the result |

The full list, with descriptions, is in [tools.json](tools.json).

## Privacy

- Mousify records, edits and exports **on your PC**. The MCP server listens only on `127.0.0.1` and is off until you turn it on.
- What your AI assistant reads through these tools (recording facts, frames you ask for) goes to that assistant's provider, under its terms.
- Mousify's own AI features (narration drafting, voices) use the provider you configure, and send only what each feature needs. Details: [Mousify privacy policy](https://getmousify.com/privacy.html).
- This launcher sends nothing anywhere; it only starts `mousify.exe` on your PC.

## Support

[Issues](https://github.com/getmousify/mousify-mcp/issues) · support@lumimatrixtech.com · [getmousify.com/mcp](https://getmousify.com/mcp)

## License

The files in this repository (launcher, docs, skills) are MIT-licensed. Mousify itself is proprietary software by LumiMatrix Tech.
