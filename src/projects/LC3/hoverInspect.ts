import { INSTRUCTION_FORMATS_BY_MACRO } from './instructionFormats';
import { extractExpectedSignals, getPredictionItem } from './lc3Prediction';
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
  | 'FSM'
  | 'INPUT'
  | 'OUTPUT'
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
  | 'GATE_MARMUX'
  | 'W_BUS_TO_LOGIC'
  | 'W_LOGIC_TO_CC'
  | 'W_CC_TO_FSM'
  | 'W_INPUT_TO_BUS'
  | 'W_BUS_TO_OUTPUT'
  | 'W_PC_TO_BUS'
  | 'W_PCMUX_TO_PC'
  | 'W_PC_TO_PLUS1'
  | 'W_PLUS1_TO_PCMUX'
  | 'W_PC_TO_ADDR1MUX'
  | 'W_PC_JOINT'
  | 'W_BUS_TO_PCMUX'
  | 'W_ALU_TO_BUS'
  | 'W_SR2MUX_TO_ALU'
  | 'W_BUS_TO_MAR'
  | 'W_MAR_TO_MEM'
  | 'W_MDR_TO_MEM'
  | 'W_MDRMUX_TO_MDR'
  | 'W_MDR_TO_BUS'
  | 'W_BUS_TO_MDRMUX'
  | 'W_MEM_TO_MDRMUX'
  | 'W_SR1MUX_OUT'
  | 'W_DRMUX_OUT'
  | 'W_BUS_TO_IR'
  | 'W_IR_TO_EXT'
  | 'W_IR_TO_SEXT5'
  | 'W_SEXT5_TO_SR2MUX'
  | 'W_BUS_TO_SEXT6'
  | 'W_SEXT6_TO_MUX'
  | 'W_BUS_TO_SEXT9'
  | 'W_SEXT9_TO_MUX'
  | 'W_BUS_TO_SEXT11'
  | 'W_SEXT11_TO_MUX'
  | 'W_ZEXT_TO_MARMUX'
  | 'W_IR_TO_FSM'
  | 'W_MARMUX_TO_BUS'
  | 'W_ADDR2MUX_TO_ADDR'
  | 'W_ADDR1MUX_TO_ADDR'
  | 'W_ADDR_JOINT'
  | 'W_ADDR_TO_MARMUX'
  | 'W_ADDR_TO_PCMUX'
  | 'W_BUS_TO_REG'
  | 'W_REG_TO_ALU'
  | 'W_SR1_TO_ADDR1MUX'
  | 'W_REG_TO_SR2MUX'
  | 'W_FSM_ARROW_1'
  | 'W_FSM_ARROW_2'
  | 'W_FSM_ARROW_3'
  | 'W_FSM_ARROW_4'
  | 'W_FSM_ARROW_5'
  | 'W_FSM_ARROW_6';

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

export interface TooltipWirePill {
  label: string;
  value: string;
  active: boolean;
}

export interface InspectTooltipData {
  id: InspectComponentId;
  title: string;
  subtitle?: string;
  badge?: TooltipBadge;
  primaryValue?: string;
  primaryMeta?: string;
  prevValue?: string;
  note?: string;
  rows?: TooltipKeyValueRow[];
  bitfields?: TooltipBitfield[];
  extension?: TooltipExtension;
  showRegisters?: boolean;
  memoryRows?: TooltipMemoryRow[];
  showCC?: boolean;
  tags?: string[];
  wire?: TooltipWirePill;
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

  // Core registers (including LD.* control pins and labels)
  'IR (shape)': 'IR',
  'IR (text)': 'IR',
  'IR_2': 'IR',
  'IR selector': 'IR',
  'LD.IR (text)': 'IR',
  '0 (LD.IR)': 'IR',
  '1 (LD.IR)': 'IR',

  'PC (shape)': 'PC',
  'PC (text)': 'PC',
  'PC selector': 'PC',
  'LD.PC (text)': 'PC',
  '0 (LD.PC)': 'PC',
  '1 (LD.PC)': 'PC',

  'MAR (shape)': 'MAR',
  'MAR (text)': 'MAR',
  'MAR selector': 'MAR',
  'LD.MAR (text)': 'MAR',
  '0 (MAR selector)': 'MAR',
  '1 (MAR selector)': 'MAR',

  'MDR (shape)': 'MDR',
  'MDR (text)': 'MDR',
  'MDR selector': 'MDR',
  'LD.MDR (text)': 'MDR',
  '0 (LD.MDR)': 'MDR',
  '1 (LD.MDR)': 'MDR',

  // Register File & Memory (including control pins and port labels)
  'Register File (shape)': 'REGFILE',
  'Register File (text)': 'REGFILE',
  'SR1 OUT (text)': 'REGFILE',
  'SR2 OUT (text)': 'REGFILE',
  'DR (text)': 'REGFILE',
  'SR1 (text)': 'REGFILE',
  'SR2 (text)': 'REGFILE',
  'DR selector': 'REGFILE',
  'SR1 selector': 'REGFILE',
  'SR2 selector': 'REGFILE',
  'IR[2:0] (text)': 'REGFILE',
  'LD.REG (text)': 'REGFILE',
  'LD.REG selector': 'REGFILE',
  '0 (LD.REG)': 'REGFILE',
  '1 (LD.REG)': 'REGFILE',

  'Memory (shape)': 'MEMORY',
  'Memory (text)': 'MEMORY',
  'RW selector': 'MEMORY',
  'R.W (text)': 'MEMORY',
  '0 (RW)': 'MEMORY',
  '1 (RW)': 'MEMORY',
  'MEM.EN selector': 'MEMORY',
  'MEM.EN (text)': 'MEMORY',
  '0 (MEM.EN)': 'MEMORY',
  '1 (MEM.EN)': 'MEMORY',

  // Condition Codes & Logic
  'CC (shape)': 'CC',
  'N box': 'CC',
  'Z box': 'CC',
  'P box': 'CC',
  'N text': 'CC',
  'Z text': 'CC',
  'P text': 'CC',
  'LD.CC (text)': 'CC',
  'CC selector': 'CC',
  '0 (LD.CC)': 'CC',
  '1 (LD.CC)': 'CC',
  'LOGIC': 'CC',
  'logic (rect)': 'CC',
  'LOGIC (text)': 'CC',

  // Compute units
  'ALU (shape)': 'ALU',
  'ALU (text)': 'ALU',
  'A (ALU text)': 'ALU',
  'B (ALU text)': 'ALU',
  'ALU selector': 'ALU',
  'ALU selector text': 'ALU',
  '00: ADD': 'ALU',
  '01: AND': 'ALU',
  '10: NOT': 'ALU',
  '11: PASS': 'ALU',

  'ADDR (shape)': 'ADDR',
  '+ (text)': 'ADDR',

  // Global Bus
  'Low Arrow': 'BUS',
  'Mid Arrow': 'BUS',
  'Top Arrow': 'BUS',
  'Global Bus (text)': 'BUS',

  // Control Unit & Memory-Mapped I/O
  'FSM (shape)': 'FSM',
  'FSM (text)': 'FSM',
  'Input (rect)': 'INPUT',
  'Input (text)': 'INPUT',
  'Output (rect)': 'OUTPUT',
  'Output (text)': 'OUTPUT',

