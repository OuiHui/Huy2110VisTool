<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue';
import { SCENARIO_TABS } from './data';
import { usePointerInspector } from './usePointerInspector';
import PointerTopbar from './components/PointerTopbar.vue';
import StepperPane from './components/StepperPane.vue';
import SandboxPane from './components/SandboxPane.vue';
import MemoryGridPane from './components/MemoryGridPane.vue';
import InspectorPane from './components/InspectorPane.vue';
import './style.css';

const {
  scenario,
  step,
  cells,
  selectedCellId,
  hoveredCellId,
  diagMessage,
  animTick,
  sandbox,
  currentScenario,
  currentStepData,
  tracedIds,
  inspectedCell,
  expressionRows,
  mutablePtrs,
  loadScenario,
  prevStep,
  nextStep,
  resetScenario,
  resolveDerefTarget,
  applyDerefWrite,
  triggerHazard,
  sandboxAddInt,
  sandboxAddHeap,
  sandboxAddPtr,
  sandboxReassign,
  sandboxFree,
  sandboxRunStatement,
  sandboxUpdateStatement,
  sandboxDeleteStatement,
  sandboxUndo,
  sandboxReset,
} = usePointerInspector();

function handleKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
    return;
  }
  if (scenario.value === 'sandbox') return;
  if (e.key === 'ArrowRight') {
    nextStep();
  } else if (e.key === 'ArrowLeft') {
    prevStep();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="ptr-app-shell">
    <PointerTopbar
      :tabs="SCENARIO_TABS"
      :scenario="scenario"
      @select-scenario="loadScenario($event, 0)"
    />

    <!-- 3-COLUMN WORKBENCH -->
    <div class="ptr-workbench">
      <!-- LEFT COLUMN: CODE & STEPPER (OR SANDBOX) -->
      <section class="ptr-pane">
        <div class="ptr-pane-header">
          <span>{{ scenario === 'sandbox' ? 'Sandbox Controls & C Log' : 'C Source & Stepper' }}</span>
          <span class="ptr-pane-header-meta">4B int / 8B ptr</span>
        </div>

        <StepperPane
          v-if="scenario !== 'sandbox' && currentScenario && currentStepData"
          :scenario-def="currentScenario"
          :step="step"
          :step-data="currentStepData"
          @select-step="loadScenario(scenario, $event)"
          @prev="prevStep"
          @next="nextStep"
          @reset="resetScenario"
        />

        <SandboxPane
          v-else
          :sandbox="sandbox"
          :selected-cell-id="selectedCellId"
          @add-int="sandboxAddInt"
          @add-heap="sandboxAddHeap"
          @add-ptr="sandboxAddPtr"
          @reassign="sandboxReassign"
          @free="sandboxFree"
          @run-statement="sandboxRunStatement"
          @update-statement="sandboxUpdateStatement"
          @delete-statement="sandboxDeleteStatement"
          @undo="sandboxUndo"
          @reset="sandboxReset"
        />
      </section>

      <!-- CENTER COLUMN: MEMORY GRID + SVG OVERLAY -->
      <MemoryGridPane
        :cells="cells"
        :scenario="scenario"
        :selected-cell-id="selectedCellId"
        :hovered-cell-id="hoveredCellId"
        :traced-ids="tracedIds"
        :anim-tick="animTick"
        @select-cell="selectedCellId = $event"
        @hover-cell="hoveredCellId = $event"
      />

      <!-- RIGHT COLUMN: INSPECTOR & LIVE DEREFERENCE -->
      <InspectorPane
        :cells="cells"
        :scenario="scenario"
        :selected-cell-id="selectedCellId"
        :expression-rows="expressionRows"
        :mutable-ptrs="mutablePtrs"
        :inspected-cell="inspectedCell"
        :hazard-mode="currentStepData?.hazardMode"
        :diag-message="diagMessage"
        :resolve-deref-target="resolveDerefTarget"
        @apply-write="applyDerefWrite"
        @trigger-hazard="triggerHazard"
      />
    </div>
  </div>
</template>
