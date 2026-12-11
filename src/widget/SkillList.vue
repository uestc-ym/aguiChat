<template>
  <div v-if="skills.length" class="agui-skills" :data-disabled="disabled ? 'true' : 'false'">
    <button
      v-for="skill in skills"
      :key="skill.skillId"
      type="button"
      class="agui-skill"
      :title="skill.name"
      @click="select(skill)"
    >
      <img v-if="isImageIcon(skill.icon)" class="agui-skill-icon" :src="skill.icon" alt="" />
      <svg
        v-else-if="!skill.icon"
        class="agui-skill-icon"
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
        <path d="M13 2 4.1 12.6a1 1 0 0 0 .8 1.6H10l-1 7.8 8.9-10.6a1 1 0 0 0-.8-1.6H12l1-7.8z" />
      </svg>
      <span v-else class="agui-skill-icon agui-skill-emoji">{{ skill.icon }}</span>
      <span class="agui-skill-name">{{ skill.name }}</span>
    </button>
  </div>
</template>

<script setup>
import { skills } from "../skills.js";

const props = defineProps({
  disabled: { type: Boolean, default: false },
});

const emit = defineEmits(["select"]);

function isImageIcon(icon) {
  return typeof icon === "string" && /^(https?:|data:|\/)/i.test(icon);
}

function select(skill) {
  if (props.disabled) return;
  emit("select", skill);
}
</script>
