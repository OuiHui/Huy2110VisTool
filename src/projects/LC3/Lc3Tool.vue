<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue';
import LC3 from './LC3.vue';
import Pseudocode from './Pseudocode.vue';
import InstructionFormat from './InstructionFormat.vue';
import LiveValuesPanel from './LiveValuesPanel.vue';
import SEQUENCE_DATA from './sequences';
import { INSTRUCTION_FORMATS_BY_MACRO } from './instructionFormats';
import {
  PREDICTION_CATEGORIES,
  PREDICTION_ITEMS,
  extractExpectedSignals,
  formatPredictionEntry,
  getOptionLabel,
  getOptionOnlyWireIds,
  getPredictionItem,
  getWireIdsForEntries,
  gradePrediction,
  type PredictionGrade,
  type PredictionItem,
  type WirePredictionTarget,
} from './lc3Prediction';
import { computeLiveSnapshot, getMacroSample, hex4 } from './sampleData';
import { getFormatSegmentSublabels } from './hoverInspect';
import './Lc3Tool.css';

const DEFAULT_ACTIVE_WIRE_TIME = 200;
const CYCLE_BREAK = 'CYCLE_BREAK';
const speedScale = ref(50);
const activeWireTime = computed(() => {
  const scale = Math.pow(4, speedScale.value / 100) / 2;
  return DEFAULT_ACTIVE_WIRE_TIME / scale;
});
const lc3Diagram = ref<any>();
const wireState = ref({
  wires: [] as string[],
  step: 0,
  stop: 0,
  cycle: 0,
  macro: undefined as string | undefined,
});
const wireActivationHistory = ref<Map<string, number[]>>(new Map());
const loopId = ref<number>();
const running = computed(() => typeof loopId.value !== 'undefined');
const isLoopDone = computed(() => wireState.value.step >= wireState.value.wires.length);
const canStepBack = computed(() => wireState.value.step > 0);
const macroCycleCount = computed(() => wireState.value.macro ? SEQUENCE_DATA[wireState.value.macro].sequence.length : undefined);
const showPseudocode = ref(true);
const showValues = ref(true);
const showInstructionFormat = ref(false);
const predictMode = ref(false);
const selectedPredictionValues = ref<Map<string, string>>(new Map());
const predictGrade = ref<PredictionGrade | null>(null);
const predictRevealed = ref(false);
const predictStats = ref({ checked: 0, perfect: 0, totalAccuracy: 0 });
const hasSidebar = computed(() => (showPseudocode.value || predictMode.value) && !!currentSequence.value?.pseudocode);

