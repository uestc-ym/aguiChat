<template>
  <div
    ref="rootEl"
    class="agui-root"
    :data-position="position"
    :data-open="ui.open ? 'true' : 'false'"
    @keydown.esc.stop="closePanel"
  >
    <button
      type="button"
      class="agui-launcher"
      :class="{ 'has-image': !!bubbleSrc }"
      aria-label="打开聊天"
      :aria-expanded="ui.open ? 'true' : 'false'"
      @click="openPanel"
    >
      <img
        v-if="bubbleSrc"
        class="agui-launcher-img"
        :src="bubbleSrc"
        alt=""
        aria-hidden="true"
        draggable="false"
      />
      <svg
        v-else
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
        <path
          d="M21 11.5a8.4 8.4 0 0 1-8.4 8.4 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.4 8.4 0 0 1 12.4 3.1a8.4 8.4 0 0 1 8.6 8.4z"
        />
      </svg>
    </button>

    <ChatPanel
      :config="config"
      :messages="messages"
      :streaming="streaming"
      :show-welcome="showWelcome"
      @close="closePanel"
      @send="chat.send"
      @abort="chat.abort"
      @new-conversation="chat.clearHistory"
      @open-conversation="onOpenConversation"
    />
  </div>
</template>

<script setup>
import { nextTick, ref, watch } from "vue";
import ChatPanel from "./ChatPanel.vue";
import { bubbleSrc } from "../utils/bubble.js";

const props = defineProps({
  config: { type: Object, required: true },
  chat: { type: Object, required: true },
  ui: { type: Object, required: true },
});

const rootEl = ref(null);
const position = props.config.position === "bottom-left" ? "left" : "right";
const messages = props.chat.messages;
const streaming = props.chat.streaming;
const showWelcome = props.chat.showWelcome;

function openPanel() {
  props.ui.open = true;
}

function closePanel() {
  props.ui.open = false;
}

// 进入历史会话并续接对话
function onOpenConversation(conversation) {
  props.chat.openConversation(conversation.threadId, conversation.messages);
}

watch(
  () => props.ui.open,
  (open) => {
    nextTick(() => {
      const root = rootEl.value;
      if (!root) return;
      const target = open ? root.querySelector(".agui-input") : root.querySelector(".agui-launcher");
      target?.focus({ preventScroll: true });
    });
  },
);
</script>
