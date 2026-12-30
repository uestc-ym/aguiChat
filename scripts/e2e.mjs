import { spawn } from "node:child_process";
import path from "node:path";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { HttpAgent, EventType, randomUUID } from "@ag-ui/client";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3101;
const BASE_URL = `http://localhost:${PORT}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForServer(timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/health`);
      if (res.ok) return;
    } catch {
      /* not ready yet */
    }
    await sleep(150);
  }
  throw new Error("mock server did not become ready in time");
}

async function testStreamingReply() {
  const agent = new HttpAgent({ url: `${BASE_URL}/agent`, threadId: randomUUID() });
  agent.addMessage({ id: randomUUID(), role: "user", content: "你好，E2E 测试" });

  let text = "";
  const eventTypes = [];
  let startedThreadId = null;

  await agent.runAgent(
    {},
    {
      onRunStartedEvent: ({ event }) => {
        eventTypes.push(event.type);
        startedThreadId = event.threadId;
      },
      onTextMessageStartEvent: ({ event }) => {
        eventTypes.push(event.type);
      },
      onTextMessageContentEvent: ({ event }) => {
        if (eventTypes[eventTypes.length - 1] !== event.type) eventTypes.push(event.type);
        text += event.delta;
      },
      onTextMessageEndEvent: ({ event }) => {
        eventTypes.push(event.type);
      },
      onRunFinishedEvent: ({ event }) => {
        eventTypes.push(event.type);
      },
      onRunFailed: ({ error }) => {
        throw error;
      },
    },
  );

  assert.equal(startedThreadId, agent.threadId, "RUN_STARTED should echo the agent threadId");
  assert.equal(eventTypes[0], EventType.RUN_STARTED, "stream should start with RUN_STARTED");
  assert.ok(eventTypes.includes(EventType.TEXT_MESSAGE_START), "missing TEXT_MESSAGE_START");
  assert.ok(eventTypes.includes(EventType.TEXT_MESSAGE_CONTENT), "missing TEXT_MESSAGE_CONTENT");
  assert.ok(eventTypes.includes(EventType.TEXT_MESSAGE_END), "missing TEXT_MESSAGE_END");
  assert.equal(eventTypes[eventTypes.length - 1], EventType.RUN_FINISHED, "stream should end with RUN_FINISHED");
  assert.ok(text.includes("你好，E2E 测试"), "reply should echo the user message");
  assert.ok(text.includes("```ts"), "reply should contain a code fence");
  assert.ok(text.includes("AG-UI mock"), "reply should come from the mock server");
  assert.ok(agent.messages.length >= 2, "agent should have user and assistant messages");

  console.log(`  ✓ streaming reply ok (${text.length} chars, ${eventTypes.length} lifecycle transitions)`);
  return agent;
}

async function testFollowUpTurn(agent) {
  const before = agent.messages.length;
  agent.addMessage({ id: randomUUID(), role: "user", content: "继续测试第二轮" });

  let text = "";
  await agent.runAgent(
    {},
    {
      onTextMessageContentEvent: ({ event }) => {
        text += event.delta;
      },
      onRunFailed: ({ error }) => {
        throw error;
      },
    },
  );

  assert.ok(text.includes("第 2 轮对话"), "second turn should carry conversation history");
  assert.ok(agent.messages.length > before + 1, "assistant message should be appended");
  console.log("  ✓ follow-up turn keeps thread history");
}

async function testSkillForwardedProp() {
  const agent = new HttpAgent({ url: `${BASE_URL}/agent`, threadId: randomUUID() });
  agent.addMessage({ id: randomUUID(), role: "user", content: "翻译测试" });

  let text = "";
  await agent.runAgent(
    { forwardedProps: { skillId: "skill-e2e" } },
    {
      onTextMessageContentEvent: ({ event }) => {
        text += event.delta;
      },
      onRunFailed: ({ error }) => {
        throw error;
      },
    },
  );

  assert.ok(text.includes("skillId: skill-e2e"), "skillId should reach the backend via forwardedProps");
  console.log("  ✓ forwardedProps.skillId reaches the mock backend");
}

async function testConversationsApi() {
  const unauthorized = await fetch(`${BASE_URL}/conversations?page=1&pageSize=10`);
  assert.equal(unauthorized.status, 400, "conversations should require userToken and agentId");

  const first = await fetch(
    `${BASE_URL}/conversations?page=1&pageSize=10&userToken=u-e2e&agentId=a-e2e`,
  );
  assert.equal(first.status, 200);
  const page1 = await first.json();
  assert.equal(page1.items.length, 10);
  assert.equal(page1.hasMore, true);
  assert.ok(
    page1.items.every(
      (item) =>
        item.threadId &&
        item.title &&
        item.content &&
        typeof item.time === "number" &&
        item.turns > 0 &&
        item.msgCount > 0,
    ),
    "each conversation card should carry all fields",
  );

  const third = await fetch(
    `${BASE_URL}/conversations?page=3&pageSize=10&userToken=u-e2e&agentId=a-e2e`,
  );
  const page3 = await third.json();
  assert.equal(page3.items.length, 3, "total 23 items -> page 3 has 3");
  assert.equal(page3.hasMore, false);
  console.log("  ✓ conversations endpoint paginates with userToken/agentId");
}