  // MUXes (including selector lines, bit labels, and input labels)
  'PCMUX (shape)': 'PCMUX',
  'PCMUX (text)': 'PCMUX',
  'PCMUX selector': 'PCMUX',
  '00 (PCMUX selector)': 'PCMUX',
  '01 (PCMUX selector)': 'PCMUX',
  '10 (PCMUX selector)': 'PCMUX',
  '00 (PCMUX text)': 'PCMUX',
  '01 (PCMUX text)': 'PCMUX',
  '10 (PCMUX text)': 'PCMUX',

  'MDRMUX (shape)': 'MDRMUX',
  'MDRMUX (text)': 'MDRMUX',
  'MDRMUX selector': 'MDRMUX',
  '0 (MDRMUX selector)': 'MDRMUX',
  '1 (MDRMUX selector)': 'MDRMUX',
  '0 (MDRMUX)': 'MDRMUX',
  '1 (MDRMUX)': 'MDRMUX',
  'MEM.EN (MDRMUX text)': 'MDRMUX',

  'MARMUX (shape)': 'MARMUX',
  'MARMUX text': 'MARMUX',
  'MARMUX selector': 'MARMUX',
  '0 (MARMUX selector)': 'MARMUX',
  '1 (MARMUX selector)': 'MARMUX',
  '0 (MARMUX text)': 'MARMUX',
  '1 (MARMUX text)': 'MARMUX',

  'ADDR1MUX (shape)': 'ADDR1MUX',
  'ADDR1MUX (text)': 'ADDR1MUX',
  'ADDR1MUX selector': 'ADDR1MUX',
  '0 (ADDR1MUX selector)': 'ADDR1MUX',
  '1 (ADDR1MUX selector)': 'ADDR1MUX',
  '0 (ADDR1MUX)': 'ADDR1MUX',
  '1 (ADDR1MUX)': 'ADDR1MUX',

  'ADDR2MUX (shape)': 'ADDR2MUX',
  'ADDR2MUX text': 'ADDR2MUX',
  'ADDR2 selector': 'ADDR2MUX',
  'ADDR2 selector text': 'ADDR2MUX',
  '00 (ADDR2MUX selector)': 'ADDR2MUX',
  '01 (ADDR2MUX selector)': 'ADDR2MUX',
  '10 (ADDR2MUX selector)': 'ADDR2MUX',
  '11 (ADDR2MUX selector)': 'ADDR2MUX',
  '00 (ADDR2MUX text)': 'ADDR2MUX',
  '01 (ADDR2MUX text)': 'ADDR2MUX',
  '10 (ADDR2MUX text)': 'ADDR2MUX',
  '11 (ADDR2MUX text)': 'ADDR2MUX',
  '0 (16-bit) (text)': 'ADDR2MUX',
  '00 ADDR2MUX input': 'ADDR2MUX',

  'DRMUX (shape)': 'DRMUX',
  'DRMUX (text)': 'DRMUX',
  'DRMUX selector': 'DRMUX',
  '00 (DRMUX selector)': 'DRMUX',
  '01 (DRMUX selector)': 'DRMUX',
  '10 (DRMUX selector)': 'DRMUX',
  '00 (DRMUX text)': 'DRMUX',
  '01 (DRMUX text)': 'DRMUX',
  '10 (DRMUX text)': 'DRMUX',
  'IR[11:9] (DRMUX text)': 'DRMUX',
  'IR[11:9] (DRMUX selector)': 'DRMUX',
  'Reg 6 (DRMUX text)': 'DRMUX',
  'Reg 6 (DRMUX selector)': 'DRMUX',
  'Reg 7 (DRMUX text)': 'DRMUX',
  'Reg 7 (DRMUX selector)': 'DRMUX',

  'SR1MUX (shape)': 'SR1MUX',
  'SR1MUX (text)': 'SR1MUX',
  'SR1MUX selector': 'SR1MUX',
  '0 (SR1MUX selector)': 'SR1MUX',
  '1 (SR1MUX selector)': 'SR1MUX',
  '0 (SR1MUX text)': 'SR1MUX',
  '1 (SR1MUX text)': 'SR1MUX',
  'IR[11:9] (SR1MUX text)': 'SR1MUX',
  'IR[11:9] (SR1MUX selector)': 'SR1MUX',
  'IR[8:6] (SR1MUX text)': 'SR1MUX',
  'IR[8:6] (SR1MUX selector)': 'SR1MUX',

  'SR2MUX (shape)': 'SR2MUX',
  'SR2MUX (text)': 'SR2MUX',
  'SR2MUX selector': 'SR2MUX',
  '0 (SR2MUX selector)': 'SR2MUX',
  '1 (SR2MUX selector)': 'SR2MUX',
  '0 (SR2MUX text)': 'SR2MUX',
  '1 (SR2MUX text)': 'SR2MUX',

  // Bus Gates (including selector pins and 0/1 labels)
  'GatePC (shape)': 'GATE_PC',
  'GatePC (text)': 'GATE_PC',
  'GatePC selector': 'GATE_PC',
  '0 (GatePC)': 'GATE_PC',
  '1 (GatePC)': 'GATE_PC',

  'GateMDR (shape)': 'GATE_MDR',
  'Gate.MDR (text)': 'GATE_MDR',
  'GateMDR selector': 'GATE_MDR',
  '0 (GateMDR text)': 'GATE_MDR',
  '1 (GateMDR text)': 'GATE_MDR',

  'GateALU (shape)': 'GATE_ALU',
  'Gate.ALU (text)': 'GATE_ALU',
  'Gate.ALU selector': 'GATE_ALU',
  '0 (Gate.ALU)': 'GATE_ALU',
  '1 (Gate.ALU)': 'GATE_ALU',

  'GateMARMUX (shape)': 'GATE_MARMUX',
  'GateMARMUX (text)': 'GATE_MARMUX',
  'GateMARMUX selector': 'GATE_MARMUX',
  '0 (GateMARMUX)': 'GATE_MARMUX',
  '1 (GateMARMUX)': 'GATE_MARMUX',

