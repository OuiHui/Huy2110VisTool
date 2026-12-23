<script setup lang="ts">
import { ref, watch } from 'vue';
import type { DiagnosticBanner, HazardMode, MemoryCell, ScenarioKey } from '../types';

const props = defineProps<{
  cells: MemoryCell[];
  scenario: ScenarioKey;
  selectedCellId: string | null;
  mutablePtrs: MemoryCell[];
  hazardMode?: HazardMode;
  diagMessage: DiagnosticBanner | null;
  resolveDerefTarget: (ptrId: string) => MemoryCell | null;
}>();

const emit = defineEmits<{
  (e: 'applyWrite', ptrId: string, val: number): void;
  (e: 'triggerHazard', mode: HazardMode): void;
}>();

const selectedMutatePtrId = ref('');
const mutateVal = ref<number>(0);

watch(
  [() => props.mutablePtrs, () => props.selectedCellId, () => props.cells],
  ([ptrs]) => {
    if (!ptrs.length) {
      selectedMutatePtrId.value = '';
      return;
    }
    const preferred = ptrs.find((p) => p.id === props.selectedCellId) ?? ptrs[0];
    selectedMutatePtrId.value = preferred.id;
    const target = props.resolveDerefTarget(preferred.id);
    mutateVal.value = target ? target.value : 0;
  },
  { immediate: true, deep: true }
);

function handlePtrSelectChange() {
  if (!selectedMutatePtrId.value) return;
  const target = props.resolveDerefTarget(selectedMutatePtrId.value);
  if (target) mutateVal.value = target.value;
}

function handleApplyWrite() {
  if (!selectedMutatePtrId.value) return;
  const parsed = typeof mutateVal.value === 'number' ? mutateVal.value : parseInt(String(mutateVal.value), 10);
  if (Number.isNaN(parsed)) return;
  emit('applyWrite', selectedMutatePtrId.value, parsed);
}
</script>

<template>
  <div class="ptr-right-section">
    <div class="ptr-pane-header">
      <span>Direct Dereference Editor</span>
      <span class="ptr-pane-header-meta">Mutate via pointer</span>
    </div>
    <div class="ptr-deref-editor">
      <div v-if="!mutablePtrs.length" style="color: var(--text-muted); font-size: 11.5px;">
        No valid dereferenceable pointer active in this state.
      </div>
      <div v-else class="ptr-deref-row">
        <select
          v-model="selectedMutatePtrId"
          class="ptr-inline-select"
          @change="handlePtrSelectChange"
        >
          <option v-for="p in mutablePtrs" :key="p.id" :value="p.id">
            {{ p.type === 'int**' ? '**' : '*' }}{{ p.name }}
          </option>
        </select>
        <span style="color: var(--text-muted);">=</span>
        <input
          v-model.number="mutateVal"
          type="number"
          class="ptr-inline-input"
          @keydown.enter="handleApplyWrite"
        />
        <button type="button" class="ptr-btn ptr-btn-amber" @click="handleApplyWrite">Write</button>
      </div>
    </div>

    <div v-if="scenario === 'hazards' && hazardMode" class="ptr-hazard-box">
      <div class="ptr-hazard-actions">
        <button
          v-if="hazardMode === 'dangling'"
          type="button"
          class="ptr-btn ptr-btn-crimson"
          @click="emit('triggerHazard', 'dangling')"
        >
          Attempt *hp (Dangling Read/Write)
        </button>
        <button
          v-else
          type="button"
          class="ptr-btn ptr-btn-crimson"
          @click="emit('triggerHazard', 'null')"
        >
          Attempt *hp (NULL Dereference)
        </button>
      </div>
      <div v-if="diagMessage" class="ptr-diag-banner">
        <strong>{{ diagMessage.title }}</strong><br />
        {{ diagMessage.detail }}
      </div>
    </div>
  </div>
</template>
