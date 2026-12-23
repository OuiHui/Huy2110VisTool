import { computed, ref } from 'vue';
import { SCENARIOS } from './data';
import {
  buildExpressionRows,
  cloneCells,
  findTargetCell,
  formatHex,
  getTracedIds,
} from './memoryGraph';
import type {
  DiagnosticBanner,
  HazardMode,
  MemoryCell,
  SandboxState,
  ScenarioKey,
  ScenarioStep,
} from './types';

function createInitialSandbox(): SandboxState {
  return {
    cells: [
      { id: 'sb_x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 10, isPointer: false },
      { id: 'sb_p', region: 'stack', address: 0x7fe8, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
    ],
    log: [
      'int x = 10;       // 0x7ff0',
      'int *p = &x;      // 0x7fe8 -> 0x7ff0',
    ],
    nextStackAddr: 0x7fe0,
    nextHeapAddr: 0x2000,
    intCount: 1,
    heapCount: 0,
    ptrCount: 1,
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

  function loadScenario(scenarioKey: ScenarioKey, stepIndex = 0) {
    scenario.value = scenarioKey;
    step.value = stepIndex;
    diagMessage.value = null;
    hoveredCellId.value = null;

    if (scenarioKey === 'sandbox') {
      if (sandbox.value.cells.length === 0) {
        sandbox.value = createInitialSandbox();
      }
      cells.value = sandbox.value.cells;
      selectedCellId.value = cells.value[0]?.id ?? null;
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

    for (const c of cells.value) c.changed = false;
    dst.value = val;
    dst.changed = true;
    animTick.value += 1;

    if (scenario.value === 'sandbox') {
      const pref = ptr.type === 'int**' ? '**' : '*';
      sandbox.value.log.push(`${pref}${ptr.name} = ${val}; // ${dst.name} @ ${formatHex(dst.address)}`);
    }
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

  function sandboxAddInt() {
    const sb = sandbox.value;
    const name = 'v' + sb.intCount++;
    const val = Math.floor(Math.random() * 90) + 10;
    const addr = sb.nextStackAddr;
    sb.nextStackAddr -= 4;
    for (const c of sb.cells) c.changed = false;
    sb.cells.push({
      id: 'sb_' + name,
      region: 'stack',
      address: addr,
      name,
      type: 'int',
      size: 4,
      value: val,
      isPointer: false,
      changed: true,
    });
    sb.log.push(`int ${name} = ${val}; // ${formatHex(addr)}`);
    selectedCellId.value = 'sb_' + name;
    animTick.value += 1;
  }

  function sandboxAddHeap() {
    const sb = sandbox.value;
    const idx = sb.heapCount++;
    const hName = `heap[${idx}]`;
    const pName = `hp${idx}`;
    const val = (idx + 1) * 25;
    const hAddr = sb.nextHeapAddr;
    sb.nextHeapAddr += 4;
    const pAddr = sb.nextStackAddr;
    sb.nextStackAddr -= 8;
    for (const c of sb.cells) c.changed = false;
    sb.cells.push({
      id: 'sb_p_' + pName,
      region: 'stack',
      address: pAddr,
      name: pName,
      type: 'int*',
      size: 8,
      value: hAddr,
      isPointer: true,
      changed: true,
    });
    sb.cells.push({
      id: 'sb_h_' + idx,
      region: 'heap',
      address: hAddr,
      name: hName,
      type: 'int',
      size: 4,
      value: val,
      isPointer: false,
      freed: false,
      changed: true,
    });
    sb.log.push(`int *${pName} = malloc(sizeof(int)); *${pName} = ${val}; // ${formatHex(hAddr)}`);
    selectedCellId.value = 'sb_h_' + idx;
    animTick.value += 1;
  }

  function sandboxAddPtr(targetId: string) {
    const sb = sandbox.value;
    const target = sb.cells.find((c) => c.id === targetId);
    if (!target) return;
    const name = 'p' + sb.ptrCount++;
    const addr = sb.nextStackAddr;
    sb.nextStackAddr -= 8;
    const type = target.type + '*';
    for (const c of sb.cells) c.changed = false;
    sb.cells.push({
      id: 'sb_' + name,
      region: 'stack',
      address: addr,
      name,
      type,
      size: 8,
      value: target.address,
      isPointer: true,
      changed: true,
    });
    sb.log.push(`${type} ${name} = &${target.name}; // ${formatHex(addr)} -> ${formatHex(target.address)}`);
    selectedCellId.value = 'sb_' + name;
    animTick.value += 1;
  }

  function sandboxReassign(ptrId: string, dstId: string) {
    const sb = sandbox.value;
    const ptr = sb.cells.find((c) => c.id === ptrId);
    if (!ptr) return;
    for (const c of sb.cells) c.changed = false;
    if (dstId === 'NULL') {
      ptr.value = 0x0000;
      ptr.changed = true;
      sb.log.push(`${ptr.name} = NULL; // 0x0000`);
    } else {
      const dst = sb.cells.find((c) => c.id === dstId);
      if (!dst) return;
      ptr.value = dst.address;
      ptr.changed = true;
      sb.log.push(`${ptr.name} = &${dst.name}; // ${formatHex(dst.address)}`);
    }
    selectedCellId.value = ptr.id;
    animTick.value += 1;
  }

  function sandboxFree(heapId: string) {
    const sb = sandbox.value;
    const hCell = sb.cells.find((c) => c.id === heapId);
    if (!hCell) return;
    for (const c of sb.cells) c.changed = false;
    hCell.freed = true;
    hCell.changed = true;
    sb.log.push(`free(${formatHex(hCell.address)}); // ${hCell.name} FREED`);
    selectedCellId.value = hCell.id;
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
    sandboxReset,
  };
}
