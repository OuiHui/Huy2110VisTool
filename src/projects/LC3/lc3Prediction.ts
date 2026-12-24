export type PredictionCategory = 'gate' | 'load' | 'mux' | 'mem';

export interface PredictionOption {
  /** Select value string (e.g. '00', '01', '10', '11', '0', '1'). */
  value: string;
  /** Descriptive label used in tooltips and feedback (e.g. '01 (ADDR)'). */
  label: string;
  /** Concise chip label inside the mux selector row (e.g. '01 ADDR'). */
  shortLabel: string;
  /** SVG wire IDs specific to this option value (for click matching and highlighting). */
  wireIds: string[];
}

export interface PredictionItem {
  id: string;
  label: string;
  category: PredictionCategory;
  description: string;
  /** Shared SVG wire IDs in Lc3SvgContent.vue used for click-matching and shape highlights. */
  wireIds: string[];
  /** Extra IDs from sequences.ts that signify this item is active in a cycle. */
  matchIds?: string[];
  /** Selectable values for multi-value controls (MUXes and R.W). */
  options?: ReadonlyArray<PredictionOption>;
  /** Extract the active option value from a cycle's wire set. */
  valueFromWires?: (wires: Set<string>) => string | undefined;
}

export const PREDICTION_CATEGORIES: ReadonlyArray<{
  id: PredictionCategory;
  label: string;
}> = [
  { id: 'gate', label: 'Bus Gates' },
  { id: 'load', label: 'Load Signals' },
  { id: 'mux', label: 'MUX Controls' },
  { id: 'mem', label: 'Memory' },
];

