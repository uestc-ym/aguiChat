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
  await testErrorEvent();
  console.log("[e2e] all checks passed");
  process.exitCode = 0;
} finally {
  server.kill("SIGTERM");
}
