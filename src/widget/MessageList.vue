<template>
  <div
    ref="listEl"
    class="agui-messages"
    role="log"
    aria-live="polite"
    aria-relevant="additions text"
  >
    <MessageBubble
      v-if="showWelcome && welcome"
      :message="{ id: 'welcome', role: 'assistant', content: welcome, status: 'done' }"
    />
    <MessageBubble v-for="message in messages" :key="message.id" :message="message" />
    <div v-if="showTyping" class="agui-msg agui-msg-assistant">
      <span class="agui-typing" aria-hidden="true"><i /><i /><i /></span>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watchEffect } from "vue";
import MessageBubble from "./MessageBubble.vue";

const props = defineProps({
  messages: { type: Array, required: true },
  streaming: { type: Boolean, default: false },
  welcome: { type: String, default: "" },
  showWelcome: { type: Boolean, default: false },
});

const listEl = ref(null);

// 请求进行中但还没有任何 assistant 文本消息时，显示独立的 typing 气泡
const showTyping = computed(
  () => props.streaming && !props.messages.some((m) => m.status === "streaming"),
);

function isNearBottom() {
  const el = listEl.value;
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight < 80;
}

function scrollToBottom() {
  const el = listEl.value;
  if (el) el.scrollTop = el.scrollHeight;
}

watchEffect(() => {
  void props.messages.length;
  void props.streaming;
  const last = props.messages[props.messages.length - 1];
  void last?.content;

  const stick = last?.role === "user" || isNearBottom();
  if (stick) nextTick(scrollToBottom);
});

onMounted(scrollToBottom);
</script>
