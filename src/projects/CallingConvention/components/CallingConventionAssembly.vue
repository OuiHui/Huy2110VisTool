<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue';
import type { AsmLine, StepActor } from '../types';
import { splitAsmComment } from '../useCallingConvention';

const props = defineProps<{
  blockIndex: number;
  activeLineAddr: string | undefined;
  currentActor: StepActor;
  callerAsm: AsmLine[];
  calleeAsm: AsmLine[];
  calleeName: string;
}>();

type AsmGroup =
  | { kind: 'block'; step: number; lines: AsmLine[] }
  | { kind: 'spacer'; text: string };

function groupLines(lines: AsmLine[]): AsmGroup[] {
  const groups: AsmGroup[] = [];
  let current: { step: number; lines: AsmLine[] } | null = null;

  for (const line of lines) {
    if (line.step < 0) {
      if (current) {
        groups.push({ kind: 'block', ...current });
        current = null;
      }
      groups.push({ kind: 'spacer', text: line.text });
    } else if (current && current.step === line.step) {
      current.lines.push(line);
    } else {
      if (current) groups.push({ kind: 'block', ...current });
      current = { step: line.step, lines: [line] };
    }
  }
  if (current) groups.push({ kind: 'block', ...current });
  return groups;
}

const groupedCallerAsm = computed(() => groupLines(props.callerAsm));
const groupedCalleeAsm = computed(() => groupLines(props.calleeAsm));

const callerContainer = ref<HTMLElement | null>(null);
const calleeContainer = ref<HTMLElement | null>(null);

function scrollBlockIntoView(container: HTMLElement | null) {
  if (!container) return;
  const active =
    (container.querySelector('.cc-asm-line.active-instr') as HTMLElement | null) ??
    (container.querySelector('.cc-asm-block.current') as HTMLElement | null);
  if (active) active.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

watch(
  () => [props.blockIndex, props.activeLineAddr],
  async () => {
    await nextTick();
    scrollBlockIntoView(callerContainer.value);
    scrollBlockIntoView(calleeContainer.value);
  }
);
</script>

<template>
  <div class="cc-asm-wrap">
    <div class="cc-pane-header">
      <span>LC-3 Assembly</span>
      <span class="cc-pane-meta cc-mono">x3000 / x3300</span>
    </div>

    <div class="cc-asm-grid">
      <!-- Caller column -->
      <div class="cc-asm-col" :class="{ 'is-inactive': blockIndex > 0 && currentActor !== 'caller' }">
        <div class="cc-asm-col-head caller">
          <span class="cc-asm-role">Caller</span>
          <span class="cc-asm-origin cc-mono">.ORIG x3000</span>
        </div>
        <div ref="callerContainer" class="cc-asm-scroll cc-mono" role="list" aria-label="Caller assembly">
          <template v-for="(group, gi) in groupedCallerAsm" :key="gi">
            <div v-if="group.kind === 'spacer'" class="cc-asm-spacer" :class="{ 'is-directive': Boolean(group.text) }" aria-hidden="true">
              <span v-if="group.text" class="cc-asm-directive">{{ group.text }}</span>
            </div>
            <div
              v-else
              :class="['cc-asm-block', 'caller', { current: blockIndex === group.step }]"
              role="group"
            >
              <div
                v-for="(line, li) in group.lines"
                :key="li"
                :class="[
                  'cc-asm-line',
                  'caller',
                  { 'active-instr': activeLineAddr !== undefined && activeLineAddr === line.addr }
                ]"
                role="listitem"
              >
                <span class="cc-asm-addr">{{ line.addr ?? '' }}</span>
                <span class="cc-asm-text"><span
                  v-if="splitAsmComment(line.text).code"
                  class="cc-asm-code"
                >{{ splitAsmComment(line.text).code }}</span><span
                  v-if="splitAsmComment(line.text).comment"
                  class="cc-asm-comment"
                >{{ splitAsmComment(line.text).comment }}</span></span>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Callee column -->
      <div class="cc-asm-col" :class="{ 'is-inactive': blockIndex === 0 || currentActor !== 'callee' }">
        <div class="cc-asm-col-head callee">
          <span class="cc-asm-role">Callee</span>
          <span class="cc-asm-origin cc-mono">{{ calleeName }}</span>
        </div>
        <div ref="calleeContainer" class="cc-asm-scroll cc-mono" role="list" aria-label="Callee assembly">
          <template v-for="(group, gi) in groupedCalleeAsm" :key="gi">
            <div v-if="group.kind === 'spacer'" class="cc-asm-spacer" :class="{ 'is-directive': Boolean(group.text) }" aria-hidden="true">
              <span v-if="group.text" class="cc-asm-directive">{{ group.text }}</span>
            </div>
            <div
              v-else
              :class="['cc-asm-block', 'callee', { current: blockIndex === group.step && currentActor === 'callee' }]"
              role="group"
            >
              <div
                v-for="(line, li) in group.lines"
                :key="li"
                :class="[
                  'cc-asm-line',
                  'callee',
                  {
                    'active-instr': activeLineAddr !== undefined && activeLineAddr === line.addr,
                    'is-meta-line': !line.addr
                  }
                ]"
                role="listitem"
              >
                <span class="cc-asm-addr">{{ line.addr ?? '' }}</span>
                <span class="cc-asm-text"><span
                  v-if="splitAsmComment(line.text).code"
                  class="cc-asm-code"
                >{{ splitAsmComment(line.text).code }}</span><span
                  v-if="splitAsmComment(line.text).comment"
                  class="cc-asm-comment"
                >{{ splitAsmComment(line.text).comment }}</span></span>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>
