<template>
  <section class="agui-panel" role="dialog" :aria-label="config.title">
    <header class="agui-header">
      <div class="agui-header-text">
        <div class="agui-title">{{ config.title }}</div>
        <div class="agui-subtitle">{{ config.subtitle }}</div>
      </div>
      <div class="agui-actions">
        <button
          type="button"
          class="agui-new"
          aria-label="开始新对话"
          title="开始新对话"
          @click="$emit('new-conversation')"
        >
          <svg
            viewBox="0 0 24 24"
            width="16"
            height="16"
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
          <span>新对话</span>
        </button>
        <button type="button" class="agui-close" aria-label="关闭聊天" @click="$emit('close')">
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
      <SkillList :disabled="streaming" @select="onSkillSelect" />
      <Composer
        :streaming="streaming"
        :placeholder="config.placeholder"
        @send="$emit('send', $event)"
        @abort="$emit('abort')"
      />
    </div>
  </section>
</template>

<script setup>
import MessageList from "./MessageList.vue";
import SkillList from "./SkillList.vue";
import Composer from "./Composer.vue";

defineProps({
  config: { type: Object, required: true },
  messages: { type: Array, required: true },
  streaming: { type: Boolean, default: false },
  showWelcome: { type: Boolean, default: false },
});

const emit = defineEmits(["close", "send", "abort", "new-conversation", "skill"]);

function onSkillSelect(skill) {
  emit("skill", skill);
}
</script>
