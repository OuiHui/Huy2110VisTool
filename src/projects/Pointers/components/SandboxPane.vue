<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { SandboxState } from '../types';
import { formatHex } from '../memoryGraph';
import CodeTokenLine from './CodeTokenLine.vue';

const props = defineProps<{
  sandbox: SandboxState;
}>();

const emit = defineEmits<{
  (e: 'addInt'): void;
  (e: 'addHeap'): void;
  (e: 'addPtr', targetId: string): void;
  (e: 'reassign', ptrId: string, dstId: string): void;
  (e: 'free', heapId: string): void;
  (e: 'reset'): void;
}>();

const ptrs = computed(() => props.sandbox.cells.filter((c) => c.isPointer));
const validTargets = computed(() => props.sandbox.cells.filter((c) => !c.freed));
const heapBlocks = computed(() => props.sandbox.cells.filter((c) => c.region === 'heap' && !c.freed));

const selectedPtrTarget = ref('');
const selectedReassignPtr = ref('');
const selectedReassignDst = ref('NULL');
const selectedFreeTarget = ref('');
const logEl = ref<HTMLElement | null>(null);

watch(
  validTargets,
  (list) => {
    if (!list.some((c) => c.id === selectedPtrTarget.value)) {
      selectedPtrTarget.value = list[0]?.id ?? '';
    }
    if (selectedReassignDst.value !== 'NULL' && !list.some((c) => c.id === selectedReassignDst.value)) {
      selectedReassignDst.value = 'NULL';
    }
  },
  { immediate: true }
);

watch(
  ptrs,
  (list) => {
    if (!list.some((p) => p.id === selectedReassignPtr.value)) {
      selectedReassignPtr.value = list[0]?.id ?? '';
    }
  },
  { immediate: true }
);

watch(
  heapBlocks,
  (list) => {
    if (!list.some((h) => h.id === selectedFreeTarget.value)) {
      selectedFreeTarget.value = list[0]?.id ?? '';
    }
  },
  { immediate: true }
);

watch(
  () => props.sandbox.log.length,
  async () => {
    await nextTick();
    if (logEl.value) {
      logEl.value.scrollTop = logEl.value.scrollHeight;
    }
  },
  { immediate: true }
);
</script>

<template>
  <div class="ptr-sandbox-panel">
    <div class="ptr-sandbox-controls">
      <div class="ptr-sandbox-row">
        <span class="ptr-sandbox-row-label">Alloc:</span>
        <button type="button" class="ptr-btn" @click="emit('addInt')">+ Stack int</button>
        <button type="button" class="ptr-btn ptr-btn-green" @click="emit('addHeap')">+ malloc(int)</button>
        <button type="button" class="ptr-btn" @click="emit('reset')">Reset</button>
      </div>

      <div class="ptr-sandbox-row">
        <span class="ptr-sandbox-row-label">New Ptr:</span>
        <select v-model="selectedPtrTarget" class="ptr-inline-select">
          <option v-if="!validTargets.length" value="">None</option>
          <option v-for="c in validTargets" :key="c.id" :value="c.id">
            {{ c.name }} ({{ formatHex(c.address) }})
          </option>
        </select>
        <button
          type="button"
          class="ptr-btn ptr-btn-blue"
          :disabled="!validTargets.length"
          @click="selectedPtrTarget && emit('addPtr', selectedPtrTarget)"
        >
          + int*
        </button>
      </div>

      <div class="ptr-sandbox-row">
        <span class="ptr-sandbox-row-label">Retarget:</span>
        <select v-model="selectedReassignPtr" class="ptr-inline-select">
          <option v-if="!ptrs.length" value="">None</option>
          <option v-for="p in ptrs" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
        <span style="color: var(--text-muted); font-family: var(--font-mono);">=</span>
        <select v-model="selectedReassignDst" class="ptr-inline-select">
          <option value="NULL">NULL (0x0000)</option>
          <option v-for="c in validTargets" :key="c.id" :value="c.id">
            {{ c.name }} ({{ formatHex(c.address) }})
          </option>
        </select>
        <button
          type="button"
          class="ptr-btn ptr-btn-amber"
          :disabled="!ptrs.length"
          @click="selectedReassignPtr && emit('reassign', selectedReassignPtr, selectedReassignDst)"
        >
          Set
        </button>
      </div>

      <div class="ptr-sandbox-row">
        <span class="ptr-sandbox-row-label">Heap:</span>
        <select v-model="selectedFreeTarget" class="ptr-inline-select">
          <option v-if="!heapBlocks.length" value="">No active heap</option>
          <option v-for="h in heapBlocks" :key="h.id" :value="h.id">
            {{ h.name }} ({{ formatHex(h.address) }})
          </option>
        </select>
        <button
          type="button"
          class="ptr-btn ptr-btn-crimson"
          :disabled="!heapBlocks.length"
          @click="selectedFreeTarget && emit('free', selectedFreeTarget)"
        >
          free()
        </button>
      </div>
    </div>

    <div ref="logEl" class="ptr-sandbox-log">
      <div v-for="(line, i) in sandbox.log" :key="i" class="ptr-sandbox-log-entry">
        <span class="ptr-log-num">{{ i + 1 }}</span>
        <CodeTokenLine :code="line" />
      </div>
    </div>
  </div>
</template>
