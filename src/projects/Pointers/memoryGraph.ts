import type { CodeToken, ExpressionRow, MemoryCell } from './types';

export function formatHex(addr: number): string {
  if (addr === 0) return '0x0000';
  return '0x' + addr.toString(16).padStart(4, '0');
}

const TOKEN_PATTERN = /\b(int|sizeof|NULL|malloc|free|\d+)\b/g;

export function tokenizeC(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let lastIndex = 0;

  for (const match of line.matchAll(TOKEN_PATTERN)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, idx) });
    }
    const word = match[0];
    let cls: CodeToken['cls'] = 'tok-num';
    if (word === 'NULL') cls = 'tok-kw';
    else if (word === 'int' || word === 'sizeof') cls = 'tok-type';
    else if (word === 'malloc' || word === 'free') cls = 'tok-fn';

    tokens.push({ text: word, cls });
    lastIndex = idx + word.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex) });
  }

  return tokens;
}

export function cloneCells(cells: MemoryCell[]): MemoryCell[] {
  return cells.map((c) => ({ ...c }));
}

export function findTargetCell(cells: MemoryCell[], addr: number): MemoryCell | null {
  if (!addr || addr === 0) return null;
  return cells.find((c) => c.address === addr) ?? null;
}

export function getIncomingPointers(cells: MemoryCell[], targetCell: MemoryCell): MemoryCell[] {
  return cells.filter((c) => c.isPointer && c.value === targetCell.address);
}

export function isDanglingPointer(cells: MemoryCell[], ptrCell: MemoryCell): boolean {
  if (!ptrCell.isPointer || ptrCell.value === 0) return false;
  const target = findTargetCell(cells, ptrCell.value);
  return target ? Boolean(target.freed) : false;
}

export function isLeakedHeapCell(cells: MemoryCell[], cell: MemoryCell): boolean {
  if (cell.region !== 'heap' || cell.freed) return false;
  return getIncomingPointers(cells, cell).length === 0;
}

export function getTracedIds(cells: MemoryCell[], startId: string | null): Set<string> {
  const traced = new Set<string>();
  if (!startId) return traced;
  const start = cells.find((c) => c.id === startId);
  if (!start) return traced;
  traced.add(start.id);

  // Downstream targets
  let curr: MemoryCell | null = start;
  let guard = 0;
  while (curr && curr.isPointer && curr.value !== 0 && guard < 5) {
    const target = findTargetCell(cells, curr.value);
    if (target) {
      traced.add(target.id);
      curr = target;
    } else {
      break;
    }
    guard++;
  }

  // Upstream pointers
  let frontier: MemoryCell[] = [start];
  guard = 0;
  while (frontier.length && guard < 5) {
    const nextFrontier: MemoryCell[] = [];
    for (const node of frontier) {
      for (const p of getIncomingPointers(cells, node)) {
        if (!traced.has(p.id)) {
          traced.add(p.id);
          nextFrontier.push(p);
        }
      }
    }
    frontier = nextFrontier;
    guard++;
  }

  return traced;
}

export function buildExpressionRows(cells: MemoryCell[]): ExpressionRow[] {
  const rows: ExpressionRow[] = [];

  for (const c of cells) {
    if (c.region === 'heap') continue;

    const valStr = c.isPointer
      ? (c.value === 0 ? '0x0000 (NULL)' : formatHex(c.value))
      : String(c.value);
    const valClass = c.isPointer
      ? (c.value === 0 ? 'val-col-crimson' : 'val-col-blue')
      : '';

    rows.push({
      expr: c.name,
      type: c.type,
      value: valStr,
      valClass,
    });

    rows.push({
      expr: `&${c.name}`,
      type: `${c.type}*`,
      value: formatHex(c.address),
      exprClass: 'expr-secondary',
      valClass: 'val-col-blue',
    });

    if (c.isPointer) {
      let derefVal = '';
      let derefClass = '';
      const baseType = c.type.replace(/\*$/, '');

      if (c.value === 0) {
        derefVal = 'SEGFAULT (NULL)';
        derefClass = 'val-col-crimson';
      } else {
        const target = findTargetCell(cells, c.value);
        if (!target) {
          derefVal = 'UNMAPPED';
          derefClass = 'val-col-crimson';
        } else if (target.freed) {
          derefVal = 'USE-AFTER-FREE';
          derefClass = 'val-col-crimson';
        } else if (target.isPointer) {
          derefVal = target.value === 0 ? '0x0000' : formatHex(target.value);
          derefClass = 'val-col-blue';
        } else {
          derefVal = String(target.value);
          derefClass = target.region === 'heap' ? 'val-col-green' : 'val-col-amber';
        }
      }

      rows.push({
        expr: `*${c.name}`,
        type: baseType,
        value: derefVal,
        exprClass: 'expr-amber',
        valClass: derefClass,
      });

      if (c.type === 'int**') {
        const hop1 = findTargetCell(cells, c.value);
        const hop2 = hop1 && hop1.isPointer ? findTargetCell(cells, hop1.value) : null;
        const valid = Boolean(hop2 && !hop2.freed);
        rows.push({
          expr: `**${c.name}`,
          type: 'int',
          value: valid && hop2 ? String(hop2.value) : 'INVALID',
          exprClass: 'expr-amber',
          valClass: valid ? 'val-col-amber' : 'val-col-crimson',
        });
      }
    }
  }

  return rows;
}
