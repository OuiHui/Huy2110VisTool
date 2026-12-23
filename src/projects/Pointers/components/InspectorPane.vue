<script setup lang="ts">
import type {
  DiagnosticBanner,
  ExpressionRow,
  HazardMode,
  MemoryCell,
  ScenarioKey,
} from '../types';
import ExpressionTable from './ExpressionTable.vue';
import DerefEditor from './DerefEditor.vue';
import CellInspector from './CellInspector.vue';

defineProps<{
  cells: MemoryCell[];
  scenario: ScenarioKey;
  selectedCellId: string | null;
  expressionRows: ExpressionRow[];
  mutablePtrs: MemoryCell[];
  inspectedCell: MemoryCell | null;
  hazardMode?: HazardMode;
  diagMessage: DiagnosticBanner | null;
  resolveDerefTarget: (ptrId: string) => MemoryCell | null;
}>();

const emit = defineEmits<{
  (e: 'applyWrite', ptrId: string, val: number): void;
  (e: 'triggerHazard', mode: HazardMode): void;
}>();
</script>

<template>
  <section class="ptr-pane">
    <ExpressionTable :rows="expressionRows" />

    <DerefEditor
      :cells="cells"
      :scenario="scenario"
      :selected-cell-id="selectedCellId"
      :mutable-ptrs="mutablePtrs"
      :hazard-mode="hazardMode"
      :diag-message="diagMessage"
      :resolve-deref-target="resolveDerefTarget"
      @apply-write="(ptrId, val) => emit('applyWrite', ptrId, val)"
      @trigger-hazard="emit('triggerHazard', $event)"
    />

    <CellInspector :cells="cells" :inspected-cell="inspectedCell" />
  </section>
</template>
