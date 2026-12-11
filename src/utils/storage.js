const MAX_MESSAGES = 200;
const KEY_PREFIX = "agui-chat:";

function canUseLocalStorage() {
  try {
    const probe = "__agui_chat_probe__";
    localStorage.setItem(probe, "1");
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function isValidState(value) {
  if (!value || typeof value !== "object") return false;
  if (typeof value.threadId !== "string" || !Array.isArray(value.messages)) return false;
  return value.messages.every(
    (m) =>
      m &&
      typeof m.id === "string" &&
      (m.role === "user" || m.role === "assistant") &&
      typeof m.content === "string",
  );
}

/**
 * localStorage 持久化（不可用时退化为内存，隐私模式也能工作）。
 * @param {string} storageKey
 * @param {boolean} persist
 */
export function createStorage(storageKey, persist) {
  const key = KEY_PREFIX + storageKey;
  const available = persist && canUseLocalStorage();
  /** @type {null | { v: number, threadId: string, messages: Array<{id: string, role: string, content: string}>, updatedAt: number }} */
  let memory = null;

  function load() {
    if (!persist) return null;
    if (!available) return memory;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return isValidState(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  /** @param {string} threadId @param {Array<{id: string, role: string, content: string, status: string}>} messages */
  function save(threadId, messages) {
    if (!persist) return;
    const persisted = messages
      .filter((m) => m.role === "user" || (m.content && m.content.trim() && m.status !== "error"))
      .slice(-MAX_MESSAGES)
      .map(({ id, role, content }) => ({ id, role, content }));
    const state = { v: 1, threadId, messages: persisted, updatedAt: Date.now() };
    if (!available) {
      memory = state;
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      memory = state;
    }
  }

  function clear() {
    memory = null;
    if (!available) return;
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }

  return { load, save, clear };
}
