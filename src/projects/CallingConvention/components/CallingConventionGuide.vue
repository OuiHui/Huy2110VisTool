<script setup lang="ts">
import { computed, ref, watch } from 'vue';

const props = defineProps<{
  blockIndex: number;
  collapsed: boolean;
}>();

defineEmits<{
  toggle: [];
}>();

interface GuideStep {
  num: number;
  text: string;
  actor: 'caller' | 'callee';
}

const buildupSteps: GuideStep[] = [
  { num: 1, text: 'Push args right-to-left', actor: 'caller' },
  { num: 2, text: 'JSR/JSRR to callee', actor: 'caller' },
  { num: 3, text: 'Reserve return slot', actor: 'callee' },
  { num: 4, text: 'Save return addr (R7)', actor: 'callee' },
  { num: 5, text: 'Save old FP (R5)', actor: 'callee' },
  { num: 6, text: 'Set R5 to first local', actor: 'callee' },
  { num: 7, text: 'Allocate locals', actor: 'callee' },
  { num: 8, text: 'Save used registers', actor: 'callee' }
];

const teardownSteps: GuideStep[] = [
  { num: 9, text: 'Run body / store result', actor: 'callee' },
  { num: 10, text: 'Restore saved registers', actor: 'callee' },
  { num: 11, text: 'Pop local variables', actor: 'callee' },
  { num: 12, text: 'Restore old R5', actor: 'callee' },
  { num: 13, text: 'Restore old R7', actor: 'callee' },
  { num: 14, text: 'RET', actor: 'callee' },
  { num: 15, text: 'Load & pop return val', actor: 'caller' },
  { num: 16, text: 'Pop arguments', actor: 'caller' }
];

type Phase = 'buildup' | 'teardown';
const activePhase = ref<Phase>('buildup');

// Automatically switch to the phase that contains the current blockIndex
watch(
  () => props.blockIndex,
  (idx) => {
    activePhase.value = idx >= 9 ? 'teardown' : 'buildup';
  }
);

const leftCol = computed(() =>
  activePhase.value === 'buildup' ? buildupSteps.slice(0, 4) : teardownSteps.slice(0, 4)
);
const rightCol = computed(() =>
  activePhase.value === 'buildup' ? buildupSteps.slice(4) : teardownSteps.slice(4)
);
</script>

<template>
  <div class="cc-guide">
    <div class="cc-pane-header cc-guide-bar">
      <div class="cc-guide-bar-left">
        <span>Protocol Checklist</span>
        <div class="cc-phase-tabs" role="tablist" aria-label="Calling convention phase">
          <button
            type="button"
            role="tab"
            class="cc-phase-tab"
            :class="{ active: activePhase === 'buildup' }"
            :aria-selected="activePhase === 'buildup'"
            @click="activePhase = 'buildup'"
          >
            Buildup <span class="cc-mono">1&ndash;8</span>
          </button>
          <button
            type="button"
            role="tab"
            class="cc-phase-tab"
            :class="{ active: activePhase === 'teardown' }"
            :aria-selected="activePhase === 'teardown'"
            @click="activePhase = 'teardown'"
          >
            Teardown <span class="cc-mono">9&ndash;16</span>
          </button>
        </div>
      </div>

      <button
        type="button"
        class="cc-guide-icon-btn"
        @click="$emit('toggle')"
        :aria-expanded="!collapsed"
        :title="collapsed ? 'Expand checklist' : 'Collapse checklist'"
      >
        <mdi-chevron-up
          class="cc-guide-chevron"
          :class="{ 'is-collapsed': collapsed }"
        />
      </button>
    </div>

    <div
      class="cc-guide-collapse"
      :class="{ 'is-collapsed': collapsed }"
      :aria-hidden="collapsed"
    >
      <div class="cc-guide-collapse-inner">
        <div class="cc-guide-grid-compact">
          <ol class="cc-guide-list">
            <li
              v-for="s in leftCol"
              :key="s.num"
              class="cc-guide-item"
              :class="[
                s.actor,
                {
                  active: blockIndex === s.num,
                  done: blockIndex > s.num
                }
              ]"
            >
              <span class="cc-guide-num cc-mono">{{ String(s.num).padStart(2, '0') }}</span>
              <span class="cc-guide-text">{{ s.text }}</span>
              <span class="cc-guide-actor">{{ s.actor }}</span>
            </li>
          </ol>

          <ol class="cc-guide-list">
            <li
              v-for="s in rightCol"
              :key="s.num"
              class="cc-guide-item"
              :class="[
                s.actor,
                {
                  active: blockIndex === s.num,
                  done: blockIndex > s.num
                }
              ]"
            >
              <span class="cc-guide-num cc-mono">{{ String(s.num).padStart(2, '0') }}</span>
              <span class="cc-guide-text">{{ s.text }}</span>
              <span class="cc-guide-actor">{{ s.actor }}</span>
            </li>
          </ol>
        </div>
      </div>
    </div>
  </div>
</template>
