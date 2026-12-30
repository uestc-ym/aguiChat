import { HttpAgent, randomUUID } from "@ag-ui/client";

/**
 * 默认数据层：用 @ag-ui/client 的 HttpAgent 连接 AG-UI 后端（SSE 事件流）。
 *
 * ===== Session 契约（自定义数据层时实现同样的接口即可） =====
 *
 * createSession({ config, saved, handlers }) -> session
 *
 *   config   已合并默认值的完整配置（agentUrl / headers / forwardedProps ...）
 *   saved    { threadId, messages } | null —— 从 localStorage 恢复的历史
 *   handlers 由 useChat 提供，数据层在合适的时机调用：
 *     onRunStart()                       一次请求开始
 *     onRunEnd()                         一次请求结束（成功、失败、中止都算）
 *     onAssistantStart(id)               assistant 消息开始
 *     onAssistantDelta(id, fullText)     消息内容更新（传累计全文，不是增量）
 *     onAssistantEnd(id)                 消息结束
 *     onError(message)                   错误提示（会以红色消息气泡展示）
 *     onAborted()                        用户主动停止
 *
 *   session:
 *     send(text, options) -> boolean     发起一次请求；返回是否被接受
 *                                        options.skillId 会并入 forwardedProps.skillId 传给后端
 *                                        自定义实现时请同样把 config.userToken / config.agentId 传给后端
 *     abort()                            停止当前请求
 *     clear()                            重置会话（新 threadId / 清空上下文）
 *     resume(threadId, messages)         切换到已有会话：以历史消息为上下文续接对话
 *     getThreadId() -> string            当前会话 id（持久化用）
 *
 * @param {{
 *   config: any,
 *   saved: null | { threadId: string, messages: Array<{ id: string, role: string, content: string }> },
 *   handlers: {
 *     onRunStart: () => void,
 *     onRunEnd: () => void,
 *     onAssistantStart: (id: string) => void,
 *     onAssistantDelta: (id: string, fullText: string) => void,
 *     onAssistantEnd: (id: string) => void,
 *     onError: (message: string) => void,
 *     onAborted: () => void,
 *   },
 * }} options
 */
export function createAguiSession({ config, saved, handlers }) {
  /** @type {HttpAgent} */
  let agent;
  /** @type {{ unsubscribe: () => void } | null} */
  let subscription = null;
  let abortRequested = false;
  let runErrored = false;
  let runActive = false;

  function createAgent(threadId, initialMessages) {
    subscription?.unsubscribe();
    runActive = false;
    abortRequested = false;
    runErrored = false;

    agent = new HttpAgent({
      url: config.agentUrl,
      headers: config.headers,
      threadId: threadId ?? randomUUID(),
      initialMessages: (initialMessages ?? []).map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
      })),
    });

    subscription = agent.subscribe({
      onRunStartedEvent: ({ agent: source }) => {
        if (source !== agent) return;
        abortRequested = false;
        runErrored = false;
        runActive = true;
        handlers.onRunStart();
      },
      onTextMessageStartEvent: ({ event, agent: source }) => {
        if (source !== agent) return;
        handlers.onAssistantStart(event.messageId);
      },
      onTextMessageContentEvent: ({ event, textMessageBuffer, agent: source }) => {
        if (source !== agent) return;
        handlers.onAssistantDelta(event.messageId, textMessageBuffer);
      },
      onTextMessageEndEvent: ({ event, agent: source }) => {
        if (source !== agent) return;
        handlers.onAssistantEnd(event.messageId);
      },
      onRunFinishedEvent: ({ agent: source }) => {
        if (source !== agent) return;
        finishRun();
      },
      onRunErrorEvent: ({ event, agent: source }) => {
        if (source !== agent) return;
        runErrored = true;
        finishRun();
        if (abortRequested || event.code === "abort") {
          handlers.onAborted();
          return;
        }
        handlers.onError(event.message || "Agent 运行出错");
      },
      onRunFailed: ({ error, agent: source }) => {
        if (source !== agent) return;
        finishRun();
        if (abortRequested) {
          handlers.onAborted();
          return;
        }
        if (!runErrored) {
          runErrored = true;
          handlers.onError(error?.message || "请求失败，请稍后重试");
        }
      },
    });

    return agent;
  }

  function finishRun() {
    runActive = false;
    handlers.onRunEnd();
  }

  createAgent(saved?.threadId, saved?.messages);

  return {
    /**
     * @param {string} text
     * @param {{ skillId?: string }} [options]
     */
    send(text, options = {}) {
      const content = String(text ?? "").trim();
      if (!content || runActive || agent.isRunning) return false;

      agent.addMessage({ id: randomUUID(), role: "user", content });
      runActive = true;

      const forwardedProps = { ...(config.forwardedProps ?? {}) };
      if (config.userToken) forwardedProps.userToken = config.userToken;
      if (config.agentId) forwardedProps.agentId = config.agentId;
      if (options && options.skillId != null) forwardedProps.skillId = options.skillId;

      agent
        .runAgent({ forwardedProps: Object.keys(forwardedProps).length ? forwardedProps : undefined })
        .catch(() => undefined);
      return true;
    },

    abort() {
      if (!agent.isRunning) return;
      abortRequested = true;
      agent.abortRun();
    },

    clear() {
      abortRequested = true;
      if (agent.isRunning) agent.abortRun();
      createAgent();
    },

    /**
     * 切换到已有会话，用历史消息作为上下文续接对话
     * @param {string} threadId
     * @param {Array<{id: string, role: string, content: string}>} messages
     */
    resume(threadId, messages) {
      abortRequested = true;
      if (agent.isRunning) agent.abortRun();
      createAgent(threadId || undefined, Array.isArray(messages) ? messages : []);
    },

    getThreadId() {
      return agent.threadId;
    },

    /** 内部使用：卸载时退订并中止请求 */
    destroy() {
      abortRequested = true;
      if (agent.isRunning) agent.abortRun();
      subscription?.unsubscribe();
      subscription = null;
    },
  };
}
