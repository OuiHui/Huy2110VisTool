import { INSTRUCTION_FORMATS_BY_MACRO } from './instructionFormats';
import {
  ccToBits,
  formatDec,
  hex2,
  hex4,
  sext,
  toInt16,
  toUint16,
  zext8,
  type Lc3LiveSnapshot,
  type MacroSampleData,
} from './sampleData';

export type InspectComponentId =
  | 'IR'
  | 'SEXT5'
  | 'SEXT6'
  | 'SEXT9'
  | 'SEXT11'
  | 'ZEXT'
  | 'REGFILE'
  | 'MEMORY'
  | 'PC'
  | 'PLUS1'
  | 'MAR'
  | 'MDR'
  | 'CC'
  | 'ALU'
  | 'ADDR'
  | 'BUS'
  | 'PCMUX'
  | 'MDRMUX'
  | 'MARMUX'
  | 'ADDR1MUX'
  | 'ADDR2MUX'
  | 'DRMUX'
  | 'SR1MUX'
  | 'SR2MUX'
  | 'GATE_PC'
  | 'GATE_MDR'
  | 'GATE_ALU'
  | 'GATE_MARMUX';

export type TooltipTone = 'green' | 'blue' | 'amber' | 'orange' | 'indigo' | 'slate' | 'red';

export interface TooltipBadge {
  text: string;
  tone: TooltipTone;
}

export interface TooltipKeyValueRow {
  label: string;
  value: string;
  active?: boolean;
  tone?: TooltipTone;
}

export interface TooltipBitfield {
  range: string;
  name: string;
  bits: string;
  meaning?: string;
  isLiteral?: boolean;
  colSpan: number;
}

export interface TooltipExtension {
  sourceLabel: string;
  rawBits: string;
  prefixBits: string;
  prefixKind: 'sign-1' | 'sign-0' | 'zero';
  hexResult: string;
  decResult: string;
}

export interface TooltipMemoryRow {
  addr: string;
  val: string;
  tags: Array<{ text: string; tone: TooltipTone }>;
  prevVal?: string;
}

export interface InspectTooltipData {
  id: InspectComponentId;
  title: string;
  subtitle?: string;
  badge?: TooltipBadge;
  primaryValue?: string;
  prevValue?: string;
  note?: string;
  rows?: TooltipKeyValueRow[];
  bitfields?: TooltipBitfield[];
  extension?: TooltipExtension;
  showRegisters?: boolean;
  memoryRows?: TooltipMemoryRow[];
  showCC?: boolean;
}

