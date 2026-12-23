export type PredictionCategory = 'gate' | 'load' | 'mux' | 'mem' | 'bus';

export interface PredictionItem {
  id: string;
  label: string;
  category: PredictionCategory;
  description: string;
  /** SVG wire IDs in Lc3SvgContent.vue used for click-matching and preview/result highlights. */
  wireIds: string[];
  /** Extra IDs from sequences.ts that signify this item is active in a cycle (handles minor typos in sequences.ts). */
  matchIds?: string[];
  /** Optional short detail extractor from the active cycle's wire list (e.g., mux select bits or RW mode). */
  detailFromWires?: (wires: Set<string>) => string | undefined;
}

export const PREDICTION_CATEGORIES: ReadonlyArray<{
  id: PredictionCategory;
  label: string;
}> = [
  { id: 'gate', label: 'Bus Gates' },
  { id: 'load', label: 'Load Signals' },
  { id: 'mux', label: 'MUX Controls' },
  { id: 'mem', label: 'Memory' },
  { id: 'bus', label: 'Bus & Data Paths' },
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

  // MUX Controls
  {
    id: 'PCMUX',
    label: 'PCMUX',
    category: 'mux',
    description: 'Select input to PC (PC+1, adder, or bus)',
    wireIds: ['00 (PCMUX selector)', '01 (PCMUX selector)', '10 (PCMUX selector)', 'PCMUX selector', 'PCMUX (shape)'],
    matchIds: ['PCMUX selector', 'PCMUX (shape)', '00 (PCMUX selector)', '01 (PCMUX selector)', '10 (PCMUX selector)'],
    detailFromWires: (w) => {
      if (w.has('00 (PCMUX selector)')) return '00 (PC+1)';
      if (w.has('01 (PCMUX selector)')) return '01 (ADDR)';
      if (w.has('10 (PCMUX selector)')) return '10 (BUS)';
      if (w.has('ADDR to PCMUX (2)')) return '01 (ADDR)';
      return undefined;
    },
  },
  {
    id: 'MDRMUX',
    label: 'MDRMUX',
    category: 'mux',
    description: 'Select MDR input (bus vs memory)',
    wireIds: ['0 (MDRMUX selector)', '1 (MDRMUX selector)', 'MDRMUX selector', 'MDRMUX (shape)'],
    matchIds: ['MDRMUX selector', 'MDRMUX (shape)', '0 (MDRMUX selector)', '1 (MDRMUX selector)'],
    detailFromWires: (w) => {
      if (w.has('1 (MDRMUX selector)')) return '1 (Memory)';
      if (w.has('0 (MDRMUX selector)')) return '0 (Bus)';
      return undefined;
    },
  },
  {
    id: 'MARMUX',
    label: 'MARMUX',
    category: 'mux',
    description: 'Select MARMUX source (ZEXT vs adder)',
    wireIds: ['0 (MARMUX selector)', '1 (MARMUX selector)', 'MARMUX selector', 'MARMUX (shape)'],
    matchIds: ['MARMUX selector', 'MARMUX (shape)', '0 (MARMUX selector)', '1 (MARMUX selector)'],
    detailFromWires: (w) => {
      if (w.has('0 (MARMUX selector)')) return '0 (ZEXT)';
      if (w.has('1 (MARMUX selector)')) return '1 (ADDR)';
      return undefined;
    },
  },
  {
    id: 'ADDR1MUX',
    label: 'ADDR1MUX',
    category: 'mux',
    description: 'Select adder left operand (PC vs BaseR)',
    wireIds: ['0 (ADDR1MUX selector)', '1 (ADDR1MUX selector)', 'ADDR1MUX selector', 'ADDR1MUX (shape)'],
    matchIds: ['ADDR1MUX selector', 'ADDR1MUX (shape)', '0 (ADDR1MUX selector)', '1 (ADDR1MUX selector)'],
    detailFromWires: (w) => {
      if (w.has('0 (ADDR1MUX selector)')) return '0 (PC)';
      if (w.has('1 (ADDR1MUX selector)')) return '1 (SR1/BaseR)';
      return undefined;
    },
  },
  {
    id: 'ADDR2MUX',
    label: 'ADDR2MUX',
    category: 'mux',
    description: 'Select adder right offset (0, 6, 9, or 11)',
    wireIds: [
      '00 (ADDR2MUX selector)',
      '01 (ADDR2MUX selector)',
      '10 (ADDR2MUX selector)',
      '11 (ADDR2MUX selector)',
      'ADDR2 selector',
      'ADDR2MUX (shape)',
    ],
    matchIds: ['ADDR2 selector', 'ADDR2MUX (shape)'],
    detailFromWires: (w) => {
      if (w.has('00 (ADDR2MUX selector)')) return '00 (0)';
      if (w.has('01 (ADDR2MUX selector)')) return '01 (off6)';
      if (w.has('10 (ADDR2MUX selector)')) return '10 (off9)';
      if (w.has('11 (ADDR2MUX selector)')) return '11 (off11)';
      return undefined;
    },
  },
  {
    id: 'DRMUX',
    label: 'DRMUX',
    category: 'mux',
    description: 'Select destination register (IR[11:9] vs R7)',
    wireIds: ['00 (DRMUX selector)', '01 (DRMUX selector)', 'DRMUX selector', 'DRMUX (shape)', 'DRMUX (output)'],
    matchIds: ['DRMUX selector', 'DRMUX (shape)'],
    detailFromWires: (w) => {
      if (w.has('00 (DRMUX selector)')) return '00 (IR[11:9])';
      if (w.has('01 (DRMUX selector)')) return '01 (R7)';
      return undefined;
    },
  },
  {
    id: 'SR1MUX',
    label: 'SR1MUX',
    category: 'mux',
    description: 'Select SR1 register (IR[11:9] vs IR[8:6])',
    wireIds: ['0 (SR1MUX selector)', '1 (SR1MUX selector)', 'SR1MUX selector', 'SR1MUX (shape)', 'SR1MUX (output)'],
    matchIds: ['SR1MUX selector', 'SR1MUX (shape)'],
    detailFromWires: (w) => {
      if (w.has('0 (SR1MUX selector)')) return '0 (IR[11:9])';
      if (w.has('1 (SR1MUX selector)')) return '1 (IR[8:6])';
      return undefined;
    },
  },
  {
    id: 'SR2MUX',
    label: 'SR2MUX',
    category: 'mux',
    description: 'Select ALU B operand (SR2 vs SEXT(imm5))',
    wireIds: ['0 (SR2MUX selector)', '1 (SR2MUX selector)', 'SR2MUX selector', 'SR2MUX (shape)'],
    matchIds: ['SR2MUX selector', 'SR2MUX (shape)'],
    detailFromWires: (w) => {
      if (w.has('0 (SR2MUX selector)')) return '0 (SR2)';
      if (w.has('1 (SR2MUX selector)')) return '1 (imm5)';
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
    wireIds: ['0 (RW)', '1 (RW)', 'RW selector'],
    matchIds: ['0 (RW)', '1 (RW)', 'RW selector'],
    detailFromWires: (w) => {
      if (w.has('1 (RW)')) return '1 (Write)';
      if (w.has('0 (RW)')) return '0 (Read)';
      return undefined;
    },
  },

  // Bus & Key Data Paths
  {
    id: 'PC_TO_BUS',
    label: 'PC → BUS',
    category: 'bus',
    description: 'PC flows onto global bus',
    wireIds: ['PC to BUS'],
    matchIds: ['PC to BUS'],
  },
  {
    id: 'MDR_TO_BUS',
    label: 'MDR → BUS',
    category: 'bus',
    description: 'MDR flows onto global bus',
    wireIds: ['MDR to BUS'],
    matchIds: ['MDR to BUS'],
  },
  {
    id: 'ALU_TO_BUS',
    label: 'ALU → BUS',
    category: 'bus',
    description: 'ALU output flows onto global bus',
    wireIds: ['ALU to BUS'],
    matchIds: ['ALU to BUS'],
  },
  {
    id: 'MARMUX_TO_BUS',
    label: 'MARMUX → BUS',
    category: 'bus',
    description: 'MARMUX output flows onto global bus',
    wireIds: ['MARMUX to BUS'],
    matchIds: ['MARMUX to BUS'],
  },
  {
    id: 'BUS_TO_MAR',
    label: 'BUS → MAR',
    category: 'bus',
    description: 'Global bus feeds MAR',
    wireIds: ['BUS to MAR'],
    matchIds: ['BUS to MAR'],
  },
  {
    id: 'BUS_TO_IR',
    label: 'BUS → IR',
    category: 'bus',
    description: 'Global bus feeds IR',
    wireIds: ['Bus to IR'],
    matchIds: ['Bus to IR'],
  },
  {
    id: 'BUS_TO_REG',
    label: 'BUS → RegFile',
    category: 'bus',
    description: 'Global bus feeds Register File',
    wireIds: ['Bus to Register'],
    matchIds: ['Bus to Register'],
  },
  {
    id: 'BUS_TO_CC',
    label: 'BUS → CC',
    category: 'bus',
    description: 'Global bus feeds CC logic',
    wireIds: ['BUS to CC (1)', 'BUS to CC (2)', 'logic (rect)'],
    matchIds: ['BUS to CC (1)', 'BUS to CC (2)'],
  },
  {
    id: 'BUS_TO_MDRMUX',
    label: 'BUS → MDRMUX',
    category: 'bus',
    description: 'Global bus feeds MDRMUX (for stores)',
    wireIds: ['BUS to MDRMUX (1)', 'BUS to MDRMUX (2)', 'BUS to MDRMUX (3)'],
    matchIds: ['BUS to MDRMUX (1)'],
  },
  {
    id: 'BUS_TO_PCMUX',
    label: 'BUS → PCMUX',
    category: 'bus',
    description: 'Global bus feeds PCMUX (vector load)',
    wireIds: ['Bus to PCMUX (1)', 'Bus to PCMUX (2)', 'Bus to PCMUX (3)'],
    matchIds: ['Bus to PCMUX (1)'],
  },
  {
    id: 'MAR_TO_MEM',
    label: 'MAR → Mem',
    category: 'bus',
    description: 'MAR addresses memory',
    wireIds: ['MAR to MEMORY'],
    matchIds: ['MAR to MEMORY'],
  },
  {
    id: 'MEM_TO_MDRMUX',
    label: 'Mem → MDRMUX',
    category: 'bus',
    description: 'Memory read output enters MDRMUX',
    wireIds: ['MEMORY to MDRMUX (1)', 'MEMORY to MDRMUX (2)', 'MEMORY to MDRMUX (3)'],
    matchIds: ['MEMORY to MDRMUX (1)'],
  },
  {
    id: 'MDR_TO_MEM',
    label: 'MDR → Mem',
    category: 'bus',
    description: 'MDR data written to memory',
    wireIds: ['MDR to MEMORY'],
    matchIds: ['MDR to MEMORY'],
  },
  {
    id: 'PCMUX_TO_PC',
    label: 'PCMUX → PC',
    category: 'bus',
    description: 'Selected next PC flows into PC',
    wireIds: ['PCMUX to PC'],
    matchIds: ['PCMUX to PC'],
  },
];

const ITEM_BY_ID = new Map<string, PredictionItem>(
  PREDICTION_ITEMS.map((item) => [item.id, item])
);

const WIRE_TO_ITEM_ID = new Map<string, string>();
for (const item of PREDICTION_ITEMS) {
  for (const wid of item.wireIds) {
    if (!WIRE_TO_ITEM_ID.has(wid)) {
      WIRE_TO_ITEM_ID.set(wid, item.id);
    }
  }
  if (item.matchIds) {
    for (const mid of item.matchIds) {
      if (!WIRE_TO_ITEM_ID.has(mid)) {
        WIRE_TO_ITEM_ID.set(mid, item.id);
      }
    }
  }
}

export function getPredictionItem(id: string): PredictionItem | undefined {
  return ITEM_BY_ID.get(id);
}

export function findPredictionIdByWireId(wireId: string): string | null {
  return WIRE_TO_ITEM_ID.get(wireId) ?? null;
}

export function extractExpectedSignals(cycleWires: string[]): {
  expectedIds: Set<string>;
  details: Record<string, string>;
} {
  const wireSet = new Set(cycleWires);
  const expectedIds = new Set<string>();
  const details: Record<string, string> = {};

  for (const item of PREDICTION_ITEMS) {
    const matchList = item.matchIds ?? item.wireIds;
    if (matchList.some((id) => wireSet.has(id))) {
      expectedIds.add(item.id);
      const detail = item.detailFromWires?.(wireSet);
      if (detail) {
        details[item.id] = detail;
      }
    }
  }

  return { expectedIds, details };
}

export function getWireIdsForItems(ids: Iterable<string>): string[] {
  const result = new Set<string>();
  for (const id of ids) {
    const item = ITEM_BY_ID.get(id);
    if (!item) continue;
    for (const wid of item.wireIds) {
      result.add(wid);
    }
  }
  return Array.from(result);
}

export interface PredictionGrade {
  correct: string[];
  wrong: string[];
  missed: string[];
  isPerfect: boolean;
  accuracy: number;
}

export function gradePrediction(
  selectedIds: Set<string>,
  expectedIds: Set<string>
): PredictionGrade {
  const correct: string[] = [];
  const wrong: string[] = [];
  const missed: string[] = [];

  for (const id of selectedIds) {
    if (expectedIds.has(id)) correct.push(id);
    else wrong.push(id);
  }
  for (const id of expectedIds) {
    if (!selectedIds.has(id)) missed.push(id);
  }

  const total = expectedIds.size + wrong.length;
  const accuracy = total === 0 ? 100 : Math.round((correct.length / total) * 100);
  return {
    correct,
    wrong,
    missed,
    isPerfect: wrong.length === 0 && missed.length === 0,
    accuracy,
  };
}