  // Non-bus signal & data wires (innermost wins over parent SEXT/IR groups)
  'BUS to CC (1)': 'W_BUS_TO_LOGIC',
  'BUS to CC (2)': 'W_LOGIC_TO_CC',
  'CC to FSM (1)': 'W_CC_TO_FSM',
  'CC to FSM (2)': 'W_CC_TO_FSM',
  'INPUT to BUS': 'W_INPUT_TO_BUS',
  'BUS to OUTPUT': 'W_BUS_TO_OUTPUT',
  'PC to BUS': 'W_PC_TO_BUS',
  'PCMUX to PC': 'W_PCMUX_TO_PC',
  'PC to PCMUX (1)': 'W_PC_TO_PLUS1',
  'PC to PCMUX (2)': 'W_PLUS1_TO_PCMUX',
  'PC to PCMUX (3)': 'W_PLUS1_TO_PCMUX',
  'PC to PCMUX (4)': 'W_PLUS1_TO_PCMUX',
  'PC to ADDR1MUX(1)': 'W_PC_TO_ADDR1MUX',
  'PC to ADDR1MUX(2)': 'W_PC_TO_ADDR1MUX',
  'PC to ADDR1MUX(3)': 'W_PC_TO_ADDR1MUX',
  'PC to MUXES (joint line)': 'W_PC_JOINT',
  'Bus to PCMUX (1)': 'W_BUS_TO_PCMUX',
  'Bus to PCMUX (2)': 'W_BUS_TO_PCMUX',
  'Bus to PCMUX (3)': 'W_BUS_TO_PCMUX',
  'ALU to BUS': 'W_ALU_TO_BUS',
  'SR2MUX to ALU': 'W_SR2MUX_TO_ALU',
  'BUS to MAR': 'W_BUS_TO_MAR',
  'MAR to MEMORY': 'W_MAR_TO_MEM',
  'MDR to MEMORY': 'W_MDR_TO_MEM',
  'MDRMUX to MDR': 'W_MDRMUX_TO_MDR',
  'MDR to BUS': 'W_MDR_TO_BUS',
  'BUS to MDRMUX (1)': 'W_BUS_TO_MDRMUX',
  'BUS to MDRMUX (2)': 'W_BUS_TO_MDRMUX',
  'BUS to MDRMUX (3)': 'W_BUS_TO_MDRMUX',
  'MEMORY to MDRMUX (1)': 'W_MEM_TO_MDRMUX',
  'MEMORY to MDRMUX (2)': 'W_MEM_TO_MDRMUX',
  'MEMORY to MDRMUX (3)': 'W_MEM_TO_MDRMUX',
  'SR1MUX (output)': 'W_SR1MUX_OUT',
  'DRMUX (output)': 'W_DRMUX_OUT',
  'Bus to IR': 'W_BUS_TO_IR',
  'IR to ZEXT/SEXT (1)': 'W_IR_TO_EXT',
  'IR to ZEXT/SEXT (2)': 'W_IR_TO_EXT',
  'IR to SR2MUX (1)': 'W_IR_TO_SEXT5',
  'IR to SR2MUX (2)': 'W_IR_TO_SEXT5',
  'IR to SR2MUX (3)': 'W_SEXT5_TO_SR2MUX',
  'IR to SR2MUX (4)': 'W_SEXT5_TO_SR2MUX',
  'Bus to SEXT [5:0]': 'W_BUS_TO_SEXT6',
  'SEXT6 to MUX (1)': 'W_SEXT6_TO_MUX',
  'SEXT6 to MUX (2)': 'W_SEXT6_TO_MUX',
  'Bus to SEXT [8:0]': 'W_BUS_TO_SEXT9',
  'SEXT9 to MUX (1)': 'W_SEXT9_TO_MUX',
  'SEXT9 to MUX (2)': 'W_SEXT9_TO_MUX',
  'Bus to SEXT [10:0]': 'W_BUS_TO_SEXT11',
  'SEXT11 to MUX (1)': 'W_SEXT11_TO_MUX',
  'SEXT11 to MUX (2)': 'W_SEXT11_TO_MUX',
  'ZEXT to MARMUX (1)': 'W_ZEXT_TO_MARMUX',
  'ZEXT to MARMUX (2)': 'W_ZEXT_TO_MARMUX',
  'ZEXT to MARMUX (3)': 'W_ZEXT_TO_MARMUX',
  'IR to FSM (1)': 'W_IR_TO_FSM',
  'IR to FSM (2)': 'W_IR_TO_FSM',
  'MARMUX to BUS': 'W_MARMUX_TO_BUS',
  'ADDR2MUX to ADDR (1)': 'W_ADDR2MUX_TO_ADDR',
  'ADDR2MUX to ADDR (2)': 'W_ADDR2MUX_TO_ADDR',
  'ADDR2MUX to ADDR (3)': 'W_ADDR2MUX_TO_ADDR',
  'ADDR1MUX to ADDR (1)': 'W_ADDR1MUX_TO_ADDR',
  'ADDR1MUX to ADDR (2)': 'W_ADDR1MUX_TO_ADDR',
  'ADDR1MUX to ADDR (3)': 'W_ADDR1MUX_TO_ADDR',
  'ADDR to MUXES (joint)': 'W_ADDR_JOINT',
  'ADDR to MARMUX (2)': 'W_ADDR_TO_MARMUX',
  'ADDR to MARMUX (3)': 'W_ADDR_TO_MARMUX',
  'ADDR to PCMUX (2)': 'W_ADDR_TO_PCMUX',
  'ADDR to PCMUX (3)': 'W_ADDR_TO_PCMUX',
  'Bus to Register': 'W_BUS_TO_REG',
  'Register to ALU (joint)': 'W_REG_TO_ALU',
  'SR1 to ADDR1MUX (1)': 'W_SR1_TO_ADDR1MUX',
  'SR1 to ADDR1MUX (2)': 'W_SR1_TO_ADDR1MUX',
  'Register to SR2MUX': 'W_REG_TO_SR2MUX',
  'FMS Arrow 1': 'W_FSM_ARROW_1',
  'FMS Arrow 2': 'W_FSM_ARROW_2',
  'FMS Arrow 3': 'W_FSM_ARROW_3',
  'FMS Arrow 4': 'W_FSM_ARROW_4',
  'FMS Arrow 5': 'W_FSM_ARROW_5',
  'FMS Arrow 6': 'W_FSM_ARROW_6',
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
  FSM: ['FSM (shape)'],
  INPUT: ['Input (rect)'],
  OUTPUT: ['Output (rect)'],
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

