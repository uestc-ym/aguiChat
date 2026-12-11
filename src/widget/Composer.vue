<template>
  <form class="agui-composer" @submit.prevent="onSubmit">
    <textarea
      ref="textareaEl"
      v-model="text"
      class="agui-input"
      rows="1"
      :placeholder="placeholder"
      aria-label="消息输入框"
      @input="autoResize"
      @compositionstart="composing = true"
      @compositionend="composing = false"
      @keydown="onKeydown"
    />
    <button
      type="submit"
      class="agui-send"
      :class="{ 'agui-stop': streaming }"
      :aria-label="streaming ? '停止生成' : '发送'"
      :disabled="!streaming && !text.trim()"
    >
      <svg
        v-if="streaming"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect x="6" y="6" width="12" height="12" rx="2" />
      </svg>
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
        <line x1="22" y1="2" x2="11" y2="13" />
        <polygon points="22 2 15 22 11 13 2 9 22 2" />
      </svg>
    </button>
  </form>
</template>

<script setup>
import { ref } from "vue";

const props = defineProps({
  streaming: { type: Boolean, default: false },
  placeholder: { type: String, default: "输入消息…" },
});

const emit = defineEmits(["send", "abort"]);

const text = ref("");
const composing = ref(false);
const textareaEl = ref(null);

function onSubmit() {
  if (props.streaming) {
    emit("abort");
    return;
  }
  submit();
}

function submit() {
  const content = text.value.trim();
  if (!content) return;
  emit("send", content);
  text.value = "";
  autoResize();
}

// 中文输入法组词中按 Enter 不发送（IME 守卫）
function onKeydown(event) {
  if (event.key !== "Enter" || event.shiftKey || composing.value || event.isComposing) return;
  event.preventDefault();
  if (!props.streaming) submit();
}

function autoResize() {
  const el = textareaEl.value;
  if (!el) return;
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 120) + "px";
}
</script>
