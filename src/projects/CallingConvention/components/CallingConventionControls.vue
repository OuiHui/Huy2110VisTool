<script setup lang="ts">
import { computed } from 'vue';
import { hex16 } from '../simulator';
import type { CallingConventionExample, MachineState, StepDefinition } from '../types';

const props = defineProps<{
  selectedExample: CallingConventionExample;
  instrIndex: number;
  blockIndex: number;
  totalInstrs: number;
  activeLineAddr: string | undefined;
  steps: ReadonlyArray<StepDefinition>;
  currentActor: 'caller' | 'callee';
  current: MachineState;
  registerChanged: { R6: boolean; R5: boolean; R7: boolean };
}>();

const emit = defineEmits<{
  'update:instrIndex': [value: number];
  instrPrev: [];
  instrNext: [];
  blockPrev: [];
  blockNext: [];
  reset: [];
}>();

// Slider position 0 = initial state (instrIndex = -1), 1..totalInstrs = executed instructions
const sliderModel = computed({
  get: () => props.instrIndex + 1,
  set: (value: number) => emit('update:instrIndex', value - 1)
});

const atStart = computed(() => props.instrIndex <= -1);
const atEnd = computed(() => props.instrIndex >= props.totalInstrs - 1);

const activeStep = computed(() => props.steps[props.blockIndex]);

type CodeToken = { text: string; kind: 'plain' | 'kw' | 'num' | 'comment' };

const C_KEYWORDS = new Set(['int', 'void', 'return', 'if', 'else', 'while', 'for']);

function tokenizeCLine(line: string): CodeToken[] {
  const commentIdx = line.indexOf('//');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens: CodeToken[] = [];
  const regex = /([A-Za-z_]\w*|\d+|[^A-Za-z0-9_]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(codePart)) !== null) {
    const text = match[0];
    if (C_KEYWORDS.has(text)) {
      tokens.push({ text, kind: 'kw' });
    } else if (/^\d+$/.test(text)) {
      tokens.push({ text, kind: 'num' });
    } else {
      tokens.push({ text, kind: 'plain' });
    }
  }
  if (commentPart) {
    tokens.push({ text: commentPart, kind: 'comment' });
  }
  return tokens;
}

const cLinesRaw = computed(() => props.selectedExample.cCode.split('\n'));

const cLines = computed(() =>
  cLinesRaw.value.map((line) => tokenizeCLine(line))
);

// Determine which C lines correspond to the active calling-convention step
const cLineHighlight = computed<{ lines: Set<number>; actor: 'caller' | 'callee' } | null>(() => {
  const step = props.blockIndex;
  if (step === 0) return null;

  const lines = cLinesRaw.value;
  let calleeCloseIdx = lines.findIndex((l) => l.trim() === '}');
  if (calleeCloseIdx < 0) calleeCloseIdx = 0;

  let callerMarkerIdx = lines.findIndex((l) => l.trim().startsWith('// caller'));
  let callerCallIdx = -1;
  if (callerMarkerIdx >= 0) {
    for (let i = callerMarkerIdx + 1; i < lines.length; i++) {
      if (lines[i].trim() && !lines[i].trim().startsWith('//')) {
        callerCallIdx = i;
        break;
      }
    }
  }

  // Caller steps (push args, JSR, pop return value, pop params)
  if (step === 1 || step === 2 || step === 15 || step === 16) {
    if (callerCallIdx >= 0) return { lines: new Set([callerCallIdx]), actor: 'caller' };
    return null;
  }

  // Callee body execution
  if (step === 9) {
    const body = new Set<number>();
    for (let i = 1; i < calleeCloseIdx; i++) {
      if (lines[i].trim() && !lines[i].trim().startsWith('//')) {
        body.add(i);
      }
    }
    if (body.size > 0) return { lines: body, actor: 'callee' };
  }

  // Callee RET
  if (step === 14 && calleeCloseIdx > 0) {
    return { lines: new Set([calleeCloseIdx]), actor: 'callee' };
  }

  // Callee prologue / epilogue (steps 3–8, 10–13)
  return { lines: new Set([0]), actor: 'callee' };
});

function getCLineClass(idx: number) {
  const hl = cLineHighlight.value;
  if (!hl || !hl.lines.has(idx)) return '';
  return `is-highlighted is-${hl.actor}`;
}

const sliderProgress = computed(() => {
  const max = Math.max(1, props.totalInstrs);
  return `${Math.round(((props.instrIndex + 1) / max) * 1000) / 10}%`;
});

const registers = computed(() => [
  {
    name: 'R5',
    role: 'FP',
    value: hex16(props.current.R5),
    changed: props.registerChanged.R5,
    accent: 'callee' as const
  },
  {
    name: 'R6',
    role: 'SP',
    value: hex16(props.current.R6),
    changed: props.registerChanged.R6,
    accent: 'caller' as const
  },
  {
    name: 'R7',
    role: 'RA',
    value: hex16(props.current.R7),
    changed: props.registerChanged.R7,
    accent: 'neutral' as const
  }
]);
</script>

