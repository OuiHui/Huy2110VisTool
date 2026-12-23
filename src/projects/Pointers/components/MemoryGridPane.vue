<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { MemoryCell as MemoryCellModel, PointerArrow, ScenarioKey } from '../types';
import { findTargetCell } from '../memoryGraph';
import MemoryCell from './MemoryCell.vue';

const props = defineProps<{
  cells: MemoryCellModel[];
  scenario: ScenarioKey;
  selectedCellId: string | null;
  hoveredCellId: string | null;
  tracedIds: Set<string>;
  animTick: number;
}>();

const emit = defineEmits<{
  (e: 'selectCell', id: string): void;
  (e: 'hoverCell', id: string | null): void;
}>();

const scrollEl = ref<HTMLElement | null>(null);
const stageEl = ref<HTMLElement | null>(null);
const nullGuardEl = ref<HTMLElement | null>(null);
const cellEls = new Map<string, HTMLElement>();

const arrows = ref<PointerArrow[]>([]);
const svgWidth = ref(0);
const svgHeight = ref(0);

function setCellRef(id: string, comp: unknown) {
  const el = comp && typeof comp === 'object' && '$el' in comp ? (comp as { $el: unknown }).$el : comp;
  if (el instanceof HTMLElement) {
    cellEls.set(id, el);
  } else {
    cellEls.delete(id);
  }
}

const stackCells = computed(() => props.cells.filter((c) => c.region === 'stack'));
const heapCells = computed(() => props.cells.filter((c) => c.region === 'heap'));
const hasNullPtr = computed(() => props.cells.some((c) => c.isPointer && c.value === 0));
const showHeap = computed(
  () => heapCells.value.length > 0 || props.scenario === 'hazards' || props.scenario === 'sandbox'
);

function drawPointerArrows() {
  const stage = stageEl.value;
  if (!stage) return;

  const stageRect = stage.getBoundingClientRect();
  svgWidth.value = stage.scrollWidth;
  svgHeight.value = stage.scrollHeight;

  const ptrs = props.cells.filter((c) => c.isPointer);
  const nextArrows: PointerArrow[] = [];
  let laneIndex = 0;

  for (const ptr of ptrs) {
    const srcEl = cellEls.get(ptr.id);
    if (!srcEl) continue;

    let dstEl: HTMLElement | null = null;
    const isNull = ptr.value === 0;
    let isDangling = false;

    if (isNull) {
      dstEl = nullGuardEl.value;
    } else {
      const target = findTargetCell(props.cells, ptr.value);
      if (target) {
        dstEl = cellEls.get(target.id) ?? null;
        if (target.freed) isDangling = true;
      }
    }

    if (!dstEl) continue;

    const srcRect = srcEl.getBoundingClientRect();
    const dstRect = dstEl.getBoundingClientRect();

    const x1 = srcRect.right - stageRect.left;
    const y1 = srcRect.top + srcRect.height / 2 - stageRect.top;
    const x2 = dstRect.right - stageRect.left + 2;
    const y2 = dstRect.top + dstRect.height / 2 - stageRect.top;

    const laneOffset = 18 + (laneIndex % 5) * 15;
    const gutterX = Math.max(x1, x2) + laneOffset;
    laneIndex++;

    const inTrace = props.tracedIds.has(ptr.id);
    const isHighlighted = !props.hoveredCellId || inTrace;
    const opacity = isHighlighted ? (inTrace ? 1 : 0.8) : 0.16;

    let stroke = '#5b9bd5';
    let marker = 'url(#ptr-arrow-blue)';
    let dash = '';

    if (isDangling) {
      stroke = '#d45d5d';
      marker = 'url(#ptr-arrow-crimson)';
      dash = '5 3';
    } else if (isNull) {
      stroke = '#d45d5d';
      marker = 'url(#ptr-arrow-crimson)';
      dash = '2 3';
    }

    const r = 6;
    const dirY = y2 >= y1 ? 1 : -1;
    const d =
      Math.abs(y2 - y1) < 14
        ? `M ${x1} ${y1} L ${gutterX} ${y1} L ${gutterX} ${y2} L ${x2} ${y2}`
        : `M ${x1} ${y1} L ${gutterX - r} ${y1} Q ${gutterX} ${y1} ${gutterX} ${y1 + dirY * r} L ${gutterX} ${y2 - dirY * r} Q ${gutterX} ${y2} ${gutterX - r} ${y2} L ${x2} ${y2}`;

    nextArrows.push({
      id: ptr.id,
      x1,
      y1,
      d,
      stroke,
      marker,
      dash,
      opacity,
      strokeWidth: inTrace ? 2 : 1.5,
    });
  }

  arrows.value = nextArrows;
}

