import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import type { Browser, Page } from "puppeteer";
import puppeteer from "puppeteer-extra";
import StealthPlugin from "puppeteer-extra-plugin-stealth";

puppeteer.use(StealthPlugin());

let browser: Browser | null = null;
let page: Page | null = null;

async function ensureBrowser(): Promise<Page> {
  if (!browser || !browser.connected) {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-blink-features=AutomationControlled",
      ],
    });
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
  }
  if (!page || page.isClosed()) {
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });
  }
  return page;
}

async function cleanup() {
  if (browser) await browser.close();
  process.exit(0);
}

process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);

const server = new McpServer({
  name: "puppeteer-stealth",
  version: "1.0.0",
});

server.registerTool("navigate", {
  description: "Navigate to a URL and return the page content as text",
  inputSchema: {
    url: z.string().describe("URL to navigate to"),
    waitFor: z.string().optional().describe("CSS selector to wait for before returning"),
    timeout: z.number().optional().default(30000).describe("Navigation timeout in ms"),
  },
}, async ({ url, waitFor, timeout }) => {
  const p = await ensureBrowser();
  await p.goto(url, { waitUntil: "networkidle2", timeout });
  if (waitFor) await p.waitForSelector(waitFor, { timeout });
  const title = await p.title();
  const text = await p.evaluate(() => document.body.innerText);
  return {
    content: [{ type: "text" as const, text: `Title: ${title}\nURL: ${p.url()}\n\n${text}` }],
  };
});

server.registerTool("screenshot", {
  description: "Take a screenshot of the current page",
  inputSchema: {
    fullPage: z.boolean().optional().default(false).describe("Capture full scrollable page"),
    selector: z.string().optional().describe("CSS selector to screenshot a specific element"),
  },
}, async ({ fullPage, selector }) => {
  const p = await ensureBrowser();
  let buffer: string;
  if (selector) {
    const el = await p.$(selector);
    if (!el) {
      return { content: [{ type: "text" as const, text: `Selector "${selector}" not found` }], isError: true };
    }
    buffer = (await el.screenshot({ encoding: "base64" })) as string;
  } else {
    buffer = (await p.screenshot({ encoding: "base64", fullPage })) as string;
  }
  return {
    content: [{ type: "image" as const, data: buffer, mimeType: "image/png" }],
  };
});

server.registerTool("click", {
  description: "Click an element on the page",
  inputSchema: {
    selector: z.string().describe("CSS selector of element to click"),
  },
}, async ({ selector }) => {
  const p = await ensureBrowser();
  await p.click(selector);
  await p.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
  const title = await p.title();
  return {
    content: [{ type: "text" as const, text: `Clicked "${selector}". Page: ${title} (${p.url()})` }],
  };
});

server.registerTool("type", {
  description: "Type text into an input field",
  inputSchema: {
    selector: z.string().describe("CSS selector of the input element"),
    text: z.string().describe("Text to type"),
    pressEnter: z.boolean().optional().default(false).describe("Press Enter after typing"),
  },
}, async ({ selector, text, pressEnter }) => {
  const p = await ensureBrowser();
  await p.click(selector, { clickCount: 3 });
  await p.type(selector, text, { delay: 50 });
  if (pressEnter) {
    await p.keyboard.press("Enter");
    await p.waitForNetworkIdle({ timeout: 5000 }).catch(() => {});
  }
  return { content: [{ type: "text" as const, text: `Typed into "${selector}"` }] };
});

server.registerTool("evaluate", {
  description: "Execute JavaScript in the page context and return the result",
  inputSchema: {
    script: z.string().describe("JavaScript code to evaluate in the page"),
  },
}, async ({ script }) => {
  const p = await ensureBrowser();
  const result = await p.evaluate(script);
  return {
    content: [{
      type: "text" as const,
      text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
    }],
  };
});

server.registerTool("get_html", {
  description: "Get the HTML content of the current page or a specific element",
  inputSchema: {
    selector: z.string().optional().describe("CSS selector (defaults to full page)"),
  },
}, async ({ selector }) => {
  const p = await ensureBrowser();
  const html = selector
    ? await p.$eval(selector, (el: Element) => el.outerHTML)
    : await p.content();
  return { content: [{ type: "text" as const, text: html }] };
});

server.registerTool("close", {
  description: "Close the browser instance",
}, async () => {
  if (browser) {
    await browser.close();
    browser = null;
    page = null;
  }
  return { content: [{ type: "text" as const, text: "Browser closed" }] };
});

const transport = new StdioServerTransport();
await server.connect(transport);
