<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import type { SandboxState } from '../types';
import { findTargetCell, formatHex, getIncomingPointers } from '../memoryGraph';
import CodeTokenLine from './CodeTokenLine.vue';

const props = defineProps<{
  sandbox: SandboxState;
  selectedCellId: string | null;
}>();

const emit = defineEmits<{
  (e: 'addInt', value?: number): void;
  (e: 'addHeap', value?: number): void;
  (e: 'addPtr', targetId: string): void;
  (e: 'reassign', ptrId: string, dstId: string): void;
  (e: 'free', heapId: string): void;
  (e: 'runStatement', code: string): void;
  (e: 'updateStatement', index: number, code: string): void;
  (e: 'deleteStatement', index: number): void;
  (e: 'undo'): void;
  (e: 'reset'): void;
}>();

const ptrs = computed(() => props.sandbox.cells.filter((c) => c.isPointer));
const validTargets = computed(() => props.sandbox.cells.filter((c) => !c.freed));
const heapBlocks = computed(() => props.sandbox.cells.filter((c) => c.region === 'heap' && !c.freed));

const newIntVal = ref<number>(42);
const newHeapVal = ref<number>(25);
const selectedPtrTarget = ref('');
const selectedReassignPtr = ref('');
const selectedReassignDst = ref('NULL');
const selectedFreeTarget = ref('');
const logEl = ref<HTMLElement | null>(null);

const editingIndex = ref<number | null>(null);
const editingDraft = ref('');
const editInputEl = ref<HTMLInputElement | null>(null);
const customStatement = ref('');

const nextIntName = computed(() => `v${props.sandbox.intCount}`);
const nextHeapPtrName = computed(() => `hp${props.sandbox.heapCount}`);
const nextPtrName = computed(() => `p${props.sandbox.ptrCount}`);

const ptrTargetCell = computed(
  () => validTargets.value.find((c) => c.id === selectedPtrTarget.value) ?? null
);

const nextPtrDeclPreview = computed(() => {
  if (!ptrTargetCell.value) return 'int *p = &...';
  const stars = '*'.repeat((ptrTargetCell.value.type.match(/\*/g) ?? []).length + 1);
  return `int ${stars}${nextPtrName.value} = &${ptrTargetCell.value.name};`;
});

const reassignWarning = computed(() => {
  const ptr = ptrs.value.find((p) => p.id === selectedReassignPtr.value);
  if (!ptr || ptr.value === 0) return '';
  const currentTarget = findTargetCell(props.sandbox.cells, ptr.value);
  if (!currentTarget || currentTarget.region !== 'heap' || currentTarget.freed) return '';
  if (selectedReassignDst.value === currentTarget.id) return '';
  const refs = getIncomingPointers(props.sandbox.cells, currentTarget);
  if (refs.length === 1 && refs[0].id === ptr.id) {
    return `Note: moving ${ptr.name} away from ${currentTarget.name} will leak ${currentTarget.name}.`;
  }
  return '';
});

const freeHint = computed(() => {
  const h = heapBlocks.value.find((b) => b.id === selectedFreeTarget.value);
  if (!h) return '';
  const refs = getIncomingPointers(props.sandbox.cells, h);
  if (refs.length > 0) {
    return `Note: ${refs.map((r) => r.name).join(', ')} will become dangling until set to NULL.`;
  }
  return 'Unreachable heap block (already leaked).';
});

function heapOptionLabel(hId: string): string {
  const h = heapBlocks.value.find((b) => b.id === hId);
  if (!h) return '';
  const refs = getIncomingPointers(props.sandbox.cells, h);
  return refs.length ? `${refs[0].name} (${h.name})` : `${formatHex(h.address)} (${h.name})`;
}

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
  () => props.selectedCellId,
  (id) => {
    if (!id) return;
    const cell = props.sandbox.cells.find((c) => c.id === id);
    if (!cell) return;
    if (!cell.freed) {
      selectedPtrTarget.value = cell.id;
    }
    if (cell.isPointer) {
      selectedReassignPtr.value = cell.id;
      const dst = findTargetCell(props.sandbox.cells, cell.value);
      if (dst && dst.region === 'heap' && !dst.freed) {
        selectedFreeTarget.value = dst.id;
      }
    } else if (cell.region === 'heap' && !cell.freed) {
      selectedFreeTarget.value = cell.id;
    }
  }
);

watch(
  () => props.sandbox.entries.length,
  async (newLen, oldLen) => {
    if (editingIndex.value !== null && editingIndex.value >= newLen) {
      editingIndex.value = null;
    }
    if (oldLen !== undefined && newLen > oldLen) {
      await nextTick();
      if (logEl.value) {
        logEl.value.scrollTop = logEl.value.scrollHeight;
      }
    }
  }
);

