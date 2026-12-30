import { ref } from "vue";
import { createStorage } from "../utils/storage.js";
import { createId } from "../utils/id.js";
import { createAguiSession } from "../session/createAguiSession.js";

/**
 * @typedef {Object} ChatMessage
 * @property {string} id
 * @property {"user" | "assistant"} role
 * @property {string} content
 * @property {"done" | "streaming" | "error" | "aborted"} status
 */

/**
 * 聊天状态编排：UI 只关心这里暴露的响应式状态和方法，数据层由 createSession 注入。
 * @param {ReturnType<import("../config.js").resolveConfig>} config
 */
export function useChat(config) {
  const storage = createStorage(config.storageKey, config.persist);
  const saved = storage.load();

  /** @type {import("vue").Ref<ChatMessage[]>} */
  const messages = ref(
    saved ? saved.messages.map((m) => ({ ...m, status: "done" })) : [],
  );
  const streaming = ref(false);
  // 欢迎气泡：无历史时显示；会话开始后保留；clearHistory 后重新显示
  const showWelcome = ref(messages.value.length === 0);
  /** @type {import("vue").Ref<string | null>} */
  const currentAssistantId = ref(null);
  let session = null;

  function persist() {
    if (!session || typeof session.getThreadId !== "function") return;
    storage.save(session.getThreadId(), messages.value);
  }

  function findMessage(id) {
    return messages.value.find((m) => m.id === id);
  }

  function removeMessage(id) {
    messages.value = messages.value.filter((m) => m.id !== id);
  }

  const handlers = {
    onRunStart() {
      streaming.value = true;
    },
    onRunEnd() {
      streaming.value = false;
      persist();
    },
    onAssistantStart(id) {
      currentAssistantId.value = id;
      if (!findMessage(id)) {
        messages.value.push({ id, role: "assistant", content: "", status: "streaming" });
      }
    },
    onAssistantDelta(id, fullText) {
      let message = findMessage(id);
      if (!message) {
        message = { id, role: "assistant", content: "", status: "streaming" };
        messages.value.push(message);
      }
      message.content = fullText;
      currentAssistantId.value = id;
    },
    onAssistantEnd(id) {
      const message = findMessage(id);
      if (message) {
        if (!message.content.trim()) removeMessage(id);
        else message.status = "done";
      }
      if (currentAssistantId.value === id) currentAssistantId.value = null;
    },
    onError(message) {
      if (currentAssistantId.value) {
        const current = findMessage(currentAssistantId.value);
        if (current && !current.content.trim()) removeMessage(current.id);
        currentAssistantId.value = null;
      }
      messages.value.push({
        id: createId(),
        role: "assistant",
        content: "请求失败：" + message,
        status: "error",
      });
    },
    onAborted() {
      if (currentAssistantId.value) {
        const current = findMessage(currentAssistantId.value);
        if (current && !current.content.trim()) {
          current.content = "已停止生成";
          current.status = "aborted";
        }
        currentAssistantId.value = null;
      }
    },
  };

  const createSession = config.createSession ?? createAguiSession;
  session = createSession({
    config,
    saved: saved ? { threadId: saved.threadId, messages: saved.messages } : null,
    handlers,
  });

  /**
   * @param {string} text
   * @param {{ skillId?: string }} [options]
   */
  function send(text, options = {}) {
    const content = String(text ?? "").trim();
    if (!content || streaming.value) return false;

    /** @type {ChatMessage} */
    const message = { id: createId(), role: "user", content, status: "done" };
    messages.value.push(message);

    if (!session.send(content, options)) {
      removeMessage(message.id);
      return false;
    }
    persist();
    return true;
  }

  function abort() {
    session.abort();
  }

  function clearHistory() {
    session.clear();
    storage.clear();
    messages.value = [];
    showWelcome.value = true;
    streaming.value = false;
    currentAssistantId.value = null;
  }

  /**
   * 进入一条已有会话并续接对话：载入历史消息、切换 threadId，
   * 之后发送时会把完整历史一并带给后端。
   * @param {string} threadId
   * @param {Array<{id?: string, role: string, content: string}>} historyMessages
   */
  function openConversation(threadId, historyMessages) {
    if (typeof session.resume !== "function") return false;

    const normalized = (Array.isArray(historyMessages) ? historyMessages : [])
      .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
      .map((m, index) => ({
        id: typeof m.id === "string" && m.id ? m.id : `${createId()}-${index}`,
        role: m.role,
        content: m.content,
        status: "done",
      }));

    session.resume(threadId, normalized);
    messages.value = normalized;
    streaming.value = false;
    currentAssistantId.value = null;
    showWelcome.value = normalized.length === 0;
    persist();
    return true;
  }

  function destroy() {
    persist();
    session.destroy?.();
  }

  return { messages, streaming, showWelcome, send, abort, clearHistory, openConversation, destroy };
}
