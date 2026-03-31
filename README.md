# puppeteer-stealth-mcp

MCP server that exposes [puppeteer-extra](https://github.com/berstend/puppeteer-extra) with the [stealth plugin](https://github.com/berstend/puppeteer-extra/tree/master/packages/puppeteer-extra-plugin-stealth) over stdio transport. Designed for use with AI agents that support the [Model Context Protocol](https://modelcontextprotocol.io/).

The stealth plugin patches Chromium to avoid common bot detection techniques — navigator.webdriver flag, Chrome DevTools protocol leaks, headless indicators, and more.

## Tools

| Tool | Description |
|------|-------------|
| `navigate` | Navigate to a URL, return page text content |
| `screenshot` | Capture a screenshot (full page or element) |
| `click` | Click an element by CSS selector |
| `type` | Type into an input field with optional Enter |
| `evaluate` | Run arbitrary JavaScript in the page context |
| `get_html` | Get raw HTML of the page or a specific element |
| `close` | Close the browser instance |

## Setup

Requires [Bun](https://bun.sh/).

```bash
git clone https://github.com/talmage89/puppeteer-stealth-mcp.git
cd puppeteer-stealth-mcp
bun install
```

## Usage

### Standalone

```bash
bun run server.ts
```

The server communicates over stdin/stdout using the MCP stdio transport.

### Claude Code

Add to `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "puppeteer-stealth": {
      "command": "bun",
      "args": ["run", "/path/to/puppeteer-stealth-mcp/server.ts"]
    }
  }
}
```

### ZeroClaw

Add to `~/.zeroclaw/config.toml`:

```toml
[[mcp.servers]]
name = "puppeteer-stealth"
transport = "stdio"
command = "bun"
args = ["run", "/path/to/puppeteer-stealth-mcp/server.ts"]
```

### Any MCP Client

The server implements the standard MCP stdio transport. Point any MCP-compatible client at `bun run server.ts`.

## How It Works

The server lazily launches a headless Chromium instance (with stealth patches applied) on the first tool call. The browser persists across calls within a session and is cleaned up on `close` or process termination.

## License

MIT
