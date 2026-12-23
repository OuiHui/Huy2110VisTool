import type { CallingConventionExample } from './types';

export type StackSlotKind =
  | 'arg'
  | 'return-value'
  | 'return-addr'
  | 'old-r5'
  | 'local'
  | 'saved-reg';

export interface StackQuizSlot {
  id: string;
  address: number;
  label: string;
  shortLabel: string;
  kind: StackSlotKind;
  /** Exact R5-relative offset (e.g., 4 for R5 + 4, 0 for R5 + 0, -1 for R5 - 1). */
  offset: number;
  offsetText: string;
  explanation: string;
}

export function formatR5Offset(offset: number): string {
  if (offset > 0) return `R5 + ${offset}`;
  if (offset < 0) return `R5 - ${Math.abs(offset)}`;
  return 'R5 + 0';
}

/**
 * Computes the canonical CS 2110 LC-3 stack frame layout (low address / top first)
 * with exact R5-relative offsets anchored at the first local slot (R5 + 0).
 */
export function buildStackQuizSlots(example: CallingConventionExample): StackQuizSlot[] {
  const { numParams, numLocals, argNames, localNames, usedRegs } = example;
  const r5Addr = 0xFE00 - numParams - 4;
  const slots: StackQuizSlot[] = [];

  for (let i = usedRegs.length - 1; i >= 0; i--) {
    const address = 0xFE00 - numParams - 4 - numLocals - i;
    const offset = address - r5Addr;
    slots.push({
      id: `saved-reg-${usedRegs[i]}`,
      address,
      label: `${usedRegs[i]} Saved`,
      shortLabel: `Saved ${usedRegs[i]}`,
      kind: 'saved-reg',
      offset,
      offsetText: formatR5Offset(offset),
      explanation: `Callee saves ${usedRegs[i]} below local variables in order (${usedRegs.join(' then ')}).`,
    });
  }

  for (let i = numLocals - 1; i >= 0; i--) {
    const address = 0xFE00 - numParams - 4 - i;
    const offset = address - r5Addr;
    slots.push({
      id: `local-${i}`,
      address,
      label: `Local: ${localNames[i]}`,
      shortLabel: `Local ${localNames[i]}`,
      kind: 'local',
      offset,
      offsetText: formatR5Offset(offset),
      explanation:
        i === 0
          ? `R5 points directly at the first local variable (${localNames[i]}), so it is at R5 + 0.`
          : `Local variable ${localNames[i]} sits ${i} word${i === 1 ? '' : 's'} below R5 (R5 - ${i}).`,
    });
  }

  const oldR5Addr = 0xFE00 - numParams - 3;
  slots.push({
    id: 'old-r5',
    address: oldR5Addr,
    label: 'Old R5',
    shortLabel: 'Old R5',
    kind: 'old-r5',
    offset: oldR5Addr - r5Addr,
    offsetText: formatR5Offset(oldR5Addr - r5Addr),
    explanation: 'Saved caller frame pointer (old R5) is always at R5 + 1.',
  });

  const retAddrAddr = 0xFE00 - numParams - 2;
  slots.push({
    id: 'return-addr',
    address: retAddrAddr,
    label: 'Return Address (old R7)',
    shortLabel: 'Old R7',
    kind: 'return-addr',
    offset: retAddrAddr - r5Addr,
    offsetText: formatR5Offset(retAddrAddr - r5Addr),
    explanation: 'Saved return address (old R7) is always at R5 + 2.',
  });

  const retValAddr = 0xFE00 - numParams - 1;
  slots.push({
    id: 'return-value',
    address: retValAddr,
    label: 'Return Value',
    shortLabel: 'Ret Val',
    kind: 'return-value',
    offset: retValAddr - r5Addr,
    offsetText: formatR5Offset(retValAddr - r5Addr),
    explanation: 'Reserved return value slot is always at R5 + 3.',
  });

  for (let i = 0; i < numParams; i++) {
    const address = 0xFE00 - numParams + i;
    const offset = address - r5Addr;
    slots.push({
      id: `arg-${i}`,
      address,
      label: `Arg: ${argNames[i]}`,
      shortLabel: `Arg ${argNames[i]}`,
      kind: 'arg',
      offset,
      offsetText: formatR5Offset(offset),
      explanation: `Arguments are pushed right-to-left, so arg ${argNames[i]} (#${i + 1}) is at R5 + ${offset}.`,
    });
  }

  return slots;
}

export function getOffsetChoices(slots: StackQuizSlot[]): number[] {
  const offsets = slots.map((s) => s.offset);
  const min = Math.min(...offsets, -2);
  const max = Math.max(...offsets, 4);
  const choices: number[] = [];
  for (let v = max; v >= min; v--) {
    choices.push(v);
  }
  return choices;
}

