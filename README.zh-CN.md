<p align="center"><img src="assets/icon-128.png" width="96" alt="Mousify"></p>

# Mousify MCP

**让 AI 助手把你在 Windows 上的录屏、游戏录像做成带解说的视频。**

[Mousify](https://mousify.cn/?s=github) 是 Windows 上的录屏 + AI 视频编辑器。这个仓库通过 [MCP](https://modelcontextprotocol.io) 把它接进 AI 助手:Claude(桌面端 / Claude Code)、ChatGPT Codex、Cursor、VS Code、Windsurf、腾讯 WorkBuddy 等。

可以这样跟助手说:

- 「把我最新那段录屏做成 60 秒、带解说的教程。」
- 「把你接下来做的事录下来,做完剪成一条演示短片。」
- 「这段魔兽录像里发生了什么?你来写解说,然后出片。」

Mousify 录下的不只是画面:还有点击、窗口、打字,以及(支持的游戏)游戏自己的日志。所以解说是按**真实发生的事**写的;配音、字幕、智能变焦、导出都由 Mousify 在你电脑上完成。

## 需要

- Windows 10 / 11,**装好 Mousify**:[mousify.cn](https://mousify.cn/?s=github)、[getmousify.com](https://getmousify.com/?s=github) 或 [Steam](https://store.steampowered.com/app/4571020/)。免费版(官网下载)可以给 5 条不同的录像做完整的 AI 成片(同一条重做不扣次数),成片带水印;Pro 不限条数、去水印,并解锁光标拖尾和点击音效、把自己做的光标应用到系统、放大镜、按键显示等。
- Mousify 里打开 **设置 → 常规 → MCP 服务(让 AI 助手驱动编辑器)**。
- 只有用下面 `npx` 写法时才需要 Node.js 18+;直接指向 mousify.exe 的写法什么都不用装。

## 接入

### 最省事:让 Mousify 自己接

Mousify 里 **设置 → 常规 → 接入本机的 AI 助手 → 一键接入**。会自动写进本机 Codex、Claude Code、Claude 桌面端、VS Code、Cursor、Windsurf 的配置(已配过的不动,写之前先备份)。然后重启助手。

### Claude Code

```bash
claude mcp add mousify -- npx -y @getmousify/mcp
```

或者装成插件(顺带装上 Mousify 的技能说明):

```
/plugin marketplace add getmousify/mousify-mcp
/plugin install mousify@mousify
```

### Claude 桌面端、Cursor、Windsurf(`mcpServers` 写法)

```json
{
  "mcpServers": {
    "mousify": { "command": "npx", "args": ["-y", "@getmousify/mcp"] }
  }
}
```

没装 Node.js?直接指向应用(这是默认安装目录;Steam 版在 `steamapps\common\Mousify` 下):

```json
{
  "mcpServers": {
    "mousify": { "command": "C:\\Users\\YOU\\AppData\\Local\\Mousify\\mousify.exe", "args": ["--mcp-stdio"] }
  }
}
```

### VS Code(`.vscode/mcp.json`)

```json
{
  "servers": {
    "mousify": { "type": "stdio", "command": "npx", "args": ["-y", "@getmousify/mcp"] }
  }
}
```

### Codex(`~/.codex/config.toml`)

```toml
[mcp_servers.mousify]
command = "npx"
args = ["-y", "@getmousify/mcp"]
```

### 走 HTTP 的客户端

Mousify 开着且打开了 MCP 服务时,也在 `http://127.0.0.1:19827/mcp` 上听。只适合**同一台电脑上**的客户端:云端的「连接器」(比如 Claude 设置里的 Connectors)是从云上去连的,连不到你的电脑。

如果客户端说启动不了 `npx`,改成 `"command": "cmd", "args": ["/c", "npx", "-y", "@getmousify/mcp"]`。

## 原理

`@getmousify/mcp` 只是个启动器:找到装好的 `mousify.exe`(先看安装程序写的注册表,再找 Steam,再看默认目录;设了 `MOUSIFY_EXE` 就用它),运行 `mousify.exe --mcp-stdio`,由它把助手接到正在运行的 Mousify。没装 Mousify 时,启动器照样列出 Mousify 的工具,外加一个 `install_mousify`:用户同意后,助手可以自己把 Mousify 装上 —— 启动器按 getmousify.com/version.json 下载安装包,核对签名是「Guangzhou LumiMatrix Digital Technology Co., Ltd.」,为当前用户静默安装(不弹管理员确认),带着打开的 MCP 服务启动(用户可在 设置 → 常规 里关掉),再接上它;完整工具列表随即出现,不用重启助手。

看它找到了哪个:

```bash
npx -y @getmousify/mcp --where
```

## 工具

完整列表和说明见 [tools.json](tools.json)(Mousify 1.1.7 共 43 个)。常用的:`get_recent_recordings`(找录像)、`get_recording_facts`(录像里发生了什么,带源秒)、`create_video`(一次调用出成片;也可以自己写稿让 Mousify 配音,不需要 AI Key)、`get_frame`(看某一刻的画面)、`record_start` / `record_stop`(让助手录自己干的活)、`apply_ops`(手剪时间轴)、`review_cut` / `check_film`(出片前自检)、`export`(导出)。

## 隐私

- 录制、剪辑、导出都在**你的电脑上**完成。MCP 服务只听 `127.0.0.1`,默认关闭。
- 助手通过这些工具读到的内容(录像里的事实、它要看的画面)会发给助手所用的模型服务商,按它的条款处理。
- Mousify 自己的 AI 功能(写解说、配音)用你设置的服务商,只发每个功能需要的内容。详见 [隐私政策](https://getmousify.com/privacy.html)。
- 这个启动器不往任何地方发数据,只在你电脑上启动 `mousify.exe`。

## 反馈

[Issues](https://github.com/getmousify/mousify-mcp/issues) · support@lumimatrixtech.com

## 许可

本仓库里的文件(启动器、文档、技能)按 MIT 许可。Mousify 本体是 LumiMatrix Tech 的商业软件。
