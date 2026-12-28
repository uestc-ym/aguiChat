<template>
  <div class="agui-history">
    <div class="agui-history-mask" :data-open="open ? 'true' : 'false'" @click="$emit('close')"></div>
    <aside class="agui-history-drawer" :data-open="open ? 'true' : 'false'" aria-label="历史会话">
      <header class="agui-history-header">
        <span class="agui-history-title">历史会话</span>
        <button type="button" class="agui-history-close" aria-label="关闭历史会话" @click="$emit('close')">
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </header>

      <div ref="listEl" class="agui-history-list" @scroll="onScroll">
        <div v-if="items.length === 0 && !loading && !error" class="agui-history-status">暂无历史会话</div>

        <article v-for="item in items" :key="item.threadId" class="agui-history-card">
          <div class="agui-history-card-head">
            <span class="agui-history-card-title" :title="item.title">{{ item.title }}</span>
            <span class="agui-history-card-time">{{ formatTime(item.time) }}</span>
          </div>
          <div class="agui-history-card-content" :title="item.content">{{ item.content }}</div>
          <div class="agui-history-card-meta">
            <span>{{ item.turns }} 轮对话</span>
            <span>·</span>
            <span>{{ item.msgCount }} 条消息</span>
            <span class="agui-history-card-thread" :title="item.threadId">{{ item.threadId }}</span>
          </div>
        </article>

        <div v-if="loading" class="agui-history-status">加载中…</div>
        <div v-else-if="error" class="agui-history-status agui-history-error">
          <span>{{ error }}</span>
          <button type="button" class="agui-history-retry" @click="retry">重试</button>
        </div>
        <div v-else-if="items.length > 0 && !hasMore" class="agui-history-status">没有更多了</div>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from "vue";
import { useHistory } from "../composables/useHistory.js";

const props = defineProps({
  open: { type: Boolean, default: false },
  config: { type: Object, required: true },
});

defineEmits(["close"]);

const listEl = ref(null);
const { items, loading, error, hasMore, loadFirstPage, loadMore, retry, cancel } = useHistory(props.config);

watch(
  () => props.open,
  (open) => {
    if (open) {
      nextTick(() => {
        if (listEl.value) listEl.value.scrollTop = 0;
      });
      loadFirstPage();
    } else {
      cancel();
    }
  },
);

// 内容不足一屏时自动补下一页，保证始终可以继续加载
watch([loading, () => items.value.length], () => {
  if (!props.open || loading.value || error.value || !hasMore.value) return;
  nextTick(() => {
    const el = listEl.value;
    if (el && el.scrollHeight <= el.clientHeight && hasMore.value && !loading.value) loadMore();
  });
});

function onScroll() {
  const el = listEl.value;
  if (!el) return;
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) loadMore();
}

function formatTime(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const d = new Date(value);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return String(value ?? "");
}
</script>
