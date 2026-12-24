import { INSTRUCTION_FORMATS_BY_MACRO } from './instructionFormats';

export type CCFlag = 'N' | 'Z' | 'P';
export type SpecialReg = 'PC' | 'IR' | 'MAR' | 'MDR';
export type ChangedItem = SpecialReg | 'CC';

export interface Lc3MachineState {
  pc: number;
  ir: number;
  mar: number;
  mdr: number;
  regs: [number, number, number, number, number, number, number, number];
  cc: CCFlag;
  mem: Record<number, number>;
}

export interface Lc3LiveSnapshot extends Lc3MachineState {
  /** Machine state right before the active cycle began (used to display prev -> next diffs). */
  prev: Lc3MachineState;
  busValue: number | null;
  busSource: string | null;
  busTopActive: boolean;
  busLowActive: boolean;
  aluValue: number | null;
  aluLabel: string | null;
  addrValue: number | null;
  addrLabel: string | null;
  changedRegs: number[];
  changedSpecial: ChangedItem[];
  memReadAddr: number | null;
  memWriteAddr: number | null;
  memWritePrevValue: number | null;
  cycleNote: string;
  activeCycleIndex: number; // -1 before step 0 starts
  isInitial: boolean;
}

interface CycleStepTrigger {
  wireId: string;
  apply: (snap: Lc3LiveSnapshot, after: Lc3MachineState) => void;
}

interface SampleCycleDef {
  note: string;
  /** Which bus rail is driven during this cycle (drives animated pill placement). */
  rail?: 'top' | 'low' | 'both' | 'none';
  triggers: CycleStepTrigger[];
  after: Lc3MachineState;
}

export interface MacroSampleData {
  macroKey: string;
  assembly: string;
  pcAtFetch: number;
  irValue: number;
  instructionBinary: string;
  summary: string;
  focusRegs: number[];
  watchAddrs: number[];
  formatBitValues?: string[];
  initial: Lc3MachineState;
  cycles: SampleCycleDef[];
}

// ─── 16-bit LC-3 Arithmetic & Formatting Helpers ──────────────────────────────

export function toUint16(n: number): number {
  return n & 0xffff;
}

export function toInt16(n: number): number {
  return (n << 16) >> 16;
}

export function sext(val: number, bits: number): number {
  const mask = (1 << bits) - 1;
  const masked = val & mask;
  const signBit = 1 << (bits - 1);
  return masked & signBit ? toUint16(masked | ~mask) : masked;
}

export function zext8(val: number): number {
  return val & 0xff;
}

export function hex4(val: number): string {
  return 'x' + toUint16(val).toString(16).toUpperCase().padStart(4, '0');
}

export function hex2(val: number): string {
  return 'x' + (val & 0xff).toString(16).toUpperCase().padStart(2, '0');
}

export function computeCC(val: number): CCFlag {
  const s = toInt16(val);
  if (s < 0) return 'N';
  if (s === 0) return 'Z';
  return 'P';
}

export function ccToBits(cc: CCFlag): { N: 0 | 1; Z: 0 | 1; P: 0 | 1 } {
  return {
    N: cc === 'N' ? 1 : 0,
    Z: cc === 'Z' ? 1 : 0,
    P: cc === 'P' ? 1 : 0,
  };
}

export function formatDec(val: number): string {
  const s = toInt16(val);
  return s >= 0 ? `+${s}` : `${s}`;
}

function makeRegs(overrides: Partial<Record<number, number>>): Lc3MachineState['regs'] {
  const r: Lc3MachineState['regs'] = [0x0000, 0x0000, 0x0000, 0x0000, 0x0000, 0x0000, 0x4000, 0x0000];
  for (const [k, v] of Object.entries(overrides)) {
    const idx = Number(k);
    if (idx >= 0 && idx <= 7 && typeof v === 'number') {
      r[idx] = toUint16(v);
    }
  }
  return r;
}

function cloneState(s: Lc3MachineState): Lc3MachineState {
  return {
    pc: s.pc,
    ir: s.ir,
    mar: s.mar,
    mdr: s.mdr,
    regs: [...s.regs] as Lc3MachineState['regs'],
    cc: s.cc,
    mem: { ...s.mem },
  };
}

function withState(base: Lc3MachineState, patch: Partial<Lc3MachineState> & { regSet?: [number, number]; memSet?: [number, number] }): Lc3MachineState {
  const next = cloneState(base);
  if (patch.pc !== undefined) next.pc = toUint16(patch.pc);
  if (patch.ir !== undefined) next.ir = toUint16(patch.ir);
  if (patch.mar !== undefined) next.mar = toUint16(patch.mar);
  if (patch.mdr !== undefined) next.mdr = toUint16(patch.mdr);
  if (patch.cc !== undefined) next.cc = patch.cc;
  if (patch.regSet) next.regs[patch.regSet[0]] = toUint16(patch.regSet[1]);
  if (patch.memSet) next.mem[toUint16(patch.memSet[0])] = toUint16(patch.memSet[1]);
  return next;
}

function maskBits(val: number, bits: number): number {
  return val & ((1 << bits) - 1);
}

function encode(macroKey: string, fields: Array<[number, number]>): number {
  void macroKey;
  let word = 0;
  for (const [val, bits] of fields) {
    word = (word << bits) | maskBits(val, bits);
  }
  return toUint16(word);
}

function computeFormatBitValues(macroKey: string, irValue: number): string[] | undefined {
  const spec = INSTRUCTION_FORMATS_BY_MACRO[macroKey];
  if (!spec) return undefined;
  const bin = toUint16(irValue).toString(2).padStart(16, '0');
  return spec.segments.map((seg) => {
    const startIdx = 15 - seg.startBit;
    const endIdx = 15 - seg.endBit + 1;
    return bin.slice(startIdx, endIdx);
  });
}

function pushUnique<T>(arr: T[], val: T) {
  if (!arr.includes(val)) arr.push(val);
}