async function testConversationActions() {
  const auth = "userToken=u-e2e&agentId=a-e2e";
  const headers = { "Content-Type": "application/json" };

  const detailRes = await fetch(`${BASE_URL}/conversations/thread-history-02?${auth}`);
  assert.equal(detailRes.status, 200);
  const detail = await detailRes.json();
  assert.equal(detail.threadId, "thread-history-02");
  assert.equal(detail.messages.length, 14, "7 turns -> 14 messages");
  assert.ok(
    detail.messages[0].role === "user" &&
      typeof detail.messages[0].content === "string" &&
      detail.messages[0].id,
    "detail messages should carry id/role/content",
  );
  const missing = await fetch(`${BASE_URL}/conversations/thread-unknown?${auth}`);
  assert.equal(missing.status, 404);

  const pin = await fetch(`${BASE_URL}/conversations/thread-history-02/pin?${auth}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ pinned: true }),
  });
  assert.equal(pin.status, 200);
  let list = await (await fetch(`${BASE_URL}/conversations?page=1&pageSize=10&${auth}`)).json();
  assert.equal(list.items[0].threadId, "thread-history-02", "pinned item should sort first");
  assert.equal(list.items[0].pinned, true);
  assert.equal(list.items[1].threadId, "thread-history-01");

  await fetch(`${BASE_URL}/conversations/thread-history-02/pin?${auth}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ pinned: false }),
  });
  list = await (await fetch(`${BASE_URL}/conversations?page=1&pageSize=10&${auth}`)).json();
  assert.equal(list.items[0].threadId, "thread-history-01");
  assert.equal(list.items[0].pinned, false);

  const del = await fetch(`${BASE_URL}/conversations/thread-history-01?${auth}`, {
    method: "DELETE",
  });
  assert.equal(del.status, 200);
  list = await (await fetch(`${BASE_URL}/conversations?page=1&pageSize=10&${auth}`)).json();
  assert.equal(list.total, 22);
  assert.ok(!list.items.some((item) => item.threadId === "thread-history-01"));

  const unauthorized = await fetch(`${BASE_URL}/conversations/thread-history-02/pin?userToken=u-e2e`, {
    method: "POST",
    headers,
    body: JSON.stringify({ pinned: true }),
  });
  assert.equal(unauthorized.status, 400);
  console.log("  ✓ conversation pin / unpin / delete actions work");
}

async function testIdentityForwardedProps() {
  const agent = new HttpAgent({ url: `${BASE_URL}/agent`, threadId: randomUUID() });
  agent.addMessage({ id: randomUUID(), role: "user", content: "身份测试" });

  let text = "";
  await agent.runAgent(
    { forwardedProps: { userToken: "u-e2e", agentId: "a-e2e" } },
    {
      onTextMessageContentEvent: ({ event }) => {
        text += event.delta;
      },
      onRunFailed: ({ error }) => {
        throw error;
      },
    },
  );

  assert.ok(text.includes("userToken: u-e2e"), "userToken should reach the backend");
  assert.ok(text.includes("agentId: a-e2e"), "agentId should reach the backend");
  console.log("  ✓ forwardedProps carries userToken and agentId");
}

async function testErrorEvent() {
  const agent = new HttpAgent({ url: `${BASE_URL}/agent`, threadId: randomUUID() });
  agent.addMessage({ id: randomUUID(), role: "user", content: "请触发报错" });

  let errorMessage = null;
  await agent.runAgent(
    {},
    {
      onRunErrorEvent: ({ event }) => {
        errorMessage = event.message;
      },
      onRunFailed: () => {
        throw new Error("unexpected transport failure");
      },
    },
  );

  assert.equal(errorMessage, "模拟的 agent 运行错误");
  console.log("  ✓ RUN_ERROR propagates to the subscriber");
}

const server = spawn(process.execPath, [path.join(ROOT, "mock-server/server.mjs")], {
  env: { ...process.env, PORT: String(PORT) },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", () => {});
server.stderr.on("data", (data) => process.stderr.write(data));

try {
  await waitForServer();
  console.log("[e2e] mock server ready, running checks...");
  const agent = await testStreamingReply();
  await testFollowUpTurn(agent);
  await testSkillForwardedProp();
  await testConversationsApi();
  await testConversationActions();
  await testIdentityForwardedProps();
  await testErrorEvent();
  console.log("[e2e] all checks passed");
  process.exitCode = 0;
} finally {
  server.kill("SIGTERM");
}