/** Exact SVG element IDs mapped to inspectable components (innermost wins). */
const EXACT_ID_MAP: Readonly<Record<string, InspectComponentId>> = {
  // Extenders & +1 (listed explicitly so they win over parent IR / PC groups)
  'SEXT [4:0]': 'SEXT5',
  'SEXT[4:0] (shape)': 'SEXT5',
  'SEXT [5:0]': 'SEXT6',
  'SEXT[5:0] (shape)': 'SEXT6',
  'SEXT[5:0] (text)': 'SEXT6',
  'Offset6 (text)': 'SEXT6',
  'SEXT [8:0]': 'SEXT9',
  'SEXT[8:0] (shape)': 'SEXT9',
  'Offset9 (text)': 'SEXT9',
  'SEXT[10:0]': 'SEXT11',
  'SEXT[10:0] (shape)': 'SEXT11',
  'SEXT[10:0] (text)': 'SEXT11',
  'Offset11 (text)': 'SEXT11',
  'ZEXT': 'ZEXT',
  'ZEXT shape': 'ZEXT',
  'ZEXT text': 'ZEXT',
  '+1 box': 'PLUS1',
  '+1 text': 'PLUS1',

  // Core registers
  'IR (shape)': 'IR',
  'IR (text)': 'IR',
  'IR_2': 'IR',
  'PC (shape)': 'PC',
  'PC (text)': 'PC',
  'MAR (shape)': 'MAR',
  'MAR (text)': 'MAR',
  'MDR (shape)': 'MDR',
  'MDR (text)': 'MDR',

  // Register File & Memory
  'Register File (shape)': 'REGFILE',
  'Register File (text)': 'REGFILE',
  'SR1 OUT (text)': 'REGFILE',
  'SR2 OUT (text)': 'REGFILE',
  'DR (text)': 'REGFILE',
  'SR1 (text)': 'REGFILE',
  'SR2 (text)': 'REGFILE',
  'Memory (shape)': 'MEMORY',
  'Memory (text)': 'MEMORY',

  // Condition Codes & Logic
  'CC (shape)': 'CC',
  'N box': 'CC',
  'Z box': 'CC',
  'P box': 'CC',
  'N text': 'CC',
  'Z text': 'CC',
  'P text': 'CC',
  'LOGIC': 'CC',
  'logic (rect)': 'CC',
  'LOGIC (text)': 'CC',

  // Compute units
  'ALU (shape)': 'ALU',
  'ALU (text)': 'ALU',
  'A (ALU text)': 'ALU',
  'B (ALU text)': 'ALU',
  'ADDR (shape)': 'ADDR',
  '+ (text)': 'ADDR',

  // Global Bus
  'Low Arrow': 'BUS',
  'Mid Arrow': 'BUS',
  'Top Arrow': 'BUS',
  'Global Bus (text)': 'BUS',

  // MUXes
  'PCMUX (shape)': 'PCMUX',
  'PCMUX (text)': 'PCMUX',
  'MDRMUX (shape)': 'MDRMUX',
  'MDRMUX (text)': 'MDRMUX',
  'MARMUX (shape)': 'MARMUX',
  'MARMUX text': 'MARMUX',
  'ADDR1MUX (shape)': 'ADDR1MUX',
  'ADDR1MUX (text)': 'ADDR1MUX',
  'ADDR2MUX (shape)': 'ADDR2MUX',
  'ADDR2MUX text': 'ADDR2MUX',
  'DRMUX (shape)': 'DRMUX',
  'DRMUX (text)': 'DRMUX',
  'SR1MUX (shape)': 'SR1MUX',
  'SR1MUX (text)': 'SR1MUX',
  'SR2MUX (shape)': 'SR2MUX',
  'SR2MUX (text)': 'SR2MUX',

  // Bus Gates
  'GatePC (shape)': 'GATE_PC',
  'GatePC (text)': 'GATE_PC',
  'GateMDR (shape)': 'GATE_MDR',
  'Gate.MDR (text)': 'GATE_MDR',
  'GateALU (shape)': 'GATE_ALU',
  'Gate.ALU (text)': 'GATE_ALU',
  'GateMARMUX (shape)': 'GATE_MARMUX',
  'GateMARMUX (text)': 'GATE_MARMUX',
};

/** Highlight target element IDs on hover (keeps hover feedback crisp & focused). */
export const INSPECT_HIGHLIGHT_IDS: Readonly<Record<InspectComponentId, string[]>> = {
  IR: ['IR (shape)'],
  SEXT5: ['SEXT[4:0] (shape)'],
  SEXT6: ['SEXT[5:0] (shape)'],
  SEXT9: ['SEXT[8:0] (shape)'],
  SEXT11: ['SEXT[10:0] (shape)'],
  ZEXT: ['ZEXT shape'],
  REGFILE: ['Register File (shape)'],
  MEMORY: ['Memory (shape)'],
  PC: ['PC (shape)'],
  PLUS1: ['+1 box'],
  MAR: ['MAR (shape)'],
  MDR: ['MDR (shape)'],
  CC: ['N box', 'Z box', 'P box', 'logic (rect)'],
  ALU: ['ALU (shape)'],
  ADDR: ['ADDR (shape)'],
  BUS: ['Top Arrow', 'Mid Arrow', 'Low Arrow'],
  PCMUX: ['PCMUX (shape)'],
  MDRMUX: ['MDRMUX (shape)'],
  MARMUX: ['MARMUX (shape)'],
  ADDR1MUX: ['ADDR1MUX (shape)'],
  ADDR2MUX: ['ADDR2MUX (shape)'],
  DRMUX: ['DRMUX (shape)'],
  SR1MUX: ['SR1MUX (shape)'],
  SR2MUX: ['SR2MUX (shape)'],
  GATE_PC: ['GatePC (shape)'],
  GATE_MDR: ['GateMDR (shape)'],
  GATE_ALU: ['GateALU (shape)'],
  GATE_MARMUX: ['GateMARMUX (shape)'],
};

