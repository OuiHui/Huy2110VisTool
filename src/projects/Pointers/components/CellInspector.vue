<script setup lang="ts">
import { computed } from 'vue';
import type { MemoryCell } from '../types';
import { findTargetCell, formatHex, getIncomingPointers } from '../memoryGraph';

const props = defineProps<{
  cells: MemoryCell[];
  inspectedCell: MemoryCell | null;
}>();

const incomingPtrsText = computed(() => {
  if (!props.inspectedCell) return 'none (0)';
  const incoming = getIncomingPointers(props.cells, props.inspectedCell);
  return incoming.length ? incoming.map((p) => p.name).join(', ') : 'none (0)';
});

const outgoingTargetInfo = computed(() => {
  const cell = props.inspectedCell;
  if (!cell || !cell.isPointer) return null;
  if (cell.value === 0) return { text: 'NULL (0x0000)', isError: true };

  const target = findTargetCell(props.cells, cell.value);
  if (!target) return { text: 'UNMAPPED', isError: true };
  if (target.freed) return { text: `FREED (${target.name})`, isError: true };
  return { text: `${target.name} (${formatHex(target.address)})`, isError: false };
});
</script>

<template>
  <div class="ptr-right-section" style="flex: 1; min-height: 0;">
    <div class="ptr-pane-header">
      <span>Cell Inspector</span>
      <span class="ptr-pane-header-meta">{{ inspectedCell ? formatHex(inspectedCell.address) : '' }}</span>
    </div>
    <div class="ptr-inspector-body">
      <div v-if="!inspectedCell" style="color: var(--text-muted);">
        Select a cell to inspect.
      </div>
      <div v-else class="ptr-kv-grid">
        <span class="ptr-kv-key">Variable</span>
        <span class="ptr-kv-val">{{ inspectedCell.name }}</span>

        <span class="ptr-kv-key">Address</span>
        <span class="ptr-kv-val" style="color: var(--blue);">{{ formatHex(inspectedCell.address) }}</span>

        <span class="ptr-kv-key">Region</span>
        <span class="ptr-kv-val">{{ inspectedCell.region.toUpperCase() }}</span>

        <span class="ptr-kv-key">Type</span>
        <span class="ptr-kv-val">{{ inspectedCell.type }}</span>

        <span class="ptr-kv-key">sizeof</span>
        <span class="ptr-kv-val">{{ inspectedCell.size }} bytes</span>

        <span class="ptr-kv-key">Value</span>
        <span class="ptr-kv-val" style="color: var(--amber);">
          {{ inspectedCell.isPointer ? formatHex(inspectedCell.value) : inspectedCell.value }}
        </span>

        <template v-if="outgoingTargetInfo">
          <span class="ptr-kv-key">Target</span>
          <span
            class="ptr-kv-val"
            :style="outgoingTargetInfo.isError ? 'color: var(--crimson);' : undefined"
          >
            {{ outgoingTargetInfo.text }}
          </span>
        </template>

        <span class="ptr-kv-key">Incoming Ptrs</span>
        <span class="ptr-kv-val">{{ incomingPtrsText }}</span>
      </div>
    </div>
  </div>
</template>
