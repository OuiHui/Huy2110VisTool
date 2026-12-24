<script setup lang="ts">
import { ref } from 'vue';
import CallingConventionAssembly from './components/CallingConventionAssembly.vue';
import CallingConventionControls from './components/CallingConventionControls.vue';
import CallingConventionGuide from './components/CallingConventionGuide.vue';
import CallingConventionStackFrame from './components/CallingConventionStackFrame.vue';
import { useCallingConvention } from './useCallingConvention.ts';
import './style.css';

const {
  examples,
  steps,
  selectedExampleId,
  selectedExample,
  instrIndex,
  blockIndex,
  totalInstrs,
  activeLineAddr,
  currentActor,
  callerAsm,
  calleeAsm,
  calleeName,
  returnAddr,
  current,
  registerChanged,
  instrNext,
  instrPrev,
  blockNext,
  blockPrev,
  reset
} = useCallingConvention();

const guideCollapsed = ref(false);
</script>

<template>
  <div class="cc-shell">
    <header class="cc-topbar">
      <div class="cc-topbar-left">
        <div class="cc-title-group">
          <h1 class="cc-title">LC-3 Calling Convention</h1>
          <span class="cc-title-sep" aria-hidden="true">/</span>
          <label class="cc-example-picker">
            <span class="cc-sr-only">Example program</span>
            <Select
              v-model="selectedExampleId"
              :options="examples"
              optionLabel="name"
              optionValue="id"
              class="cc-example-select"
              overlayClass="cc-select-overlay"
            />
          </label>
        </div>
      </div>

      <div class="cc-topbar-right">
        <span class="cc-topbar-status">
          Step <span class="cc-mono">{{ blockIndex }}/{{ steps.length - 1 }}</span>
          <template v-if="activeLineAddr">
            <span class="cc-status-dot" aria-hidden="true">·</span>
            <span class="cc-mono cc-status-addr">{{ activeLineAddr }}</span>
          </template>
        </span>
        <button
          type="button"
          class="cc-btn cc-btn-quiet"
          @click="guideCollapsed = !guideCollapsed"
          :aria-expanded="!guideCollapsed"
        >
          <span>{{ guideCollapsed ? 'Show Steps' : 'Hide Steps' }}</span>
          <mdi-chevron-up
            class="cc-guide-chevron"
            :class="{ 'is-collapsed': guideCollapsed }"
          />
        </button>
        <span class="cc-kbd-hint" aria-label="Use left and right arrow keys to step">
          <kbd class="cc-kbd">&larr;</kbd>
          <kbd class="cc-kbd">&rarr;</kbd>
          <span class="cc-kbd-label">step</span>
        </span>
      </div>
    </header>

    <main class="cc-workbench">
      <section class="cc-pane cc-pane-controls" aria-label="Source and controls">
        <CallingConventionControls
          :selectedExample="selectedExample"
          :instrIndex="instrIndex"
          :blockIndex="blockIndex"
          :totalInstrs="totalInstrs"
          :activeLineAddr="activeLineAddr"
          :steps="steps"
          :currentActor="currentActor"
          :current="current"
          :registerChanged="registerChanged"
          @update:instrIndex="instrIndex = $event"
          @instrPrev="instrPrev"
          @instrNext="instrNext"
          @blockPrev="blockPrev"
          @blockNext="blockNext"
          @reset="reset"
        />
      </section>

      <section class="cc-pane cc-pane-stack" aria-label="Stack frame diagram">
        <CallingConventionStackFrame
          :selectedExample="selectedExample"
          :blockIndex="blockIndex"
          :returnAddr="returnAddr"
          :current="current"
        />
      </section>

      <section class="cc-pane cc-pane-code" aria-label="Protocol steps and assembly">
        <CallingConventionGuide
          :blockIndex="blockIndex"
          :collapsed="guideCollapsed"
          @toggle="guideCollapsed = !guideCollapsed"
        />
        <CallingConventionAssembly
          :blockIndex="blockIndex"
          :activeLineAddr="activeLineAddr"
          :currentActor="currentActor"
          :callerAsm="callerAsm"
          :calleeAsm="calleeAsm"
          :calleeName="calleeName"
        />
      </section>
    </main>
  </div>
</template>