function handleAddInt() {
  const val = typeof newIntVal.value === 'number' ? newIntVal.value : parseInt(String(newIntVal.value), 10);
  emit('addInt', Number.isNaN(val) ? 42 : val);
}

function handleAddHeap() {
  const val = typeof newHeapVal.value === 'number' ? newHeapVal.value : parseInt(String(newHeapVal.value), 10);
  emit('addHeap', Number.isNaN(val) ? (props.sandbox.heapCount + 1) * 25 : val);
  newHeapVal.value = (props.sandbox.heapCount + 2) * 25;
}

async function startEdit(index: number, currentCode: string) {
  editingIndex.value = index;
  editingDraft.value = currentCode;
  await nextTick();
  const input = Array.isArray(editInputEl.value) ? editInputEl.value[0] : editInputEl.value;
  input?.focus();
  input?.select();
}

function cancelEdit() {
  editingIndex.value = null;
  editingDraft.value = '';
}

function saveEdit(index: number) {
  const draft = editingDraft.value.trim();
  editingIndex.value = null;
  editingDraft.value = '';
  emit('updateStatement', index, draft);
}

function handleDelete(index: number) {
  if (editingIndex.value === index) {
    cancelEdit();
  }
  emit('deleteStatement', index);
}

function handleRunCustom() {
  const code = customStatement.value.trim();
  if (!code) return;
  emit('runStatement', code);
  customStatement.value = '';
}
</script>