// ─── Reusable Cycle Trigger Helpers ───────────────────────────────────────────

function driveBus(source: string, val: number, rail: 'top' | 'low' | 'both'): CycleStepTrigger {
  const wireMap: Record<string, string> = {
    PC: 'PC to BUS',
    MARMUX: 'MARMUX to BUS',
    MDR: 'MDR to BUS',
    ALU: 'ALU to BUS',
  };
  return {
    wireId: wireMap[source] ?? source,
    apply: (snap) => {
      snap.busValue = toUint16(val);
      snap.busSource = source;
      if (rail === 'top' || rail === 'both') snap.busTopActive = true;
      if (rail === 'low' || rail === 'both') snap.busLowActive = true;
    },
  };
}

function setAddr(val: number, label: string): CycleStepTrigger {
  return {
    wireId: 'ADDR (shape)',
    apply: (snap) => {
      snap.addrValue = toUint16(val);
      snap.addrLabel = label;
    },
  };
}

function setAlu(val: number, label: string): CycleStepTrigger {
  return {
    wireId: 'ALU (shape)',
    apply: (snap) => {
      snap.aluValue = toUint16(val);
      snap.aluLabel = label;
    },
  };
}

function loadSpecial(reg: SpecialReg): CycleStepTrigger {
  const shapeMap: Record<SpecialReg, string> = {
    PC: 'PC (shape)',
    IR: 'IR (shape)',
    MAR: 'MAR (shape)',
    MDR: 'MDR (shape)',
  };
  return {
    wireId: shapeMap[reg],
    apply: (snap, after) => {
      if (reg === 'PC') snap.pc = after.pc;
      if (reg === 'IR') snap.ir = after.ir;
      if (reg === 'MAR') snap.mar = after.mar;
      if (reg === 'MDR') snap.mdr = after.mdr;
      pushUnique(snap.changedSpecial, reg);
    },
  };
}

function loadReg(regIndex: number): CycleStepTrigger {
  return {
    wireId: 'Register File (shape)',
    apply: (snap, after) => {
      snap.regs[regIndex] = after.regs[regIndex];
      pushUnique(snap.changedRegs, regIndex);
    },
  };
}

function loadCC(): CycleStepTrigger {
  return {
    wireId: 'CC (shape)',
    apply: (snap, after) => {
      snap.cc = after.cc;
      pushUnique(snap.changedSpecial, 'CC');
    },
  };
}

function memRead(addr: number): CycleStepTrigger {
  return {
    wireId: 'Memory (shape)',
    apply: (snap) => {
      snap.memReadAddr = toUint16(addr);
    },
  };
}

function memWrite(addr: number, prevVal: number): CycleStepTrigger {
  return {
    wireId: 'Memory (shape)',
    apply: (snap, after) => {
      snap.memWriteAddr = toUint16(addr);
      snap.memWritePrevValue = toUint16(prevVal);
      snap.mem[toUint16(addr)] = after.mem[toUint16(addr)];
    },
  };
}

// ─── Sample Builders ──────────────────────────────────────────────────────────

function buildSample(spec: {
  macroKey: string;
  assembly: string;
  pcAtFetch: number;
  irValue: number;
  summary: string;
  focusRegs: number[];
  watchAddrs: number[];
  initial: Lc3MachineState;
  cycles: SampleCycleDef[];
}): MacroSampleData {
  const irValue = toUint16(spec.irValue);
  return {
    ...spec,
    irValue,
    instructionBinary: irValue.toString(2).padStart(16, '0'),
    formatBitValues: computeFormatBitValues(spec.macroKey, irValue),
  };
}

