import { ref } from "vue";

/**
 * 历史会话分页加载。
 *
 * 接口契约：
 *   GET {historyUrl}?page=1&pageSize=10&userToken=...&agentId=...
 *   → 200 { items: [{ threadId, title, content, time, turns, msgCount }], hasMore: boolean }
 *   time 支持毫秒时间戳或字符串；items 为空时视为没有更多。
 *
 * @param {ReturnType<import("../config.js").resolveConfig>} config
 */
export function useHistory(config) {
  const items = ref([]);
  const loading = ref(false);
  const error = ref("");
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

  return { items, loading, error, hasMore, loadFirstPage, loadMore, retry, cancel };
}