  // Wire path highlights
  W_BUS_TO_LOGIC: ['BUS to CC (1)'],
  W_LOGIC_TO_CC: ['BUS to CC (2)'],
  W_CC_TO_FSM: ['CC to FSM (1)', 'CC to FSM (2)'],
  W_INPUT_TO_BUS: ['INPUT to BUS'],
  W_BUS_TO_OUTPUT: ['BUS to OUTPUT'],
  W_PC_TO_BUS: ['PC to BUS'],
  W_PCMUX_TO_PC: ['PCMUX to PC'],
  W_PC_TO_PLUS1: ['PC to PCMUX (1)'],
  W_PLUS1_TO_PCMUX: ['PC to PCMUX (2)', 'PC to PCMUX (3)', 'PC to PCMUX (4)'],
  W_PC_TO_ADDR1MUX: ['PC to ADDR1MUX(1)', 'PC to ADDR1MUX(2)', 'PC to ADDR1MUX(3)'],
  W_PC_JOINT: ['PC to MUXES (joint line)'],
  W_BUS_TO_PCMUX: ['Bus to PCMUX (1)', 'Bus to PCMUX (2)', 'Bus to PCMUX (3)'],
  W_ALU_TO_BUS: ['ALU to BUS'],
  W_SR2MUX_TO_ALU: ['SR2MUX to ALU'],
  W_BUS_TO_MAR: ['BUS to MAR'],
  W_MAR_TO_MEM: ['MAR to MEMORY'],
  W_MDR_TO_MEM: ['MDR to MEMORY'],
  W_MDRMUX_TO_MDR: ['MDRMUX to MDR'],
  W_MDR_TO_BUS: ['MDR to BUS'],
  W_BUS_TO_MDRMUX: ['BUS to MDRMUX (1)', 'BUS to MDRMUX (2)', 'BUS to MDRMUX (3)'],
  W_MEM_TO_MDRMUX: ['MEMORY to MDRMUX (1)', 'MEMORY to MDRMUX (2)', 'MEMORY to MDRMUX (3)'],
  W_SR1MUX_OUT: ['SR1MUX (output)'],
  W_DRMUX_OUT: ['DRMUX (output)'],
  W_BUS_TO_IR: ['Bus to IR'],
  W_IR_TO_EXT: ['IR to ZEXT/SEXT (1)', 'IR to ZEXT/SEXT (2)'],
  W_IR_TO_SEXT5: ['IR to SR2MUX (1)', 'IR to SR2MUX (2)'],
  W_SEXT5_TO_SR2MUX: ['IR to SR2MUX (3)', 'IR to SR2MUX (4)'],
  W_BUS_TO_SEXT6: ['Bus to SEXT [5:0]'],
  W_SEXT6_TO_MUX: ['SEXT6 to MUX (1)', 'SEXT6 to MUX (2)'],
  W_BUS_TO_SEXT9: ['Bus to SEXT [8:0]'],
  W_SEXT9_TO_MUX: ['SEXT9 to MUX (1)', 'SEXT9 to MUX (2)'],
  W_BUS_TO_SEXT11: ['Bus to SEXT [10:0]'],
  W_SEXT11_TO_MUX: ['SEXT11 to MUX (1)', 'SEXT11 to MUX (2)'],
  W_ZEXT_TO_MARMUX: ['ZEXT to MARMUX (1)', 'ZEXT to MARMUX (2)', 'ZEXT to MARMUX (3)'],
  W_IR_TO_FSM: ['IR to FSM (1)', 'IR to FSM (2)'],
  W_MARMUX_TO_BUS: ['MARMUX to BUS'],
  W_ADDR2MUX_TO_ADDR: ['ADDR2MUX to ADDR (1)', 'ADDR2MUX to ADDR (2)', 'ADDR2MUX to ADDR (3)'],
  W_ADDR1MUX_TO_ADDR: ['ADDR1MUX to ADDR (1)', 'ADDR1MUX to ADDR (2)', 'ADDR1MUX to ADDR (3)'],
  W_ADDR_JOINT: ['ADDR to MUXES (joint)'],
  W_ADDR_TO_MARMUX: ['ADDR to MARMUX (2)', 'ADDR to MARMUX (3)'],
  W_ADDR_TO_PCMUX: ['ADDR to PCMUX (2)', 'ADDR to PCMUX (3)'],
  W_BUS_TO_REG: ['Bus to Register'],
  W_REG_TO_ALU: ['Register to ALU (joint)'],
  W_SR1_TO_ADDR1MUX: ['SR1 to ADDR1MUX (1)', 'SR1 to ADDR1MUX (2)'],
  W_REG_TO_SR2MUX: ['Register to SR2MUX'],
  W_FSM_ARROW_1: ['FMS Arrow 1'],
  W_FSM_ARROW_2: ['FMS Arrow 2'],
  W_FSM_ARROW_3: ['FMS Arrow 3'],
  W_FSM_ARROW_4: ['FMS Arrow 4'],
  W_FSM_ARROW_5: ['FMS Arrow 5'],
  W_FSM_ARROW_6: ['FMS Arrow 6'],
};