export function findInspectTarget(target: EventTarget | null): InspectComponentId | null {
  if (!(target instanceof Element)) return null;
  let cur: Element | null = target;
  while (cur && cur.tagName.toLowerCase() !== 'svg') {
    const id = cur.getAttribute('id');
    if (id && id in EXACT_ID_MAP) {
      return EXACT_ID_MAP[id];
    }
    // Check immediate parent for unnamed child rects inside SEXT/Memory/CC boxes
    if (id === 'SEXT (text)') {
      const parentId = cur.parentElement?.getAttribute('id');
      if (parentId && parentId in EXACT_ID_MAP) return EXACT_ID_MAP[parentId];
    }
    cur = cur.parentElement;
  }
  return null;
}

const OPCODE_NAMES: Readonly<Record<string, string>> = {
  '0000': 'BR',
  '0001': 'ADD',
  '0010': 'LD',
  '0011': 'ST',
  '0100': 'JSR/R',
  '0101': 'AND',
  '0110': 'LDR',
  '0111': 'STR',
  '1000': 'RTI',
  '1001': 'NOT',
  '1010': 'LDI',
  '1011': 'STI',
  '1100': 'JMP',
  '1101': 'RES',
  '1110': 'LEA',
  '1111': 'TRAP',
};

function signedFromBits(raw: number, bits: number): number {
  return toInt16(sext(raw, bits));
}

function decodeFieldMeaning(name: string, bits: string, opcode: string): string | undefined {
  const raw = parseInt(bits, 2);
  if (name === 'DR' || name === 'SR' || name === 'SR1' || name === 'SR2' || name === 'BaseR') {
    return `R${raw}`;
  }
  if (name === 'imm5') return formatDec(signedFromBits(raw, 5));
  if (name === 'offset6') return formatDec(signedFromBits(raw, 6));
  if (name === 'PCoffset9') return formatDec(signedFromBits(raw, 9));
  if (name === 'PCoffset11') return formatDec(signedFromBits(raw, 11));
  if (name === 'trapvect8') return hex2(raw);
  if (name === 'n' || name === 'z' || name === 'p') return raw === 1 ? 'check' : 'ignore';
  void opcode;
  return undefined;
}

/**
 * Decode a 16-bit LC-3 instruction into displayable segments matching
 * instructionFormats.ts (grouped opcode + named fields).
 */
export function decodeInstructionFields(macroKey: string, irValue: number): TooltipBitfield[] {
  const spec = INSTRUCTION_FORMATS_BY_MACRO[macroKey];
  const bin = toUint16(irValue).toString(2).padStart(16, '0');
  const opcode = bin.slice(0, 4);
  if (!spec) {
    return [{ range: '15:0', name: 'word', bits: bin, meaning: hex4(irValue), colSpan: 16 }];
  }

  const out: TooltipBitfield[] = [];
  // Group leading opcode literal bits 15..12 cleanly for the compact tooltip
  out.push({
    range: '15:12',
    name: 'opcode',
    bits: opcode,
    meaning: OPCODE_NAMES[opcode] ?? '?',
    colSpan: 4,
  });

  // Remaining segments (bits 11..0), merging adjacent literal 0/1 bits for cleanliness
  const rest = spec.segments.filter((s) => s.startBit < 12);
  let i = 0;
  while (i < rest.length) {
    const seg = rest[i];
    const isBitLit = seg.text === '0' || seg.text === '1';
    if (isBitLit) {
      const startBit = seg.startBit;
      let endBit = seg.endBit;
      let bits = bin[15 - seg.startBit];
      while (i + 1 < rest.length && (rest[i + 1].text === '0' || rest[i + 1].text === '1')) {
        i++;
        endBit = rest[i].endBit;
        bits += bin[15 - rest[i].startBit];
      }
      out.push({
        range: startBit === endBit ? `${startBit}` : `${startBit}:${endBit}`,
        name: startBit === endBit ? `bit ${startBit}` : 'fixed',
        bits,
        meaning: startBit === 5 && (opcode === '0001' || opcode === '0101') ? (bits === '1' ? 'imm' : 'reg') : undefined,
        isLiteral: true,
        colSpan: startBit - endBit + 1,
      });
    } else {
      const startIdx = 15 - seg.startBit;
      const endIdx = 15 - seg.endBit + 1;
      const bits = bin.slice(startIdx, endIdx);
      out.push({
        range: seg.startBit === seg.endBit ? `${seg.startBit}` : `${seg.startBit}:${seg.endBit}`,
        name: seg.text,
        bits,
        meaning: decodeFieldMeaning(seg.text, bits, opcode),
        colSpan: seg.startBit - seg.endBit + 1,
      });
    }
    i++;
  }
  return out;
}

