<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { CallingConventionExample, MachineState } from '../types';
import {
  STACK_BUG_SCENARIOS,
  buildStackQuizSlots,
  formatR5Offset,
  getOffsetChoices,
  shuffleItems,
  type StackQuizSlot,
} from '../practice';

interface StackItem {
  address: number;
  label: string;
  kind: 'initial-sp' | 'arg' | 'return-value' | 'return-addr' | 'old-r5' | 'local' | 'saved-reg';
  name?: string;
}

type FrameMode = 'view' | 'offsets' | 'build' | 'bugs';

const props = defineProps<{
  selectedExample: CallingConventionExample;
  blockIndex: number;
  returnAddr: string;
  current: MachineState;
}>();

const mode = ref<FrameMode>('view');

// ── Normal view stack items (unchanged behavior) ────────────────────────────
const stackItems = computed<StackItem[]>(() => {
  const items: StackItem[] = [];
  const { numParams, numLocals, argNames, localNames, usedRegs } = props.selectedExample;

  for (let i = usedRegs.length - 1; i >= 0; i--) {
    const addr = 0xFE00 - numParams - 4 - numLocals - i;
    items.push({
      address: addr,
      label: `${usedRegs[i]} Saved`,
      kind: 'saved-reg',
      name: usedRegs[i],
    });
  }

  for (let i = numLocals - 1; i >= 0; i--) {
    const addr = 0xFE00 - numParams - 4 - i;
    items.push({
      address: addr,
      label: `Local: ${localNames[i]}`,
      kind: 'local',
      name: localNames[i],
    });
  }

  items.push({ address: 0xFE00 - numParams - 3, label: 'Old R5', kind: 'old-r5' });
  items.push({ address: 0xFE00 - numParams - 2, label: 'Return Address (old R7)', kind: 'return-addr' });
  items.push({ address: 0xFE00 - numParams - 1, label: 'Return Value', kind: 'return-value' });

  for (let i = 0; i < numParams; i++) {
    const addr = 0xFE00 - numParams + i;
    items.push({
      address: addr,
      label: `Arg: ${argNames[i]}`,
      kind: 'arg',
      name: argNames[i],
    });
  }

  items.push({ address: 0xFE00, label: '⋮', kind: 'initial-sp' });
  return items;
});

function getDisplayValue(item: StackItem): string {
  if (item.kind === 'initial-sp') return '';
  const cell = props.current.memory.get(item.address);
  if (cell && cell.value !== '') {
    return cell.value;
  }
  return '????';
}

// ── Shared quiz layout for the selected example ─────────────────────────────
const quizSlots = computed<StackQuizSlot[]>(() => buildStackQuizSlots(props.selectedExample));
const offsetChoices = computed<number[]>(() => getOffsetChoices(quizSlots.value));

// ── Mode 1: Find the Offset ─────────────────────────────────────────────────
const offsetAnswers = ref<Record<string, string>>({});
const offsetChecked = ref(false);
const showOffsetHint = ref(false);

const offsetScore = computed(() => {
  let correct = 0;
  for (const slot of quizSlots.value) {
    if (offsetAnswers.value[slot.id] === String(slot.offset)) correct++;
  }
  return correct;
});

const offsetAllFilled = computed(() =>
  quizSlots.value.every((slot) => offsetAnswers.value[slot.id] !== undefined && offsetAnswers.value[slot.id] !== '')
);

function resetOffsetQuiz() {
  offsetAnswers.value = {};
  offsetChecked.value = false;
  showOffsetHint.value = false;
}

function checkOffsetQuiz() {
  offsetChecked.value = true;
}

function revealOffsetQuiz() {
  const filled: Record<string, string> = {};
  for (const slot of quizSlots.value) {
    filled[slot.id] = String(slot.offset);
  }
  offsetAnswers.value = filled;
  offsetChecked.value = true;
}