export function findInspectTarget(target: EventTarget | null): InspectComponentId | null {
  if (!(target instanceof Element)) return null;
  let cur: Element | null = target;
  while (cur && cur.tagName.toLowerCase() !== 'svg') {
    const id = cur.getAttribute('id');
    if (id && id in EXACT_ID_MAP) {
      return EXACT_ID_MAP[id];
    }
    // Disambiguate duplicate "SEXT (text)" IDs using parent group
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

function resolveFormatSpec(macroKey: string, bin: string) {
  const direct = INSTRUCTION_FORMATS_BY_MACRO[macroKey];
  if (direct) return direct;
  const opcode = bin.slice(0, 4);
  if (opcode === '0001') return INSTRUCTION_FORMATS_BY_MACRO[bin[10] === '1' ? 'ADD_IMM' : 'ADD_REG'];
  if (opcode === '0101') return INSTRUCTION_FORMATS_BY_MACRO[bin[10] === '1' ? 'AND_IMM' : 'AND_REG'];
  if (opcode === '0100') return INSTRUCTION_FORMATS_BY_MACRO[bin[4] === '1' ? 'JSR' : 'JSRR'];
  const byOpcode: Readonly<Record<string, string>> = {
    '0000': 'BR',
    '0010': 'LD',
    '0011': 'ST',
    '0110': 'LDR',
    '0111': 'STR',
    '1001': 'NOT',
    '1010': 'LDI',
    '1011': 'STI',
    '1100': 'JMP',
    '1110': 'LEA',
    '1111': 'TRAP',
  };
  const key = byOpcode[opcode];
  return key ? INSTRUCTION_FORMATS_BY_MACRO[key] : undefined;
}

/**
 * Decode a 16-bit LC-3 instruction into displayable segments matching
 * instructionFormats.ts (grouped opcode + named fields).
 */
export function decodeInstructionFields(macroKey: string, irValue: number): TooltipBitfield[] {
  const bin = toUint16(irValue).toString(2).padStart(16, '0');
  const spec = resolveFormatSpec(macroKey, bin);
  const opcode = bin.slice(0, 4);
  if (!spec) {
    return [{ range: '15:0', name: 'word', bits: bin, meaning: hex4(irValue), colSpan: 16 }];
  }

  const out: TooltipBitfield[] = [];
  out.push({
    range: '15:12',
    name: 'opcode',
    bits: opcode,
    meaning: OPCODE_NAMES[opcode] ?? '?',
    colSpan: 4,
  });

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
    subtitle: sourceLabel,
    badge: active ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
    primaryValue: hex4(extended),
    primaryMeta: mode === 'zext' ? `${decNum} unsigned` : `${decNum >= 0 ? '+' : ''}${decNum}`,
    extension: {
      sourceLabel,
      rawBits,
      prefixBits,
      prefixKind: mode === 'zext' ? 'zero' : signBit ? 'sign-1' : 'sign-0',
      hexResult: hex4(extended),
      decResult: mode === 'zext' ? `${decNum}` : `${decNum >= 0 ? '+' : ''}${decNum}`,
    },
  };
}

function getActiveAluk(activeWires: Set<string>): '00: ADD' | '01: AND' | '10: NOT' | '11: PASS' | null {
  if (activeWires.has('00: ADD')) return '00: ADD';
  if (activeWires.has('01: AND')) return '01: AND';
  if (activeWires.has('10: NOT')) return '10: NOT';
  if (activeWires.has('11: PASS')) return '11: PASS';
  return null;
}

function buildFsmTags(activeWires: Set<string>): string[] {
  const { expectedValues } = extractExpectedSignals(Array.from(activeWires));
  const tags: string[] = [];
  for (const [id, val] of expectedValues) {
    const item = getPredictionItem(id);
    const label = item?.label ?? id;
    tags.push(val ? `${label}=${val}` : label);
  }
  const aluk = getActiveAluk(activeWires);
  if (aluk) tags.push(`ALUK=${aluk.slice(0, 2)}`);
  return tags;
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
  const opcodeBits = toUint16(ir).toString(2).padStart(16, '0').slice(0, 4);
  const isChanged = (key: 'PC' | 'IR' | 'MAR' | 'MDR' | 'CC') => snap.changedSpecial.includes(key);

  // Use pre-cycle values for combinational inputs when PC or a register is overwritten in the same cycle
  const basePc = isChanged('PC') ? snap.prev.pc : snap.pc;
  const regInputVal = (idx: number) =>
    snap.changedRegs.includes(idx) ? snap.prev.regs[idx] : snap.regs[idx];

  // Shared combinational ADDR calculation
  const addrUseBase = activeWires.has('1 (ADDR1MUX selector)');
  const addr1Val = addrUseBase ? regInputVal(sr1Idx) : basePc;
  const addr1Label = addrUseBase ? `ADDR1 (R${sr1Idx})` : 'ADDR1 (PC)';
  let addr2Label = 'ADDR2 (0)';
  let addr2Val = 0;
  if (activeWires.has('01 (ADDR2MUX selector)')) {
    addr2Label = 'ADDR2 (off6)';
    addr2Val = sext(ir & 0x3f, 6);
  } else if (activeWires.has('10 (ADDR2MUX selector)')) {
    addr2Label = 'ADDR2 (off9)';
    addr2Val = sext(ir & 0x1ff, 9);
  } else if (activeWires.has('11 (ADDR2MUX selector)')) {
    addr2Label = 'ADDR2 (off11)';
    addr2Val = sext(ir & 0x7ff, 11);
  }
  const addrOut = snap.addrValue ?? toUint16(addr1Val + addr2Val);

  // Shared combinational ALU calculation
  const aluk = getActiveAluk(activeWires);
  const sr1Sel = activeWires.has('0 (SR1MUX selector)') ? drIdx : sr1Idx;
  const aluA = regInputVal(sr1Sel);
  const aluUseImm = activeWires.has('1 (SR2MUX selector)');
  const aluB = aluUseImm ? sext(ir & 0x1f, 5) : regInputVal(sr2Idx);
  let aluComputed: number | null = null;
  if (aluk === '00: ADD') aluComputed = toUint16(aluA + aluB);
  else if (aluk === '01: AND') aluComputed = toUint16(aluA & aluB);
  else if (aluk === '10: NOT') aluComputed = toUint16(~aluA);
  else if (aluk === '11: PASS') aluComputed = toUint16(aluA);
  const aluOut = snap.aluValue ?? aluComputed;

  switch (id) {
    case 'IR': {
      if (!irLoaded) {
        return {
          id,
          title: 'IR',
          subtitle: 'Instruction Register',
          badge: { text: 'WAITING', tone: 'slate' },
          primaryValue: hex4(ir),
          note: `Loaded from MDR in Fetch Cycle 3 (${hex4(sample.irValue)}).`,
        };
      }
      return {
        id,
        title: 'IR',
        subtitle: sample.assembly,
        badge: isChanged('IR') ? { text: 'UPDATED', tone: 'green' } : { text: 'LOADED', tone: 'indigo' },
        primaryValue: hex4(ir),
        prevValue: isChanged('IR') && snap.prev.ir !== ir ? hex4(snap.prev.ir) : undefined,
        bitfields: decodeInstructionFields(sample.macroKey, ir),
      };
    }

    case 'SEXT5':
      return buildExtension(ir, 5, 'sext', id, 'SEXT [4:0]', 'IR[4:0] · imm5', activeWires.has('SEXT[4:0] (shape)'));
    case 'SEXT6':
      return buildExtension(ir, 6, 'sext', id, 'SEXT [5:0]', 'IR[5:0] · offset6', activeWires.has('SEXT[5:0] (shape)'));
    case 'SEXT9':
      return buildExtension(ir, 9, 'sext', id, 'SEXT [8:0]', 'IR[8:0] · PCoffset9', activeWires.has('SEXT[8:0] (shape)'));
    case 'SEXT11':
      return buildExtension(ir, 11, 'sext', id, 'SEXT [10:0]', 'IR[10:0] · PCoffset11', activeWires.has('SEXT[10:0] (shape)'));
    case 'ZEXT':
      return buildExtension(ir, 8, 'zext', id, 'ZEXT [7:0]', 'IR[7:0] · trapvect8', activeWires.has('ZEXT shape'));

    case 'REGFILE': {
      const updated = snap.changedRegs.length > 0;
      const sr1Active = activeWires.has('SR1MUX (shape)');
      const sr2Active = activeWires.has('0 (SR2MUX selector)');
      const noteParts: string[] = [];
      if (sr1Active) noteParts.push(`SR1: R${sr1Sel} (${hex4(regInputVal(sr1Sel))})`);
      if (sr2Active) noteParts.push(`SR2: R${sr2Idx} (${hex4(regInputVal(sr2Idx))})`);
      if (updated) {
        const r = snap.changedRegs[snap.changedRegs.length - 1];
        noteParts.push(`DR: R${r} ← ${hex4(snap.regs[r])}`);
      }
      return {
        id,
        title: 'Register File',
        subtitle: 'R0–R7',
        badge: updated ? { text: 'UPDATED', tone: 'green' } : { text: 'READY', tone: 'indigo' },
        showRegisters: true,
        note: noteParts.length ? noteParts.join(' · ') : undefined,
      };
    }

    case 'MEMORY': {
      const addrSet = new Set<number>(sample.watchAddrs.map(toUint16));
      if (snap.memReadAddr !== null) addrSet.add(toUint16(snap.memReadAddr));
      if (snap.memWriteAddr !== null) addrSet.add(toUint16(snap.memWriteAddr));
      if (snap.mar in snap.mem) addrSet.add(toUint16(snap.mar));
      const addrs = Array.from(addrSet).sort((a, b) => a - b).slice(0, 5);

      const memEn = activeWires.has('1 (MEM.EN)') || activeWires.has('MEM.EN selector');
      const rw = activeWires.has('1 (RW)') ? 1 : activeWires.has('0 (RW)') ? 0 : null;
      const isWrite = snap.memWriteAddr !== null || (memEn && rw === 1);
      const isRead = !isWrite && (snap.memReadAddr !== null || (memEn && rw === 0));

      const memoryRows: TooltipMemoryRow[] = addrs.map((addr) => {
        const tags: TooltipMemoryRow['tags'] = [];
        if (snap.memWriteAddr === addr) tags.push({ text: 'WRITE', tone: 'amber' });
        else if (snap.memReadAddr === addr) tags.push({ text: 'READ', tone: 'blue' });
        if (snap.mar === addr) tags.push({ text: 'MAR', tone: 'indigo' });
        if (snap.pc === addr || sample.pcAtFetch === addr) tags.push({ text: addr === snap.pc ? 'PC' : 'IR@', tone: 'slate' });
        return {
          addr: hex4(addr),
          val: hex4(snap.mem[addr] ?? 0),
          tags,
          prevVal: snap.memWriteAddr === addr && snap.memWritePrevValue !== null ? hex4(snap.memWritePrevValue) : undefined,
        };
      });

      const memBadge: TooltipBadge = isWrite
        ? { text: 'WRITE', tone: 'amber' }
        : isRead
          ? { text: 'READ', tone: 'blue' }
          : { text: 'IDLE', tone: 'slate' };

      const subtitle = isWrite
        ? 'MEM.EN=1 · R.W=1'
        : isRead
          ? 'MEM.EN=1 · R.W=0'
          : 'MEM.EN=0';

      return {
        id,
        title: 'Memory',
        subtitle,
        badge: memBadge,
        memoryRows,
        note:
          snap.memWriteAddr !== null
            ? `mem[${hex4(snap.memWriteAddr)}] ← ${hex4(snap.mdr)}`
            : snap.memReadAddr !== null
              ? `mem[${hex4(snap.memReadAddr)}] = ${hex4(snap.mem[snap.memReadAddr] ?? 0)}`
              : undefined,
      };
    }

    case 'PC':
      return {
        id,
        title: 'PC',
        subtitle: 'Program Counter',
        badge: isChanged('PC') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.pc),
        prevValue: isChanged('PC') && snap.prev.pc !== snap.pc ? hex4(snap.prev.pc) : undefined,
      };

    case 'PLUS1': {
      const inc = toUint16(basePc + 1);
      const active = activeWires.has('+1 box');
      return {
        id,
        title: 'PC + 1',
        subtitle: 'Incrementer',
        badge: active ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'READY', tone: 'slate' },
        primaryValue: hex4(inc),
        rows: [
          { label: 'Input PC', value: hex4(basePc) },
          { label: 'PC + 1', value: hex4(inc), active },
        ],
      };
    }

    case 'MAR': {
      const inMem = snap.mar in snap.mem;
      return {
        id,
        title: 'MAR',
        subtitle: 'Memory Address Register',
        badge: isChanged('MAR') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.mar),
        prevValue: isChanged('MAR') && snap.prev.mar !== snap.mar ? hex4(snap.prev.mar) : undefined,
        rows: inMem ? [{ label: `mem[${hex4(snap.mar)}]`, value: hex4(snap.mem[snap.mar]), tone: 'blue' }] : undefined,
      };
    }

    case 'MDR':
      return {
        id,
        title: 'MDR',
        subtitle: 'Memory Data Register',
        badge: isChanged('MDR') ? { text: 'UPDATED', tone: 'green' } : { text: 'REG', tone: 'slate' },
        primaryValue: hex4(snap.mdr),
        primaryMeta: formatDec(snap.mdr),
        prevValue: isChanged('MDR') && snap.prev.mdr !== snap.mdr ? hex4(snap.prev.mdr) : undefined,
      };

    case 'CC': {
      const bits = ccToBits(snap.cc);
      return {
        id,
        title: 'Condition Codes',
        subtitle: `N=${bits.N}  Z=${bits.Z}  P=${bits.P}`,
        badge: isChanged('CC')
          ? { text: `${snap.prev.cc} → ${snap.cc}`, tone: 'green' }
          : { text: snap.cc, tone: snap.cc === 'N' ? 'red' : snap.cc === 'Z' ? 'amber' : 'green' },
        showCC: true,
        note:
          snap.busValue !== null && isChanged('CC')
            ? `Bus ${hex4(snap.busValue)} (${formatDec(snap.busValue)}) → ${snap.cc}=1`
            : undefined,
      };
    }

    case 'ALU': {
      const rows: TooltipKeyValueRow[] = [{ label: `A (R${sr1Sel})`, value: hex4(aluA) }];
      if (aluk !== '10: NOT' && aluk !== '11: PASS') {
        rows.push({
          label: aluUseImm ? 'B (SEXT imm5)' : `B (R${sr2Idx})`,
          value: `${hex4(aluB)} (${formatDec(aluB)})`,
        });
      }
      if (aluk) rows.push({ label: 'ALUK', value: aluk, active: true });
      return {
        id,
        title: 'ALU',
        subtitle: snap.aluLabel ?? 'Arithmetic Logic Unit',
        badge: aluOut !== null ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: aluOut !== null ? hex4(aluOut) : undefined,
        primaryMeta: aluOut !== null ? formatDec(aluOut) : undefined,
        rows,
      };
    }

    case 'ADDR':
      return {
        id,
        title: 'ADDR',
        subtitle: snap.addrLabel ?? 'Address Adder',
        badge: snap.addrValue !== null ? { text: 'ACTIVE', tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: hex4(addrOut),
        rows: [
          { label: addr1Label, value: hex4(addr1Val) },
          { label: addr2Label, value: `${hex4(addr2Val)} (${formatDec(addr2Val)})` },
        ],
      };

    case 'BUS':
      return {
        id,
        title: 'Global Bus',
        subtitle: '16-bit shared data bus',
        badge: snap.busValue !== null ? { text: `FROM ${snap.busSource}`, tone: 'orange' } : { text: 'IDLE', tone: 'slate' },
        primaryValue: snap.busValue !== null ? hex4(snap.busValue) : 'No driver',
        primaryMeta: snap.busValue !== null ? formatDec(snap.busValue) : undefined,
      };

    case 'FSM': {
      const signals = buildFsmTags(activeWires);
      const hasCycle = snap.activeCycleIndex >= 0 && signals.length > 0;
      const opLabel = irLoaded ? `${opcodeBits} (${OPCODE_NAMES[opcodeBits] ?? '?'})` : 'pending';
      return {
        id,
        title: 'FSM',
        subtitle: `IR[15:12] = ${opLabel}`,
        badge: hasCycle
          ? { text: `CYCLE ${snap.activeCycleIndex + 1}`, tone: 'indigo' }
          : { text: 'READY', tone: 'slate' },
        primaryValue: hasCycle ? `${signals.length} active signal${signals.length === 1 ? '' : 's'}` : 'Idle',
        tags: hasCycle ? signals : undefined,
      };
    }

    case 'INPUT':
      return {
        id,
        title: 'Input',
        subtitle: 'KBDR (xFE02)',
        badge: { text: 'IDLE', tone: 'slate' },
        primaryValue: '—',
        note: 'Not accessed in this instruction.',
      };

    case 'OUTPUT':
      return {
        id,
        title: 'Output',
        subtitle: 'DDR (xFE06)',
        badge: { text: 'IDLE', tone: 'slate' },
        primaryValue: '—',
        note: 'Not accessed in this instruction.',
      };

    case 'PCMUX': {
      const sel = activeWires.has('00 (PCMUX selector)')
        ? '00'
        : activeWires.has('01 (PCMUX selector)')
          ? '01'
          : activeWires.has('10 (PCMUX selector)')
            ? '10'
            : null;
      const pcPlus1 = toUint16(basePc + 1);
      return {
        id,
        title: 'PCMUX',
        subtitle: '3-to-1 MUX',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '00 · PC+1', value: hex4(pcPlus1), active: sel === '00' },
          { label: '01 · ADDR', value: hex4(addrOut), active: sel === '01' },
          { label: '10 · BUS', value: snap.busValue !== null ? hex4(snap.busValue) : '—', active: sel === '10' },
        ],
      };
    }

    case 'MDRMUX': {
      const sel = activeWires.has('0 (MDRMUX selector)') ? '0' : activeWires.has('1 (MDRMUX selector)') ? '1' : null;
      return {
        id,
        title: 'MDRMUX',
        subtitle: '2-to-1 MUX',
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
        title: 'MARMUX',
        subtitle: '2-to-1 MUX',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · ZEXT(7:0)', value: hex4(zext8(ir)), active: sel === '0' },
          { label: '1 · ADDR', value: hex4(addrOut), active: sel === '1' },
        ],
      };
    }

    case 'ADDR1MUX': {
      const sel = activeWires.has('0 (ADDR1MUX selector)') ? '0' : activeWires.has('1 (ADDR1MUX selector)') ? '1' : null;
      return {
        id,
        title: 'ADDR1MUX',
        subtitle: '2-to-1 MUX',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · PC', value: hex4(basePc), active: sel === '0' },
          { label: `1 · BaseR (R${sr1Idx})`, value: hex4(regInputVal(sr1Idx)), active: sel === '1' },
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
        title: 'ADDR2MUX',
        subtitle: '4-to-1 MUX',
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
        title: 'DRMUX',
        subtitle: 'Destination Register',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '00 · IR[11:9]', value: `R${drIdx} = ${hex4(snap.regs[drIdx])}`, active: sel === '00' },
          { label: '01 · R7', value: `R7 = ${hex4(snap.regs[7])}`, active: sel === '01' },
          { label: '10 · R6', value: `R6 = ${hex4(snap.regs[6])}`, active: sel === '10' },
        ],
      };
    }

    case 'SR1MUX': {
      const sel = activeWires.has('0 (SR1MUX selector)') ? '0' : activeWires.has('1 (SR1MUX selector)') ? '1' : null;
      return {
        id,
        title: 'SR1MUX',
        subtitle: 'Source Register 1',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: '0 · IR[11:9]', value: `R${drIdx} = ${hex4(regInputVal(drIdx))}`, active: sel === '0' },
          { label: '1 · IR[8:6]', value: `R${sr1Idx} = ${hex4(regInputVal(sr1Idx))}`, active: sel === '1' },
        ],
      };
    }

    case 'SR2MUX': {
      const sel = activeWires.has('0 (SR2MUX selector)') ? '0' : activeWires.has('1 (SR2MUX selector)') ? '1' : null;
      const immVal = sext(ir & 0x1f, 5);
      return {
        id,
        title: 'SR2MUX',
        subtitle: 'ALU Operand B',
        badge: sel ? { text: `SEL ${sel}`, tone: 'indigo' } : { text: 'IDLE', tone: 'slate' },
        rows: [
          { label: `0 · SR2 (R${sr2Idx})`, value: hex4(regInputVal(sr2Idx)), active: sel === '0' },
          { label: '1 · SEXT(imm5)', value: `${hex4(immVal)} (${formatDec(immVal)})`, active: sel === '1' },
        ],
      };
    }

    case 'GATE_PC': {
      const open = activeWires.has('GatePC selector') || activeWires.has('1 (GatePC)');
      return {
        id,
        title: 'GatePC',
        subtitle: 'Tri-state buffer',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: hex4(open && snap.busSource === 'PC' && snap.busValue !== null ? snap.busValue : snap.pc),
      };
    }

    case 'GATE_MDR': {
      const open = activeWires.has('GateMDR selector') || activeWires.has('1 (GateMDR text)');
      return {
        id,
        title: 'GateMDR',
        subtitle: 'Tri-state buffer',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: hex4(snap.mdr),
      };
    }

    case 'GATE_ALU': {
      const open = activeWires.has('Gate.ALU selector') || activeWires.has('1 (Gate.ALU)');
      return {
        id,
        title: 'GateALU',
        subtitle: 'Tri-state buffer',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: aluOut !== null ? hex4(aluOut) : '—',
      };
    }

    case 'GATE_MARMUX': {
      const open = activeWires.has('GateMARMUX selector') || activeWires.has('1 (GateMARMUX)');
      const marMuxOut =
        open && snap.busSource === 'MARMUX' && snap.busValue !== null
          ? snap.busValue
          : activeWires.has('0 (MARMUX selector)')
            ? zext8(ir)
            : addrOut;
      return {
        id,
        title: 'GateMARMUX',
        subtitle: 'Tri-state buffer',
        badge: open ? { text: 'OPEN', tone: 'orange' } : { text: 'HI-Z', tone: 'slate' },
        primaryValue: hex4(marMuxOut),
      };
    }

    default: {
      const isAnyActive = (wireIds: string[]) => wireIds.some((w) => activeWires.has(w));
      const wireActive = isAnyActive(INSPECT_HIGHLIGHT_IDS[id]);
      const busStr = snap.busValue !== null ? hex4(snap.busValue) : '—';
      const pcPlus1 = toUint16(basePc + 1);
      const ccBits = ccToBits(snap.cc);
      const sr1MuxSel = activeWires.has('0 (SR1MUX selector)') ? '0' : activeWires.has('1 (SR1MUX selector)') ? '1' : null;
      const sr2MuxSel = activeWires.has('0 (SR2MUX selector)') ? '0' : activeWires.has('1 (SR2MUX selector)') ? '1' : null;
      const drMuxSel = activeWires.has('00 (DRMUX selector)')
        ? '00'
        : activeWires.has('01 (DRMUX selector)')
          ? '01'
          : activeWires.has('10 (DRMUX selector)')
            ? '10'
            : null;
      const pcMuxSel = activeWires.has('00 (PCMUX selector)')
        ? '00'
        : activeWires.has('01 (PCMUX selector)')
          ? '01'
          : activeWires.has('10 (PCMUX selector)')
            ? '10'
            : null;
      const mdrMuxSel = activeWires.has('0 (MDRMUX selector)') ? '0' : activeWires.has('1 (MDRMUX selector)') ? '1' : null;
      const addr1MuxSel = activeWires.has('0 (ADDR1MUX selector)') ? '0' : activeWires.has('1 (ADDR1MUX selector)') ? '1' : null;
      const addr2MuxSel = activeWires.has('00 (ADDR2MUX selector)')
        ? '00'
        : activeWires.has('01 (ADDR2MUX selector)')
          ? '01'
          : activeWires.has('10 (ADDR2MUX selector)')
            ? '10'
            : activeWires.has('11 (ADDR2MUX selector)')
              ? '11'
              : null;
      const gatePcOpen = activeWires.has('GatePC selector') || activeWires.has('1 (GatePC)');
      const gateMdrOpen = activeWires.has('GateMDR selector') || activeWires.has('1 (GateMDR text)');
      const gateAluOpen = activeWires.has('Gate.ALU selector') || activeWires.has('1 (Gate.ALU)');
      const gateMarMuxOpen = activeWires.has('GateMARMUX selector') || activeWires.has('1 (GateMARMUX)');
      const marMuxOut =
        gateMarMuxOpen && snap.busSource === 'MARMUX' && snap.busValue !== null
          ? snap.busValue
          : activeWires.has('0 (MARMUX selector)')
            ? zext8(ir)
            : addrOut;
      const memReadVal = snap.memReadAddr !== null ? hex4(snap.mem[snap.memReadAddr] ?? 0) : '—';
      const sliceStr = (bits: number) =>
        irLoaded
          ? `${(ir & ((1 << bits) - 1)).toString(2).padStart(bits, '0')} (${formatDec(sext(ir & ((1 << bits) - 1), bits))})`
          : '—';

      let label = '';
      let value = '—';
      switch (id) {
        case 'W_BUS_TO_LOGIC': label = 'Bus → LOGIC'; value = busStr; break;
        case 'W_LOGIC_TO_CC': label = 'LOGIC → CC'; value = snap.busValue !== null ? `${snap.cc}` : '—'; break;
        case 'W_CC_TO_FSM': label = 'CC → FSM'; value = `N=${ccBits.N} Z=${ccBits.Z} P=${ccBits.P}`; break;
        case 'W_INPUT_TO_BUS': label = 'Input → Bus'; value = '—'; break;
        case 'W_BUS_TO_OUTPUT': label = 'Bus → Output'; value = busStr; break;
        case 'W_PC_TO_BUS':
          label = 'GatePC → Bus';
          value = gatePcOpen ? hex4(snap.busSource === 'PC' && snap.busValue !== null ? snap.busValue : basePc) : '—';
          break;
        case 'W_PCMUX_TO_PC':
          label = 'PCMUX → PC';
          value = pcMuxSel === '00' ? hex4(pcPlus1) : pcMuxSel === '01' ? hex4(addrOut) : pcMuxSel === '10' ? busStr : '—';
          break;
        case 'W_PC_TO_PLUS1': label = 'PC → +1'; value = hex4(basePc); break;
        case 'W_PLUS1_TO_PCMUX': label = 'PC+1 → PCMUX'; value = hex4(pcPlus1); break;
        case 'W_PC_TO_ADDR1MUX': label = 'PC → ADDR1MUX'; value = hex4(basePc); break;
        case 'W_PC_JOINT': label = 'PC out'; value = hex4(basePc); break;
        case 'W_BUS_TO_PCMUX': label = 'Bus → PCMUX'; value = busStr; break;
        case 'W_ALU_TO_BUS': label = 'GateALU → Bus'; value = gateAluOpen && aluOut !== null ? hex4(aluOut) : '—'; break;
        case 'W_SR2MUX_TO_ALU':
          label = 'SR2MUX → ALU';
          value = sr2MuxSel === '1' ? hex4(sext(ir & 0x1f, 5)) : sr2MuxSel === '0' ? hex4(regInputVal(sr2Idx)) : '—';
          break;
        case 'W_BUS_TO_MAR': label = 'Bus → MAR'; value = busStr; break;
        case 'W_MAR_TO_MEM': label = 'MAR → Memory'; value = hex4(snap.mar); break;
        case 'W_MDR_TO_MEM': label = 'MDR → Memory'; value = hex4(snap.mdr); break;
        case 'W_MDRMUX_TO_MDR':
          label = 'MDRMUX → MDR';
          value = mdrMuxSel === '1' ? memReadVal : mdrMuxSel === '0' ? busStr : '—';
          break;
        case 'W_MDR_TO_BUS': label = 'GateMDR → Bus'; value = gateMdrOpen ? hex4(snap.mdr) : '—'; break;
        case 'W_BUS_TO_MDRMUX': label = 'Bus → MDRMUX'; value = busStr; break;
        case 'W_MEM_TO_MDRMUX': label = 'Memory → MDRMUX'; value = memReadVal; break;
        case 'W_SR1MUX_OUT': label = 'SR1MUX → RegFile'; value = sr1MuxSel !== null ? `R${sr1Sel}` : '—'; break;
        case 'W_DRMUX_OUT':
          label = 'DRMUX → RegFile';
          value = drMuxSel === '00' ? `R${drIdx}` : drMuxSel === '01' ? 'R7' : drMuxSel === '10' ? 'R6' : '—';
          break;
        case 'W_BUS_TO_IR': label = 'Bus → IR'; value = busStr; break;
        case 'W_IR_TO_EXT': label = 'IR → EXT'; value = irLoaded ? hex4(ir) : '—'; break;
        case 'W_IR_TO_SEXT5': label = 'IR[4:0] → SEXT'; value = sliceStr(5); break;
        case 'W_SEXT5_TO_SR2MUX': label = 'SEXT[4:0] → SR2MUX'; value = hex4(sext(ir & 0x1f, 5)); break;
        case 'W_BUS_TO_SEXT6': label = 'IR[5:0] → SEXT'; value = sliceStr(6); break;
        case 'W_SEXT6_TO_MUX': label = 'SEXT[5:0] → ADDR2MUX'; value = hex4(sext(ir & 0x3f, 6)); break;
        case 'W_BUS_TO_SEXT9': label = 'IR[8:0] → SEXT'; value = sliceStr(9); break;
        case 'W_SEXT9_TO_MUX': label = 'SEXT[8:0] → ADDR2MUX'; value = hex4(sext(ir & 0x1ff, 9)); break;
        case 'W_BUS_TO_SEXT11': label = 'IR[10:0] → SEXT'; value = sliceStr(11); break;
        case 'W_SEXT11_TO_MUX': label = 'SEXT[10:0] → ADDR2MUX'; value = hex4(sext(ir & 0x7ff, 11)); break;
        case 'W_ZEXT_TO_MARMUX': label = 'ZEXT → MARMUX'; value = hex4(zext8(ir)); break;
        case 'W_IR_TO_FSM':
          label = 'IR[15:12] → FSM';
          value = irLoaded ? `${opcodeBits} (${OPCODE_NAMES[opcodeBits] ?? '?'})` : '—';
          break;
        case 'W_MARMUX_TO_BUS': label = 'GateMARMUX → Bus'; value = gateMarMuxOpen ? hex4(marMuxOut) : '—'; break;
        case 'W_ADDR2MUX_TO_ADDR': label = 'ADDR2MUX → ADDR'; value = addr2MuxSel !== null ? hex4(addr2Val) : '—'; break;
        case 'W_ADDR1MUX_TO_ADDR': label = 'ADDR1MUX → ADDR'; value = addr1MuxSel !== null ? hex4(addr1Val) : '—'; break;
        case 'W_ADDR_JOINT': label = 'ADDR out'; value = hex4(addrOut); break;
        case 'W_ADDR_TO_MARMUX': label = 'ADDR → MARMUX'; value = hex4(addrOut); break;
        case 'W_ADDR_TO_PCMUX': label = 'ADDR → PCMUX'; value = hex4(addrOut); break;
        case 'W_BUS_TO_REG': label = 'Bus → RegFile'; value = busStr; break;
        case 'W_REG_TO_ALU':
          label = 'SR1 OUT';
          value = sr1MuxSel !== null || wireActive ? `R${sr1Sel} · ${hex4(aluA)}` : '—';
          break;
        case 'W_SR1_TO_ADDR1MUX':
          label = 'SR1 → ADDR1MUX';
          value = sr1MuxSel !== null || wireActive ? `R${sr1Sel} · ${hex4(aluA)}` : '—';
          break;
        case 'W_REG_TO_SR2MUX':
          label = 'SR2 OUT';
          value = sr2MuxSel === '0' || wireActive ? `R${sr2Idx} · ${hex4(regInputVal(sr2Idx))}` : '—';
          break;
        case 'W_FSM_ARROW_1':
        case 'W_FSM_ARROW_2':
        case 'W_FSM_ARROW_3':
        case 'W_FSM_ARROW_4':
        case 'W_FSM_ARROW_5':
        case 'W_FSM_ARROW_6': {
          const signals = buildFsmTags(activeWires);
          label = 'FSM control';
          value = signals.length ? `${signals.length} active` : 'idle';
          return {
            id,
            title: label,
            wire: { label, value, active: signals.length > 0 },
          };
        }
      }

      return {
        id,
        title: label,
        wire: { label, value, active: wireActive },
      };
    }
  }
}