export function shuffleItems<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface StackBugScenario {
  id: string;
  title: string;
  section: 'Prologue' | 'Body' | 'Epilogue' | 'Caller Setup' | 'Caller Teardown';
  summary: string;
  lines: Array<{
    code: string;
    comment?: string;
    isBuggy?: boolean;
  }>;
  /** Compact stack snapshot illustrating the consequence of the bug */
  stackImpact: Array<{
    offsetLabel: string;
    content: string;
    bad?: boolean;
  }>;
  choices: Array<{
    id: string;
    label: string;
  }>;
  correctChoiceId: string;
  explanation: string;
}

export const STACK_BUG_SCENARIOS: ReadonlyArray<StackBugScenario> = [
  {
    id: 'missing-ret-slot',
    title: 'Callee Prologue Bug #1',
    section: 'Prologue',
    summary: 'Inspect this callee prologue for foo(a, b) with 1 local variable:',
    lines: [
      { code: 'FOO:', isBuggy: false },
      { code: 'ADD R6, R6, #-1', comment: '; save old R7', isBuggy: true },
      { code: 'STR R7, R6, #0', isBuggy: true },
      { code: 'ADD R6, R6, #-1', comment: '; save old R5' },
      { code: 'STR R5, R6, #0' },
      { code: 'ADD R5, R6, #-1', comment: '; set frame ptr' },
      { code: 'ADD R6, R6, #-1', comment: '; alloc local' },
    ],
    stackImpact: [
      { offsetLabel: 'R5 + 4', content: 'Arg: b', bad: true },
      { offsetLabel: 'R5 + 3', content: 'Arg: a (CLOBBERED!)', bad: true },
      { offsetLabel: 'R5 + 2', content: 'Old R7' },
      { offsetLabel: 'R5 + 1', content: 'Old R5' },
      { offsetLabel: 'R5 + 0', content: 'Local 1' },
    ],
    choices: [
      { id: 'ret-slot', label: 'Forgot to allocate the return value slot before saving R7' },
      { id: 'wrong-r5', label: 'R5 should be set to R6 + 0 instead of R6 - 1' },
      { id: 'saved-order', label: 'Old R5 must be pushed before old R7' },
      { id: 'extra-local', label: 'Allocated too many local variable slots' },
    ],
    correctChoiceId: 'ret-slot',
    explanation:
      'Without the initial ADD R6, R6, #-1 for the return value slot, every slot above R5 shifts down by 1. Writing the return value to R5 + 3 overwrites Arg a!',
  },
  {
    id: 'restore-wrong-order',
    title: 'Register Restore Bug',
    section: 'Epilogue',
    summary: 'The callee saved R0 first, then R1. Inspect its teardown:',
    lines: [
      { code: '; Pushed earlier: R0 first, then R1 (so R1 is on top)' },
      { code: 'LDR R0, R6, #0', comment: '; restore R0', isBuggy: true },
      { code: 'ADD R6, R6, #1' },
      { code: 'LDR R1, R6, #0', comment: '; restore R1', isBuggy: true },
      { code: 'ADD R6, R6, #1' },
    ],
    stackImpact: [
      { offsetLabel: 'R5 - 2', content: 'Saved R1 ← popped into R0!', bad: true },
      { offsetLabel: 'R5 - 1', content: 'Saved R0 ← popped into R1!', bad: true },
      { offsetLabel: 'R5 + 0', content: 'Local 1' },
    ],
    choices: [
      { id: 'fifo', label: 'Restored registers in FIFO order instead of LIFO (R1 then R0)' },
      { id: 'sp-dir', label: 'Should subtract 1 from R6 instead of adding 1' },
      { id: 'missing-r7', label: 'Forgot to pop R7 before restoring R0' },
      { id: 'r5-offset', label: 'Must load R0 from R5 + 0 instead of R6 + 0' },
    ],
    correctChoiceId: 'fifo',
    explanation:
      'The stack is LIFO (last-in, first-out). Because R1 was pushed last, R1 is on top of the stack (at R6) and must be restored before R0—otherwise R0 and R1 swap values.',
  },
  {
    id: 'args-ltr',
    title: 'Argument Push Order Bug',
    section: 'Caller Setup',
    summary: 'Caller calls SUB(a, b) where a is in R0 and b is in R1:',
    lines: [
      { code: 'ADD R6, R6, #-1' },
      { code: 'STR R0, R6, #0', comment: '; push a', isBuggy: true },
      { code: 'ADD R6, R6, #-1' },
      { code: 'STR R1, R6, #0', comment: '; push b', isBuggy: true },
      { code: 'JSR SUB' },
    ],
    stackImpact: [
      { offsetLabel: 'R5 + 5', content: 'Arg: a (expected b!)', bad: true },
      { offsetLabel: 'R5 + 4', content: 'Arg: b (expected a!)', bad: true },
      { offsetLabel: 'R5 + 3', content: 'Return Value' },
    ],
    choices: [
      { id: 'ltr', label: 'Pushed arguments left-to-right instead of right-to-left' },
      { id: 'missing-ret', label: 'Caller forgot to reserve the return value slot before JSR' },
      { id: 'missing-r7', label: 'Caller forgot to save R7 before JSR' },
      { id: 'wrong-jsr', label: 'Should use JMP instead of JSR' },
    ],
    correctChoiceId: 'ltr',
    explanation:
      'In LC-3 calling convention, arguments are pushed right-to-left so the first argument (a) lands at R5 + 4 and the second (b) lands at R5 + 5.',
  },
  {
    id: 'wrong-fp-init',
    title: 'Frame Pointer Bug',
    section: 'Prologue',
    summary: 'Callee sets up its frame pointer after saving old R5:',
    lines: [
      { code: 'ADD R6, R6, #-1', comment: '; reserve return slot' },
      { code: 'ADD R6, R6, #-1' },
      { code: 'STR R7, R6, #0', comment: '; save old R7' },
      { code: 'ADD R6, R6, #-1' },
      { code: 'STR R5, R6, #0', comment: '; save old R5' },
      { code: 'ADD R5, R6, #0', comment: '; set new FP', isBuggy: true },
      { code: 'ADD R6, R6, #-1', comment: '; alloc local' },
    ],
    stackImpact: [
      { offsetLabel: 'R5 + 3', content: 'Arg: a (shifted!)', bad: true },
      { offsetLabel: 'R5 + 2', content: 'Return Value (shifted!)', bad: true },
      { offsetLabel: 'R5 + 1', content: 'Old R7 (shifted!)', bad: true },
      { offsetLabel: 'R5 + 0', content: 'Old R5 (R5 points here!)', bad: true },
      { offsetLabel: 'R5 - 1', content: 'Local 1 (expected R5+0)', bad: true },
    ],
    choices: [
      { id: 'fp-off', label: 'Set R5 to R6 + 0 instead of R6 - 1 (points at old R5, not first local)' },
      { id: 'ret-slot', label: 'Forgot to reserve the return value slot' },
      { id: 'local-sign', label: 'Should allocate locals with ADD R6, R6, #1' },
      { id: 'r7-order', label: 'Old R7 and old R5 were saved in the wrong order' },
    ],
    correctChoiceId: 'fp-off',
    explanation:
      'In CS 2110 LC-3 convention, R5 points to the first local slot (one word below old R5), so it must be ADD R5, R6, #-1. Using #0 shifts every R5-relative offset by 1!',
  },
  {
    id: 'swap-r5-r7-teardown',
    title: 'Teardown Order Bug',
    section: 'Epilogue',
    summary: 'After popping locals, callee restores R5 and R7:',
    lines: [
      { code: 'ADD R6, R6, #1', comment: '; pop local' },
      { code: 'LDR R7, R6, #0', comment: '; restore R7', isBuggy: true },
      { code: 'ADD R6, R6, #1' },
      { code: 'LDR R5, R6, #0', comment: '; restore R5', isBuggy: true },
      { code: 'ADD R6, R6, #1' },
      { code: 'RET' },
    ],
    stackImpact: [
      { offsetLabel: 'R5 + 2', content: 'Old R7 ← loaded into R5!', bad: true },
      { offsetLabel: 'R5 + 1', content: 'Old R5 ← loaded into R7 (crash on RET)!', bad: true },
    ],
    choices: [
      { id: 'r5-r7-swap', label: 'Restored R7 before R5, swapping return address and old frame pointer' },
      { id: 'missing-rv', label: 'Callee forgot to pop the return value slot' },
      { id: 'pop-args', label: 'Callee forgot to pop the caller arguments' },
      { id: 'ret-reg', label: 'RET jumps to R5 instead of R7' },
    ],
    correctChoiceId: 'r5-r7-swap',
    explanation:
      'Old R5 was pushed after old R7, so old R5 is on top when locals are popped. Loading R7 first makes RET jump to the caller’s old frame pointer address!',
  },
  {
    id: 'caller-skip-rv-pop',
    title: 'Caller Cleanup Bug',
    section: 'Caller Teardown',
    summary: 'After JSR FOO (which took 2 arguments) returns:',
    lines: [
      { code: 'JSR FOO' },
      { code: 'LDR R0, R6, #0', comment: '; read return value' },
      { code: 'ADD R6, R6, #2', comment: '; pop args', isBuggy: true },
    ],
    stackImpact: [
      { offsetLabel: 'R5 + 5', content: 'Arg: b ← R6 LEAKED here (1 word off)!', bad: true },
      { offsetLabel: 'R5 + 4', content: 'Arg: a (popped)' },
      { offsetLabel: 'R5 + 3', content: 'Return Value (popped)' },
    ],
    choices: [
      { id: 'off-by-one', label: 'Forgot to pop the return value slot (needs +3 total, not +2)' },
      { id: 'str-rv', label: 'Should use STR R0, R6, #0 to read the return value' },
      { id: 'sub-sp', label: 'Should subtract 2 from R6 instead of adding 2' },
      { id: 'r5-pop', label: 'Caller must also pop old R5' },
    ],
    correctChoiceId: 'off-by-one',
    explanation:
      'When FOO returns, R6 points at the return value slot sitting on top of the 2 arguments. The caller must pop 1 (return value) + 2 (args) = 3 words to restore R6.',
  },
];