function isOffsetCorrect(slot: StackQuizSlot): boolean {
  return offsetAnswers.value[slot.id] === String(slot.offset);
}

// ── Mode 2: Build the Stack ─────────────────────────────────────────────────
const buildPlacements = ref<Record<string, string>>({}); // targetSlotId -> placedSlotId
const buildBankOrder = ref<string[]>([]);
const activeTargetSlotId = ref<string | null>(null);
const draggingSlotId = ref<string | null>(null);
const buildChecked = ref(false);

const slotById = computed(() => {
  const map = new Map<string, StackQuizSlot>();
  for (const s of quizSlots.value) map.set(s.id, s);
  return map;
});

const placedSet = computed(() => new Set(Object.values(buildPlacements.value)));

const unplacedBankSlots = computed(() =>
  buildBankOrder.value
    .filter((id) => !placedSet.value.has(id))
    .map((id) => slotById.value.get(id))
    .filter((s): s is StackQuizSlot => Boolean(s))
);

const buildScore = computed(() => {
  let correct = 0;
  for (const slot of quizSlots.value) {
    if (buildPlacements.value[slot.id] === slot.id) correct++;
  }
  return correct;
});

const buildAllFilled = computed(() =>
  quizSlots.value.every((slot) => Boolean(buildPlacements.value[slot.id]))
);

const firstWrongBuildNote = computed(() => {
  if (!buildChecked.value) return '';
  const wrong = quizSlots.value.find((s) => buildPlacements.value[s.id] !== s.id);
  return wrong ? wrong.explanation : '';
});

function initBuildQuiz() {
  buildPlacements.value = {};
  buildBankOrder.value = shuffleItems(quizSlots.value.map((s) => s.id));
  activeTargetSlotId.value = quizSlots.value[quizSlots.value.length - 1]?.id ?? null; // start at highest address (bottom)
  buildChecked.value = false;
}

function findNextEmptySlotId(): string | null {
  for (let i = quizSlots.value.length - 1; i >= 0; i--) {
    const id = quizSlots.value[i].id;
    if (!buildPlacements.value[id]) return id;
  }
  return null;
}

function placeChip(chipSlotId: string, targetSlotId?: string) {
  const target = targetSlotId ?? (activeTargetSlotId.value && !buildPlacements.value[activeTargetSlotId.value]
    ? activeTargetSlotId.value
    : findNextEmptySlotId());
  if (!target) return;

  const next: Record<string, string> = {};
  for (const [k, v] of Object.entries(buildPlacements.value)) {
    if (v !== chipSlotId && k !== target) next[k] = v;
  }
  next[target] = chipSlotId;
  buildPlacements.value = next;
  buildChecked.value = false;
  activeTargetSlotId.value = findNextEmptySlotId();
}

function onTargetSlotClick(targetSlotId: string) {
  if (buildPlacements.value[targetSlotId]) {
    const next = { ...buildPlacements.value };
    delete next[targetSlotId];
    buildPlacements.value = next;
    activeTargetSlotId.value = targetSlotId;
    buildChecked.value = false;
  } else {
    activeTargetSlotId.value = targetSlotId;
  }
}

function onChipDragStart(chipSlotId: string) {
  draggingSlotId.value = chipSlotId;
}

function onSlotDrop(targetSlotId: string) {
  if (!draggingSlotId.value) return;
  placeChip(draggingSlotId.value, targetSlotId);
  draggingSlotId.value = null;
}

function checkBuildQuiz() {
  buildChecked.value = true;
}

function revealBuildQuiz() {
  const filled: Record<string, string> = {};
  for (const slot of quizSlots.value) filled[slot.id] = slot.id;
  buildPlacements.value = filled;
  buildChecked.value = true;
  activeTargetSlotId.value = null;
}

// ── Mode 3: Spot the Bug ────────────────────────────────────────────────────
const bugIndex = ref(0);
const selectedBugChoiceId = ref<string | null>(null);
const bugChecked = ref(false);
const bugStats = ref({ answered: 0, correct: 0 });

