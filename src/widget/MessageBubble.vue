<template>
  <div class="agui-msg" :class="classes">
    <span v-if="showTyping" class="agui-typing" aria-hidden="true"><i /><i /><i /></span>
    <template v-for="(segment, index) in segments" :key="index">
      <pre
        v-if="segment.type === 'code'"
        class="agui-code"
        :data-lang="segment.lang || null"
      ><code>{{ segment.content }}</code></pre>
      <span v-else class="agui-text">{{ segment.content }}</span>
    </template>
  </div>
</template>

<script setup>
import { computed } from "vue";
import { parseSegments } from "../utils/format-text.js";

const props = defineProps({
  message: { type: Object, required: true },
});

const segments = computed(() => parseSegments(props.message.content || ""));

const showTyping = computed(
  () => props.message.status === "streaming" && !props.message.content.trim(),
);

const classes = computed(() => ({
  "agui-msg-user": props.message.role === "user",
  "agui-msg-assistant": props.message.role !== "user",
  "agui-msg-error": props.message.status === "error",
  "agui-msg-muted": props.message.status === "aborted",
}));
</script>
