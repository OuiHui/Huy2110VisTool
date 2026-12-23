import { findTargetCell, formatHex, getIncomingPointers } from './memoryGraph';
import type { MemoryCell, SandboxLogEntry } from './types';

export interface ReplayResult {
  cells: MemoryCell[];
  entries: SandboxLogEntry[];
  nextStackAddr: number;
  nextHeapAddr: number;
  intCount: number;
  heapCount: number;
  ptrCount: number;
  lastTouchedCellId: string | null;
}

function nextFreeIndex(usedNames: Set<string>, prefix: string, startAt = 0): number {
  let idx = startAt;
  while (usedNames.has(`${prefix}${idx}`)) {
    idx++;
  }
  return idx;
}

function stripOptionalCommentAndSemi(raw: string): string {
  const noComment = raw.replace(/\/\/.*$/, '').trim();
  return noComment.replace(/;+$/, '').trim();
}

function parseIntLiteral(token: string): number | null {
  if (/^-?\d+$/.test(token.trim())) {
    return parseInt(token.trim(), 10);
  }
  return null;
}

function resolveAddressExpr(
  expr: string,
  cells: MemoryCell[]
): { ok: true; addr: number; label: string; targetType?: string } | { ok: false; error: string } {
  const trimmed = expr.trim();
  if (trimmed === 'NULL' || trimmed === '0' || trimmed === '0x0' || trimmed === '0x0000') {
    return { ok: true, addr: 0x0000, label: '0x0000' };
  }

  if (trimmed.startsWith('&')) {
    const varName = trimmed.slice(1).trim();
    const target = cells.find((c) => c.name === varName);
    if (!target) return { ok: false, error: `Unknown variable '${varName}'` };
    if (target.freed) return { ok: false, error: `'${varName}' was already freed` };
    return {
      ok: true,
      addr: target.address,
      label: formatHex(target.address),
      targetType: target.type,
    };
  }

  // Pointer-to-pointer aliasing: e.g. p = q
  const srcPtr = cells.find((c) => c.name === trimmed);
  if (srcPtr) {
    if (!srcPtr.isPointer) {
      return { ok: false, error: `'${trimmed}' is ${srcPtr.type}, use &${trimmed} for its address` };
    }
    return {
      ok: true,
      addr: srcPtr.value,
      label: formatHex(srcPtr.value),
      targetType: srcPtr.type.replace(/\*$/, ''),
    };
  }

  return { ok: false, error: `Invalid pointer expression '${trimmed}'` };
}

