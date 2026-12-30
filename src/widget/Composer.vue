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
import { nextTick, ref } from "vue";

const props = defineProps({
  streaming: { type: Boolean, default: false },
  placeholder: { type: String, default: "输入消息…" },
  skills: { type: Array, default: () => [] },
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

// 查找文本开头匹配的技能（优先匹配更长的名称）
function matchSkillPrefix(value) {
  const trimmed = value.replace(/^\s+/, "");
  const sorted = [...props.skills].sort((a, b) => b.name.length - a.name.length);
  for (const skill of sorted) {
    const prefix = "@" + skill.name;
    if (
      trimmed.startsWith(prefix) &&
      (trimmed.length === prefix.length || /\s/.test(trimmed[prefix.length]))
    ) {
      return { skill, prefix };
    }
  }
  return null;
}

function submit() {
  const content = text.value.trim();
  if (!content) return;
  const match = matchSkillPrefix(content);
  if (match) emit("send", content, { skillId: match.skill.skillId });
  else emit("send", content);
  text.value = "";
  autoResize();
}

// 点击技能卡：输入框展示 @skill名称，光标停在后面方便继续追加输入
function insertSkill(skill) {
  const current = text.value.replace(/^\s+/, "");
  const existing = matchSkillPrefix(current);
  const rest = existing ? current.slice(existing.prefix.length).replace(/^\s+/, "") : current;
  const prefix = "@" + skill.name + " ";
  text.value = prefix + rest;
  nextTick(() => {
    autoResize();
    const el = textareaEl.value;
    if (!el) return;
    el.focus({ preventScroll: true });
    const caret = rest ? text.value.length : prefix.length;
    el.setSelectionRange(caret, caret);
  });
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

defineExpose({ insertSkill });
</script>