const currentSequence = computed(() => wireState.value.macro ? (SEQUENCE_DATA as any)[wireState.value.macro] : undefined);
const currentFormat = computed(() => {
  if (!wireState.value.macro) return undefined;
  return INSTRUCTION_FORMATS_BY_MACRO[wireState.value.macro];
});
const currentSample = computed(() => getMacroSample(wireState.value.macro));
const currentLiveSnapshot = computed(() =>
  computeLiveSnapshot(wireState.value.macro, wireState.value.wires, wireState.value.step, CYCLE_BREAK)
);
const formatHexLabel = computed(() => {
  if (!showValues.value || !currentSample.value) return undefined;
  return `IR = ${hex4(currentSample.value.irValue)}`;
});
const formatSublabels = computed(() => {
  if (!showValues.value || !currentSample.value) return undefined;
  return getFormatSegmentSublabels(currentSample.value.macroKey, currentSample.value.irValue);
});
const activeCycleWiresSet = computed<Set<string>>(() => {
  // Never leak unrevealed cycle wires while awaiting a prediction answer
  if (predictAwaitingAnswer.value || wireState.value.step === 0) return new Set();
  const wires = wireState.value.wires;
  const end = Math.min(wireState.value.step, wires.length);
  const effectiveEnd = wires[end - 1] === CYCLE_BREAK ? end - 1 : end;
  let start = effectiveEnd;
  while (start > 0 && wires[start - 1] !== CYCLE_BREAK) {
    start--;
  }
  return new Set(wires.slice(start, effectiveEnd));
});
const predictCycleIndex = computed(() => {
  if (!predictMode.value || !wireState.value.macro || !currentSequence.value) return -1;
  if (wireState.value.cycle >= currentSequence.value.sequence.length) return -1;
  return wireState.value.cycle;
});
const predictAwaitingAnswer = computed(() =>
  predictMode.value && predictCycleIndex.value >= 0 && !predictRevealed.value
);
const currentCycleWires = computed<string[]>(() => {
  if (predictCycleIndex.value < 0 || !currentSequence.value) return [];
  return currentSequence.value.sequence[predictCycleIndex.value] ?? [];
});
const currentExpected = computed(() => extractExpectedSignals(currentCycleWires.value));
const predictionItemsByCategory = computed(() =>
  PREDICTION_CATEGORIES.map((cat) => ({
    ...cat,
    items: PREDICTION_ITEMS.filter((item) => item.category === cat.id),
  }))
);
const predictAverageAccuracy = computed(() =>
  predictStats.value.checked === 0
    ? 0
    : Math.round(predictStats.value.totalAccuracy / predictStats.value.checked)
);
const hasMoreCyclesToPredict = computed(() => {
  if (!currentSequence.value) return false;
  return predictCycleIndex.value >= 0 && predictCycleIndex.value < currentSequence.value.sequence.length - 1;
});
const cycleDescriptions = computed(() => {
  const descriptions = currentSequence.value?.cycleDescriptions;
  if (!descriptions || descriptions.length === 0) return [];
  return descriptions.map((text: string, index: number) => ({
    index: index + 1,
    text,
  }));
});
function isCycleHiddenForPredict(cycleIdx: number) {
  if (!predictMode.value) return false;
  if (predictCycleIndex.value < 0) return false;
  if (cycleIdx > predictCycleIndex.value) return true;
  if (cycleIdx === predictCycleIndex.value && !predictRevealed.value) return true;
  return false;
}
function getCycleClass(cycleIndex: number) {
  if (isCycleHiddenForPredict(cycleIndex)) return ['is-hidden-cycle'];
  if (wireState.value.step === 0 && !(predictMode.value && predictRevealed.value && cycleIndex === 0)) return [];
  const isEnd = wireState.value.step >= wireState.value.wires.length;
  const currentCycle = isEnd ? wireState.value.cycle - 1 : wireState.value.cycle;
  if (cycleIndex > currentCycle) return [];
  const classes = [`cycle-${cycleIndex}`, 'is-active'];
  if (cycleIndex === currentCycle) {
    classes.push('is-current');
  }
  return classes;
}

let lastWireActivate = 0;
function handleKeydown(event: KeyboardEvent) {
  if (event.code === 'Escape') (document.activeElement as HTMLElement)?.blur();
  const isArrow = event.code === 'ArrowLeft' || event.code === 'ArrowRight';
  if (!isArrow) return;

  const target = event.target as HTMLElement | null;
  if (target && (target.closest('.p-slider') || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;

  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation?.();

  if (target && target.closest('.p-menubar')) (target as HTMLElement).blur();

  if (wireState.value.macro) {
    if (predictAwaitingAnswer.value) return;
    pauseDiagramLoop();
    if (event.code === 'ArrowLeft') stepBack(); else stepFwd();
  }
}
onMounted(() => {
  window.addEventListener('keydown', handleKeydown, true);
});
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown, true);
});