export function replaySandboxStatements(
  statements: string[],
  highlightIndex = statements.length - 1
): ReplayResult {
  const cells: MemoryCell[] = [];
  const entries: SandboxLogEntry[] = [];
  const usedNames = new Set<string>();

  let nextStackAddr = 0x7ff0;
  let nextHeapAddr = 0x2000;
  let heapCounter = 0;
  let lastTouchedCellId: string | null = null;

  const markChanged = (cell: MemoryCell, lineIdx: number) => {
    if (lineIdx === highlightIndex) {
      cell.changed = true;
      lastTouchedCellId = cell.id;
    }
  };

  for (let i = 0; i < statements.length; i++) {
    const rawLine = statements[i];
    const clean = stripOptionalCommentAndSemi(rawLine);
    const id = `stmt_${i}`;

    if (!clean) {
      entries.push({ id, code: rawLine.trim(), note: 'empty' });
      continue;
    }

    // 1. Heap allocation: int *hp0 = malloc(...); [*hp0 = 25;]
    const mallocMatch = clean.match(
      /^int\s*\*\s*([A-Za-z_]\w*)\s*=\s*malloc\s*\([^)]*\)(?:\s*;\s*\*([A-Za-z_]\w*)\s*=\s*(-?\d+))?$/
    );
    if (mallocMatch) {
      const ptrName = mallocMatch[1];
      const derefTarget = mallocMatch[2];
      const initVal = mallocMatch[3] !== undefined ? parseInt(mallocMatch[3], 10) : 0;

      if (usedNames.has(ptrName)) {
        entries.push({ id, code: rawLine, error: `Variable '${ptrName}' already exists` });
        continue;
      }
      if (derefTarget && derefTarget !== ptrName) {
        entries.push({ id, code: rawLine, error: `Expected '*${ptrName} = ...'` });
        continue;
      }

      const hIdx = heapCounter++;
      const hName = `heap[${hIdx}]`;
      const hAddr = nextHeapAddr;
      nextHeapAddr += 4;
      const pAddr = nextStackAddr;
      nextStackAddr -= 8;

      usedNames.add(ptrName);
      usedNames.add(hName);

      const ptrCell: MemoryCell = {
        id: `sb_p_${ptrName}`,
        region: 'stack',
        address: pAddr,
        name: ptrName,
        type: 'int*',
        size: 8,
        value: hAddr,
        isPointer: true,
      };
      const heapCell: MemoryCell = {
        id: `sb_h_${hIdx}`,
        region: 'heap',
        address: hAddr,
        name: hName,
        type: 'int',
        size: 4,
        value: initVal,
        isPointer: false,
        freed: false,
      };

      markChanged(ptrCell, i);
      markChanged(heapCell, i);
      cells.push(ptrCell, heapCell);
      entries.push({ id, code: rawLine, note: `${formatHex(hAddr)} (${hName})` });
      continue;
    }

    // 2. Pointer declaration: int *p = &x; / int **pp = &p; / int *alias = p; / int *p = NULL;
    const ptrDeclMatch = clean.match(/^int\s*(\*+)\s*([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (ptrDeclMatch) {
      const stars = ptrDeclMatch[1];
      const name = ptrDeclMatch[2];
      const rhs = ptrDeclMatch[3];
      const type = `int${stars}`;

      if (usedNames.has(name)) {
        entries.push({ id, code: rawLine, error: `Variable '${name}' already exists` });
        continue;
      }

      const resolved = resolveAddressExpr(rhs, cells);
      if (!resolved.ok) {
        entries.push({ id, code: rawLine, error: resolved.error });
        continue;
      }

      const addr = nextStackAddr;
      nextStackAddr -= 8;
      usedNames.add(name);

      const cell: MemoryCell = {
        id: `sb_${name}`,
        region: 'stack',
        address: addr,
        name,
        type,
        size: 8,
        value: resolved.addr,
        isPointer: true,
      };
      markChanged(cell, i);
      cells.push(cell);
      entries.push({ id, code: rawLine, note: `${formatHex(addr)} -> ${resolved.label}` });
      continue;
    }

    // 3. Stack int declaration: int x = 10; or int x;
    const intDeclMatch = clean.match(/^int\s+([A-Za-z_]\w*)(?:\s*=\s*(-?\d+))?$/);
    if (intDeclMatch) {
      const name = intDeclMatch[1];
      const val = intDeclMatch[2] !== undefined ? parseInt(intDeclMatch[2], 10) : 0;

      if (usedNames.has(name)) {
        entries.push({ id, code: rawLine, error: `Variable '${name}' already exists` });
        continue;
      }

      const addr = nextStackAddr;
      nextStackAddr -= 4;
      usedNames.add(name);

      const cell: MemoryCell = {
        id: `sb_${name}`,
        region: 'stack',
        address: addr,
        name,
        type: 'int',
        size: 4,
        value: val,
        isPointer: false,
      };
      markChanged(cell, i);
      cells.push(cell);
      entries.push({ id, code: rawLine, note: formatHex(addr) });
      continue;
    }

    // 4. free(ptrOrAddr)
    const freeMatch = clean.match(/^free\s*\(\s*([^)]+)\s*\)$/);
    if (freeMatch) {
      const arg = freeMatch[1].trim();
      let target: MemoryCell | null = null;
      let argLabel = arg;

      if (/^0x[0-9a-fA-F]+$/.test(arg)) {
        const addr = parseInt(arg, 16);
        target = findTargetCell(cells, addr);
        if (!target) {
          entries.push({ id, code: rawLine, error: `No block at ${arg}` });
          continue;
        }
      } else {
        const ptr = cells.find((c) => c.name === arg);
        if (!ptr) {
          entries.push({ id, code: rawLine, error: `Unknown pointer '${arg}'` });
          continue;
        }
        if (!ptr.isPointer) {
          entries.push({ id, code: rawLine, error: `'${arg}' is not a pointer` });
          continue;
        }
        if (ptr.value === 0) {
          entries.push({ id, code: rawLine, note: 'no-op (NULL)' });
          continue;
        }
        target = findTargetCell(cells, ptr.value);
        if (!target) {
          entries.push({ id, code: rawLine, error: `Invalid address ${formatHex(ptr.value)}` });
          continue;
        }
        argLabel = ptr.name;
      }

      if (target.region !== 'heap') {
        entries.push({ id, code: rawLine, error: `Cannot free stack variable '${target.name}'` });
        continue;
      }
      if (target.freed) {
        entries.push({ id, code: rawLine, error: `Double free on ${target.name}` });
        continue;
      }

      target.freed = true;
      markChanged(target, i);
      const dangling = getIncomingPointers(cells, target).map((p) => p.name);
      const note = dangling.length
        ? `${target.name} freed (${dangling.join(', ')} dangling)`
        : `${target.name} freed (${argLabel})`;
      entries.push({ id, code: rawLine, note });
      continue;
    }

    // 5. Dereference or variable assignment: **pp = 42; / *pp = &b; / p = &x; / p = NULL; / x = 5;
    const assignMatch = clean.match(/^(\**)\s*([A-Za-z_]\w*)\s*=\s*(.+)$/);
    if (assignMatch) {
      const stars = assignMatch[1].length;
      const name = assignMatch[2];
      const rhs = assignMatch[3].trim();

      let current: MemoryCell | null = cells.find((c) => c.name === name) ?? null;
      if (!current) {
        entries.push({ id, code: rawLine, error: `Unknown variable '${name}'` });
        continue;
      }

      let failed = false;
      for (let hop = 0; hop < stars; hop++) {
        if (!current.isPointer) {
          entries.push({ id, code: rawLine, error: `Cannot dereference non-pointer '${current.name}'` });
          failed = true;
          break;
        }
        if (current.value === 0) {
          entries.push({ id, code: rawLine, error: `NULL dereference on '${current.name}'` });
          failed = true;
          break;
        }
        const nextCell = findTargetCell(cells, current.value);
        if (!nextCell) {
          entries.push({ id, code: rawLine, error: `Unmapped address ${formatHex(current.value)}` });
          failed = true;
          break;
        }
        if (nextCell.freed) {
          entries.push({ id, code: rawLine, error: `Use-after-free on ${nextCell.name}` });
          failed = true;
          break;
        }
        current = nextCell;
      }
      if (failed) continue;

      if (current.isPointer) {
        const prevTarget = findTargetCell(cells, current.value);
        const resolved = resolveAddressExpr(rhs, cells);
        if (!resolved.ok) {
          entries.push({ id, code: rawLine, error: resolved.error });
          continue;
        }
        current.value = resolved.addr;
        markChanged(current, i);

        const leaked =
          prevTarget &&
          prevTarget.region === 'heap' &&
          !prevTarget.freed &&
          getIncomingPointers(cells, prevTarget).length === 0;
        const note = `${resolved.label}${leaked ? ` (${prevTarget.name} leaked!)` : ''}`;
        entries.push({ id, code: rawLine, note });
        continue;
      }

      const intVal = parseIntLiteral(rhs);
      if (intVal === null) {
        entries.push({ id, code: rawLine, error: `Expected integer for '${current.name}' (${current.type})` });
        continue;
      }
      current.value = intVal;
      markChanged(current, i);
      entries.push({ id, code: rawLine, note: `${current.name} @ ${formatHex(current.address)}` });
      continue;
    }

    entries.push({
      id,
      code: rawLine,
      error: 'Unsupported syntax (try: int v = 5; | int *p = &v; | *p = 9; | p = NULL; | free(hp0);)',
    });
  }

  // Compute next available generated names for sandbox buttons
  const intCount = nextFreeIndex(usedNames, 'v', 1);
  const ptrCount = nextFreeIndex(usedNames, 'p', 1);
  const heapCount = nextFreeIndex(usedNames, 'hp', 0);

  return {
    cells,
    entries,
    nextStackAddr,
    nextHeapAddr,
    intCount,
    heapCount,
    ptrCount,
    lastTouchedCellId,
  };
}