const currentBug = computed(() => STACK_BUG_SCENARIOS[bugIndex.value] ?? STACK_BUG_SCENARIOS[0]);
const isBugCorrect = computed(
  () => bugChecked.value && selectedBugChoiceId.value === currentBug.value.correctChoiceId
);

function selectBugChoice(choiceId: string) {
  if (bugChecked.value) return;
  selectedBugChoiceId.value = choiceId;
}

function checkBugAnswer() {
  if (!selectedBugChoiceId.value || bugChecked.value) return;
  bugChecked.value = true;
  bugStats.value = {
    answered: bugStats.value.answered + 1,
    correct: bugStats.value.correct + (selectedBugChoiceId.value === currentBug.value.correctChoiceId ? 1 : 0),
  };
}

function nextBugScenario(delta = 1) {
  const total = STACK_BUG_SCENARIOS.length;
  bugIndex.value = (bugIndex.value + delta + total) % total;
  selectedBugChoiceId.value = null;
  bugChecked.value = false;
}

function getBugChoiceClass(choiceId: string) {
  if (!bugChecked.value) {
    return { 'is-selected': selectedBugChoiceId.value === choiceId };
  }
  if (choiceId === currentBug.value.correctChoiceId) return { 'is-correct': true };
  if (choiceId === selectedBugChoiceId.value) return { 'is-wrong': true };
  return {};
}

// Re-initialize example-dependent quizzes whenever the selected example changes
watch(
  () => props.selectedExample.id,
  () => {
    resetOffsetQuiz();
    initBuildQuiz();
  },
  { immediate: true }
);
</script>