/**
 * Compute concise concrete sub-label for each segment in InstructionFormat.vue.
 * Returns undefined for literal 0/1 segments so fixed bits are never duplicated!
 */
export function getFormatSegmentSublabels(macroKey: string, irValue: number): Array<string | undefined> {
  const spec = INSTRUCTION_FORMATS_BY_MACRO[macroKey];
  if (!spec) return [];
  const bin = toUint16(irValue).toString(2).padStart(16, '0');
  const opcode = bin.slice(0, 4);
  return spec.segments.map((seg) => {
    if (seg.text === '0' || seg.text === '1') return undefined;
    const startIdx = 15 - seg.startBit;
    const endIdx = 15 - seg.endBit + 1;
    const bits = bin.slice(startIdx, endIdx);
    const meaning = decodeFieldMeaning(seg.text, bits, opcode);
    if (seg.text === 'n' || seg.text === 'z' || seg.text === 'p') return bits;
    return meaning ? `${bits} (${meaning})` : bits;
  });
}

function buildExtension(
  irValue: number,
  bits: number,
  mode: 'sext' | 'zext',
  id: InspectComponentId,
  title: string,
  sourceLabel: string,
  active: boolean
): InspectTooltipData {
  const mask = (1 << bits) - 1;
  const raw = irValue & mask;
  const rawBits = raw.toString(2).padStart(bits, '0');
  const extended = mode === 'zext' ? zext8(raw) : sext(raw, bits);
  const signBit = rawBits[0] === '1';
  const prefixLen = 16 - bits;
  const prefixBits = mode === 'zext' ? '0'.repeat(prefixLen) : (signBit ? '1' : '0').repeat(prefixLen);
  const decNum = mode === 'zext' ? extended : toInt16(extended);

  return {
    id,
    title,
    subtitle: active ? 'Active in current cycle' : 'Sliced from current IR',
    badge: active ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
    primaryValue: hex4(extended),
    extension: {
      sourceLabel,
      rawBits,
      prefixBits,
      prefixKind: mode === 'zext' ? 'zero' : signBit ? 'sign-1' : 'sign-0',
      hexResult: hex4(extended),
      decResult: mode === 'zext' ? `${decNum} (unsigned)` : `${decNum >= 0 ? '+' : ''}${decNum} (signed)`,
    },
    note:
      mode === 'zext'
        ? `Pads bits 15:${bits} with 0s to form a 16-bit unsigned address vector.`
        : `Replicates sign bit (bit ${bits - 1} = ${signBit ? '1' : '0'}) across bits 15:${bits}.`,
  };
}

function buildRegValStr(snap: Lc3LiveSnapshot, regIdx: number): string {
  return `R${regIdx} = ${hex4(snap.regs[regIdx])}`;
}

