<script setup lang="ts">
import { computed } from 'vue';
import type { MemoryCell } from '../types';
import { formatHex, isDanglingPointer, isLeakedHeapCell } from '../memoryGraph';

const props = defineProps<{
  cell: MemoryCell;
  allCells: MemoryCell[];
  selected: boolean;
  traced: boolean;
  dimmed: boolean;
}>();

const emit = defineEmits<{
  (e: 'select', id: string): void;
  (e: 'hover', id: string | null): void;
}>();

const dangling = computed(() => isDanglingPointer(props.allCells, props.cell));
const leaked = computed(() => isLeakedHeapCell(props.allCells, props.cell));

const typeClass = computed(() => {
  if (props.cell.freed) return 'status-freed';
  if (leaked.value) return 'status-leak';
  if (props.cell.region === 'heap') return 'type-heap';
  return props.cell.isPointer ? 'type-ptr' : 'type-stack';
});

const valueText = computed(() => {
  if (props.cell.isPointer) return props.cell.value === 0 ? '0x0000' : formatHex(props.cell.value);
  return String(props.cell.value);
});

const valueClass = computed(() => {
  if (props.cell.freed) return 'val-freed';
  if (props.cell.isPointer) return props.cell.value === 0 ? 'val-null' : 'val-ptr';
  return props.cell.region === 'heap' ? 'val-heap' : 'val-int';
});
</script>

<template>
  <div
    :class="[
      'ptr-mem-cell',
      typeClass,
      {
        selected,
        traced,
        dimmed,
        'just-changed': cell.changed,
      },
    ]"
    @click="emit('select', cell.id)"
    @mouseenter="emit('hover', cell.id)"
    @mouseleave="emit('hover', null)"
  >
    <div class="ptr-cell-main">
      <span class="ptr-cell-addr">{{ formatHex(cell.address) }}</span>
      <div class="ptr-cell-meta">
        <span class="ptr-cell-name">{{ cell.name }}</span>
        <span class="ptr-cell-type">{{ cell.type }}</span>
        <span v-if="cell.freed" class="ptr-tag ptr-tag-crimson">FREED</span>
        <span v-if="dangling" class="ptr-tag ptr-tag-crimson">DANGLING</span>
        <span v-if="leaked" class="ptr-tag ptr-tag-amber">UNREACHABLE (LEAK)</span>
        <span v-if="cell.isPointer && cell.value === 0" class="ptr-tag ptr-tag-crimson">NULL</span>
      </div>
      <span :class="['ptr-cell-value', valueClass]">{{ valueText }}</span>
    </div>
  </div>
</template>