<template>
  <Card class="cc-stack-card">
    <template #title>
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <span>Stack Frame</span>
        <div class="cc-mode-tabs" role="tablist" aria-label="Stack Frame mode">
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'view'"
            :class="['cc-mode-tab', { 'is-active': mode === 'view' }]"
            @click="mode = 'view'"
          >View</button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'offsets'"
            :class="['cc-mode-tab', { 'is-active': mode === 'offsets' }]"
            @click="mode = 'offsets'"
          >Offsets</button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'build'"
            :class="['cc-mode-tab', { 'is-active': mode === 'build' }]"
            @click="mode = 'build'"
          >Build</button>
          <button
            type="button"
            role="tab"
            :aria-selected="mode === 'bugs'"
            :class="['cc-mode-tab', { 'is-active': mode === 'bugs' }]"
            @click="mode = 'bugs'"
          >Spot Bug</button>
        </div>
      </div>
    </template>
    <template #content>
      <!-- ═══ VIEW MODE (original visualizer) ═══ -->
      <div v-if="mode === 'view'" class="stack-diagram font-mono text-[12px] shadow-sm flex flex-col">
        <div class="stack-item ellipsis">
          <div class="w-14 pr-2 py-2 text-right font-bold">&nbsp;</div>
          <div class="flex-1 py-1 text-center font-bold text-lg leading-none">&#8942;</div>
          <div class="w-20 p-2 text-center font-mono"></div>
        </div>

        <template v-for="item in stackItems" :key="item.address">
          <div v-if="item.kind === 'initial-sp'" class="stack-item ellipsis">
            <div class="w-14 pr-2 text-right font-mono font-bold flex flex-col justify-center items-end text-[10px] leading-tight select-none">
              <span
                class="stack-ptr-r6 transition-all duration-300 ease-in-out"
                :class="current.R6 === item.address ? 'opacity-100 translate-y-0' : 'opacity-0 h-0 w-0 overflow-hidden pointer-events-none'"
              >
                R6&nbsp;&rarr;
              </span>
              <span
                class="stack-ptr-r5 transition-all duration-300 ease-in-out"
                :class="current.R5 === item.address ? 'opacity-100 translate-y-0' : 'opacity-0 h-0 w-0 overflow-hidden pointer-events-none'"
              >
                R5&nbsp;&rarr;
              </span>
            </div>
            <div class="flex-1 py-1 text-center font-bold text-lg leading-none">&#8942;</div>
            <div class="w-20 p-2 text-center font-mono"></div>
          </div>

          <div
            v-else
            :class="[
              'stack-item',
              item.kind,
              { 'active-step': current.highlightAddrs.has(item.address) }
            ]"
          >
            <div class="w-14 pr-2 text-right font-mono font-bold flex flex-col justify-center items-end text-[10px] leading-tight select-none">
              <span
                class="stack-ptr-r6 transition-all duration-300 ease-in-out"
                :class="current.R6 === item.address ? 'opacity-100 translate-y-0' : 'opacity-0 h-0 w-0 overflow-hidden pointer-events-none'"
              >
                R6&nbsp;&rarr;
              </span>
              <span
                class="stack-ptr-r5 transition-all duration-300 ease-in-out"
                :class="current.R5 === item.address ? 'opacity-100 translate-y-0' : 'opacity-0 h-0 w-0 overflow-hidden pointer-events-none'"
              >
                R5&nbsp;&rarr;
              </span>
            </div>
            <div class="flex-1 p-2 text-center">{{ item.label }}</div>
            <div
              class="w-20 p-2 text-center font-mono"
              :class="{ 'value-resolved': getDisplayValue(item) !== '????' }"
            >
              {{ getDisplayValue(item) }}
            </div>
          </div>
        </template>
      </div>

      <!-- ═══ FIND THE OFFSET QUIZ ═══ -->
      <div v-else-if="mode === 'offsets'" class="flex flex-col gap-2">
        <div class="cc-quiz-banner">
          Identify the <strong>R5-relative offset</strong> for every slot in <span class="font-mono">{{ selectedExample.calleeName }}</span>.
          <span v-if="showOffsetHint" class="block mt-1 text-emerald-300">
            Hint: R5 points at the first local (R5 + 0). Moving down toward caller args adds +1; moving up toward saved regs subtracts 1.
          </span>
        </div>

        <div class="stack-diagram font-mono text-[12px] shadow-sm flex flex-col">
          <div class="stack-item ellipsis">
            <div class="w-11 pr-1.5 py-1 text-right font-bold">&nbsp;</div>
            <div class="flex-1 py-0.5 text-center font-bold text-base leading-none">&#8942;</div>
            <div class="w-24 p-1 text-center text-[10px] uppercase tracking-wider text-slate-400">Offset</div>
          </div>

          <div
            v-for="slot in quizSlots"
            :key="slot.id"
            :class="[
              'stack-item',
              slot.kind,
              offsetChecked ? (isOffsetCorrect(slot) ? 'quiz-correct' : 'quiz-wrong') : ''
            ]"
            :title="offsetChecked ? slot.explanation : ''"
          >
            <div class="w-11 pr-1.5 text-right font-mono font-bold text-[10px] leading-tight select-none">
              <span v-if="showOffsetHint || offsetChecked" :class="slot.offset === 0 ? 'stack-ptr-r5' : 'opacity-0'">
                R5&nbsp;&rarr;
              </span>
            </div>
            <div class="flex-1 px-2 py-1.5 text-center text-[11px]">{{ slot.label }}</div>
            <div class="w-24 px-1.5 py-1 flex flex-col items-center gap-0.5">
              <select
                v-model="offsetAnswers[slot.id]"
                class="cc-offset-select"
                :aria-label="`R5 offset for ${slot.label}`"
                @change="offsetChecked = false"
              >
                <option value="">R5 + ?</option>
                <option v-for="val in offsetChoices" :key="val" :value="String(val)">
                  {{ formatR5Offset(val) }}
                </option>
              </select>
              <span
                v-if="offsetChecked && !isOffsetCorrect(slot)"
                class="text-[10px] font-bold text-emerald-300"
              >
                {{ slot.offsetText }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="offsetChecked" class="cc-quiz-banner flex items-center justify-between gap-2">
          <span :class="offsetScore === quizSlots.length ? 'text-emerald-300 font-semibold' : 'text-amber-200 font-semibold'">
            {{ offsetScore === quizSlots.length ? 'Perfect!' : `${offsetScore} / ${quizSlots.length} correct` }}
          </span>
          <span class="text-[11px] opacity-80">Hover any slot for explanation.</span>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <Button size="small" :disabled="!offsetAllFilled" @click="checkOffsetQuiz" class="!px-2.5 !py-1 text-xs">Check Offsets</Button>
          <Button size="small" severity="secondary" @click="showOffsetHint = !showOffsetHint" class="!px-2 !py-1 text-xs">
            {{ showOffsetHint ? 'Hide Hint' : 'Hint' }}
          </Button>
          <Button size="small" severity="secondary" @click="revealOffsetQuiz" class="!px-2 !py-1 text-xs">Reveal</Button>
          <Button size="small" severity="secondary" @click="resetOffsetQuiz" class="!px-2 !py-1 text-xs">Reset</Button>
        </div>
      </div>

      <!-- ═══ BUILD THE STACK QUIZ ═══ -->
      <div v-else-if="mode === 'build'" class="flex flex-col gap-2">
        <div class="cc-quiz-banner">
          Click (or drag) slots from the bank into the frame from bottom (args) to top (saved regs). Click a filled slot to remove it.
        </div>

        <div class="stack-diagram font-mono text-[12px] shadow-sm flex flex-col">
          <div
            v-for="slot in quizSlots"
            :key="slot.id"
            :class="[
              'stack-item',
              buildChecked
                ? (buildPlacements[slot.id] === slot.id ? 'quiz-correct' : 'quiz-wrong')
                : ''
            ]"
            @dragover.prevent
            @drop.prevent="onSlotDrop(slot.id)"
          >
            <div class="w-16 px-1.5 py-1.5 text-right font-mono font-bold text-[10px] leading-tight select-none whitespace-nowrap">
              <span :class="slot.offset === 0 ? 'stack-ptr-r5' : 'text-slate-300'">
                {{ slot.offset === 0 ? 'R5→ 0' : slot.offsetText }}
              </span>
            </div>
            <div class="flex-1 px-1.5 py-1">
              <button
                type="button"
                class="cc-build-slot"
                :class="{
                  'is-filled': Boolean(buildPlacements[slot.id]),
                  'is-target': activeTargetSlotId === slot.id && !buildPlacements[slot.id],
                }"
                :title="buildPlacements[slot.id] ? 'Click to return to bank' : `Select target slot ${slot.offsetText}`"
                @click="onTargetSlotClick(slot.id)"
              >
                <template v-if="buildPlacements[slot.id]">
                  {{ slotById.get(buildPlacements[slot.id])?.shortLabel ?? '?' }}
                </template>
                <template v-else>drop / click</template>
              </button>
              <div
                v-if="buildChecked && buildPlacements[slot.id] !== slot.id"
                class="text-[10px] text-emerald-300 text-center mt-0.5"
              >
                Expected: {{ slot.shortLabel }}
              </div>
            </div>
          </div>
        </div>

        <div v-if="unplacedBankSlots.length" class="flex flex-wrap gap-1.5 pt-0.5">
          <button
            v-for="chip in unplacedBankSlots"
            :key="chip.id"
            type="button"
            class="cc-bank-chip"
            draggable="true"
            @dragstart="onChipDragStart(chip.id)"
            @click="placeChip(chip.id)"
          >
            {{ chip.shortLabel }}
          </button>
        </div>

        <div v-if="buildChecked" class="cc-quiz-banner">
          <div :class="buildScore === quizSlots.length ? 'text-emerald-300 font-semibold' : 'text-amber-200 font-semibold'">
            {{ buildScore === quizSlots.length ? 'Stack frame built perfectly!' : `${buildScore} / ${quizSlots.length} slots in the right place` }}
          </div>
          <p v-if="firstWrongBuildNote" class="mt-0.5 text-[11px] opacity-90">{{ firstWrongBuildNote }}</p>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <Button size="small" :disabled="!buildAllFilled" @click="checkBuildQuiz" class="!px-2.5 !py-1 text-xs">Check Stack</Button>
          <Button size="small" severity="secondary" @click="revealBuildQuiz" class="!px-2 !py-1 text-xs">Reveal</Button>
          <Button size="small" severity="secondary" @click="initBuildQuiz" class="!px-2 !py-1 text-xs">Shuffle</Button>
        </div>
      </div>

      <!-- ═══ SPOT THE BUG QUIZ ═══ -->
      <div v-else class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="font-semibold text-amber-200">
            {{ currentBug.title }} ({{ bugIndex + 1 }}/{{ STACK_BUG_SCENARIOS.length }})
          </span>
          <span class="actor-chip !text-[10px] !py-0.5 !px-2">{{ currentBug.section }}</span>
        </div>

        <div class="cc-quiz-banner">
          {{ currentBug.summary }}
          <span v-if="bugStats.answered > 0" class="block mt-1 font-mono text-[10px] text-emerald-300">
            Score: {{ bugStats.correct }} / {{ bugStats.answered }} caught
          </span>
        </div>

        <div class="cc-bug-snippet">
          <div
            v-for="(line, li) in currentBug.lines"
            :key="li"
            class="cc-bug-line"
            :class="{ 'is-buggy-revealed': bugChecked && line.isBuggy }"
          >
            <span>{{ line.code }}</span><span v-if="line.comment" class="text-slate-400"> {{ line.comment }}</span>
          </div>
        </div>

        <div class="flex flex-col gap-1.5">
          <button
            v-for="choice in currentBug.choices"
            :key="choice.id"
            type="button"
            class="cc-bug-choice"
            :class="getBugChoiceClass(choice.id)"
            :disabled="bugChecked"
            @click="selectBugChoice(choice.id)"
          >
            {{ choice.label }}
          </button>
        </div>

        <template v-if="bugChecked">
          <div class="cc-quiz-banner">
            <div :class="isBugCorrect ? 'text-emerald-300 font-semibold' : 'text-red-300 font-semibold'">
              {{ isBugCorrect ? 'Bug caught!' : 'Not quite — check the highlighted lines.' }}
            </div>
            <p class="mt-1 text-[11px] leading-snug">{{ currentBug.explanation }}</p>
          </div>

          <div class="stack-diagram font-mono text-[11px] flex flex-col">
            <div
              v-for="(row, ri) in currentBug.stackImpact"
              :key="ri"
              class="stack-item"
              :class="{ 'quiz-wrong': row.bad }"
            >
              <div class="w-14 px-1.5 py-1 text-right font-bold text-[10px] whitespace-nowrap">{{ row.offsetLabel }}</div>
              <div class="flex-1 px-2 py-1 text-center">{{ row.content }}</div>
            </div>
          </div>
        </template>

        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex gap-1.5">
            <Button v-if="!bugChecked" size="small" :disabled="!selectedBugChoiceId" @click="checkBugAnswer" class="!px-2.5 !py-1 text-xs">
              Check Bug
            </Button>
            <Button v-else size="small" @click="nextBugScenario(1)" class="!px-2.5 !py-1 text-xs">
              Next Bug
            </Button>
          </div>
          <div class="flex gap-1">
            <Button size="small" severity="secondary" aria-label="Previous bug scenario" @click="nextBugScenario(-1)" class="!px-2 !py-1 text-xs">Prev</Button>
            <Button size="small" severity="secondary" aria-label="Next bug scenario" @click="nextBugScenario(1)" class="!px-2 !py-1 text-xs">Skip</Button>
          </div>
        </div>
      </div>
    </template>
  </Card>
</template>
