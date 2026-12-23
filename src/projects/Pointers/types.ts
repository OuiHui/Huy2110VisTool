export type ScenarioKey = 'basics' | 'arithmetic' | 'double' | 'hazards' | 'sandbox';

export type MemoryRegion = 'stack' | 'heap';

export type HazardMode = 'dangling' | 'null';

export interface MemoryCell {
  id: string;
  region: MemoryRegion;
  address: number;
  name: string;
  type: string;
  size: number;
  value: number;
  isPointer: boolean;
  freed?: boolean;
  changed?: boolean;
}

export interface ScenarioStep {
  cells: MemoryCell[];
  label: string;
  codeNote: string;
  formula?: string;
  explanation: string;
  hazardMode?: HazardMode;
}

export interface ScenarioDefinition {
  code: string[];
  steps: ScenarioStep[];
}

export interface ScenarioTab {
  key: ScenarioKey;
  label: string;
}

export interface SandboxLogEntry {
  id: string;
  code: string;
  note?: string;
  error?: string;
}

export interface SandboxSnapshot {
  statements: string[];
  selectedCellId: string | null;
}

export interface SandboxState {
  statements: string[];
  entries: SandboxLogEntry[];
  cells: MemoryCell[];
  nextStackAddr: number;
  nextHeapAddr: number;
  intCount: number;
  heapCount: number;
  ptrCount: number;
  history: SandboxSnapshot[];
}

export interface CodeToken {
  text: string;
  cls?: 'tok-type' | 'tok-kw' | 'tok-num' | 'tok-fn';
}

export interface ExpressionRow {
  expr: string;
  type: string;
  value: string;
  exprClass?: string;
  valClass?: string;
}

export interface PointerArrow {
  id: string;
  x1: number;
  y1: number;
  d: string;
  stroke: string;
  marker: string;
  dash: string;
  opacity: number;
  strokeWidth: number;
}

export interface DiagnosticBanner {
  title: string;
  detail: string;
}