<template>
  <div class="cc-controls-layout">
    <!-- C Source -->
    <div class="cc-card">
      <div class="cc-pane-header">
        <span>C Source</span>
        <span class="cc-pane-meta">{{ selectedExample.calleeName }}</span>
      </div>
      <div class="cc-c-source cc-mono" role="region" aria-label="C source code">
        <div
          v-for="(lineTokens, idx) in cLines"
          :key="idx"
          class="cc-c-line"
          :class="getCLineClass(idx)"
        >
          <span class="cc-c-ln" aria-hidden="true">{{ idx + 1 }}</span>
          <span class="cc-c-code"><template v-if="lineTokens.length === 0">&nbsp;</template><span
            v-for="(tok, ti) in lineTokens"
            :key="ti"
            :class="tok.kind !== 'plain' ? `cc-tok-${tok.kind}` : ''"
          >{{ tok.text }}</span></span>
        </div>
      </div>
    </div>

    <!-- Stepper -->
    <div class="cc-card">
      <div class="cc-pane-header">
        <span>Execution</span>
        <span class="cc-pane-meta cc-mono">
          {{ instrIndex + 1 }} / {{ totalInstrs }} instr
        </span>
      </div>

      <div class="cc-stepper-body">
        <div class="cc-btn-row">
          <div class="cc-btn-group" role="group" aria-label="Step by instruction">
            <span class="cc-group-label">Instr</span>
            <button
              type="button"
              class="cc-btn cc-btn-icon"
              title="Previous instruction (←)"
              aria-label="Previous instruction"
              @click="$emit('instrPrev')"
              :disabled="atStart"
            >
              <mdi-chevron-left />
            </button>
            <button
              type="button"
              class="cc-btn cc-btn-primary cc-btn-next"
              title="Next instruction (→)"
              aria-label="Next instruction"
              @click="$emit('instrNext')"
              :disabled="atEnd"
            >
              <span>Next</span>
              <mdi-chevron-right />
            </button>
          </div>

          <div class="cc-btn-group" role="group" aria-label="Step by block">
            <span class="cc-group-label">Step</span>
            <button
              type="button"
              class="cc-btn cc-btn-icon"
              title="Previous step block"
              aria-label="Previous step block"
              @click="$emit('blockPrev')"
              :disabled="blockIndex <= 0"
            >
              <mdi-chevron-double-left />
            </button>
            <button
              type="button"
              class="cc-btn cc-btn-icon"
              title="Next step block"
              aria-label="Next step block"
              @click="$emit('blockNext')"
              :disabled="blockIndex >= steps.length - 1"
            >
              <mdi-chevron-double-right />
            </button>
          </div>

          <button
            type="button"
            class="cc-btn cc-btn-reset"
            title="Reset to initial state"
            @click="$emit('reset')"
            :disabled="atStart"
          >
            <mdi-restart class="cc-reset-icon" />
            <span>Reset</span>
          </button>
        </div>

        <div class="cc-slider-wrap">
          <input
            type="range"
            class="cc-range"
            :min="0"
            :max="Math.max(0, totalInstrs)"
            :step="1"
            :value="sliderModel"
            :style="{ '--cc-range-pct': sliderProgress }"
            aria-label="Instruction timeline"
            @input="sliderModel = Number(($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
    </div>

    <!-- Active Step Readout -->
    <div class="cc-card cc-step-readout" :class="currentActor">
      <div class="cc-step-meta-row">
        <span class="cc-step-index cc-mono">
          {{ String(blockIndex).padStart(2, '0') }} / {{ String(steps.length - 1).padStart(2, '0') }}
          <template v-if="activeLineAddr"> &middot; {{ activeLineAddr }}</template>
        </span>
        <span class="cc-actor-tag" :class="currentActor">{{ currentActor }}</span>
      </div>
      <h2 class="cc-step-title">{{ activeStep?.title }}</h2>
      <p class="cc-step-detail">{{ activeStep?.detail }}</p>
      <pre v-if="activeStep?.asm" class="cc-step-asm cc-mono">{{ activeStep.asm }}</pre>
    </div>

    <!-- Registers (pulled directly below active step) -->
    <div class="cc-card cc-regs-card">
      <div class="cc-pane-header">
        <span>Registers</span>
        <span class="cc-pane-meta">Frame &amp; link</span>
      </div>
      <div class="cc-reg-grid">
        <div
          v-for="reg in registers"
          :key="reg.name"
          class="cc-reg-cell"
          :class="[`accent-${reg.accent}`, { changed: reg.changed }]"
        >
          <div class="cc-reg-head">
            <span class="cc-reg-name cc-mono">{{ reg.name }}</span>
            <span class="cc-reg-role">{{ reg.role }}</span>
          </div>
          <div class="cc-reg-val cc-mono">{{ reg.value }}</div>
        </div>
      </div>
    </div>
  </div>
</template>
