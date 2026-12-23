import { computed, ref } from 'vue';
import { SCENARIOS } from './data';
import {
  buildExpressionRows,
  cloneCells,
  findTargetCell,
  formatHex,
  getIncomingPointers,
  getTracedIds,
} from './memoryGraph';
import { replaySandboxStatements } from './sandboxEngine';
import type {
  DiagnosticBanner,
  HazardMode,
  MemoryCell,
  SandboxSnapshot,
  SandboxState,
  ScenarioKey,
  ScenarioStep,
} from './types';

const INITIAL_SANDBOX_STATEMENTS = [
  'int x = 10;',
  'int *p = &x;',
];

function buildSandboxState(statements: string[], history: SandboxSnapshot[] = [], highlightIndex?: number): SandboxState {
  const result = replaySandboxStatements(statements, highlightIndex);
  return {
    statements: [...statements],
    entries: result.entries,
    cells: result.cells,
    nextStackAddr: result.nextStackAddr,
    nextHeapAddr: result.nextHeapAddr,
    intCount: result.intCount,
    heapCount: result.heapCount,
    ptrCount: result.ptrCount,
    history,
  };
}

function createInitialSandbox(): SandboxState {
  return buildSandboxState(INITIAL_SANDBOX_STATEMENTS, [], -1);
}

function captureSnapshot(sb: SandboxState, selectedId: string | null): SandboxSnapshot {
  return {
    statements: [...sb.statements],
    selectedCellId: selectedId,
  };
}