function stepBack() {
  if (wireState.value.step <= 0) return;
  wireState.value.step--;
  const wire = wireState.value.wires[wireState.value.step];
  if (wire == CYCLE_BREAK) wireState.value.cycle--;
  else {
    const history = wireActivationHistory.value.get(wire) || [];
    if (history.length > 0) {
      history.pop();
      if (history.length > 0) lc3Diagram.value?.activateWire(wire, history[history.length - 1]);
      else { lc3Diagram.value?.deactivateWire(wire); wireActivationHistory.value.delete(wire); }
    }
  }
}
function stepFwd() {
  if (wireState.value.step >= wireState.value.stop) return;
  const wire = wireState.value.wires[wireState.value.step];
  if (wire == CYCLE_BREAK) wireState.value.cycle++;
  else {
    if (!wireActivationHistory.value.has(wire)) wireActivationHistory.value.set(wire, []);
    wireActivationHistory.value.get(wire)!.push(wireState.value.cycle);
    lc3Diagram.value?.activateWire(wire, wireState.value.cycle);
  }
  wireState.value.step++;
}
function runTick(ts: number) {
  if (wireState.value.step >= wireState.value.stop) { pauseDiagramLoop(); return; }
  const wire = wireState.value.wires[wireState.value.step];
  const delta = ts - lastWireActivate;
  const wireCooldown = wire == CYCLE_BREAK ? 2 * activeWireTime.value : activeWireTime.value;
  if (delta >= wireCooldown) { stepFwd(); lastWireActivate = ts; }
  loopId.value = requestAnimationFrame(runTick);
}
function getStepAtCycleStart(targetCycle: number): number {
  if (targetCycle <= 0) return 0;
  let breakCount = 0;
  for (let i = 0; i < wireState.value.wires.length; i++) {
    if (wireState.value.wires[i] === CYCLE_BREAK) {
      breakCount++;
      if (breakCount === targetCycle) return i + 1;
    }
  }
  return wireState.value.wires.length;
}
function resetPredictionForCycle() {
  selectedPredictionValues.value = new Map();
  predictGrade.value = null;
  predictRevealed.value = false;
  lc3Diagram.value?.clearPredictionHighlights();
}
function syncSelectionHighlights() {
  if (!predictMode.value || predictRevealed.value) return;
  const wireIds = getWireIdsForEntries(selectedPredictionValues.value.entries());
  lc3Diagram.value?.setPredictionHighlights({ selected: wireIds });
}
function jumpToCycleStart(targetCycle: number) {
  pauseDiagramLoop();
  lc3Diagram.value?.resetWires();
  wireActivationHistory.value.clear();
  wireState.value.step = 0;
  wireState.value.cycle = 0;
  wireState.value.stop = wireState.value.wires.length;
  const targetStep = getStepAtCycleStart(targetCycle);
  while (wireState.value.step < targetStep) {
    stepFwd();
  }
}
function togglePredictMode() {
  predictMode.value = !predictMode.value;
  if (predictMode.value) {
    pauseDiagramLoop();
    showPseudocode.value = true;
    if (!wireState.value.macro) {
      activateMacro('FETCH');
      return;
    }
    const maxCycles = currentSequence.value?.sequence.length ?? 0;
    const targetCycle = wireState.value.cycle >= maxCycles ? 0 : wireState.value.cycle;
    jumpToCycleStart(targetCycle);
    resetPredictionForCycle();
  } else {
    resetPredictionForCycle();
  }
}
function togglePredictionItem(id: string) {
  if (!predictAwaitingAnswer.value) return;
  const next = new Map(selectedPredictionValues.value);
  if (next.has(id)) next.delete(id);
  else next.set(id, '');
  selectedPredictionValues.value = next;
  syncSelectionHighlights();
}
function selectPredictionOption(id: string, value: string) {
  if (!predictAwaitingAnswer.value) return;
  const next = new Map(selectedPredictionValues.value);
  if (next.get(id) === value) next.delete(id);
  else next.set(id, value);
  selectedPredictionValues.value = next;
  syncSelectionHighlights();
}
function onDiagramWireClick(target: WirePredictionTarget) {
  if (!predictAwaitingAnswer.value) return;
  const item = getPredictionItem(target.id);
  if (!item) return;
  if (item.options && item.options.length > 0) {
    if (target.value !== undefined) {
      selectPredictionOption(item.id, target.value);
      return;
    }
    // Clicking the mux shape cycles through off -> opt[0] -> opt[1] -> ... -> off
    const currentVal = selectedPredictionValues.value.get(item.id);
    const next = new Map(selectedPredictionValues.value);
    if (currentVal === undefined) {
      next.set(item.id, item.options[0].value);
    } else {
      const idx = item.options.findIndex((o) => o.value === currentVal);
      if (idx === -1 || idx === item.options.length - 1) next.delete(item.id);
      else next.set(item.id, item.options[idx + 1].value);
    }
    selectedPredictionValues.value = next;
    syncSelectionHighlights();
    return;
  }
  togglePredictionItem(item.id);
}
function clearPredictionSelection() {
  if (!predictAwaitingAnswer.value) return;
  selectedPredictionValues.value = new Map();
  lc3Diagram.value?.clearPredictionHighlights();
}
function revealCurrentCycleWires() {
  const targetCycle = predictCycleIndex.value;
  if (targetCycle < 0) return;
  const endStep = wireState.value.wires.indexOf(CYCLE_BREAK, wireState.value.step);
  const stopAt = endStep === -1 ? wireState.value.wires.length : endStep;
  while (wireState.value.step < stopAt) {
    stepFwd();
  }
}
function applyPredictionFeedbackHighlights(grade: PredictionGrade) {
  const correctWires = getWireIdsForEntries(grade.correct.map((e) => [e.id, e.value]));
  const missedEntries: Array<[string, string]> = [
    ...grade.missed.map((e): [string, string] => [e.id, e.value]),
    ...grade.wrongValue.map((e): [string, string] => [e.id, e.expectedValue]),
  ];
  const missedWires = getWireIdsForEntries(missedEntries);
  const wrongWires = [
    ...getWireIdsForEntries(grade.wrong.map((e) => [e.id, e.value])),
    ...grade.wrongValue.flatMap((e) => getOptionOnlyWireIds(e.id, e.selectedValue)),
  ];
  lc3Diagram.value?.setPredictionHighlights({
    correct: correctWires,
    missed: missedWires,
    wrong: wrongWires,
  });
}
function checkPrediction() {
  if (!predictAwaitingAnswer.value) return;
  const grade = gradePrediction(selectedPredictionValues.value, currentExpected.value.expectedValues);
  predictGrade.value = grade;
  predictRevealed.value = true;
  predictStats.value = {
    checked: predictStats.value.checked + 1,
    perfect: predictStats.value.perfect + (grade.isPerfect ? 1 : 0),
    totalAccuracy: predictStats.value.totalAccuracy + grade.accuracy,
  };
  revealCurrentCycleWires();
  applyPredictionFeedbackHighlights(grade);
}
function revealPredictionAnswer() {
  if (!predictAwaitingAnswer.value) return;
  predictGrade.value = {
    correct: [],
    wrongValue: [],
    wrong: [],
    missed: Array.from(currentExpected.value.expectedValues.entries()).map(([id, value]) => ({ id, value })),
    isPerfect: false,
    accuracy: 0,
  };
  predictRevealed.value = true;
  revealCurrentCycleWires();
  lc3Diagram.value?.clearPredictionHighlights();
}
function advanceAfterPrediction() {
  if (!predictMode.value || !currentSequence.value) return;
  const nextCycle = predictCycleIndex.value + 1;
  if (nextCycle >= currentSequence.value.sequence.length) {
    lc3Diagram.value?.clearPredictionHighlights();
    if (wireState.value.step < wireState.value.wires.length && wireState.value.wires[wireState.value.step] === CYCLE_BREAK) {
      stepFwd();
    }
    predictGrade.value = null;
    predictRevealed.value = false;
    selectedPredictionValues.value = new Map();
    return;
  }
  jumpToCycleStart(nextCycle);
  resetPredictionForCycle();
}
function getPredictionChipClass(id: string) {
  if (!predictRevealed.value) {
    return { 'is-selected': selectedPredictionValues.value.has(id) };
  }
  const isExpected = currentExpected.value.expectedValues.has(id);
  const isSelected = selectedPredictionValues.value.has(id);
  if (isExpected && isSelected) return { 'is-correct': true };
  if (isExpected && !isSelected) return { 'is-missed': true };
  if (!isExpected && isSelected) return { 'is-wrong': true };
  return {};
}
function getOptionChipClass(id: string, value: string) {
  const selectedVal = selectedPredictionValues.value.get(id);
  if (!predictRevealed.value) {
    return { 'is-selected': selectedVal === value };
  }
  const expectedVal = currentExpected.value.expectedValues.get(id);
  if (expectedVal === value && selectedVal === value) return { 'is-correct': true };
  if (expectedVal === value && selectedVal !== value) return { 'is-missed': true };
  if (expectedVal !== value && selectedVal === value) return { 'is-wrong': true };
  return {};
}
function getMuxRowClass(item: PredictionItem) {
  if (!predictRevealed.value) {
    return { 'is-picked': selectedPredictionValues.value.has(item.id) };
  }
  const expectedVal = currentExpected.value.expectedValues.get(item.id);
  const selectedVal = selectedPredictionValues.value.get(item.id);
  if (expectedVal !== undefined && selectedVal === expectedVal) return { 'is-correct': true };
  if (expectedVal !== undefined && selectedVal !== expectedVal) return { 'is-missed': true };
  if (expectedVal === undefined && selectedVal !== undefined) return { 'is-wrong': true };
  return {};
}
function formatWrongValue(entry: { id: string; selectedValue: string; expectedValue: string }) {
  const label = getPredictionItem(entry.id)?.label ?? entry.id;
  return `${label}: picked ${getOptionLabel(entry.id, entry.selectedValue)}, expected ${getOptionLabel(entry.id, entry.expectedValue)}`;
}
function startDiagramLoop(pauseAt: 'end' | 'cycle' = 'end') {
  if (predictAwaitingAnswer.value) return;
  if (predictMode.value && predictRevealed.value) {
    advanceAfterPrediction();
    return;
  }
  if (pauseAt == 'end') wireState.value.stop = wireState.value.wires.length;
  if (pauseAt == 'cycle') {
    let next = wireState.value.wires.indexOf(CYCLE_BREAK, wireState.value.step + 1);
    if (next == -1) next = wireState.value.wires.length;
    wireState.value.stop = next;
  }
  loopId.value = requestAnimationFrame(runTick);
}
function pauseDiagramLoop() {
  if (typeof loopId.value === 'number') {
    cancelAnimationFrame(loopId.value);
    loopId.value = undefined;
    lastWireActivate = 0;
  }
}
function resetDiagramLoop(keepMacro = false) {
  pauseDiagramLoop();
  lc3Diagram.value?.resetWires();
  if (keepMacro) {
    wireState.value.step = 0;
    wireState.value.cycle = 0;
    wireState.value.stop = wireState.value.wires.length;
    if (predictMode.value) resetPredictionForCycle();
  } else {
    wireState.value = { wires: [], step: 0, stop: 0, cycle: 0, macro: undefined };
    resetPredictionForCycle();
  }
  wireActivationHistory.value.clear();
}
function toggleDiagramLoop() { running.value ? pauseDiagramLoop() : startDiagramLoop(); }
function activateMacro(key: string) {
  if (!(key in SEQUENCE_DATA)) return;
  const { sequence } = SEQUENCE_DATA[key];
  resetDiagramLoop();
  wireState.value.macro = key;
  for (const cycle of sequence) wireState.value.wires.push(...cycle, CYCLE_BREAK);
  wireState.value.stop = wireState.value.wires.length;
  if (predictMode.value) {
    showPseudocode.value = true;
    resetPredictionForCycle();
  }
  (document.activeElement as HTMLElement | null)?.blur();
}
function goToCycle(targetCycle: number) {
  if (targetCycle < 0 || !wireState.value.macro) return;
  if (predictMode.value) {
    if (isCycleHiddenForPredict(targetCycle)) return;
    jumpToCycleStart(targetCycle);
    resetPredictionForCycle();
    return;
  }
  pauseDiagramLoop();
  resetDiagramLoop(true);

  let breakCount = 0;
  let targetStep = wireState.value.wires.length;
  for (let i = 0; i < wireState.value.wires.length; i++) {
    if (wireState.value.wires[i] === CYCLE_BREAK) {
      if (breakCount === targetCycle) {
        targetStep = i;
        break;
      }
      breakCount++;
    }
  }

  while (wireState.value.step < targetStep) {
    stepFwd();
  }
}
</script>
<template>
  <div class="flex flex-col h-full lc3-tool-root">
    <header class="px-4 pt-3 pb-1">
      <div class="flex gap-2 items-center justify-center">
        <h1 class="text-center text-4xl font-bold text-surface-900 dark:text-surface-50 tracking-tight">
          <span class="text-primary-600 dark:text-primary-400">LC-3</span> Visualization Tool
        </h1>
      </div>
    </header>
  <div class="lc3-grid grow px-4" style="margin-top:0;">
      <div class="diagram-col">
        <div class="instruction-format-wrap" :class="{ collapsed: !showInstructionFormat || !currentFormat }">
          <Card v-if="currentFormat" class="instruction-format-card">
            <template #title>
              <div class="w-full flex items-baseline justify-between gap-3 flex-wrap">
                <div class="flex items-baseline gap-2">
                  <span>Instruction Format:</span>
                  <span class="font-mono text-sm text-surface-600 dark:text-surface-300">
                    {{ currentSequence?.label ?? currentFormat.title }}
                  </span>
                </div>
                <span
                  v-if="formatHexLabel"
                  class="font-mono text-xs sm:text-sm font-semibold px-2 py-0.5 rounded bg-primary-500/12 text-primary-700 dark:text-primary-300 border border-primary-500/25 whitespace-nowrap"
                >
                  {{ formatHexLabel }}
                </span>
              </div>
            </template>
            <template #content>
              <div class="pt-2">
                <InstructionFormat
                  :format="currentFormat"
                  :sublabels="formatSublabels"
                />
              </div>
            </template>
          </Card>
        </div>
        <LiveValuesPanel
          v-if="showValues && currentSample && currentLiveSnapshot"
          :sample="currentSample"
          :snapshot="currentLiveSnapshot"
          :hidden-for-predict="predictAwaitingAnswer"
          :predict-cycle-number="predictCycleIndex + 1"
        />
        <div class="lc3-main">
          <div class="lc3-diagram-area">
            <LC3
              ref="lc3Diagram"
              class="lc3-resized"
              :class="{ 'lc3-resized-full': !hasSidebar }"
              :predict-mode="predictAwaitingAnswer"
              :live-sample="currentSample"
              :live-snapshot="currentLiveSnapshot"
              :active-cycle-wires="activeCycleWiresSet"
              :show-live-values="showValues"
              @wire-click="onDiagramWireClick"
            />
          </div>
          <aside
            class="lc3-sidepanel"
            v-if="currentSequence?.pseudocode"
            :class="{ collapsed: !showPseudocode && !predictMode, 'predict-open': predictMode }"
          >
          <Card :pt="{ root: { class: 'lc3-sidepanel-card' }, body: { class: 'lc3-sidepanel-body' }, content: { class: 'lc3-sidepanel-content' } }">
            <template #title>
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span>{{ currentSequence.label }} {{ predictMode ? '— Predict Mode' : 'Pseudocode' }}</span>
                <span v-if="predictMode && predictStats.checked > 0" class="text-xs font-mono px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                  {{ predictStats.perfect }}/{{ predictStats.checked }} exact · {{ predictAverageAccuracy }}%
                </span>
              </div>
            </template>
            <template #content>
              <div v-show="showPseudocode || predictMode" class="lc3-codebox">
                <Pseudocode
                  :pseudocode="currentSequence.pseudocode"
                  :cycle="predictAwaitingAnswer ? wireState.cycle - 1 : wireState.cycle"
                  :running
                />
              </div>

              <!-- Interactive Predict the Next Step Panel -->
              <div v-if="predictMode" class="lc3-predict-panel">
                <template v-if="predictCycleIndex >= 0">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="text-xs font-bold uppercase tracking-wide text-cyan-700 dark:text-cyan-300">
                        Predict Cycle {{ predictCycleIndex + 1 }} of {{ macroCycleCount }}
                      </div>
                      <p class="text-xs text-surface-600 dark:text-surface-300 mt-0.5 leading-snug">
                        Select the control signals and exact MUX / R.W values that activate next — below or directly on the diagram.
                      </p>
                    </div>
                    <span class="text-xs font-mono shrink-0 text-surface-500 dark:text-surface-400">
                      {{ selectedPredictionValues.size }} picked
                    </span>
                  </div>

                  <div class="flex flex-col gap-2.5 max-h-72 overflow-y-auto pr-1">
                    <div v-for="cat in predictionItemsByCategory" :key="cat.id" class="flex flex-col gap-1">
                      <span class="text-[0.68rem] font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400">
                        {{ cat.label }}
                      </span>

                      <!-- Binary / single-value control signals -->
                      <div v-if="cat.items.some(i => !i.options)" class="flex flex-wrap gap-1">
                        <button
                          v-for="item in cat.items.filter(i => !i.options)"
                          :key="item.id"
                          type="button"
                          class="lc3-predict-chip"
                          :class="getPredictionChipClass(item.id)"
                          :disabled="predictRevealed"
                          :title="item.description"
                          @click="togglePredictionItem(item.id)"
                        >
                          {{ item.label }}
                        </button>
                      </div>

                      <!-- Multi-value MUX & R.W selectors -->
                      <div v-if="cat.items.some(i => i.options)" class="flex flex-col gap-1">
                        <div
                          v-for="item in cat.items.filter(i => i.options)"
                          :key="item.id"
                          class="lc3-predict-mux-row"
                          :class="getMuxRowClass(item)"
                          :title="item.description"
                        >
                          <span class="lc3-predict-mux-label font-mono">{{ item.label }}</span>
                          <div class="lc3-predict-mux-options">
                            <button
                              v-for="opt in item.options"
                              :key="opt.value"
                              type="button"
                              class="lc3-predict-opt"
                              :class="getOptionChipClass(item.id, opt.value)"
                              :disabled="predictRevealed"
                              :title="`${item.label} = ${opt.label}`"
                              @click="selectPredictionOption(item.id, opt.value)"
                            >
                              {{ opt.shortLabel }}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="predictGrade" class="rounded-md px-2.5 py-2 text-xs border" :class="predictGrade.isPerfect ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-200' : 'bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-100'">
                    <div class="font-semibold flex items-center justify-between gap-2 flex-wrap">
                      <span>{{ predictGrade.isPerfect ? 'Exact match!' : `Score: ${predictGrade.accuracy}%` }}</span>
                      <span class="font-mono text-[0.7rem]">
                        {{ predictGrade.correct.length }} hit · {{ predictGrade.missed.length }} missed · {{ predictGrade.wrongValue.length }} wrong val · {{ predictGrade.wrong.length }} extra
                      </span>
                    </div>
                    <div v-if="predictGrade.wrongValue.length" class="mt-1 leading-snug">
                      <strong>Wrong value:</strong>
                      {{ predictGrade.wrongValue.map(formatWrongValue).join('; ') }}
                    </div>
                    <div v-if="predictGrade.missed.length" class="mt-1 leading-snug">
                      <strong>Missed:</strong>
                      {{ predictGrade.missed.map(e => formatPredictionEntry(e.id, e.value)).join(', ') }}
                    </div>
                    <div v-if="predictGrade.wrong.length" class="mt-0.5 leading-snug">
                      <strong>Not active:</strong>
                      {{ predictGrade.wrong.map(e => formatPredictionEntry(e.id, e.value)).join(', ') }}
                    </div>
                  </div>

                  <div class="flex flex-wrap gap-1.5 pt-0.5">
                    <template v-if="!predictRevealed">
                      <Button size="small" :disabled="selectedPredictionValues.size === 0" @click="checkPrediction" class="!py-1.5 !px-3 text-xs">
                        Check Answer
                      </Button>
                      <Button size="small" severity="secondary" outlined @click="revealPredictionAnswer" class="!py-1.5 !px-2.5 text-xs">
                        Reveal
                      </Button>
                      <Button size="small" severity="secondary" text :disabled="selectedPredictionValues.size === 0" @click="clearPredictionSelection" class="!py-1.5 !px-2 text-xs">
                        Clear
                      </Button>
                    </template>
                    <template v-else>
                      <Button size="small" @click="advanceAfterPrediction" class="!py-1.5 !px-3 text-xs">
                        {{ hasMoreCyclesToPredict ? `Next Micro-State (Cycle ${predictCycleIndex + 2})` : 'Finish Instruction' }}
                      </Button>
                      <Button size="small" severity="secondary" outlined @click="lc3Diagram?.clearPredictionHighlights()" class="!py-1.5 !px-2.5 text-xs">
                        Normal Colors
                      </Button>
                    </template>
                  </div>
                </template>
                <template v-else>
                  <div class="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                    All micro-states completed for {{ currentSequence.label }}!
                  </div>
                  <p class="text-xs text-surface-600 dark:text-surface-300 leading-snug">
                    Pick another instruction below or restart this one to keep practicing.
                  </p>
                  <div>
                    <Button size="small" @click="resetDiagramLoop(true)" class="!py-1.5 !px-3 text-xs">
                      Practice Again
                    </Button>
                  </div>
                </template>
              </div>

              <div class="lc3-cycle-list">
                <div class="lc3-cycle-title">Cycle Details</div>
                <div v-if="cycleDescriptions.length" class="flex flex-col gap-2">
                  <div v-for="cycle in cycleDescriptions" :key="cycle.index" :class="['lc3-cycle-row', getCycleClass(cycle.index - 1)]" @click="goToCycle(cycle.index - 1)">
                    <div class="lc3-cycle-label">Cycle {{ cycle.index }}</div>
                    <div v-if="isCycleHiddenForPredict(cycle.index - 1)" class="lc3-cycle-text italic opacity-75">
                      {{ cycle.index - 1 === predictCycleIndex ? 'Predict and check to reveal this micro-state.' : 'Locked until earlier cycle is checked.' }}
                    </div>
                    <div v-else class="lc3-cycle-text">{{ cycle.text }}</div>
                  </div>
                </div>
                <div v-else class="lc3-cycle-empty">No cycle descriptions available yet.</div>
              </div>
            </template>
          </Card>
        </aside>
        </div>
      </div>
    </div>
  <div class="control-panel">
      <div class="flex flex-wrap items-center gap-x-2 gap-y-3 py-2 justify-center lg:gap-4">
        <div class="flex items-center gap-2">
          <span class="max-sm:hidden">Panels:</span>
          <Button
            :disabled="!currentSequence?.pseudocode"
            @click="showPseudocode = !showPseudocode"
            v-tooltip.top="showPseudocode ? 'Hide pseudocode' : 'Show pseudocode'"
            :severity="showPseudocode ? 'primary' : 'secondary'"
            outlined
          >
            Pseudocode
          </Button>
          <Button
            :disabled="!currentFormat"
            @click="showInstructionFormat = !showInstructionFormat"
            v-tooltip.top="showInstructionFormat ? 'Hide instruction format' : 'Show instruction format'"
            :severity="showInstructionFormat ? 'primary' : 'secondary'"
            outlined
          >
            Format
          </Button>
          <Button
            @click="showValues = !showValues"
            v-tooltip.top="showValues ? 'Hide live hex values & registers' : 'Show live hex values & registers'"
            :severity="showValues ? 'primary' : 'secondary'"
            outlined
            class="whitespace-nowrap"
          >
            Values
          </Button>
          <Button
            @click="togglePredictMode"
            v-tooltip.top="predictMode ? 'Exit Predict the Next Step mode' : 'Pause before each micro-state and predict control signals'"
            :severity="predictMode ? 'info' : 'secondary'"
            :outlined="!predictMode"
            class="whitespace-nowrap"
          >
            {{ predictMode ? 'Predict: ON' : 'Predict Next' }}
          </Button>
        </div>
        <Divider layout="vertical" class="hidden xl:block" />
        <div class="flex items-center gap-2">
          <span class="max-sm:hidden">Speed:</span>
          <Slider v-model="speedScale" class="w-24 sm:w-32 lg:w-56" />
          <div class="pl-1">
            <Button :disabled="isLoopDone || predictAwaitingAnswer" :aria-label="running ? 'Pause' : 'Play'" v-tooltip.top="predictAwaitingAnswer ? 'Check or reveal your prediction first' : (running ? 'Pause' : 'Play')" @click="toggleDiagramLoop()" class="transition" icon="pi" rounded>
              <mdi-pause v-if="running" />
              <mdi-play v-else />
            </Button>
          </div>
        </div>
        <Divider layout="vertical" class="hidden xl:block" />
        <div class="flex gap-2 items-center">
          <span class="max-sm:hidden">Step</span>
          <div class="flex gap-0.5">
            <Button :disabled="!canStepBack || predictAwaitingAnswer" aria-label="Step Backward" v-tooltip.top="'Step Backward'" @click="() => { pauseDiagramLoop(); stepBack(); }" :dt="{ root: { borderRadius: '{form.field.border.radius} 0 0 {form.field.border.radius}' } }">
              <mdi-step-backward />
            </Button>
            <Button :disabled="isLoopDone || predictAwaitingAnswer" aria-label="Step Forward" v-tooltip.top="predictAwaitingAnswer ? 'Check or reveal your prediction first' : 'Step Forward'" @click="() => { pauseDiagramLoop(); stepFwd(); }" :dt="{ root: { borderRadius: '0 {form.field.border.radius} {form.field.border.radius} 0' } }">
              <mdi-step-forward />
            </Button>
          </div>
        </div>
        <Divider layout="vertical" class="hidden xl:block" />
        <div class="flex items-center gap-1 sm:gap-2">
          <div class="max-xl:text-sm">
            <span class="max-xl:hidden">Cycle&nbsp;</span>
            <span class="font-mono" v-if="wireState.macro">{{ Math.min(wireState.cycle + 1, macroCycleCount ?? Infinity) }}</span>
            <span class="font-mono" v-else>-</span>
            <span class="text-surface-500">&nbsp;/&nbsp;</span>
            <span class="font-mono" v-if="wireState.macro">{{ macroCycleCount ?? '-' }}</span>
            <span class="font-mono" v-else>-</span>
          </div>
          <Button :disabled="isLoopDone || running || predictAwaitingAnswer" @click="startDiagramLoop('cycle')" class="whitespace-nowrap px-3 py-2"><span>Next<span class="max-md:hidden">&nbsp;Cycle</span></span></Button>
        </div>
        <Divider layout="vertical" class="hidden xl:block" />
        <Button :disabled="wireState.wires.length == 0" @click="resetDiagramLoop(true)" class="whitespace-nowrap px-3 py-2"><span>Reset<span class="max-md:hidden">&nbsp;Wires</span></span></Button>
      </div>
      <Divider class="my-0 max-sm:block hidden" />
      <div class="w-full overflow-x-auto py-2 px-1 text-center" style="scrollbar-width: auto; scrollbar-color: var(--p-surface-400) transparent;">
        <div class="inline-flex gap-1.5 items-center pb-1 mb-1">
          <a
            v-for="([key, val]) in (Object.entries(SEQUENCE_DATA) as [string, any][])"
            :key="key"
            @click.prevent="activateMacro(key)"
            href="#"
            class="transition-colors rounded text-sm xl:text-base px-2.5 py-1.5 xl:p-2 inline-flex items-center border border-transparent whitespace-nowrap cursor-pointer select-none"
            :class="{ 
              'outline outline-surface-300 hover:bg-surface-200 dark:outline-surface-600 dark:hover:bg-surface-800': wireState.macro !== key, 
              'bg-primary text-primary-contrast': wireState.macro === key && !isLoopDone,
              'outline outline-primary-500 bg-surface-100 dark:bg-surface-800': wireState.macro === key && isLoopDone 
            }"
          >
            {{ val.label }}
          </a>
        </div>
      </div>
    </div>
  </div>
</template>