<template>
  <div class="ptr-sandbox-panel">
    <!-- Top Guidance + Undo/Reset -->
    <div class="ptr-sandbox-toolbar">
      <span class="ptr-sandbox-tip">Click any cell to select it, or edit/delete lines in the log below.</span>
      <div class="ptr-step-bar-group">
        <button
          type="button"
          class="ptr-btn"
          :disabled="!sandbox.history.length"
          @click="emit('undo')"
        >
          Undo
        </button>
        <button type="button" class="ptr-btn" @click="emit('reset')">Reset</button>
      </div>
    </div>

    <div class="ptr-sandbox-controls">
      <!-- Section 1: Create Variables & Pointers -->
      <div class="ptr-sb-section">
        <div class="ptr-sb-section-title">1. Allocate &amp; Declare</div>

        <div class="ptr-sandbox-row">
          <span class="ptr-sb-code-prefix">int {{ nextIntName }} =</span>
          <input
            v-model.number="newIntVal"
            type="number"
            class="ptr-inline-input ptr-sb-num"
            aria-label="New stack integer value"
            @keydown.enter="handleAddInt"
          />
          <button type="button" class="ptr-btn" @click="handleAddInt">+ Stack int</button>
        </div>

        <div class="ptr-sandbox-row">
          <span class="ptr-sb-code-prefix">int *{{ nextHeapPtrName }} = malloc(4); *{{ nextHeapPtrName }} =</span>
          <input
            v-model.number="newHeapVal"
            type="number"
            class="ptr-inline-input ptr-sb-num"
            aria-label="New heap integer value"
            @keydown.enter="handleAddHeap"
          />
          <button type="button" class="ptr-btn ptr-btn-green" @click="handleAddHeap">+ malloc</button>
        </div>

        <div class="ptr-sandbox-row">
          <span class="ptr-sb-code-prefix">Point to</span>
          <select v-model="selectedPtrTarget" class="ptr-inline-select ptr-sb-select">
            <option v-if="!validTargets.length" value="">None</option>
            <option v-for="c in validTargets" :key="c.id" :value="c.id">
              {{ c.name }} ({{ c.type }})
            </option>
          </select>
          <button
            type="button"
            class="ptr-btn ptr-btn-blue"
            :disabled="!validTargets.length"
            @click="selectedPtrTarget && emit('addPtr', selectedPtrTarget)"
          >
            + Pointer
          </button>
        </div>
        <div v-if="ptrTargetCell" class="ptr-sb-preview">
          Runs: <CodeTokenLine :code="nextPtrDeclPreview" />
        </div>
      </div>

      <!-- Section 2: Reassign & Free -->
      <div class="ptr-sb-section">
        <div class="ptr-sb-section-title">2. Reassign Pointer &amp; Free Heap</div>

        <div class="ptr-sandbox-row">
          <select v-model="selectedReassignPtr" class="ptr-inline-select">
            <option v-if="!ptrs.length" value="">No pointers</option>
            <option v-for="p in ptrs" :key="p.id" :value="p.id">
              {{ p.name }} ({{ p.type }})
            </option>
          </select>
          <span class="ptr-sb-eq">=</span>
          <select v-model="selectedReassignDst" class="ptr-inline-select ptr-sb-select">
            <option value="NULL">NULL (0x0000)</option>
            <option v-for="c in validTargets" :key="c.id" :value="c.id">
              &amp;{{ c.name }} ({{ formatHex(c.address) }})
            </option>
          </select>
          <button
            type="button"
            class="ptr-btn ptr-btn-amber"
            :disabled="!ptrs.length"
            @click="selectedReassignPtr && emit('reassign', selectedReassignPtr, selectedReassignDst)"
          >
            Run
          </button>
        </div>
        <div v-if="reassignWarning" class="ptr-sb-hint ptr-sb-hint-amber">{{ reassignWarning }}</div>

        <div v-if="heapBlocks.length" class="ptr-sandbox-row" style="margin-top: 2px;">
          <span class="ptr-sb-code-prefix">free(</span>
          <select v-model="selectedFreeTarget" class="ptr-inline-select ptr-sb-select">
            <option v-for="h in heapBlocks" :key="h.id" :value="h.id">
              {{ heapOptionLabel(h.id) }}
            </option>
          </select>
          <span class="ptr-sb-code-prefix">)</span>
          <button
            type="button"
            class="ptr-btn ptr-btn-crimson"
            @click="selectedFreeTarget && emit('free', selectedFreeTarget)"
          >
            Free
          </button>
        </div>
        <div v-if="heapBlocks.length && freeHint" class="ptr-sb-hint">{{ freeHint }}</div>
        <div v-else class="ptr-sb-hint">Allocate with <code>+ malloc</code> above to practice <code>free()</code>.</div>
      </div>
    </div>

    <!-- Execution Log (Editable & Deletable) -->
    <div class="ptr-sb-log-header">
      <span>C Execution Log (Click line to edit)</span>
      <span>{{ sandbox.entries.length }} {{ sandbox.entries.length === 1 ? 'statement' : 'statements' }}</span>
    </div>
    <div ref="logEl" class="ptr-sandbox-log">
      <div v-if="!sandbox.entries.length" class="ptr-sb-empty-log">
        No statements yet. Use the controls above or type a C statement below.
      </div>
      <div
        v-for="(entry, i) in sandbox.entries"
        :key="entry.id"
        :class="['ptr-sandbox-log-entry', { 'is-error': Boolean(entry.error), 'is-editing': editingIndex === i }]"
      >
        <span class="ptr-log-num">{{ i + 1 }}</span>

        <template v-if="editingIndex === i">
          <div class="ptr-sb-edit-row">
            <input
              ref="editInputEl"
              v-model="editingDraft"
              type="text"
              class="ptr-inline-input ptr-sb-edit-input"
              aria-label="Edit C statement"
              @keydown.enter="saveEdit(i)"
              @keydown.escape="cancelEdit"
            />
            <button type="button" class="ptr-btn ptr-btn-amber ptr-sb-mini-btn" @click="saveEdit(i)">Save</button>
            <button type="button" class="ptr-btn ptr-sb-mini-btn" @click="cancelEdit">Cancel</button>
          </div>
        </template>

        <template v-else>
          <div class="ptr-sb-log-main" @click="startEdit(i, entry.code)">
            <div class="ptr-sb-log-code">
              <CodeTokenLine :code="entry.code" />
              <span v-if="entry.note" class="ptr-sb-log-note"> // {{ entry.note }}</span>
            </div>
            <div v-if="entry.error" class="ptr-sb-log-error">{{ entry.error }}</div>
          </div>
          <div class="ptr-sb-log-actions">
            <button
              type="button"
              class="ptr-sb-icon-btn"
              title="Edit statement"
              aria-label="Edit statement"
              @click.stop="startEdit(i, entry.code)"
            >
              Edit
            </button>
            <button
              type="button"
              class="ptr-sb-icon-btn ptr-sb-icon-del"
              title="Delete statement"
              aria-label="Delete statement"
              @click.stop="handleDelete(i)"
            >
              ×
            </button>
          </div>
        </template>
      </div>
    </div>

    <!-- Direct C statement input -->
    <div class="ptr-sb-cli">
      <input
        v-model="customStatement"
        type="text"
        class="ptr-inline-input ptr-sb-cli-input"
        placeholder="Type C line (e.g. *p = 77; or int *q = p;)"
        aria-label="Type C statement"
        @keydown.enter="handleRunCustom"
      />
      <button
        type="button"
        class="ptr-btn ptr-btn-amber"
        :disabled="!customStatement.trim()"
        @click="handleRunCustom"
      >
        Add
      </button>
    </div>
  </div>
</template>