export function usePointerInspector() {
  const scenario = ref<ScenarioKey>('basics');
  const step = ref(0);
  const cells = ref<MemoryCell[]>([]);
  const selectedCellId = ref<string | null>(null);
  const hoveredCellId = ref<string | null>(null);
  const diagMessage = ref<DiagnosticBanner | null>(null);
  const animTick = ref(0);
  const sandbox = ref<SandboxState>(createInitialSandbox());

  const currentScenario = computed(() =>
    scenario.value === 'sandbox' ? null : SCENARIOS[scenario.value]
  );

  const currentStepData = computed<ScenarioStep | null>(() => {
    if (!currentScenario.value) return null;
    return currentScenario.value.steps[step.value] ?? null;
  });

  const activeCellId = computed(() => hoveredCellId.value || selectedCellId.value);
  const tracedIds = computed(() => getTracedIds(cells.value, activeCellId.value));

  const inspectedCell = computed<MemoryCell | null>(() => {
    const active = activeCellId.value;
    return cells.value.find((c) => c.id === active) ?? cells.value[0] ?? null;
  });

  const expressionRows = computed(() => buildExpressionRows(cells.value));

  const mutablePtrs = computed<MemoryCell[]>(() => {
    const list = cells.value;
    return list.filter((c) => {
      if (!c.isPointer || c.value === 0) return false;
      const t = findTargetCell(list, c.value);
      if (!t || t.freed) return false;
      if (c.type === 'int**') {
        const t2 = findTargetCell(list, t.value);
        return Boolean(t2 && !t2.freed && !t2.isPointer);
      }
      return !t.isPointer;
    });
  });

  function applySandboxStatements(nextStatements: string[], highlightIndex = nextStatements.length - 1, pushUndo = true) {
    const prevHistory = pushUndo
      ? [...sandbox.value.history, captureSnapshot(sandbox.value, selectedCellId.value)]
      : [...sandbox.value.history];

    const result = replaySandboxStatements(nextStatements, highlightIndex);
    sandbox.value = {
      statements: [...nextStatements],
      entries: result.entries,
      cells: result.cells,
      nextStackAddr: result.nextStackAddr,
      nextHeapAddr: result.nextHeapAddr,
      intCount: result.intCount,
      heapCount: result.heapCount,
      ptrCount: result.ptrCount,
      history: prevHistory,
    };

    if (scenario.value === 'sandbox') {
      cells.value = sandbox.value.cells;
      if (result.lastTouchedCellId) {
        selectedCellId.value = result.lastTouchedCellId;
      } else if (!cells.value.some((c) => c.id === selectedCellId.value)) {
        selectedCellId.value = cells.value[0]?.id ?? null;
      }
      animTick.value += 1;
    }
  }

  function loadScenario(scenarioKey: ScenarioKey, stepIndex = 0) {
    scenario.value = scenarioKey;
    step.value = stepIndex;
    diagMessage.value = null;
    hoveredCellId.value = null;

    if (scenarioKey === 'sandbox') {
      if (sandbox.value.cells.length === 0 && sandbox.value.statements.length === 0) {
        sandbox.value = createInitialSandbox();
      }
      cells.value = sandbox.value.cells;
      if (!cells.value.some((c) => c.id === selectedCellId.value)) {
        selectedCellId.value = cells.value[0]?.id ?? null;
      }
    } else {
      const sc = SCENARIOS[scenarioKey];
      const clamped = Math.max(0, Math.min(stepIndex, sc.steps.length - 1));
      step.value = clamped;
      cells.value = cloneCells(sc.steps[clamped].cells);
      const changed = [...cells.value].reverse().find((c) => c.changed);
      selectedCellId.value = changed ? changed.id : (cells.value[0]?.id ?? null);
    }

    animTick.value += 1;
  }

  function prevStep() {
    if (scenario.value === 'sandbox') return;
    if (step.value > 0) loadScenario(scenario.value, step.value - 1);
  }

  function nextStep() {
    if (scenario.value === 'sandbox') return;
    const total = SCENARIOS[scenario.value].steps.length;
    if (step.value < total - 1) loadScenario(scenario.value, step.value + 1);
  }

  function resetScenario() {
    loadScenario(scenario.value, 0);
  }

  function resolveDerefTarget(ptrId: string): MemoryCell | null {
    const ptr = cells.value.find((c) => c.id === ptrId);
    if (!ptr) return null;
    let dst = findTargetCell(cells.value, ptr.value);
    if (ptr.type === 'int**' && dst) {
      dst = findTargetCell(cells.value, dst.value);
    }
    return dst && !dst.freed ? dst : null;
  }

  function applyDerefWrite(ptrId: string, val: number) {
    if (Number.isNaN(val)) return;
    const ptr = cells.value.find((c) => c.id === ptrId);
    if (!ptr) return;
    const dst = resolveDerefTarget(ptrId);
    if (!dst) return;

    if (scenario.value === 'sandbox') {
      const pref = ptr.type === 'int**' ? '**' : '*';
      applySandboxStatements([...sandbox.value.statements, `${pref}${ptr.name} = ${val};`]);
      return;
    }

    for (const c of cells.value) c.changed = false;
    dst.value = val;
    dst.changed = true;
    animTick.value += 1;
  }

  function triggerHazard(mode: HazardMode) {
    diagMessage.value =
      mode === 'dangling'
        ? {
            title: '[UB / ASAN: heap-use-after-free]',
            detail: 'Attempted access at 0x2000 via *hp. Heap block was already reclaimed by free(hp).',
          }
        : {
            title: '[SIGSEGV: Segmentation Fault]',
            detail: 'Attempted to dereference *hp at 0x0000 (NULL Guard). Process halted safely by OS.',
          };
  }

  function sandboxAddInt(customVal?: number) {
    const sb = sandbox.value;
    const name = 'v' + sb.intCount;
    const val = typeof customVal === 'number' && !Number.isNaN(customVal) ? customVal : 42;
    applySandboxStatements([...sb.statements, `int ${name} = ${val};`]);
  }

  function sandboxAddHeap(customVal?: number) {
    const sb = sandbox.value;
    const idx = sb.heapCount;
    const pName = `hp${idx}`;
    const val = typeof customVal === 'number' && !Number.isNaN(customVal) ? customVal : (idx + 1) * 25;
    applySandboxStatements([...sb.statements, `int *${pName} = malloc(sizeof(int)); *${pName} = ${val};`]);
  }

  function sandboxAddPtr(targetId: string) {
    const sb = sandbox.value;
    const target = sb.cells.find((c) => c.id === targetId);
    if (!target) return;
    const name = 'p' + sb.ptrCount;
    const stars = '*'.repeat((target.type.match(/\*/g) ?? []).length + 1);
    applySandboxStatements([...sb.statements, `int ${stars}${name} = &${target.name};`]);
  }

  function sandboxReassign(ptrId: string, dstId: string) {
    const sb = sandbox.value;
    const ptr = sb.cells.find((c) => c.id === ptrId);
    if (!ptr) return;
    if (dstId === 'NULL') {
      applySandboxStatements([...sb.statements, `${ptr.name} = NULL;`]);
    } else {
      const dst = sb.cells.find((c) => c.id === dstId);
      if (!dst) return;
      applySandboxStatements([...sb.statements, `${ptr.name} = &${dst.name};`]);
    }
  }

  function sandboxFree(heapId: string) {
    const sb = sandbox.value;
    const hCell = sb.cells.find((c) => c.id === heapId);
    if (!hCell) return;
    const incoming = getIncomingPointers(sb.cells, hCell);
    const arg = incoming[0]?.name ?? formatHex(hCell.address);
    applySandboxStatements([...sb.statements, `free(${arg});`]);
  }

  function sandboxRunStatement(rawCode: string) {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    const normalized = trimmed.endsWith(';') ? trimmed : `${trimmed};`;
    applySandboxStatements([...sandbox.value.statements, normalized]);
  }

  function sandboxUpdateStatement(index: number, rawCode: string) {
    const sb = sandbox.value;
    if (index < 0 || index >= sb.statements.length) return;
    const trimmed = rawCode.trim();
    if (!trimmed) {
      sandboxDeleteStatement(index);
      return;
    }
    const normalized = trimmed.endsWith(';') ? trimmed : `${trimmed};`;
    if (normalized === sb.statements[index]) return;
    const next = [...sb.statements];
    next[index] = normalized;
    applySandboxStatements(next, index);
  }

  function sandboxDeleteStatement(index: number) {
    const sb = sandbox.value;
    if (index < 0 || index >= sb.statements.length) return;
    const next = sb.statements.filter((_, i) => i !== index);
    applySandboxStatements(next, Math.min(index, next.length - 1));
  }

  function sandboxUndo() {
    const sb = sandbox.value;
    const prev = sb.history.pop();
    if (!prev) return;
    const result = replaySandboxStatements(prev.statements, -1);
    sandbox.value = {
      statements: [...prev.statements],
      entries: result.entries,
      cells: result.cells,
      nextStackAddr: result.nextStackAddr,
      nextHeapAddr: result.nextHeapAddr,
      intCount: result.intCount,
      heapCount: result.heapCount,
      ptrCount: result.ptrCount,
      history: sb.history,
    };
    cells.value = sandbox.value.cells;
    selectedCellId.value = prev.selectedCellId;
    animTick.value += 1;
  }

  function sandboxReset() {
    sandbox.value = createInitialSandbox();
    cells.value = sandbox.value.cells;
    selectedCellId.value = cells.value[0]?.id ?? null;
    animTick.value += 1;
  }

  loadScenario('basics', 0);

  return {
    scenario,
    step,
    cells,
    selectedCellId,
    hoveredCellId,
    diagMessage,
    animTick,
    sandbox,
    currentScenario,
    currentStepData,
    tracedIds,
    inspectedCell,
    expressionRows,
    mutablePtrs,
    loadScenario,
    prevStep,
    nextStep,
    resetScenario,
    resolveDerefTarget,
    applyDerefWrite,
    triggerHazard,
    sandboxAddInt,
    sandboxAddHeap,
    sandboxAddPtr,
    sandboxReassign,
    sandboxFree,
    sandboxRunStatement,
    sandboxUpdateStatement,
    sandboxDeleteStatement,
    sandboxUndo,
    sandboxReset,
  };
}