export const PREDICTION_ITEMS: ReadonlyArray<PredictionItem> = [
  // Bus Gates
  {
    id: 'GatePC',
    label: 'GatePC',
    category: 'gate',
    description: 'Drive PC onto the global bus',
    wireIds: ['1 (GatePC)', 'GatePC selector', 'GatePC (shape)', 'GatePC (text)'],
    matchIds: ['1 (GatePC)', 'GatePC selector', 'GatePC (shape)'],
  },
  {
    id: 'GateMDR',
    label: 'GateMDR',
    category: 'gate',
    description: 'Drive MDR onto the global bus',
    wireIds: ['1 (GateMDR text)', 'GateMDR selector', 'GateMDR (shape)'],
    matchIds: ['1 (GateMDR text)', '1 (Gate.MDR)', 'GateMDR selector', 'GateMDR (shape)'],
  },
  {
    id: 'GateALU',
    label: 'GateALU',
    category: 'gate',
    description: 'Drive ALU result onto the global bus',
    wireIds: ['1 (Gate.ALU)', 'Gate.ALU selector', 'GateALU (shape)'],
    matchIds: ['1 (Gate.ALU)', 'Gate.ALU selector', 'GateALU (shape)'],
  },
  {
    id: 'GateMARMUX',
    label: 'GateMARMUX',
    category: 'gate',
    description: 'Drive MARMUX address onto the global bus',
    wireIds: ['1 (GateMARMUX)', 'GateMARMUX selector', 'GateMARMUX (shape)'],
    matchIds: ['1 (GateMARMUX)', 'GateMARMUX selector', 'GateMARMUX (shape)'],
  },

  // Load Signals
  {
    id: 'LD.PC',
    label: 'LD.PC',
    category: 'load',
    description: 'Load new value into PC',
    wireIds: ['1 (LD.PC)', 'PC selector', 'PC (shape)', 'PC (text)'],
    matchIds: ['1 (LD.PC)', 'PC selector'],
  },
  {
    id: 'LD.MAR',
    label: 'LD.MAR',
    category: 'load',
    description: 'Load memory address register from bus',
    wireIds: ['1 (MAR selector)', 'MAR selector', 'MAR (shape)'],
    matchIds: ['1 (MAR selector)', 'MAR selector'],
  },
  {
    id: 'LD.MDR',
    label: 'LD.MDR',
    category: 'load',
    description: 'Load memory data register',
    wireIds: ['1 (LD.MDR)', 'MDR selector', 'MDR (shape)'],
    matchIds: ['1 (LD.MDR)', 'MDR selector'],
  },
  {
    id: 'LD.IR',
    label: 'LD.IR',
    category: 'load',
    description: 'Load instruction register from bus',
    wireIds: ['1 (LD.IR)', 'IR selector', 'IR (shape)'],
    matchIds: ['1 (LD.IR)', 'IR selector'],
  },
  {
    id: 'LD.REG',
    label: 'LD.REG',
    category: 'load',
    description: 'Write bus value into register file (DR)',
    wireIds: ['1 (LD.REG)', 'LD.REG selector', 'Register File (shape)'],
    matchIds: ['1 (LD.REG)', 'LD.REG selector'],
  },
  {
    id: 'LD.CC',
    label: 'LD.CC',
    category: 'load',
    description: 'Update N/Z/P condition codes from bus',
    wireIds: ['1 (LD.CC)', '0 (LD.CC)', 'CC selector', 'CC (shape)', 'LD.CC (text)'],
    matchIds: ['1 (LD.CC)', 'CC selector'],
  },

  // MUX Controls (multi-value selectable)
  {
    id: 'PCMUX',
    label: 'PCMUX',
    category: 'mux',
    description: 'Select input to PC (PC+1, adder, or bus)',
    wireIds: ['PCMUX selector', 'PCMUX (shape)'],
    matchIds: ['PCMUX selector', 'PCMUX (shape)', '00 (PCMUX selector)', '01 (PCMUX selector)', '10 (PCMUX selector)'],
    options: [
      { value: '00', label: '00 (PC+1)', shortLabel: '00 PC+1', wireIds: ['00 (PCMUX selector)', '00 (PCMUX text)'] },
      { value: '01', label: '01 (ADDR)', shortLabel: '01 ADDR', wireIds: ['01 (PCMUX selector)', '01 (PCMUX text)'] },
      { value: '10', label: '10 (BUS)', shortLabel: '10 BUS', wireIds: ['10 (PCMUX selector)', '10 (PCMUX text)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('00 (PCMUX selector)')) return '00';
      if (w.has('01 (PCMUX selector)')) return '01';
      if (w.has('10 (PCMUX selector)')) return '10';
      if (w.has('ADDR to PCMUX (2)')) return '01';
      return undefined;
    },
  },
  {
    id: 'MDRMUX',
    label: 'MDRMUX',
    category: 'mux',
    description: 'Select MDR input (bus vs memory)',
    wireIds: ['MDRMUX selector', 'MDRMUX (shape)'],
    matchIds: ['MDRMUX selector', 'MDRMUX (shape)', '0 (MDRMUX selector)', '1 (MDRMUX selector)'],
    options: [
      { value: '0', label: '0 (Bus)', shortLabel: '0 Bus', wireIds: ['0 (MDRMUX selector)', '0 (MDRMUX)'] },
      { value: '1', label: '1 (Memory)', shortLabel: '1 Mem', wireIds: ['1 (MDRMUX selector)', '1 (MDRMUX)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('0 (MDRMUX selector)')) return '0';
      if (w.has('1 (MDRMUX selector)')) return '1';
      return undefined;
    },
  },
  {
    id: 'MARMUX',
    label: 'MARMUX',
    category: 'mux',
    description: 'Select MARMUX source (ZEXT vs adder)',
    wireIds: ['MARMUX selector', 'MARMUX (shape)'],
    matchIds: ['MARMUX selector', 'MARMUX (shape)', '0 (MARMUX selector)', '1 (MARMUX selector)'],
    options: [
      { value: '0', label: '0 (ZEXT)', shortLabel: '0 ZEXT', wireIds: ['0 (MARMUX selector)', '0 (MARMUX text)'] },
      { value: '1', label: '1 (ADDR)', shortLabel: '1 ADDR', wireIds: ['1 (MARMUX selector)', '1 (MARMUX text)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('0 (MARMUX selector)')) return '0';
      if (w.has('1 (MARMUX selector)')) return '1';
      return undefined;
    },
  },
  {
    id: 'ADDR1MUX',
    label: 'ADDR1MUX',
    category: 'mux',
    description: 'Select adder left operand (PC vs BaseR)',
    wireIds: ['ADDR1MUX selector', 'ADDR1MUX (shape)'],
    matchIds: ['ADDR1MUX selector', 'ADDR1MUX (shape)', '0 (ADDR1MUX selector)', '1 (ADDR1MUX selector)'],
    options: [
      { value: '0', label: '0 (PC)', shortLabel: '0 PC', wireIds: ['0 (ADDR1MUX selector)', '0 (ADDR1MUX)'] },
      { value: '1', label: '1 (BaseR)', shortLabel: '1 BaseR', wireIds: ['1 (ADDR1MUX selector)', '1 (ADDR1MUX)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('0 (ADDR1MUX selector)')) return '0';
      if (w.has('1 (ADDR1MUX selector)')) return '1';
      return undefined;
    },
  },
  {
    id: 'ADDR2MUX',
    label: 'ADDR2MUX',
    category: 'mux',
    description: 'Select adder right offset (0, off6, off9, or off11)',
    wireIds: ['ADDR2 selector', 'ADDR2MUX (shape)'],
    matchIds: ['ADDR2 selector', 'ADDR2MUX (shape)'],
    options: [
      { value: '00', label: '00 (0)', shortLabel: '00 0', wireIds: ['00 (ADDR2MUX selector)', '00 (ADDR2MUX text)'] },
      { value: '01', label: '01 (off6)', shortLabel: '01 off6', wireIds: ['01 (ADDR2MUX selector)', '01 (ADDR2MUX text)'] },
      { value: '10', label: '10 (off9)', shortLabel: '10 off9', wireIds: ['10 (ADDR2MUX selector)', '10 (ADDR2MUX text)'] },
      { value: '11', label: '11 (off11)', shortLabel: '11 off11', wireIds: ['11 (ADDR2MUX selector)', '11 (ADDR2MUX text)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('00 (ADDR2MUX selector)')) return '00';
      if (w.has('01 (ADDR2MUX selector)')) return '01';
      if (w.has('10 (ADDR2MUX selector)')) return '10';
      if (w.has('11 (ADDR2MUX selector)')) return '11';
      return undefined;
    },
  },
  {
    id: 'DRMUX',
    label: 'DRMUX',
    category: 'mux',
    description: 'Select destination register (IR[11:9], R7, or R6)',
    wireIds: ['DRMUX selector', 'DRMUX (shape)', 'DRMUX (output)'],
    matchIds: ['DRMUX selector', 'DRMUX (shape)'],
    options: [
      {
        value: '00',
        label: '00 (IR[11:9])',
        shortLabel: '00 IR[11:9]',
        wireIds: ['00 (DRMUX selector)', '00 (DRMUX text)', 'IR[11:9] (DRMUX selector)', 'IR[11:9] (DRMUX text)'],
      },
      {
        value: '01',
        label: '01 (R7)',
        shortLabel: '01 R7',
        wireIds: ['01 (DRMUX selector)', '01 (DRMUX text)', 'Reg 7 (DRMUX selector)', 'Reg 7 (DRMUX text)'],
      },
      {
        value: '10',
        label: '10 (R6)',
        shortLabel: '10 R6',
        wireIds: ['10 (DRMUX selector)', '10 (DRMUX text)', 'Reg 6 (DRMUX selector)', 'Reg 6 (DRMUX text)'],
      },
    ],
    valueFromWires: (w) => {
      if (w.has('00 (DRMUX selector)')) return '00';
      if (w.has('01 (DRMUX selector)')) return '01';
      if (w.has('10 (DRMUX selector)')) return '10';
      return undefined;
    },
  },
  {
    id: 'SR1MUX',
    label: 'SR1MUX',
    category: 'mux',
    description: 'Select SR1 register (IR[11:9] vs IR[8:6])',
    wireIds: ['SR1MUX selector', 'SR1MUX (shape)', 'SR1MUX (output)'],
    matchIds: ['SR1MUX selector', 'SR1MUX (shape)'],
    options: [
      {
        value: '0',
        label: '0 (IR[11:9])',
        shortLabel: '0 IR[11:9]',
        wireIds: ['0 (SR1MUX selector)', '0 (SR1MUX text)', 'IR[11:9] (SR1MUX selector)', 'IR[11:9] (SR1MUX text)'],
      },
      {
        value: '1',
        label: '1 (IR[8:6])',
        shortLabel: '1 IR[8:6]',
        wireIds: ['1 (SR1MUX selector)', '1 (SR1MUX text)', 'IR[8:6] (SR1MUX selector)', 'IR[8:6] (SR1MUX text)'],
      },
    ],
    valueFromWires: (w) => {
      if (w.has('0 (SR1MUX selector)')) return '0';
      if (w.has('1 (SR1MUX selector)')) return '1';
      return undefined;
    },
  },
  {
    id: 'SR2MUX',
    label: 'SR2MUX',
    category: 'mux',
    description: 'Select ALU B operand (SR2 vs SEXT(imm5))',
    wireIds: ['SR2MUX selector', 'SR2MUX (shape)'],
    matchIds: ['SR2MUX selector', 'SR2MUX (shape)'],
    options: [
      { value: '0', label: '0 (SR2)', shortLabel: '0 SR2', wireIds: ['0 (SR2MUX selector)', '0 (SR2MUX text)'] },
      { value: '1', label: '1 (imm5)', shortLabel: '1 imm5', wireIds: ['1 (SR2MUX selector)', '1 (SR2MUX text)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('0 (SR2MUX selector)')) return '0';
      if (w.has('1 (SR2MUX selector)')) return '1';
      return undefined;
    },
  },

  // Memory Controls
  {
    id: 'MEM.EN',
    label: 'MEM.EN',
    category: 'mem',
    description: 'Enable memory subsystem',
    wireIds: ['1 (MEM.EN)', 'MEM.EN selector'],
    matchIds: ['1 (MEM.EN)', 'MEM.EN selector'],
  },
  {
    id: 'RW',
    label: 'R.W',
    category: 'mem',
    description: 'Memory read (0) or write (1)',
    wireIds: ['RW selector'],
    matchIds: ['0 (RW)', '1 (RW)', 'RW selector'],
    options: [
      { value: '0', label: '0 (Read)', shortLabel: '0 Read', wireIds: ['0 (RW)'] },
      { value: '1', label: '1 (Write)', shortLabel: '1 Write', wireIds: ['1 (RW)'] },
    ],
    valueFromWires: (w) => {
      if (w.has('1 (RW)')) return '1';
      if (w.has('0 (RW)')) return '0';
      return undefined;
    },
  },
];

const ITEM_BY_ID = new Map<string, PredictionItem>(
  PREDICTION_ITEMS.map((item) => [item.id, item])
);

export interface WirePredictionTarget {
  id: string;
  value?: string;
}

const WIRE_TO_TARGET = new Map<string, WirePredictionTarget>();
// Register option-specific wires first so clicking e.g. "01 (PCMUX selector)" targets that exact value.
for (const item of PREDICTION_ITEMS) {
  if (item.options) {
    for (const opt of item.options) {
      for (const wid of opt.wireIds) {
        if (!WIRE_TO_TARGET.has(wid)) {
          WIRE_TO_TARGET.set(wid, { id: item.id, value: opt.value });
        }
      }
    }
  }
}
for (const item of PREDICTION_ITEMS) {
  for (const wid of item.wireIds) {
    if (!WIRE_TO_TARGET.has(wid)) {
      WIRE_TO_TARGET.set(wid, { id: item.id });
    }
  }
  if (item.matchIds) {
    for (const mid of item.matchIds) {
      if (!WIRE_TO_TARGET.has(mid)) {
        WIRE_TO_TARGET.set(mid, { id: item.id });
      }
    }
  }
}

export function getPredictionItem(id: string): PredictionItem | undefined {
  return ITEM_BY_ID.get(id);
}

export function getOptionLabel(id: string, value: string): string {
  const item = ITEM_BY_ID.get(id);
  const opt = item?.options?.find((o) => o.value === value);
  return opt ? opt.label : value;
}

export function formatPredictionEntry(id: string, value?: string): string {
  const item = ITEM_BY_ID.get(id);
  const base = item?.label ?? id;
  if (!value) return base;
  return `${base}=${getOptionLabel(id, value)}`;
}

export function findPredictionTargetByWireId(wireId: string): WirePredictionTarget | null {
  return WIRE_TO_TARGET.get(wireId) ?? null;
}

export function extractExpectedSignals(cycleWires: string[]): {
  expectedValues: Map<string, string>;
  details: Record<string, string>;
} {
  const wireSet = new Set(cycleWires);
  const expectedValues = new Map<string, string>();
  const details: Record<string, string> = {};

  for (const item of PREDICTION_ITEMS) {
    const matchList = item.matchIds ?? item.wireIds;
    const optionWireHit =
      item.options?.some((opt) => opt.wireIds.some((wid) => wireSet.has(wid))) ?? false;
    if (optionWireHit || matchList.some((id) => wireSet.has(id))) {
      const value = item.valueFromWires?.(wireSet) ?? '';
      expectedValues.set(item.id, value);
      if (value) {
        details[item.id] = getOptionLabel(item.id, value);
      }
    }
  }

  return { expectedValues, details };
}

export function getWireIdsForEntries(entries: Iterable<[string, string]>): string[] {
  const result = new Set<string>();
  for (const [id, value] of entries) {
    const item = ITEM_BY_ID.get(id);
    if (!item) continue;
    for (const wid of item.wireIds) {
      result.add(wid);
    }
    if (value && item.options) {
      const opt = item.options.find((o) => o.value === value);
      if (opt) {
        for (const wid of opt.wireIds) {
          result.add(wid);
        }
      }
    }
  }
  return Array.from(result);
}

/** Only returns the option-specific wires (used so wrong value doesn't paint the shared mux shape red when missed should paint it amber). */
export function getOptionOnlyWireIds(id: string, value: string): string[] {
  const item = ITEM_BY_ID.get(id);
  const opt = item?.options?.find((o) => o.value === value);
  return opt ? [...opt.wireIds] : [];
}

export interface PredictionGradeEntry {
  id: string;
  value: string;
}

export interface PredictionWrongValueEntry {
  id: string;
  selectedValue: string;
  expectedValue: string;
}

export interface PredictionGrade {
  correct: PredictionGradeEntry[];
  wrongValue: PredictionWrongValueEntry[];
  wrong: PredictionGradeEntry[];
  missed: PredictionGradeEntry[];
  isPerfect: boolean;
  accuracy: number;
}

export function gradePrediction(
  selectedValues: Map<string, string>,
  expectedValues: Map<string, string>
): PredictionGrade {
  const correct: PredictionGradeEntry[] = [];
  const wrongValue: PredictionWrongValueEntry[] = [];
  const wrong: PredictionGradeEntry[] = [];
  const missed: PredictionGradeEntry[] = [];

  for (const [id, selectedVal] of selectedValues) {
    if (!expectedValues.has(id)) {
      wrong.push({ id, value: selectedVal });
    } else {
      const expectedVal = expectedValues.get(id)!;
      if (selectedVal === expectedVal) {
        correct.push({ id, value: selectedVal });
      } else {
        wrongValue.push({ id, selectedValue: selectedVal, expectedValue: expectedVal });
      }
    }
  }

  for (const [id, expectedVal] of expectedValues) {
    if (!selectedValues.has(id)) {
      missed.push({ id, value: expectedVal });
    }
  }

  const total = expectedValues.size + wrong.length;
  const accuracy = total === 0 ? 100 : Math.round((correct.length / total) * 100);
  return {
    correct,
    wrongValue,
    wrong,
    missed,
    isPerfect: wrong.length === 0 && wrongValue.length === 0 && missed.length === 0,
    accuracy,
  };
}
