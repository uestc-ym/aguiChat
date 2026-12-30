import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 3001);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Access-Control-Max-Age": "86400",
};

const STATIC_FILES = {
  "/": ["demo/index.html", "text/html; charset=utf-8"],
  "/index.html": ["demo/index.html", "text/html; charset=utf-8"],
  "/dist/agui-chat.iife.js": ["dist/agui-chat.iife.js", "text/javascript; charset=utf-8"],
  "/dist/agui-chat.iife.js.map": ["dist/agui-chat.iife.js.map", "application/json; charset=utf-8"],
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function buildReply(userText, turn, skillId, userToken, agentId) {
  const quoted = userText.length > 80 ? userText.slice(0, 80) + "…" : userText;
  return [
    `收到你的消息：「${quoted}」`,
    "",
    ...(skillId ? [`已收到技能请求（skillId: ${skillId}），正在按该技能处理本次消息。`, ""] : []),
    ...(userToken || agentId
      ? [`已携带身份信息（userToken: ${userToken || "-"}, agentId: ${agentId || "-"}）。`, ""]
      : []),
    `这是第 ${turn} 轮对话，我是本地 AG-UI mock 后端，正在以 SSE 事件流的方式逐段返回这段文字。`,
    "",
    "下面验证一下代码块的展示效果：",
    "",
    "```ts",
    "const agent = new HttpAgent({",
    '  url: "https://your-agent.example.com/agent",',
    "  threadId: randomUUID(),",
    "});",
    "",
    "await agent.runAgent({}, subscriber);",
    "```",
    "",
    "这条回复由 RUN_STARTED → TEXT_MESSAGE_CONTENT → RUN_FINISHED 事件组成。你可以继续追问，我会沿用同一个 thread。",
  ].join("\n");
}

function chunkText(text) {
  const chars = Array.from(text);
  const chunks = [];
  let index = 0;
  while (index < chars.length) {
    const size = 2 + Math.floor(Math.random() * 9);
    chunks.push(chars.slice(index, index + size).join(""));
    index += size;
  }
  return chunks;
}

async function readBody(req) {
  const parts = [];
  for await (const chunk of req) parts.push(chunk);
  return Buffer.concat(parts).toString("utf8");
}

async function handleAgent(req, res) {
  let input;
  try {
    input = JSON.parse((await readBody(req)) || "{}");
  } catch {
    res.writeHead(400, { ...CORS_HEADERS, "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "invalid JSON body" }));
    return;
  }

  const threadId = String(input.threadId || "thread-" + Date.now());
  const runId = String(input.runId || "run-" + Date.now());
  const messages = Array.isArray(input.messages) ? input.messages : [];
  const lastUser = [...messages].reverse().find((m) => m && m.role === "user");
  const userText = typeof lastUser?.content === "string" ? lastUser.content : "";
  const userTurns = messages.filter((m) => m && m.role === "user").length;
  const skillId = typeof input.forwardedProps?.skillId === "string" ? input.forwardedProps.skillId : "";
  const userToken = typeof input.forwardedProps?.userToken === "string" ? input.forwardedProps.userToken : "";
  const agentId = typeof input.forwardedProps?.agentId === "string" ? input.forwardedProps.agentId : "";

  res.writeHead(200, {
    ...CORS_HEADERS,
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });

  let closed = false;
  req.on("close", () => {
    closed = true;
  });

  // Per the 1.0 schemas only lifecycle events carry threadId/runId; text message events do not.
  const runMeta = () => ({ threadId, runId, timestamp: Date.now() });
  const meta = () => ({ timestamp: Date.now() });
  const send = (event) => {
    if (!closed) res.write(`data: ${JSON.stringify(event)}\n\n`);
  };

  send({ type: "RUN_STARTED", ...runMeta() });

  if (/error|报错|失败/i.test(userText)) {
    await sleep(300);
    send({ type: "RUN_ERROR", message: "模拟的 agent 运行错误", ...meta() });
    res.end();
    return;
  }

  const messageId = "msg-" + Math.random().toString(36).slice(2, 10);
  send({ type: "TEXT_MESSAGE_START", messageId, role: "assistant", ...meta() });

  for (const delta of buildReply(userText, userTurns, skillId, userToken, agentId)) {
    if (closed) break;
    send({ type: "TEXT_MESSAGE_CONTENT", messageId, delta, ...meta() });
    await sleep(30);
  }

  if (!closed) {
    send({ type: "TEXT_MESSAGE_END", messageId, ...meta() });
    send({ type: "RUN_FINISHED", ...runMeta() });
    res.end();
  }
}

async function handleStatic(res, urlPath) {
  const entry = STATIC_FILES[urlPath];
  if (!entry) {
    res.writeHead(404, { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found. 先运行 npm run build 生成 dist/agui-chat.iife.js，再访问 /。");
    return;
  }
  const [relative, contentType] = entry;
  try {
    const content = await readFile(path.join(ROOT, relative));
    res.writeHead(200, { ...CORS_HEADERS, "Content-Type": contentType });
    res.end(content);
  } catch {
    res.writeHead(404, { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
    res.end(`缺少文件 ${relative}，请先运行 npm run build。`);
  }
}

const CONVERSATION_TOTAL = 23;
const conversationState = {
  pinned: new Set(),
  deleted: new Set(),
};
const conversationThreadId = (n) => `thread-history-${String(n).padStart(2, "0")}`;

function parseIdentityOrFail(res, url) {
  const userToken = url.searchParams.get("userToken") || "";
  const agentId = url.searchParams.get("agentId") || "";
  if (!userToken || !agentId) {
    res.writeHead(400, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "userToken and agentId are required" }));
    return null;
  }
  return { userToken, agentId };
}

function handleConversations(res, url) {
  const identity = parseIdentityOrFail(res, url);
  if (!identity) return;
  const { userToken, agentId } = identity;

  const parsePositiveInt = (raw, fallback) => {
    const n = parseInt(raw || "", 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const page = parsePositiveInt(url.searchParams.get("page"), 1);
  const pageSize = Math.min(50, parsePositiveInt(url.searchParams.get("pageSize"), 10));

  const now = Date.now();
  const all = [];
  for (let n = 1; n <= CONVERSATION_TOTAL; n++) {
    const threadId = conversationThreadId(n);
    if (conversationState.deleted.has(threadId)) continue;
    const turns = 1 + (n * 3) % 7;
    all.push({
      threadId,
      title: `历史会话 ${n} · ${agentId}`,
      content: `这是第 ${n} 个历史会话的缩略内容，记录了用户 ${userToken} 与该 agent 的历史对话摘要。`,
      time: now - n * 3600 * 1000,
      turns,
      msgCount: turns * 2,
      pinned: conversationState.pinned.has(threadId),
    });
  }
  // 置顶优先，其余保持原顺序（sort 稳定）
  all.sort((a, b) => Number(b.pinned) - Number(a.pinned));

  const total = all.length;
  const start = (page - 1) * pageSize;
  const items = all.slice(start, start + pageSize);

  res.writeHead(200, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  res.end(
    JSON.stringify({
      items,
      page,
      pageSize,
      total,
      hasMore: start + items.length < total,
    }),
  );
}

async function handleConversationPin(req, res, url, threadId) {
  if (!parseIdentityOrFail(res, url)) return;
  let body = {};
  try {
    body = JSON.parse((await readBody(req)) || "{}");
  } catch {
    res.writeHead(400, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "invalid JSON body" }));
    return;
  }
  const pinned = !!body.pinned;
  if (pinned) conversationState.pinned.add(threadId);
  else conversationState.pinned.delete(threadId);
  res.writeHead(200, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ ok: true, pinned }));
}

function handleConversationDelete(res, url, threadId) {
  if (!parseIdentityOrFail(res, url)) return;
  conversationState.deleted.add(threadId);
  conversationState.pinned.delete(threadId);
  res.writeHead(200, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ ok: true }));
}

// 单条会话详情：点击已办事项卡片进入历史会话时返回历史消息
function handleConversationDetail(res, url, threadId) {
  if (!parseIdentityOrFail(res, url)) return;
  const match = /^thread-history-(\d+)$/.exec(threadId);
  const n = match ? Number(match[1]) : NaN;
  if (!match || n < 1 || n > CONVERSATION_TOTAL || conversationState.deleted.has(threadId)) {
    res.writeHead(404, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ error: "conversation not found" }));
    return;
  }
  const turns = 1 + (n * 3) % 7;
  const messages = [];
  for (let t = 1; t <= turns; t++) {
    messages.push({
      id: `hist-${n}-u${t}`,
      role: "user",
      content: `历史消息 ${n}-${t}：请帮我处理第 ${t} 项事务`,
    });
    messages.push({
      id: `hist-${n}-a${t}`,
      role: "assistant",
      content: `历史回复 ${n}-${t}：第 ${t} 项事务已处理完成。`,
    });
  }
  res.writeHead(200, { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ threadId, title: `历史会话 ${n}`, messages }));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  const urlPath = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }
  if (req.method === "POST" && urlPath === "/agent") {
    await handleAgent(req, res);
    return;
  }
  const conversationItemMatch = urlPath.match(/^\/conversations\/([^/]+)(\/pin)?$/);
  if (conversationItemMatch) {
    const threadId = decodeURIComponent(conversationItemMatch[1]);
    if (req.method === "GET" && !conversationItemMatch[2]) {
      handleConversationDetail(res, url, threadId);
      return;
    }
    if (req.method === "DELETE" && !conversationItemMatch[2]) {
      handleConversationDelete(res, url, threadId);
      return;
    }
    if (req.method === "POST" && conversationItemMatch[2] === "/pin") {
      await handleConversationPin(req, res, url, threadId);
      return;
    }
  }
  if (req.method === "GET" && urlPath === "/conversations") {
    handleConversations(res, url);
    return;
  }
  if (req.method === "GET" && urlPath === "/health") {
    res.writeHead(200, { ...CORS_HEADERS, "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (req.method === "GET") {
    await handleStatic(res, urlPath);
    return;
  }

  res.writeHead(405, { ...CORS_HEADERS, "Content-Type": "text/plain; charset=utf-8" });
  res.end("Method not allowed");
});

server.listen(PORT, () => {
  console.log(`[agui-chat mock] listening on http://localhost:${PORT}`);
  console.log(`[agui-chat mock] demo: http://localhost:${PORT}/  agent: POST http://localhost:${PORT}/agent`);
});
