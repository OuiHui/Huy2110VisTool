<script setup lang="ts">
import type { ScenarioDefinition, ScenarioStep } from '../types';
import CodeTokenLine from './CodeTokenLine.vue';

defineProps<{
  scenarioDef: ScenarioDefinition;
  step: number;
  stepData: ScenarioStep;
}>();

const emit = defineEmits<{
  (e: 'selectStep', idx: number): void;
  (e: 'prev'): void;
  (e: 'next'): void;
  (e: 'reset'): void;
}>();
</script>

<template>
  <div class="ptr-stepper-container">
    <div class="ptr-code-list">
      <div
        v-for="(line, idx) in scenarioDef.code"
        :key="idx"
        :class="['ptr-code-line', idx === step ? 'active' : idx < step ? 'executed' : 'pending']"
        @click="emit('selectStep', idx)"
      >
        <span class="ptr-line-num">{{ idx + 1 }}</span>
        <span class="ptr-code-text"><CodeTokenLine :code="line" /></span>
      </div>
    </div>

    <div class="ptr-step-bar">
      <div class="ptr-step-bar-group">
        <button type="button" class="ptr-btn" :disabled="step === 0" @click="emit('prev')">Prev</button>
        <span class="ptr-step-indicator">Step {{ step + 1 }} / {{ scenarioDef.steps.length }}</span>
        <button
          type="button"
          class="ptr-btn ptr-btn-amber"
          :disabled="step === scenarioDef.steps.length - 1"
          @click="emit('next')"
        >
          Next
        </button>
      </div>
      <button type="button" class="ptr-btn" @click="emit('reset')">Reset</button>
    </div>

    <div class="ptr-annotation-wrap">
      <div class="ptr-annotation-card">
        <div class="ptr-annotation-label">{{ stepData.label }}</div>
        <div class="ptr-annotation-code"><CodeTokenLine :code="stepData.codeNote" /></div>
        <div class="ptr-annotation-text">{{ stepData.explanation }}</div>
      </div>
      <div v-if="stepData.formula" class="ptr-formula-box">{{ stepData.formula }}</div>
    </div>
  </div>
</template>
