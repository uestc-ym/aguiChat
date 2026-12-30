<template>
  <section
    ref="panelEl"
    class="agui-panel"
    role="dialog"
    :aria-label="config.title"
    :style="panelStyle"
    @keydown.esc="onEscape"
  >
    <header class="agui-header" @pointerdown="onHeaderPointerDown">
      <span v-if="logoSrc" class="agui-logo">
        <img :src="logoSrc" :alt="logoAlt" draggable="false" />
      </span>
      <div class="agui-header-text">
        <div class="agui-title">{{ config.title }}</div>
        <div class="agui-subtitle">{{ config.subtitle }}</div>
      </div>
      <div class="agui-actions">
        <button
          type="button"
          class="agui-new"
          aria-label="新事项"
          title="新事项"
          @click="$emit('new-conversation')"
        >
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>新事项</span>
        </button>
        <button
          v-if="config.historyUrl"
          type="button"
          class="agui-history-btn"
          aria-label="已办事项"
          title="已办事项"
          @click="historyOpen = true"
        >
          <svg
            viewBox="0 0 24 24"
            width="15"
            height="15"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15.5 14" />
          </svg>
          <span>已办事项</span>
        </button>
        <button
          type="button"
          class="agui-icon-btn"
          :aria-label="fullscreen ? '退出全屏' : '全屏'"
          :title="fullscreen ? '退出全屏' : '全屏'"
          @click="toggleFullscreen"
        >
          <svg
            v-if="fullscreen"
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
            <path d="M8 3v3a2 2 0 0 1-2 2H3" />
            <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
            <path d="M3 16h3a2 2 0 0 1 2 2v3" />
            <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
          </svg>
          <svg
            v-else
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
            <path d="M8 3H5a2 2 0 0 0-2 2v3" />
            <path d="M16 3h3a2 2 0 0 1 2 2v3" />
            <path d="M8 21H5a2 2 0 0 1-2-2v-3" />
            <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </button>
        <button
          type="button"
          class="agui-close"
          aria-label="关闭聊天"
          @click="$emit('close')"
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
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
      </div>
    </header>

    <MessageList
      :messages="messages"
      :streaming="streaming"
      :welcome="config.welcomeMessage"
      :show-welcome="showWelcome"
    />

    <div class="agui-footer">
      <SkillList :skills="config.skills" @select="onSkillSelect" />
      <Composer
        ref="composerEl"
        :skills="config.skills"
        :streaming="streaming"
        :placeholder="config.placeholder"
        @send="onSend"
        @abort="$emit('abort')"
      />
    </div>

    <HistoryDrawer
      v-if="config.historyUrl"
      :open="historyOpen"
      :config="config"
      @close="historyOpen = false"
      @select="onHistorySelect"
    />

    <div
      v-if="!fullscreen"
      class="agui-resize"
      @pointerdown.stop="onResizePointerDown"
    ></div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, ref } from "vue";
import MessageList from "./MessageList.vue";
import SkillList from "./SkillList.vue";
import Composer from "./Composer.vue";
import HistoryDrawer from "./HistoryDrawer.vue";
import { logoSrc, logoAlt } from "../utils/logo.js";

const props = defineProps({
  config: { type: Object, required: true },
  messages: { type: Array, required: true },
  streaming: { type: Boolean, default: false },
  showWelcome: { type: Boolean, default: false },
});

const emit = defineEmits([
  "close",
  "send",
  "abort",
  "new-conversation",
  "open-conversation",
]);

const composerEl = ref(null);

// 点击技能卡：在输入框插入 @skill名称 前缀，由用户继续补充后发送
function onSkillSelect(skill) {
  composerEl.value?.insertSkill(skill);
}

function onSend(text, options) {
  emit("send", text, options);
}

// 点击已办事项卡片：关闭抽屉并进入该历史会话
function onHistorySelect(conversation) {
  historyOpen.value = false;
  emit("open-conversation", conversation);
}

const MIN_WIDTH = 300;
const MIN_HEIGHT = 360;

const panelEl = ref(null);
const historyOpen = ref(false);
const fullscreen = ref(false);
const geometry = ref(null);

// 全屏或用户拖拽/缩放后，用内联样式接管面板几何；否则交给 CSS 默认规则
const panelStyle = computed(() => {
  if (fullscreen.value) {
    return {
      left: "0px",
      top: "0px",
      right: "auto",
      bottom: "auto",
      width: "100%",
      height: "100%",
      maxHeight: "none",
      borderRadius: "0",
    };
  }
  const g = geometry.value;
  if (!g) return undefined;
  return {
    left: g.left + "px",
    top: g.top + "px",
    right: "auto",
    bottom: "auto",
    width: g.width + "px",
    height: g.height + "px",
    maxHeight: "none",
  };
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function materializeGeometry() {
  if (geometry.value) return geometry.value;
  const rect = panelEl.value.getBoundingClientRect();
  geometry.value = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
  return geometry.value;
}

let detachPointer = null;

function trackPointer(onMove) {
  detachPointer?.();
  const move = (event) => onMove(event);
  const end = () => {
    detachPointer?.();
    detachPointer = null;
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  detachPointer = () => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
  };
}

// 拖拽标题栏移动窗口
function onHeaderPointerDown(event) {
  if (fullscreen.value || event.button !== 0) return;
  if (event.target?.closest?.("button")) return;
  event.preventDefault();
  const start = { ...materializeGeometry() };
  const originX = event.clientX;
  const originY = event.clientY;
  trackPointer((e) => {
    const maxLeft = Math.max(0, window.innerWidth - start.width);
    const maxTop = Math.max(0, window.innerHeight - start.height);
    geometry.value = {
      left: clamp(start.left + (e.clientX - originX), 0, maxLeft),
      top: clamp(start.top + (e.clientY - originY), 0, maxTop),
      width: start.width,
      height: start.height,
    };
  });
}

// 拖拽右下角手柄缩放窗口
function onResizePointerDown(event) {
  if (fullscreen.value || event.button !== 0) return;
  event.preventDefault();
  const start = { ...materializeGeometry() };
  const originX = event.clientX;
  const originY = event.clientY;
  trackPointer((e) => {
    const maxWidth = Math.max(MIN_WIDTH, window.innerWidth - start.left);
    const maxHeight = Math.max(MIN_HEIGHT, window.innerHeight - start.top);
    geometry.value = {
      left: start.left,
      top: start.top,
      width: clamp(start.width + (e.clientX - originX), MIN_WIDTH, maxWidth),
      height: clamp(
        start.height + (e.clientY - originY),
        MIN_HEIGHT,
        maxHeight
      ),
    };
  });
}

function toggleFullscreen() {
  fullscreen.value = !fullscreen.value;
}

// ESC 优先级：历史抽屉 > 全屏 > 关闭面板（关闭由外层 WidgetApp 处理）
function onEscape(event) {
  if (historyOpen.value) {
    event.stopPropagation();
    historyOpen.value = false;
    return;
  }
  if (fullscreen.value) {
    event.stopPropagation();
    fullscreen.value = false;
  }
}

onBeforeUnmount(() => {
  detachPointer?.();
  detachPointer = null;
});
</script>
