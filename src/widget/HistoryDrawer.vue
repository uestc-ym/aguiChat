<template>
  <div class="agui-history">
    <div class="agui-history-mask" :data-open="open ? 'true' : 'false'" @click="$emit('close')"></div>
    <aside
      class="agui-history-drawer"
      :data-open="open ? 'true' : 'false'"
      aria-label="已办事项"
      @click="openMenuId = null"
    >
      <header class="agui-history-header">
        <span class="agui-history-title">已办事项</span>
        <button type="button" class="agui-history-close" aria-label="关闭已办事项" @click="$emit('close')">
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
        <div v-if="items.length === 0 && !loading && !error" class="agui-history-status">暂无已办事项</div>

        <article
          v-for="item in items"
          :key="item.threadId"
          class="agui-history-card"
          :class="{
            'is-pinned': item.pinned,
            'menu-open': openMenuId === item.threadId,
            'is-busy': item._busy,
          }"
          @click="onCardClick(item)"
        >
          <div class="agui-history-card-head">
            <span v-if="item.pinned" class="agui-history-pin-tag">置顶</span>
            <span class="agui-history-card-title" :title="item.title">{{ item.title }}</span>
          </div>
          <div class="agui-history-card-content" :title="item.content">{{ item.content }}</div>
          <div class="agui-history-card-meta">
            <span class="agui-history-card-time">{{ formatTime(item.time) }}</span>
            <span>·</span>
            <span>{{ item.turns }} 轮对话</span>
            <span>·</span>
            <span>{{ item.msgCount }} 条消息</span>
            <span class="agui-history-card-thread" :title="item.threadId">{{ item.threadId }}</span>
          </div>

          <button
            type="button"
            class="agui-history-more"
            aria-label="更多操作"
            title="更多操作"
            aria-haspopup="menu"
            :aria-expanded="openMenuId === item.threadId ? 'true' : 'false'"
            @click.stop="toggleMenu(item)"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.8" />
              <circle cx="12" cy="12" r="1.8" />
              <circle cx="19" cy="12" r="1.8" />
            </svg>
          </button>

          <div
            v-if="openMenuId === item.threadId"
            class="agui-history-menu"
            role="menu"
            @click.stop
          >
            <button type="button" class="agui-history-menu-item" role="menuitem" @click="onMenuPin(item)">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6z" />
                <line x1="12" y1="15" x2="12" y2="21" />
              </svg>
              <span>{{ item.pinned ? "取消置顶" : "置顶" }}</span>
            </button>
            <button
              type="button"
              class="agui-history-menu-item agui-history-menu-danger"
              role="menuitem"
              @click="onMenuDelete(item)"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
              </svg>
              <span>删除</span>
            </button>
          </div>
        </article>

        <div v-if="actionError" class="agui-history-status agui-history-error">
          <span>{{ actionError }}</span>
        </div>
        <div v-if="loading" class="agui-history-status">加载中…</div>
        <div v-else-if="error" class="agui-history-status agui-history-error">
          <span>{{ error }}</span>
          <button type="button" class="agui-history-retry" @click="retry">重试</button>
        </div>
        <div v-else-if="items.length > 0 && !hasMore" class="agui-history-status">没有更多了</div>
      </div>
    </aside>

    <div v-if="confirmItem" class="agui-confirm-mask" @click.self="confirmItem = null">
      <div
        class="agui-confirm-dialog"
        role="alertdialog"
        aria-label="确认删除"
        @keydown.esc.stop="confirmItem = null"
      >
        <div class="agui-confirm-title">确认删除</div>
        <div class="agui-confirm-text">
          确定要删除「{{ confirmItem.title }}」吗？删除后不可恢复。
        </div>
        <div class="agui-confirm-actions">
          <button ref="cancelBtnEl" type="button" class="agui-confirm-cancel" @click="confirmItem = null">
            取消
          </button>
          <button
            type="button"
            class="agui-confirm-delete"
            :disabled="!!confirmItem._busy"
            @click="confirmDelete"
          >
            删除
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from "vue";
import { useHistory } from "../composables/useHistory.js";

const props = defineProps({
  open: { type: Boolean, default: false },
  config: { type: Object, required: true },
});

const emit = defineEmits(["close", "select"]);

const listEl = ref(null);
const cancelBtnEl = ref(null);
const openMenuId = ref(null);
const confirmItem = ref(null);

const {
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
} = useHistory(props.config);

watch(
  () => props.open,
  (open) => {
    openMenuId.value = null;
    confirmItem.value = null;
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

watch(confirmItem, (item) => {
  if (!item) return;
  nextTick(() => cancelBtnEl.value?.focus?.({ preventScroll: true }));
});

// 内容不足一屏时自动补下一页，保证始终可以继续加载
watch([loading, () => items.value.length], () => {
  if (!props.open || loading.value || error.value || !hasMore.value) return;
  nextTick(() => {
    const el = listEl.value;
    if (el && el.scrollHeight <= el.clientHeight && hasMore.value && !loading.value) loadMore();
  });
});

function onScroll() {
  openMenuId.value = null;
  const el = listEl.value;
  if (!el) return;
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) loadMore();
}

function toggleMenu(item) {
  openMenuId.value = openMenuId.value === item.threadId ? null : item.threadId;
}

// 点击卡片：进入该历史会话（菜单展开时先收起菜单）
async function onCardClick(item) {
  if (openMenuId.value) {
    openMenuId.value = null;
    return;
  }
  if (item._busy) return;
  const conversation = await loadConversation(item);
  if (conversation) emit("select", conversation);
}

function onMenuPin(item) {
  openMenuId.value = null;
  togglePin(item);
}

function onMenuDelete(item) {
  openMenuId.value = null;
  confirmItem.value = item;
}

async function confirmDelete() {
  const item = confirmItem.value;
  if (!item) return;
  await deleteItem(item);
  confirmItem.value = null;
}

function formatTime(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const d = new Date(value);
    const pad = (n) => String(n).padStart(2, "0");
    const short = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return d.getFullYear() === new Date().getFullYear() ? short : `${d.getFullYear()}-${short}`;
  }
  return String(value ?? "");
}
</script>
