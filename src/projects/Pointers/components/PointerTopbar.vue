<script setup lang="ts">
import type { ScenarioKey, ScenarioTab } from '../types';

defineProps<{
  tabs: ScenarioTab[];
  scenario: ScenarioKey;
}>();

const emit = defineEmits<{
  (e: 'selectScenario', key: ScenarioKey): void;
}>();
</script>

<template>
  <header class="ptr-topbar">
    <div class="ptr-topbar-left">
      <div class="ptr-brand">
        <span class="ptr-brand-accent">PTR</span>
        <span class="ptr-brand-sep">//</span>
        <span>Memory Inspector</span>
      </div>
      <nav class="ptr-tabs" aria-label="Pointer Scenarios">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="['ptr-tab-btn', { active: scenario === tab.key }]"
          @click="emit('selectScenario', tab.key)"
        >
          {{ tab.label }}
        </button>
      </nav>
    </div>
    <div
      class="ptr-kbd-hint"
      :style="{ visibility: scenario === 'sandbox' ? 'hidden' : 'visible' }"
    >
      ← / → to step
    </div>
  </header>
</template>