function buildSampleData(): Record<string, MacroSampleData> {
  // Canonical shared example: ADD R1, R2, #-4 (0001 001 010 1 11100 = x12BC)
  const addImmIR = encode('ADD_IMM', [
    [0b0001, 4],
    [1, 3], // DR = R1
    [2, 3], // SR1 = R2
    [1, 1], // imm mode
    [-4, 5],
  ]);

  // 1. FETCH (fetches ADD R1, R2, #-4 at x3000)
  const fetchInit: Lc3MachineState = {
    pc: 0x3000,
    ir: 0x0000,
    mar: 0x0000,
    mdr: 0x0000,
    regs: makeRegs({ 1: 0x0005, 2: 0x0003 }),
    cc: 'P',
    mem: { 0x3000: addImmIR, 0x3001: 0x2403 },
  };
  const fetchC0 = withState(fetchInit, { mar: 0x3000, pc: 0x3001 });
  const fetchC1 = withState(fetchC0, { mdr: addImmIR });
  const fetchC2 = withState(fetchC1, { ir: addImmIR });

  // 2. ADD_IMM: ADD R1, R2, #-4  (R2 = x0003, SEXT(-4) = xFFFC => R1 = xFFFF, CC: P -> N)
  const addImmR2 = 0x0003;
  const addImmSext = sext(-4, 5);
  const addImmRes = toUint16(addImmR2 + addImmSext);
  const addImmCC = computeCC(addImmRes);
  const addImmInit: Lc3MachineState = {
    pc: 0x3001,
    ir: addImmIR,
    mar: 0x3000,
    mdr: addImmIR,
    regs: makeRegs({ 1: 0x0005, 2: addImmR2 }),
    cc: 'P',
    mem: { 0x3000: addImmIR },
  };
  const addImmC0 = withState(addImmInit, { regSet: [1, addImmRes], cc: addImmCC });

  // 3. ADD_REG: ADD R3, R1, R2  (R1 = x000A, R2 = x0007 => R3 = x0011, CC: Z -> P)
  const addRegIR = encode('ADD_REG', [
    [0b0001, 4],
    [3, 3],
    [1, 3],
    [0, 1],
    [0, 2],
    [2, 3],
  ]);
  const addRegRes = toUint16(0x000a + 0x0007);
  const addRegInit: Lc3MachineState = {
    pc: 0x3002,
    ir: addRegIR,
    mar: 0x3001,
    mdr: addRegIR,
    regs: makeRegs({ 1: 0x000a, 2: 0x0007, 3: 0x0000 }),
    cc: 'Z',
    mem: { 0x3001: addRegIR },
  };
  const addRegC0 = withState(addRegInit, { regSet: [3, addRegRes], cc: computeCC(addRegRes) });

  // 4. AND_REG: AND R4, R1, R2  (R1 = x00F0, R2 = x000F => R4 = x0000, CC: P -> Z)
  const andRegIR = encode('AND_REG', [
    [0b0101, 4],
    [4, 3],
    [1, 3],
    [0, 1],
    [0, 2],
    [2, 3],
  ]);
  const andRegRes = toUint16(0x00f0 & 0x000f);
  const andRegInit: Lc3MachineState = {
    pc: 0x3003,
    ir: andRegIR,
    mar: 0x3002,
    mdr: andRegIR,
    regs: makeRegs({ 1: 0x00f0, 2: 0x000f, 4: 0x1234 }),
    cc: 'P',
    mem: { 0x3002: andRegIR },
  };
  const andRegC0 = withState(andRegInit, { regSet: [4, andRegRes], cc: computeCC(andRegRes) });

  // 5. AND_IMM: AND R4, R2, #15  (R2 = x00A6, imm5 = x000F => R4 = x0006, CC: N -> P)
  const andImmIR = encode('AND_IMM', [
    [0b0101, 4],
    [4, 3],
    [2, 3],
    [1, 1],
    [15, 5],
  ]);
  const andImmRes = toUint16(0x00a6 & sext(15, 5));
  const andImmInit: Lc3MachineState = {
    pc: 0x3004,
    ir: andImmIR,
    mar: 0x3003,
    mdr: andImmIR,
    regs: makeRegs({ 2: 0x00a6, 4: 0xffff }),
    cc: 'N',
    mem: { 0x3003: andImmIR },
  };
  const andImmC0 = withState(andImmInit, { regSet: [4, andImmRes], cc: computeCC(andImmRes) });

  // 6. NOT: NOT R2, R4  (R4 = x00FF => R2 = xFF00, CC: Z -> N)
  const notIR = encode('NOT', [
    [0b1001, 4],
    [2, 3],
    [4, 3],
    [0b111111, 6],
  ]);
  const notRes = toUint16(~0x00ff);
  const notInit: Lc3MachineState = {
    pc: 0x3005,
    ir: notIR,
    mar: 0x3004,
    mdr: notIR,
    regs: makeRegs({ 2: 0x0000, 4: 0x00ff }),
    cc: 'Z',
    mem: { 0x3004: notIR },
  };
  const notC0 = withState(notInit, { regSet: [2, notRes], cc: computeCC(notRes) });

  // 7. LD: LD R2, #3  (PC* = x3001, off9 = +3 => EA = x3004, mem[x3004] = x002A, CC: Z -> P)
  const ldIR = encode('LD', [
    [0b0010, 4],
    [2, 3],
    [3, 9],
  ]);
  const ldEA = toUint16(0x3001 + sext(3, 9));
  const ldVal = 0x002a;
  const ldInit: Lc3MachineState = {
    pc: 0x3001,
    ir: ldIR,
    mar: 0x3000,
    mdr: ldIR,
    regs: makeRegs({ 2: 0x0000 }),
    cc: 'Z',
    mem: { 0x3000: ldIR, [ldEA]: ldVal },
  };
  const ldC0 = withState(ldInit, { mar: ldEA });
  const ldC1 = withState(ldC0, { mdr: ldVal });
  const ldC2 = withState(ldC1, { regSet: [2, ldVal], cc: computeCC(ldVal) });

  // 8. LDI: LDI R1, #2  (PC* = x3001, off9 = +2 => x3003 -> x3100 -> xFFFB, CC: Z -> N)
  const ldiIR = encode('LDI', [
    [0b1010, 4],
    [1, 3],
    [2, 9],
  ]);
  const ldiPtrAddr = toUint16(0x3001 + sext(2, 9));
  const ldiTargetAddr = 0x3100;
  const ldiVal = 0xfffb;
  const ldiInit: Lc3MachineState = {
    pc: 0x3001,
    ir: ldiIR,
    mar: 0x3000,
    mdr: ldiIR,
    regs: makeRegs({ 1: 0x0000 }),
    cc: 'Z',
    mem: { 0x3000: ldiIR, [ldiPtrAddr]: ldiTargetAddr, [ldiTargetAddr]: ldiVal },
  };
  const ldiC0 = withState(ldiInit, { mar: ldiPtrAddr });
  const ldiC1 = withState(ldiC0, { mdr: ldiTargetAddr });
  const ldiC2 = withState(ldiC1, { mar: ldiTargetAddr });
  const ldiC3 = withState(ldiC2, { mdr: ldiVal });
  const ldiC4 = withState(ldiC3, { regSet: [1, ldiVal], cc: computeCC(ldiVal) });

  // 9. LDR: LDR R3, R6, #-1  (R6 = x4005, off6 = -1 => EA = x4004, mem[x4004] = x001C, CC: Z -> P)
  const ldrIR = encode('LDR', [
    [0b0110, 4],
    [3, 3],
    [6, 3],
    [-1, 6],
  ]);
  const ldrEA = toUint16(0x4005 + sext(-1, 6));
  const ldrVal = 0x001c;
  const ldrInit: Lc3MachineState = {
    pc: 0x3002,
    ir: ldrIR,
    mar: 0x3001,
    mdr: ldrIR,
    regs: makeRegs({ 3: 0x0000, 6: 0x4005 }),
    cc: 'Z',
    mem: { [ldrEA]: ldrVal },
  };
  const ldrC0 = withState(ldrInit, { mar: ldrEA });
  const ldrC1 = withState(ldrC0, { mdr: ldrVal });
  const ldrC2 = withState(ldrC1, { regSet: [3, ldrVal], cc: computeCC(ldrVal) });

  // 10. ST: ST R2, #4  (PC* = x3001, off9 = +4 => EA = x3005, mem[x3005] <- R2 = x007B)
  const stIR = encode('ST', [
    [0b0011, 4],
    [2, 3],
    [4, 9],
  ]);
  const stEA = toUint16(0x3001 + sext(4, 9));
  const stVal = 0x007b;
  const stInit: Lc3MachineState = {
    pc: 0x3001,
    ir: stIR,
    mar: 0x3000,
    mdr: stIR,
    regs: makeRegs({ 2: stVal }),
    cc: 'P',
    mem: { [stEA]: 0x0000 },
  };
  const stC0 = withState(stInit, { mar: stEA });
  const stC1 = withState(stC0, { mdr: stVal });
  const stC2 = withState(stC1, { memSet: [stEA, stVal] });

  // 11. STI: STI R1, #3  (PC* = x3001, off9 = +3 => x3004 -> x3200, mem[x3200] <- R1 = xBEEF)
  const stiIR = encode('STI', [
    [0b1011, 4],
    [1, 3],
    [3, 9],
  ]);
  const stiPtrAddr = toUint16(0x3001 + sext(3, 9));
  const stiTargetAddr = 0x3200;
  const stiVal = 0xbeef;
  const stiInit: Lc3MachineState = {
    pc: 0x3001,
    ir: stiIR,
    mar: 0x3000,
    mdr: stiIR,
    regs: makeRegs({ 1: stiVal }),
    cc: 'N',
    mem: { [stiPtrAddr]: stiTargetAddr, [stiTargetAddr]: 0x0000 },
  };
  const stiC0 = withState(stiInit, { mar: stiPtrAddr });
  const stiC1 = withState(stiC0, { mdr: stiTargetAddr });
  const stiC2 = withState(stiC1, { mar: stiTargetAddr });
  const stiC3 = withState(stiC2, { mdr: stiVal });
  const stiC4 = withState(stiC3, { memSet: [stiTargetAddr, stiVal] });

  // 12. STR: STR R3, R6, #2  (R6 = x4000, off6 = +2 => EA = x4002, mem[x4002] <- R3 = x0042)
  const strIR = encode('STR', [
    [0b0111, 4],
    [3, 3],
    [6, 3],
    [2, 6],
  ]);
  const strEA = toUint16(0x4000 + sext(2, 6));
  const strVal = 0x0042;
  const strInit: Lc3MachineState = {
    pc: 0x3002,
    ir: strIR,
    mar: 0x3001,
    mdr: strIR,
    regs: makeRegs({ 3: strVal, 6: 0x4000 }),
    cc: 'P',
    mem: { [strEA]: 0x0000 },
  };
  const strC0 = withState(strInit, { mar: strEA });
  const strC1 = withState(strC0, { mdr: strVal });
  const strC2 = withState(strC1, { memSet: [strEA, strVal] });

  // 13. LEA: LEA R0, #5  (PC* = x3001, off9 = +5 => R0 <- x3006; CC unchanged!)
  const leaIR = encode('LEA', [
    [0b1110, 4],
    [0, 3],
    [5, 9],
  ]);
  const leaEA = toUint16(0x3001 + sext(5, 9));
  const leaInit: Lc3MachineState = {
    pc: 0x3001,
    ir: leaIR,
    mar: 0x3000,
    mdr: leaIR,
    regs: makeRegs({ 0: 0x0000 }),
    cc: 'Z',
    mem: { 0x3000: leaIR },
  };
  const leaC0 = withState(leaInit, { regSet: [0, leaEA] });

  // 14. BR: BRzp #-2  (CC = Z => taken! PC* = x3005, off9 = -2 => PC <- x3003)
  const brIR = encode('BR', [
    [0b0000, 4],
    [0, 1], // n
    [1, 1], // z
    [1, 1], // p
    [-2, 9],
  ]);
  const brTarget = toUint16(0x3005 + sext(-2, 9));
  const brInit: Lc3MachineState = {
    pc: 0x3005,
    ir: brIR,
    mar: 0x3004,
    mdr: brIR,
    regs: makeRegs({}),
    cc: 'Z',
    mem: { 0x3004: brIR },
  };
  const brC0 = withState(brInit, { pc: brTarget });

  // 15. JMP: JMP R5  (R5 = x3040 => PC <- x3040)
  const jmpIR = encode('JMP', [
    [0b1100, 4],
    [0, 3],
    [5, 3],
    [0, 6],
  ]);
  const jmpInit: Lc3MachineState = {
    pc: 0x3003,
    ir: jmpIR,
    mar: 0x3002,
    mdr: jmpIR,
    regs: makeRegs({ 5: 0x3040 }),
    cc: 'P',
    mem: { 0x3002: jmpIR },
  };
  const jmpC0 = withState(jmpInit, { pc: 0x3040 });

  // 16. JSR: JSR #8  (PC* = x3002, off11 = +8 => R7 <- x3002, PC <- x300A)
  const jsrIR = encode('JSR', [
    [0b0100, 4],
    [1, 1],
    [8, 11],
  ]);
  const jsrTarget = toUint16(0x3002 + sext(8, 11));
  const jsrInit: Lc3MachineState = {
    pc: 0x3002,
    ir: jsrIR,
    mar: 0x3001,
    mdr: jsrIR,
    regs: makeRegs({ 7: 0x0000 }),
    cc: 'Z',
    mem: { 0x3001: jsrIR },
  };
  const jsrC0 = withState(jsrInit, { regSet: [7, 0x3002], pc: jsrTarget });

  // 17. JSRR: JSRR R4  (PC* = x3002, R4 = x3500 => R7 <- x3002, PC <- x3500)
  const jsrrIR = encode('JSRR', [
    [0b0100, 4],
    [0, 1],
    [0, 2],
    [4, 3],
    [0, 6],
  ]);
  const jsrrInit: Lc3MachineState = {
    pc: 0x3002,
    ir: jsrrIR,
    mar: 0x3001,
    mdr: jsrrIR,
    regs: makeRegs({ 4: 0x3500, 7: 0x0000 }),
    cc: 'Z',
    mem: { 0x3001: jsrrIR },
  };
  const jsrrC0 = withState(jsrrInit, { regSet: [7, 0x3002], pc: 0x3500 });

  // 18. TRAP: TRAP x25 (HALT)  (ZEXT(x25) = x0025, mem[x0025] = x0450 => PC <- x0450)
  const trapIR = encode('TRAP', [
    [0b1111, 4],
    [0, 4],
    [0x25, 8],
  ]);
  const trapVecAddr = zext8(0x25);
  const trapHandler = 0x0450;
  const trapInit: Lc3MachineState = {
    pc: 0x300a,
    ir: trapIR,
    mar: 0x3009,
    mdr: trapIR,
    regs: makeRegs({}),
    cc: 'P',
    mem: { [trapVecAddr]: trapHandler },
  };
  const trapC0 = withState(trapInit, { mar: trapVecAddr });
  const trapC1 = withState(trapC0, { mdr: trapHandler });
  const trapC2 = withState(trapC1, { pc: trapHandler });

  return {
    FETCH: buildSample({
      macroKey: 'FETCH',
      assembly: 'ADD R1, R2, #-4 (at x3000)',
      pcAtFetch: 0x3000,
      irValue: addImmIR,
      summary: 'Fetches instruction x12BC from mem[x3000] and increments PC to x3001.',
      focusRegs: [1, 2],
      watchAddrs: [0x3000, 0x3001],
      initial: fetchInit,
      cycles: [
        {
          note: `MAR ← PC (${hex4(0x3000)}); PC ← ${hex4(0x3000)} + 1 = ${hex4(0x3001)}`,
          rail: 'both',
          triggers: [driveBus('PC', 0x3000, 'both'), loadSpecial('MAR'), loadSpecial('PC')],
          after: fetchC0,
        },
        {
          note: `MDR ← mem[${hex4(0x3000)}] = ${hex4(addImmIR)}`,
          rail: 'none',
          triggers: [memRead(0x3000), loadSpecial('MDR')],
          after: fetchC1,
        },
        {
          note: `IR ← MDR (${hex4(addImmIR)})  [ADD R1, R2, #-4]`,
          rail: 'low',
          triggers: [driveBus('MDR', addImmIR, 'low'), loadSpecial('IR')],
          after: fetchC2,
        },
      ],
    }),
    ADD_REG: buildSample({
      macroKey: 'ADD_REG',
      assembly: 'ADD R3, R1, R2',
      pcAtFetch: 0x3001,
      irValue: addRegIR,
      summary: 'R1 = x000A (+10), R2 = x0007 (+7) → R3 = x0011 (+17), CC = P.',
      focusRegs: [3, 1, 2],
      watchAddrs: [0x3001],
      initial: addRegInit,
      cycles: [
        {
          note: `ALU: x000A + x0007 = ${hex4(addRegRes)} (+17) → R3, CC: Z → P`,
          rail: 'both',
          triggers: [
            setAlu(addRegRes, 'x000A + x0007 = x0011'),
            driveBus('ALU', addRegRes, 'both'),
            loadCC(),
            loadReg(3),
          ],
          after: addRegC0,
        },
      ],
    }),
    ADD_IMM: buildSample({
      macroKey: 'ADD_IMM',
      assembly: 'ADD R1, R2, #-4',
      pcAtFetch: 0x3000,
      irValue: addImmIR,
      summary: 'R2 = x0003 (+3), SEXT(imm5) = xFFFC (-4) → R1 = xFFFF (-1), CC = N.',
      focusRegs: [1, 2],
      watchAddrs: [0x3000],
      initial: addImmInit,
      cycles: [
        {
          note: `ALU: x0003 + xFFFC = ${hex4(addImmRes)} (-1) → R1, CC: P → N`,
          rail: 'both',
          triggers: [
            setAlu(addImmRes, 'x0003 + xFFFC = xFFFF'),
            driveBus('ALU', addImmRes, 'both'),
            loadCC(),
            loadReg(1),
          ],
          after: addImmC0,
        },
      ],
    }),
    AND_REG: buildSample({
      macroKey: 'AND_REG',
      assembly: 'AND R4, R1, R2',
      pcAtFetch: 0x3002,
      irValue: andRegIR,
      summary: 'R1 = x00F0, R2 = x000F → R4 = x0000 (0), CC = Z.',
      focusRegs: [4, 1, 2],
      watchAddrs: [0x3002],
      initial: andRegInit,
      cycles: [
        {
          note: `ALU: x00F0 & x000F = ${hex4(andRegRes)} (0) → R4, CC: P → Z`,
          rail: 'both',
          triggers: [
            setAlu(andRegRes, 'x00F0 & x000F = x0000'),
            driveBus('ALU', andRegRes, 'both'),
            loadCC(),
            loadReg(4),
          ],
          after: andRegC0,
        },
      ],
    }),
    AND_IMM: buildSample({
      macroKey: 'AND_IMM',
      assembly: 'AND R4, R2, #15',
      pcAtFetch: 0x3003,
      irValue: andImmIR,
      summary: 'R2 = x00A6, SEXT(15) = x000F → R4 = x0006 (+6), CC = P.',
      focusRegs: [4, 2],
      watchAddrs: [0x3003],
      initial: andImmInit,
      cycles: [
        {
          note: `ALU: x00A6 & x000F = ${hex4(andImmRes)} (+6) → R4, CC: N → P`,
          rail: 'both',
          triggers: [
            setAlu(andImmRes, 'x00A6 & x000F = x0006'),
            driveBus('ALU', andImmRes, 'both'),
            loadCC(),
            loadReg(4),
          ],
          after: andImmC0,
        },
      ],
    }),
    NOT: buildSample({
      macroKey: 'NOT',
      assembly: 'NOT R2, R4',
      pcAtFetch: 0x3004,
      irValue: notIR,
      summary: 'R4 = x00FF → ~x00FF = xFF00 (-256) → R2, CC = N.',
      focusRegs: [2, 4],
      watchAddrs: [0x3004],
      initial: notInit,
      cycles: [
        {
          note: `ALU: ~x00FF = ${hex4(notRes)} (-256) → R2, CC: Z → N`,
          rail: 'both',
          triggers: [
            setAlu(notRes, '~x00FF = xFF00'),
            driveBus('ALU', notRes, 'both'),
            loadCC(),
            loadReg(2),
          ],
          after: notC0,
        },
      ],
    }),
    LD: buildSample({
      macroKey: 'LD',
      assembly: 'LD R2, #3',
      pcAtFetch: 0x3000,
      irValue: ldIR,
      summary: 'PC* = x3001, offset9 = +3 → mem[x3004] = x002A (+42) → R2, CC = P.',
      focusRegs: [2],
      watchAddrs: [0x3004],
      initial: ldInit,
      cycles: [
        {
          note: `ADDR: x3001 + x0003 = ${hex4(ldEA)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(ldEA, 'x3001 + x0003 = x3004'),
            driveBus('MARMUX', ldEA, 'both'),
            loadSpecial('MAR'),
          ],
          after: ldC0,
        },
        {
          note: `MDR ← mem[${hex4(ldEA)}] = ${hex4(ldVal)} (+42)`,
          rail: 'none',
          triggers: [memRead(ldEA), loadSpecial('MDR')],
          after: ldC1,
        },
        {
          note: `R2 ← MDR (${hex4(ldVal)}), CC: Z → P`,
          rail: 'both',
          triggers: [driveBus('MDR', ldVal, 'both'), loadCC(), loadReg(2)],
          after: ldC2,
        },
      ],
    }),
    LDI: buildSample({
      macroKey: 'LDI',
      assembly: 'LDI R1, #2',
      pcAtFetch: 0x3000,
      irValue: ldiIR,
      summary: 'PC* = x3001 + 2 = x3003 → ptr x3100 → mem[x3100] = xFFFB (-5) → R1, CC = N.',
      focusRegs: [1],
      watchAddrs: [ldiPtrAddr, ldiTargetAddr],
      initial: ldiInit,
      cycles: [
        {
          note: `ADDR: x3001 + x0002 = ${hex4(ldiPtrAddr)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(ldiPtrAddr, 'x3001 + x0002 = x3003'),
            driveBus('MARMUX', ldiPtrAddr, 'both'),
            loadSpecial('MAR'),
          ],
          after: ldiC0,
        },
        {
          note: `MDR ← mem[${hex4(ldiPtrAddr)}] = ${hex4(ldiTargetAddr)} (pointer)`,
          rail: 'none',
          triggers: [memRead(ldiPtrAddr), loadSpecial('MDR')],
          after: ldiC1,
        },
        {
          note: `MAR ← MDR (${hex4(ldiTargetAddr)})`,
          rail: 'low',
          triggers: [driveBus('MDR', ldiTargetAddr, 'low'), loadSpecial('MAR')],
          after: ldiC2,
        },
        {
          note: `MDR ← mem[${hex4(ldiTargetAddr)}] = ${hex4(ldiVal)} (-5)`,
          rail: 'none',
          triggers: [memRead(ldiTargetAddr), loadSpecial('MDR')],
          after: ldiC3,
        },
        {
          note: `R1 ← MDR (${hex4(ldiVal)}), CC: Z → N`,
          rail: 'both',
          triggers: [driveBus('MDR', ldiVal, 'both'), loadCC(), loadReg(1)],
          after: ldiC4,
        },
      ],
    }),
    LDR: buildSample({
      macroKey: 'LDR',
      assembly: 'LDR R3, R6, #-1',
      pcAtFetch: 0x3001,
      irValue: ldrIR,
      summary: 'R6 = x4005, offset6 = -1 → mem[x4004] = x001C (+28) → R3, CC = P.',
      focusRegs: [3, 6],
      watchAddrs: [ldrEA],
      initial: ldrInit,
      cycles: [
        {
          note: `ADDR: x4005 + xFFFF = ${hex4(ldrEA)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(ldrEA, 'x4005 + xFFFF = x4004'),
            driveBus('MARMUX', ldrEA, 'both'),
            loadSpecial('MAR'),
          ],
          after: ldrC0,
        },
        {
          note: `MDR ← mem[${hex4(ldrEA)}] = ${hex4(ldrVal)} (+28)`,
          rail: 'none',
          triggers: [memRead(ldrEA), loadSpecial('MDR')],
          after: ldrC1,
        },
        {
          note: `R3 ← MDR (${hex4(ldrVal)}), CC: Z → P`,
          rail: 'both',
          triggers: [driveBus('MDR', ldrVal, 'both'), loadCC(), loadReg(3)],
          after: ldrC2,
        },
      ],
    }),
    ST: buildSample({
      macroKey: 'ST',
      assembly: 'ST R2, #4',
      pcAtFetch: 0x3000,
      irValue: stIR,
      summary: 'PC* = x3001, offset9 = +4 → mem[x3005] ← R2 (x007B). CC unchanged.',
      focusRegs: [2],
      watchAddrs: [stEA],
      initial: stInit,
      cycles: [
        {
          note: `ADDR: x3001 + x0004 = ${hex4(stEA)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(stEA, 'x3001 + x0004 = x3005'),
            driveBus('MARMUX', stEA, 'both'),
            loadSpecial('MAR'),
          ],
          after: stC0,
        },
        {
          note: `MDR ← PASS(R2) = ${hex4(stVal)}`,
          rail: 'low',
          triggers: [
            setAlu(stVal, 'PASS(R2) = x007B'),
            driveBus('ALU', stVal, 'low'),
            loadSpecial('MDR'),
          ],
          after: stC1,
        },
        {
          note: `mem[${hex4(stEA)}] ← MDR (${hex4(stVal)})`,
          rail: 'none',
          triggers: [memWrite(stEA, 0x0000)],
          after: stC2,
        },
      ],
    }),
    STI: buildSample({
      macroKey: 'STI',
      assembly: 'STI R1, #3',
      pcAtFetch: 0x3000,
      irValue: stiIR,
      summary: 'PC* = x3001 + 3 = x3004 → ptr x3200 → mem[x3200] ← R1 (xBEEF).',
      focusRegs: [1],
      watchAddrs: [stiPtrAddr, stiTargetAddr],
      initial: stiInit,
      cycles: [
        {
          note: `ADDR: x3001 + x0003 = ${hex4(stiPtrAddr)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(stiPtrAddr, 'x3001 + x0003 = x3004'),
            driveBus('MARMUX', stiPtrAddr, 'both'),
            loadSpecial('MAR'),
          ],
          after: stiC0,
        },
        {
          note: `MDR ← mem[${hex4(stiPtrAddr)}] = ${hex4(stiTargetAddr)} (pointer)`,
          rail: 'none',
          triggers: [memRead(stiPtrAddr), loadSpecial('MDR')],
          after: stiC1,
        },
        {
          note: `MAR ← MDR (${hex4(stiTargetAddr)})`,
          rail: 'low',
          triggers: [driveBus('MDR', stiTargetAddr, 'low'), loadSpecial('MAR')],
          after: stiC2,
        },
        {
          note: `MDR ← PASS(R1) = ${hex4(stiVal)}`,
          rail: 'low',
          triggers: [
            setAlu(stiVal, 'PASS(R1) = xBEEF'),
            driveBus('ALU', stiVal, 'low'),
            loadSpecial('MDR'),
          ],
          after: stiC3,
        },
        {
          note: `mem[${hex4(stiTargetAddr)}] ← MDR (${hex4(stiVal)})`,
          rail: 'none',
          triggers: [memWrite(stiTargetAddr, 0x0000)],
          after: stiC4,
        },
      ],
    }),
    STR: buildSample({
      macroKey: 'STR',
      assembly: 'STR R3, R6, #2',
      pcAtFetch: 0x3001,
      irValue: strIR,
      summary: 'R6 = x4000, offset6 = +2 → mem[x4002] ← R3 (x0042).',
      focusRegs: [3, 6],
      watchAddrs: [strEA],
      initial: strInit,
      cycles: [
        {
          note: `ADDR: x4000 + x0002 = ${hex4(strEA)} → MAR`,
          rail: 'both',
          triggers: [
            setAddr(strEA, 'x4000 + x0002 = x4002'),
            driveBus('MARMUX', strEA, 'both'),
            loadSpecial('MAR'),
          ],
          after: strC0,
        },
        {
          note: `MDR ← PASS(R3) = ${hex4(strVal)}`,
          rail: 'low',
          triggers: [
            setAlu(strVal, 'PASS(R3) = x0042'),
            driveBus('ALU', strVal, 'low'),
            loadSpecial('MDR'),
          ],
          after: strC1,
        },
        {
          note: `mem[${hex4(strEA)}] ← MDR (${hex4(strVal)})`,
          rail: 'none',
          triggers: [memWrite(strEA, 0x0000)],
          after: strC2,
        },
      ],
    }),
    LEA: buildSample({
      macroKey: 'LEA',
      assembly: 'LEA R0, #5',
      pcAtFetch: 0x3000,
      irValue: leaIR,
      summary: 'PC* = x3001, offset9 = +5 → R0 = x3006. No memory read; CC unchanged.',
      focusRegs: [0],
      watchAddrs: [0x3000],
      initial: leaInit,
      cycles: [
        {
          note: `ADDR: x3001 + x0005 = ${hex4(leaEA)} → R0 (CC unchanged)`,
          rail: 'top',
          triggers: [
            setAddr(leaEA, 'x3001 + x0005 = x3006'),
            driveBus('MARMUX', leaEA, 'top'),
            loadReg(0),
          ],
          after: leaC0,
        },
      ],
    }),
    BR: buildSample({
      macroKey: 'BR',
      assembly: 'BRzp #-2',
      pcAtFetch: 0x3004,
      irValue: brIR,
      summary: 'CC = Z matches zp (011) → taken! PC = x3005 + xFFFE = x3003.',
      focusRegs: [],
      watchAddrs: [0x3004, brTarget],
      initial: brInit,
      cycles: [
        {
          note: `ADDR: x3005 + xFFFE = ${hex4(brTarget)} → PC (via PCMUX=01, bus idle)`,
          rail: 'none',
          triggers: [setAddr(brTarget, 'x3005 + xFFFE = x3003'), loadSpecial('PC')],
          after: brC0,
        },
      ],
    }),
    JMP: buildSample({
      macroKey: 'JMP',
      assembly: 'JMP R5',
      pcAtFetch: 0x3002,
      irValue: jmpIR,
      summary: 'R5 = x3040 → PC = x3040 + x0000 = x3040 (bus idle).',
      focusRegs: [5],
      watchAddrs: [0x3002],
      initial: jmpInit,
      cycles: [
        {
          note: `ADDR: x3040 + x0000 = x3040 → PC (via PCMUX=01)`,
          rail: 'none',
          triggers: [setAddr(0x3040, 'x3040 + x0000 = x3040'), loadSpecial('PC')],
          after: jmpC0,
        },
      ],
    }),
    JSR: buildSample({
      macroKey: 'JSR',
      assembly: 'JSR #8',
      pcAtFetch: 0x3001,
      irValue: jsrIR,
      summary: 'Saves PC* (x3002) → R7; jumps PC to x3002 + 8 = x300A.',
      focusRegs: [7],
      watchAddrs: [0x3001],
      initial: jsrInit,
      cycles: [
        {
          note: `R7 ← PC* (x3002); PC ← x3002 + x0008 = ${hex4(jsrTarget)}`,
          rail: 'top',
          triggers: [
            driveBus('PC', 0x3002, 'top'),
            loadReg(7),
            setAddr(jsrTarget, 'x3002 + x0008 = x300A'),
            loadSpecial('PC'),
          ],
          after: jsrC0,
        },
      ],
    }),
    JSRR: buildSample({
      macroKey: 'JSRR',
      assembly: 'JSRR R4',
      pcAtFetch: 0x3001,
      irValue: jsrrIR,
      summary: 'Saves PC* (x3002) → R7; jumps PC to R4 (x3500).',
      focusRegs: [7, 4],
      watchAddrs: [0x3001],
      initial: jsrrInit,
      cycles: [
        {
          note: `R7 ← PC* (x3002); PC ← R4 (x3500)`,
          rail: 'top',
          triggers: [
            driveBus('PC', 0x3002, 'top'),
            loadReg(7),
            setAddr(0x3500, 'x3500 + x0000 = x3500'),
            loadSpecial('PC'),
          ],
          after: jsrrC0,
        },
      ],
    }),
    TRAP: buildSample({
      macroKey: 'TRAP',
      assembly: 'TRAP x25 (HALT)',
      pcAtFetch: 0x3009,
      irValue: trapIR,
      summary: 'ZEXT(x25) = x0025 → reads mem[x0025] = x0450 → PC = x0450.',
      focusRegs: [],
      watchAddrs: [trapVecAddr],
      initial: trapInit,
      cycles: [
        {
          note: `MARMUX: ZEXT(x25) = ${hex4(trapVecAddr)} → MAR`,
          rail: 'both',
          triggers: [driveBus('MARMUX', trapVecAddr, 'both'), loadSpecial('MAR')],
          after: trapC0,
        },
        {
          note: `MDR ← mem[${hex4(trapVecAddr)}] = ${hex4(trapHandler)}`,
          rail: 'none',
          triggers: [memRead(trapVecAddr), loadSpecial('MDR')],
          after: trapC1,
        },
        {
          note: `PC ← MDR (${hex4(trapHandler)}) via PCMUX=10`,
          rail: 'both',
          triggers: [driveBus('MDR', trapHandler, 'both'), loadSpecial('PC')],
          after: trapC2,
        },
      ],
    }),
  };
}

export const MACRO_SAMPLES: Record<string, MacroSampleData> = buildSampleData();

export function getMacroSample(macroKey: string | undefined): MacroSampleData | undefined {
  if (!macroKey) return undefined;
  return MACRO_SAMPLES[macroKey];
}

function makeFreshSnapshot(state: Lc3MachineState, prev: Lc3MachineState): Lc3LiveSnapshot {
  return {
    ...cloneState(state),
    prev: cloneState(prev),
    busValue: null,
    busSource: null,
    busTopActive: false,
    busLowActive: false,
    aluValue: null,
    aluLabel: null,
    addrValue: null,
    addrLabel: null,
    changedRegs: [],
    changedSpecial: [],
    memReadAddr: null,
    memWriteAddr: null,
    memWritePrevValue: null,
    cycleNote: '',
    activeCycleIndex: -1,
    isInitial: false,
  };
}

/**
 * Pure, deterministic snapshot builder for any (macroKey, wire step).
 * Guarantees stepBack, stepFwd, goToCycle, and predict-mode previews never drift.
 */
export function computeLiveSnapshot(
  macroKey: string | undefined,
  wires: string[],
  step: number,
  cycleBreakToken = 'CYCLE_BREAK'
): Lc3LiveSnapshot | undefined {
  const sample = getMacroSample(macroKey);
  if (!sample) return undefined;

  const clampedStep = Math.max(0, Math.min(step, wires.length));
  if (clampedStep === 0) {
    const initialSnap = makeFreshSnapshot(sample.initial, sample.initial);
    initialSnap.isInitial = true;
    initialSnap.cycleNote = 'Initial state before Cycle 1 begins.';
    return initialSnap;
  }

  let cycleIdx = 0;
  let cycleBaseline = sample.initial;
  let snap = makeFreshSnapshot(cycleBaseline, cycleBaseline);
  let inCycle = false;

  for (let i = 0; i < clampedStep; i++) {
    const w = wires[i];
    if (w === cycleBreakToken) {
      // Commit end-of-cycle exact state, keeping this cycle's highlights visible until next cycle starts.
      const cycleDef = sample.cycles[cycleIdx];
      if (cycleDef) {
        const finalSnap = makeFreshSnapshot(cycleDef.after, cycleBaseline);
        finalSnap.activeCycleIndex = cycleIdx;
        finalSnap.cycleNote = cycleDef.note;
        // Replay triggers so transient bus/alu/addr/changed badges match completed cycle cleanly.
        for (const trig of cycleDef.triggers) {
          trig.apply(finalSnap, cycleDef.after);
        }
        snap = finalSnap;
        cycleBaseline = cycleDef.after;
      }
      cycleIdx++;
      inCycle = false;
      continue;
    }

    if (!inCycle) {
      const cycleDef = sample.cycles[cycleIdx];
      if (!cycleDef) break;
      snap = makeFreshSnapshot(cycleBaseline, cycleBaseline);
      snap.activeCycleIndex = cycleIdx;
      snap.cycleNote = cycleDef.note;
      inCycle = true;
    }

    const cycleDef = sample.cycles[cycleIdx];
    if (cycleDef) {
      for (const trig of cycleDef.triggers) {
        if (trig.wireId === w) {
          trig.apply(snap, cycleDef.after);
        }
      }
    }
  }

  return snap;
}