export function buildInspectTooltip(
  id: InspectComponentId,
  sample: MacroSampleData,
  snap: Lc3LiveSnapshot,
  activeWires: Set<string>
): InspectTooltipData {
  const ir = snap.ir;
  const irLoaded = ir !== 0;
  const drIdx = (ir >> 9) & 0x7;
  const sr1Idx = (ir >> 6) & 0x7;
  const sr2Idx = ir & 0x7;
  const isChanged = (key: 'PC' | 'IR' | 'MAR' | 'MDR' | 'CC') => snap.changedSpecial.includes(key);

  switch (id) {
    case 'IR': {
      if (!irLoaded) {
        return {
          id,
          title: 'IR — Instruction Register',
          badge: { text: 'WAITING', tone: 'slate' },
          primaryValue: hex4(ir),
          note: 'Instruction has not been loaded from MDR yet. Advance to Cycle 3 to fetch x12BC.',
        };
      }
      return {
        id,
        title: 'IR — Instruction Register',
        subtitle: sample.assembly,
        badge: isChanged('IR') ? { text: 'UPDATED', tone: 'green' } : { text: 'LOADED', tone: 'indigo' },
        primaryValue: hex4(ir),
        prevValue: isChanged('IR') && snap.prev.ir !== ir ? hex4(snap.prev.ir) : undefined,
        bitfields: decodeInstructionFields(sample.macroKey, ir),
        note: 'Each bit slice feeds directly into the muxes, Register File, or SEXT/ZEXT units.',
      };
    }

    case 'SEXT5':
      return buildExtension(ir, 5, 'sext', id, 'SEXT [4:0] — Immediate', 'IR[4:0]', activeWires.has('SEXT[4:0] (shape)'));
    case 'SEXT6':
      return buildExtension(ir, 6, 'sext', id, 'SEXT [5:0] — offset6', 'IR[5:0]', activeWires.has('SEXT[5:0] (shape)'));
    case 'SEXT9':
      return buildExtension(ir, 9, 'sext', id, 'SEXT [8:0] — PCoffset9', 'IR[8:0]', activeWires.has('SEXT[8:0] (shape)'));
    case 'SEXT11':
      return buildExtension(ir, 11, 'sext', id, 'SEXT [10:0] — PCoffset11', 'IR[10:0]', activeWires.has('SEXT[10:0] (shape)'));
    case 'ZEXT':
      return buildExtension(ir, 8, 'zext', id, 'ZEXT [7:0] — trapvect8', 'IR[7:0]', activeWires.has('ZEXT shape'));

    case 'REGFILE': {
      const updated = snap.changedRegs.length > 0;
      const sr1Active = activeWires.has('SR1MUX (shape)');
      const sr1Sel = activeWires.has('0 (SR1MUX selector)') ? drIdx : sr1Idx;
      const sr2Active = activeWires.has('0 (SR2MUX selector)');
      const noteParts: string[] = [];
      if (sr1Active) noteParts.push(`SR1 OUT → R${sr1Sel} (${hex4(snap.regs[sr1Sel])})`);
      if (sr2Active) noteParts.push(`SR2 OUT → R${sr2Idx} (${hex4(snap.regs[sr2Idx])})`);
      if (updated) {
        const r = snap.changedRegs[snap.changedRegs.length - 1];
        noteParts.push(`DR write → R${r} = ${hex4(snap.regs[r])}`);
      }
      return {
        id,
        title: 'Register File (R0–R7)',
        subtitle: sample.assembly,
        badge: updated ? { text: 'UPDATED', tone: 'green' } : { text: 'SAMPLE', tone: 'indigo' },
        showRegisters: true,
        note: noteParts.length ? noteParts.join(' · ') : 'Highlighted registers are referenced by this instruction.',
      };
    }

    case 'MEMORY': {
      // Keep the sample deliberately very small: instruction watch addresses (+ active MAR if present).
      const addrSet = new Set<number>(sample.watchAddrs.map(toUint16));
      if (snap.memReadAddr !== null) addrSet.add(toUint16(snap.memReadAddr));
      if (snap.memWriteAddr !== null) addrSet.add(toUint16(snap.memWriteAddr));
      if (snap.mar in snap.mem) addrSet.add(toUint16(snap.mar));
      const addrs = Array.from(addrSet).sort((a, b) => a - b).slice(0, 5);

      const memoryRows: TooltipMemoryRow[] = addrs.map((addr) => {
        const tags: TooltipMemoryRow['tags'] = [];
        if (snap.memReadAddr === addr) tags.push({ text: 'READ', tone: 'blue' });
        if (snap.memWriteAddr === addr) tags.push({ text: 'WRITE', tone: 'amber' });
        if (snap.mar === addr) tags.push({ text: 'MAR', tone: 'indigo' });
        if (snap.pc === addr || sample.pcAtFetch === addr) tags.push({ text: addr === snap.pc ? 'PC' : 'IR@', tone: 'slate' });
        return {
          addr: hex4(addr),
          val: hex4(snap.mem[addr] ?? 0),
          tags,
          prevVal: snap.memWriteAddr === addr && snap.memWritePrevValue !== null ? hex4(snap.memWritePrevValue) : undefined,
        };
      });

      const memBadge: TooltipBadge =
        snap.memWriteAddr !== null
          ? { text: 'WRITE', tone: 'amber' }
          : snap.memReadAddr !== null
            ? { text: 'READ', tone: 'blue' }
            : { text: 'SAMPLE', tone: 'slate' };

      return {
        id,
        title: 'Memory (Sample)',
        subtitle: `Showing ${memoryRows.length} relevant address${memoryRows.length === 1 ? '' : 'es'}`,
        badge: memBadge,
        memoryRows,
        note:
          snap.memWriteAddr !== null
            ? `Wrote MDR (${hex4(snap.mdr)}) to mem[${hex4(snap.memWriteAddr)}].`
            : snap.memReadAddr !== null
              ? `Read mem[${hex4(snap.memReadAddr)}] = ${hex4(snap.mem[snap.memReadAddr] ?? 0)} toward MDRMUX.`
              : 'MAR supplies the address; R.W selects read (0) or write (1).',
      };
    }

    case 'PC':
      return {
        id,
        title: 'PC — Program Counter',
        badge: isChanged('PC') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.pc),
        prevValue: isChanged('PC') && snap.prev.pc !== snap.pc ? hex4(snap.prev.pc) : undefined,
        note:
          sample.macroKey === 'FETCH'
            ? 'Holds address of current/next instruction to fetch.'
            : 'Already incremented during Fetch (PC*).',
      };

    case 'PLUS1': {
      const basePc = isChanged('PC') ? snap.prev.pc : snap.pc;
      const inc = toUint16(basePc + 1);
      return {
        id,
        title: 'PC + 1 Incrementer',
        badge: activeWires.has('+1 box') ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'READY', tone: 'slate' },
        primaryValue: hex4(inc),
        rows: [
          { label: 'Input PC', value: hex4(basePc) },
          { label: 'PC + 1', value: hex4(inc), active: activeWires.has('+1 box'), tone: 'indigo' },
        ],
      };
    }

    case 'MAR': {
      const inMem = snap.mar in snap.mem;
      return {
        id,
        title: 'MAR — Memory Address Reg',
        badge: isChanged('MAR') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.mar),
        prevValue: isChanged('MAR') && snap.prev.mar !== snap.mar ? hex4(snap.prev.mar) : undefined,
        rows: inMem ? [{ label: `mem[${hex4(snap.mar)}]`, value: hex4(snap.mem[snap.mar]), tone: 'blue' }] : undefined,
        note: 'Addresses the memory location for the next read/write cycle.',
      };
    }

    case 'MDR':
      return {
        id,
        title: 'MDR — Memory Data Reg',
        badge: isChanged('MDR') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.mdr),
        prevValue: isChanged('MDR') && snap.prev.mdr !== snap.mdr ? hex4(snap.prev.mdr) : undefined,
        rows: [{ label: 'Signed decimal', value: formatDec(snap.mdr) }],
        note: 'Buffers data read from memory or written to memory.',
      };

    case 'CC': {
      const bits = ccToBits(snap.cc);
      return {
        id,
        title: 'Condition Codes (NZP)',
        subtitle: `N=${bits.N}  Z=${bits.Z}  P=${bits.P}`,
        badge: isChanged('CC') ? { text: `${snap.prev.cc} → ${snap.cc}`, tone: 'green' } : { text: snap.cc, tone: snap.cc === 'N' ? 'red' : snap.cc === 'Z' ? 'amber' : 'green' },
        showCC: true,
        note:
          snap.busValue !== null && isChanged('CC')
            ? `Bus value ${hex4(snap.busValue)} (${formatDec(snap.busValue)}) set ${snap.cc} = 1.`
            : 'Updated by LD.CC based on the sign of the value on the global bus.',
      };
    }

    case 'ALU': {
      const op = activeWires.has('00: ADD')
        ? '00: ADD'
        : activeWires.has('01: AND')
          ? '01: AND'
          : activeWires.has('10: NOT')
            ? '10: NOT'
            : activeWires.has('11: PASS')
              ? '11: PASS'
              : '—';
      const sr1Sel = activeWires.has('0 (SR1MUX selector)') ? drIdx : sr1Idx;
      const aVal = snap.regs[sr1Sel];
      const useImm = activeWires.has('1 (SR2MUX selector)');
      const bVal = useImm ? sext(ir & 0x1f, 5) : snap.regs[sr2Idx];
      const rows: TooltipKeyValueRow[] = [
        { label: `A (R${sr1Sel})`, value: hex4(aVal) },
      ];
      if (op !== '10: NOT' && op !== '11: PASS') {
        rows.push({
          label: useImm ? 'B (SEXT imm5)' : `B (R${sr2Idx})`,
          value: `${hex4(bVal)} (${formatDec(bVal)})`,
        });
      }
      if (op !== '—') rows.push({ label: 'ALUK', value: op, active: true, tone: 'indigo' });
      return {
        id,
        title: 'ALU — Arithmetic Logic Unit',
        subtitle: snap.aluLabel ?? undefined,
        badge: snap.aluValue !== null ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: snap.aluValue !== null ? hex4(snap.aluValue) : undefined,
        rows,
        note: snap.aluValue !== null ? `Result: ${formatDec(snap.aluValue)} (signed)` : 'Executes ADD, AND, NOT, or PASS on SR1 / SR2MUX.',
      };
    }

    case 'ADDR': {
      const useBase = activeWires.has('1 (ADDR1MUX selector)');
      const a1Val = useBase ? snap.regs[sr1Idx] : snap.pc;
      const a1Label = useBase ? `ADDR1 (R${sr1Idx})` : 'ADDR1 (PC)';
      let a2Label = 'ADDR2 (0)';
      let a2Val = 0;
      if (activeWires.has('01 (ADDR2MUX selector)')) { a2Label = 'ADDR2 (off6)'; a2Val = sext(ir & 0x3f, 6); }
      else if (activeWires.has('10 (ADDR2MUX selector)')) { a2Label = 'ADDR2 (off9)'; a2Val = sext(ir & 0x1ff, 9); }
      else if (activeWires.has('11 (ADDR2MUX selector)')) { a2Label = 'ADDR2 (off11)'; a2Val = sext(ir & 0x7ff, 11); }
      const sum = snap.addrValue ?? toUint16(a1Val + a2Val);
      return {
        id,
        title: 'ADDR — Address Adder',
        subtitle: snap.addrLabel ?? undefined,
        badge: snap.addrValue !== null ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: hex4(sum),
        rows: [
          { label: a1Label, value: hex4(a1Val) },
          { label: a2Label, value: `${hex4(a2Val)} (${formatDec(a2Val)})` },
        ],
      };
    }

    case 'BUS':
      return {
        id,
        title: 'Global 16-bit Bus',
        badge: snap.busValue !== null ? { text: `FROM ${snap.busSource}`, tone: 'orange' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: snap.busValue !== null ? hex4(snap.busValue) : 'No driver',
        note:
          snap.busValue !== null
            ? `Signed: ${formatDec(snap.busValue)}. Driven by Gate${snap.busSource}.`
            : 'At most one Gate (PC, MDR, ALU, MARMUX) drives the bus per cycle.',
      };

    case 'PCMUX': {
      const sel = activeWires.has('00 (PCMUX selector)')
        ? '00'
        : activeWires.has('01 (PCMUX selector)')
          ? '01'
          : activeWires.has('10 (PCMUX selector)')
            ? '10'
            : null;
      const pcPlus1 = toUint16((isChanged('PC') ? snap.prev.pc : snap.pc) + 1);
      return {
        id,
        title: 'PCMUX (3-to-1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '00 · PC+1', value: hex4(pcPlus1), active: sel === '00' },
          { label: '01 · ADDR', value: snap.addrValue !== null ? hex4(snap.addrValue) : '—', active: sel === '01' },
          { label: '10 · BUS', value: snap.busValue !== null ? hex4(snap.busValue) : '—', active: sel === '10' },
        ],
      };
    }

    case 'MDRMUX': {
      const sel = activeWires.has('0 (MDRMUX selector)') ? '0' : activeWires.has('1 (MDRMUX selector)') ? '1' : null;
      return {
        id,
        title: 'MDRMUX (2-to-1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · BUS', value: snap.busValue !== null ? hex4(snap.busValue) : '—', active: sel === '0' },
          { label: '1 · Memory', value: snap.memReadAddr !== null ? hex4(snap.mem[snap.memReadAddr] ?? 0) : '—', active: sel === '1' },
        ],
      };
    }

    case 'MARMUX': {
      const sel = activeWires.has('0 (MARMUX selector)') ? '0' : activeWires.has('1 (MARMUX selector)') ? '1' : null;
      return {
        id,
        title: 'MARMUX (2-to-1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · ZEXT(7:0)', value: hex4(zext8(ir)), active: sel === '0' },
          { label: '1 · ADDR', value: snap.addrValue !== null ? hex4(snap.addrValue) : '—', active: sel === '1' },
        ],
      };
    }

    case 'ADDR1MUX': {
      const sel = activeWires.has('0 (ADDR1MUX selector)') ? '0' : activeWires.has('1 (ADDR1MUX selector)') ? '1' : null;
      return {
        id,
        title: 'ADDR1MUX (2-to-1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · PC', value: hex4(snap.pc), active: sel === '0' },
          { label: `1 · BaseR (R${sr1Idx})`, value: hex4(snap.regs[sr1Idx]), active: sel === '1' },
        ],
      };
    }

    case 'ADDR2MUX': {
      const sel = activeWires.has('00 (ADDR2MUX selector)')
        ? '00'
        : activeWires.has('01 (ADDR2MUX selector)')
          ? '01'
          : activeWires.has('10 (ADDR2MUX selector)')
            ? '10'
            : activeWires.has('11 (ADDR2MUX selector)')
              ? '11'
              : null;
      return {
        id,
        title: 'ADDR2MUX (4-to-1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '00 · 0', value: 'x0000', active: sel === '00' },
          { label: '01 · off6', value: `${hex4(sext(ir & 0x3f, 6))} (${formatDec(sext(ir & 0x3f, 6))})`, active: sel === '01' },
          { label: '10 · off9', value: `${hex4(sext(ir & 0x1ff, 9))} (${formatDec(sext(ir & 0x1ff, 9))})`, active: sel === '10' },
          { label: '11 · off11', value: `${hex4(sext(ir & 0x7ff, 11))} (${formatDec(sext(ir & 0x7ff, 11))})`, active: sel === '11' },
        ],
      };
    }

    case 'DRMUX': {
      const sel = activeWires.has('00 (DRMUX selector)')
        ? '00'
        : activeWires.has('01 (DRMUX selector)')
          ? '01'
          : activeWires.has('10 (DRMUX selector)')
            ? '10'
            : null;
      return {
        id,
        title: 'DRMUX (Destination Reg)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '00 · IR[11:9]', value: buildRegValStr(snap, drIdx), active: sel === '00' },
          { label: '01 · R7', value: buildRegValStr(snap, 7), active: sel === '01' },
          { label: '10 · R6', value: buildRegValStr(snap, 6), active: sel === '10' },
        ],
      };
    }

    case 'SR1MUX': {
      const sel = activeWires.has('0 (SR1MUX selector)') ? '0' : activeWires.has('1 (SR1MUX selector)') ? '1' : null;
      return {
        id,
        title: 'SR1MUX (Source Reg 1)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · IR[11:9]', value: buildRegValStr(snap, drIdx), active: sel === '0' },
          { label: '1 · IR[8:6]', value: buildRegValStr(snap, sr1Idx), active: sel === '1' },
        ],
      };
    }

    case 'SR2MUX': {
      const sel = activeWires.has('0 (SR2MUX selector)') ? '0' : activeWires.has('1 (SR2MUX selector)') ? '1' : null;
      const immVal = sext(ir & 0x1f, 5);
      return {
        id,
        title: 'SR2MUX (ALU Operand B)',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: `0 · SR2 (R${sr2Idx})`, value: hex4(snap.regs[sr2Idx]), active: sel === '0' },
          { label: '1 · SEXT(imm5)', value: `${hex4(immVal)} (${formatDec(immVal)})`, active: sel === '1' },
        ],
      };
    }

    case 'GATE_PC': {
      const open = activeWires.has('GatePC selector') || activeWires.has('1 (GatePC)');
      return {
        id,
        title: 'GatePC (Tri-state)',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: hex4(open && snap.busSource === 'PC' && snap.busValue !== null ? snap.busValue : snap.pc),
        note: open ? 'Drives PC value onto the global bus.' : 'Disconnected from bus (high-impedance).',
      };
    }

    case 'GATE_MDR': {
      const open = activeWires.has('GateMDR selector') || activeWires.has('1 (GateMDR text)');
      return {
        id,
        title: 'GateMDR (Tri-state)',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: hex4(snap.mdr),
        note: open ? 'Drives MDR value onto the global bus.' : 'Disconnected from bus (high-impedance).',
      };
    }

    case 'GATE_ALU': {
      const open = activeWires.has('Gate.ALU selector') || activeWires.has('1 (Gate.ALU)');
      return {
        id,
        title: 'GateALU (Tri-state)',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: snap.aluValue !== null ? hex4(snap.aluValue) : '—',
        note: open ? 'Drives ALU output onto the global bus.' : 'Disconnected from bus (high-impedance).',
      };
    }

    case 'GATE_MARMUX': {
      const open = activeWires.has('GateMARMUX selector') || activeWires.has('1 (GateMARMUX)');
      const out = activeWires.has('0 (MARMUX selector)') ? zext8(ir) : (snap.addrValue ?? 0);
      return {
        id,
        title: 'GateMARMUX (Tri-state)',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: open || snap.addrValue !== null || activeWires.has('0 (MARMUX selector)') ? hex4(out) : '—',
        note: open ? 'Drives MARMUX output onto the global bus.' : 'Disconnected from bus (high-impedance).',
      };
    }
  }
}