function scheduleDraw() {
  nextTick(() => {
    requestAnimationFrame(drawPointerArrows);
  });
}

watch(
  () => [props.cells, props.tracedIds, props.hoveredCellId, props.selectedCellId, props.animTick],
  scheduleDraw,
  { deep: true }
);

let resizeObserver: ResizeObserver | null = null;

function handleResize() {
  requestAnimationFrame(drawPointerArrows);
}

onMounted(() => {
  scheduleDraw();
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined' && stageEl.value) {
    resizeObserver = new ResizeObserver(() => requestAnimationFrame(drawPointerArrows));
    resizeObserver.observe(stageEl.value);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  resizeObserver?.disconnect();
});
</script>

<template>
  <section class="ptr-pane">
    <div class="ptr-pane-header">
      <span>Memory Grid</span>
      <span class="ptr-pane-header-meta">Hover or click cell to trace chain</span>
    </div>

    <div ref="scrollEl" class="ptr-memory-scroll" @scroll="handleResize">
      <div ref="stageEl" class="ptr-memory-stage">
        <svg class="ptr-arrow-svg" :width="svgWidth" :height="svgHeight">
          <defs>
            <marker
              id="ptr-arrow-blue"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#5b9bd5" />
            </marker>
            <marker
              id="ptr-arrow-crimson"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#d45d5d" />
            </marker>
          </defs>
          <g v-for="arrow in arrows" :key="arrow.id">
            <circle :cx="arrow.x1" :cy="arrow.y1" r="2.5" :fill="arrow.stroke" :opacity="arrow.opacity" />
            <path
              :d="arrow.d"
              fill="none"
              :stroke="arrow.stroke"
              :stroke-width="arrow.strokeWidth"
              :stroke-dasharray="arrow.dash || undefined"
              :opacity="arrow.opacity"
              :marker-end="arrow.marker"
            />
          </g>
        </svg>

        <!-- STACK REGION -->
        <div class="ptr-region-block">
          <div class="ptr-region-label">
            <span>STACK</span>
            <span class="ptr-region-range">Automatic Storage</span>
          </div>
          <div class="ptr-cell-list">
            <MemoryCell
              v-for="c in stackCells"
              :key="c.changed ? `${c.id}-${animTick}` : c.id"
              :ref="(el) => setCellRef(c.id, el)"
              :cell="c"
              :all-cells="cells"
              :selected="selectedCellId === c.id"
              :traced="tracedIds.has(c.id)"
              :dimmed="Boolean(hoveredCellId && !tracedIds.has(c.id))"
              @select="emit('selectCell', $event)"
              @hover="emit('hoverCell', $event)"
            />
          </div>
        </div>

        <!-- HEAP REGION -->
        <div v-if="showHeap" class="ptr-region-block">
          <div class="ptr-region-label">
            <span>HEAP</span>
            <span class="ptr-region-range">Dynamic (malloc / free)</span>
          </div>
          <div class="ptr-cell-list">
            <MemoryCell
              v-for="c in heapCells"
              :key="c.changed ? `${c.id}-${animTick}` : c.id"
              :ref="(el) => setCellRef(c.id, el)"
              :cell="c"
              :all-cells="cells"
              :selected="selectedCellId === c.id"
              :traced="tracedIds.has(c.id)"
              :dimmed="Boolean(hoveredCellId && !tracedIds.has(c.id))"
              @select="emit('selectCell', $event)"
              @hover="emit('hoverCell', $event)"
            />
            <div v-if="!heapCells.length" class="ptr-empty-heap">
              No heap allocations.
            </div>
          </div>
        </div>

        <!-- NULL GUARD -->
        <div v-if="hasNullPtr" class="ptr-region-block" style="margin-bottom: 4px;">
          <div class="ptr-region-label">
            <span>NULL GUARD</span>
            <span class="ptr-region-range">Unmapped Sentinel</span>
          </div>
          <div ref="nullGuardEl" class="ptr-null-guard">
            <span>0x0000 // NULL</span>
            <span class="ptr-null-guard-meta">Dereference → SIGSEGV</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
