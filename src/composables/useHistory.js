import { ref } from "vue";

/**
 * 历史会话（已办事项）分页加载 + 置顶/删除。
 *
 * 接口契约：
 *   GET    {historyUrl}?page=1&pageSize=10&userToken=...&agentId=...
 *          → 200 { items: [{ threadId, title, content, time, turns, msgCount, pinned }], hasMore: boolean }
 *          time 支持毫秒时间戳或字符串；items 为空时视为没有更多。
 *   GET    {historyUrl}/{threadId}?userToken=...&agentId=...
 *          → 200 { threadId, messages: [{ id, role, content }] }（点击卡片进入历史会话）
 *   DELETE {historyUrl}/{threadId}?userToken=...&agentId=...
 *          → 200（删除该会话）
 *   POST   {historyUrl}/{threadId}/pin?userToken=...&agentId=...  body: { pinned: boolean }
 *          → 200（置顶 / 取消置顶）
 *
 * @param {ReturnType<import("../config.js").resolveConfig>} config
 */
export function useHistory(config) {
  const items = ref([]);
  const loading = ref(false);
  const error = ref("");
  const actionError = ref("");
  const hasMore = ref(true);

  let page = 0;
  let requestSeq = 0;
  /** @type {AbortController | null} */
  let controller = null;

  function buildUrl(nextPage) {
    const url = new URL(config.historyUrl, window.location.href);
    url.searchParams.set("page", String(nextPage));
    url.searchParams.set("pageSize", String(config.historyPageSize));
    if (config.userToken) url.searchParams.set("userToken", config.userToken);
    if (config.agentId) url.searchParams.set("agentId", config.agentId);
    return url.toString();
  }

  async function load(nextPage, reset) {
    if (!config.historyUrl) return;
    if (!reset && (loading.value || !hasMore.value)) return;

    if (reset) controller?.abort();
    controller = new AbortController();
    const seq = ++requestSeq;
    loading.value = true;
    error.value = "";
    if (reset) actionError.value = "";

    try {
      const res = await fetch(buildUrl(nextPage), {
        method: "GET",
        headers: { ...(config.headers ?? {}) },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
      if (seq !== requestSeq) return;

      items.value = reset ? list : [...items.value, ...list];
      page = nextPage;
      hasMore.value = list.length > 0 && (data?.hasMore ?? list.length >= config.historyPageSize);
    } catch (err) {
      if (seq !== requestSeq || err?.name === "AbortError") return;
      error.value = err?.message || "加载失败";
    } finally {
      if (seq === requestSeq) loading.value = false;
    }
  }

  function loadFirstPage() {
    return load(1, true);
  }

  function loadMore() {
    return load(page + 1, false);
  }

  function retry() {
    if (items.value.length === 0) return loadFirstPage();
    return loadMore();
  }

  function cancel() {
    requestSeq += 1;
    controller?.abort();
    controller = null;
    loading.value = false;
  }

  function itemUrl(threadId, suffix = "") {
    const base = String(config.historyUrl).replace(/\/+$/, "");
    const url = new URL(`${base}/${encodeURIComponent(threadId)}${suffix}`, window.location.href);
    if (config.userToken) url.searchParams.set("userToken", config.userToken);
    if (config.agentId) url.searchParams.set("agentId", config.agentId);
    return url.toString();
  }

  /** 删除一条会话，成功后从列表移除 @param {{ threadId: string, _busy?: boolean }} item */
  async function deleteItem(item) {
    if (item._busy) return false;
    item._busy = true;
    actionError.value = "";
    try {
      const res = await fetch(itemUrl(item.threadId), {
        method: "DELETE",
        headers: { ...(config.headers ?? {}) },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      items.value = items.value.filter((it) => it.threadId !== item.threadId);
      return true;
    } catch (err) {
      actionError.value = "删除失败：" + (err?.message || "请重试");
      return false;
    } finally {
      item._busy = false;
    }
  }

  /** 置顶 / 取消置顶；置顶的排到最前，其余保持原有顺序 */
  async function togglePin(item) {
    if (item._busy) return false;
    item._busy = true;
    actionError.value = "";
    const next = !item.pinned;
    try {
      const res = await fetch(itemUrl(item.threadId, "/pin"), {
        method: "POST",
        headers: { ...(config.headers ?? {}), "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: next }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      item.pinned = next;
      // 置顶优先；同为未置顶/置顶时按时间倒序（与后端排序一致，取消置顶后恢复原位置）
      items.value = [...items.value].sort((a, b) => {
        const pinDiff = Number(!!b.pinned) - Number(!!a.pinned);
        if (pinDiff !== 0) return pinDiff;
        if (typeof a.time === "number" && typeof b.time === "number") return b.time - a.time;
        return 0;
      });
      return true;
    } catch (err) {
      actionError.value = "置顶失败：" + (err?.message || "请重试");
      return false;
    } finally {
      item._busy = false;
    }
  }

  /** 获取一条会话的详情消息（点击卡片进入历史会话时调用） */
  async function loadConversation(item) {
    if (item._busy) return null;
    item._busy = true;
    actionError.value = "";
    try {
      const res = await fetch(itemUrl(item.threadId), {
        method: "GET",
        headers: { ...(config.headers ?? {}) },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data?.messages) ? data.messages : [];
      return {
        threadId: typeof data?.threadId === "string" && data.threadId ? data.threadId : item.threadId,
        messages: list
          .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
          .map((m, index) => ({
            id: typeof m.id === "string" && m.id ? m.id : `${item.threadId}-${index}`,
            role: m.role,
            content: m.content,
          })),
      };
    } catch (err) {
      actionError.value = "加载会话失败：" + (err?.message || "请重试");
      return null;
    } finally {
      item._busy = false;
    }
  }

  return {
    items,
    loading,
    error,
    actionError,
    hasMore,
    loadFirstPage,
    loadMore,
    retry,
    cancel,
    deleteItem,
    togglePin,
    loadConversation,
  };
}
