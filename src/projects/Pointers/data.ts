import type { ScenarioDefinition, ScenarioKey, ScenarioTab } from './types';

export const SCENARIO_TABS: ScenarioTab[] = [
  { key: 'basics', label: '1. Basics & Aliasing' },
  { key: 'arithmetic', label: '2. Pointer Arithmetic' },
  { key: 'double', label: '3. Double Pointers (**)' },
  { key: 'hazards', label: '4. Failure Modes' },
  { key: 'sandbox', label: '5. Sandbox' },
];

export const SCENARIOS: Record<Exclude<ScenarioKey, 'sandbox'>, ScenarioDefinition> = {
  basics: {
    code: [
      'int x = 42;',
      'int *p = &x;',
      'int *alias = p;',
      '*p = 99;',
      '*alias = 128;',
    ],
    steps: [
      {
        cells: [
          { id: 'x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 42, isPointer: false, changed: true },
        ],
        label: 'Stack Allocation',
        codeNote: 'int x = 42;',
        explanation: 'Allocates 4 bytes on the stack at 0x7ff0 and stores the integer 42 directly inside that memory cell.',
      },
      {
        cells: [
          { id: 'x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 42, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fec, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true, changed: true },
        ],
        label: 'Declaration * (Pointer Type)',
        codeNote: 'int *p = &x;',
        explanation: 'In a declaration, "*" is part of the type: p is a pointer to an int. The "&" operator reads the address of x (0x7ff0) and stores it as p\'s value.',
      },
      {
        cells: [
          { id: 'x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 42, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fec, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
          { id: 'alias', region: 'stack', address: 0x7fe4, name: 'alias', type: 'int*', size: 8, value: 0x7ff0, isPointer: true, changed: true },
        ],
        label: 'Pointer Aliasing',
        codeNote: 'int *alias = p;',
        explanation: 'Copies the address stored in p (0x7ff0) into alias. Both pointers now independently reference the exact same stack cell.',
      },
      {
        cells: [
          { id: 'x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 99, isPointer: false, changed: true },
          { id: 'p', region: 'stack', address: 0x7fec, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
          { id: 'alias', region: 'stack', address: 0x7fe4, name: 'alias', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
        ],
        label: 'Expression * (Dereference Operator)',
        codeNote: '*p = 99;',
        explanation: 'In an expression, "*" follows the address inside p (0x7ff0) and overwrites the target cell with 99. Both x and *alias now evaluate to 99.',
      },
      {
        cells: [
          { id: 'x', region: 'stack', address: 0x7ff0, name: 'x', type: 'int', size: 4, value: 128, isPointer: false, changed: true },
          { id: 'p', region: 'stack', address: 0x7fec, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
          { id: 'alias', region: 'stack', address: 0x7fe4, name: 'alias', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
        ],
        label: 'Mutation via Alias',
        codeNote: '*alias = 128;',
        explanation: 'Dereferencing alias writes 128 to 0x7ff0. Because p and alias share the same target address, x and *p update immediately.',
      },
    ],
  },

  arithmetic: {
    code: [
      'int arr[3] = {10, 20, 30};',
      'int *q = arr;',
      'q = q + 1;',
      '*q = 25;',
      'q = q + 1;',
    ],
    steps: [
      {
        cells: [
          { id: 'a0', region: 'stack', address: 0x1000, name: 'arr[0]', type: 'int', size: 4, value: 10, isPointer: false, changed: true },
          { id: 'a1', region: 'stack', address: 0x1004, name: 'arr[1]', type: 'int', size: 4, value: 20, isPointer: false, changed: true },
          { id: 'a2', region: 'stack', address: 0x1008, name: 'arr[2]', type: 'int', size: 4, value: 30, isPointer: false, changed: true },
        ],
        label: 'Contiguous 4-Byte Alignment',
        codeNote: 'int arr[3] = {10, 20, 30};',
        explanation: 'Allocates 3 adjacent 4-byte integers in memory at 0x1000, 0x1004, and 0x1008.',
      },
      {
        cells: [
          { id: 'a0', region: 'stack', address: 0x1000, name: 'arr[0]', type: 'int', size: 4, value: 10, isPointer: false },
          { id: 'a1', region: 'stack', address: 0x1004, name: 'arr[1]', type: 'int', size: 4, value: 20, isPointer: false },
          { id: 'a2', region: 'stack', address: 0x1008, name: 'arr[2]', type: 'int', size: 4, value: 30, isPointer: false },
          { id: 'q', region: 'stack', address: 0x100c, name: 'q', type: 'int*', size: 8, value: 0x1000, isPointer: true, changed: true },
        ],
        label: 'Array Decay',
        codeNote: 'int *q = arr;',
        explanation: 'In an expression, the array name arr decays to the address of its first element (&arr[0] = 0x1000).',
      },
      {
        cells: [
          { id: 'a0', region: 'stack', address: 0x1000, name: 'arr[0]', type: 'int', size: 4, value: 10, isPointer: false },
          { id: 'a1', region: 'stack', address: 0x1004, name: 'arr[1]', type: 'int', size: 4, value: 20, isPointer: false },
          { id: 'a2', region: 'stack', address: 0x1008, name: 'arr[2]', type: 'int', size: 4, value: 30, isPointer: false },
          { id: 'q', region: 'stack', address: 0x100c, name: 'q', type: 'int*', size: 8, value: 0x1004, isPointer: true, changed: true },
        ],
        label: 'Scaled Stride (+sizeof(int))',
        codeNote: 'q = q + 1;',
        formula: '0x1000 + (1 × sizeof(int)) = 0x1000 + 4 = 0x1004',
        explanation: 'Adding 1 to an int* advances the stored address by 4 bytes, landing cleanly on arr[1].',
      },
      {
        cells: [
          { id: 'a0', region: 'stack', address: 0x1000, name: 'arr[0]', type: 'int', size: 4, value: 10, isPointer: false },
          { id: 'a1', region: 'stack', address: 0x1004, name: 'arr[1]', type: 'int', size: 4, value: 25, isPointer: false, changed: true },
          { id: 'a2', region: 'stack', address: 0x1008, name: 'arr[2]', type: 'int', size: 4, value: 30, isPointer: false },
          { id: 'q', region: 'stack', address: 0x100c, name: 'q', type: 'int*', size: 8, value: 0x1004, isPointer: true },
        ],
        label: 'Dereference Write',
        codeNote: '*q = 25;',
        explanation: 'Follows q (0x1004) and overwrites arr[1] with 25.',
      },
      {
        cells: [
          { id: 'a0', region: 'stack', address: 0x1000, name: 'arr[0]', type: 'int', size: 4, value: 10, isPointer: false },
          { id: 'a1', region: 'stack', address: 0x1004, name: 'arr[1]', type: 'int', size: 4, value: 25, isPointer: false },
          { id: 'a2', region: 'stack', address: 0x1008, name: 'arr[2]', type: 'int', size: 4, value: 30, isPointer: false },
          { id: 'q', region: 'stack', address: 0x100c, name: 'q', type: 'int*', size: 8, value: 0x1008, isPointer: true, changed: true },
        ],
        label: 'Next Element',
        codeNote: 'q = q + 1;',
        formula: '0x1004 + (1 × sizeof(int)) = 0x1004 + 4 = 0x1008',
        explanation: 'Advances q by another 4 bytes to 0x1008, pointing to arr[2].',
      },
    ],
  },

  double: {
    code: [
      'int a = 7, b = 100;',
      'int *p = &a;',
      'int **pp = &p;',
      '**pp = 42;',
      '*pp = &b;',
    ],
    steps: [
      {
        cells: [
          { id: 'a', region: 'stack', address: 0x7ff0, name: 'a', type: 'int', size: 4, value: 7, isPointer: false, changed: true },
          { id: 'b', region: 'stack', address: 0x7fec, name: 'b', type: 'int', size: 4, value: 100, isPointer: false, changed: true },
        ],
        label: 'Stack Integers',
        codeNote: 'int a = 7, b = 100;',
        explanation: 'Allocates two 4-byte integers on the stack: a at 0x7ff0 and b at 0x7fec.',
      },
      {
        cells: [
          { id: 'a', region: 'stack', address: 0x7ff0, name: 'a', type: 'int', size: 4, value: 7, isPointer: false },
          { id: 'b', region: 'stack', address: 0x7fec, name: 'b', type: 'int', size: 4, value: 100, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fe4, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true, changed: true },
        ],
        label: 'Single Indirection',
        codeNote: 'int *p = &a;',
        explanation: 'p lives at 0x7fe4 and stores 0x7ff0 (the address of a).',
      },
      {
        cells: [
          { id: 'a', region: 'stack', address: 0x7ff0, name: 'a', type: 'int', size: 4, value: 7, isPointer: false },
          { id: 'b', region: 'stack', address: 0x7fec, name: 'b', type: 'int', size: 4, value: 100, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fe4, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
          { id: 'pp', region: 'stack', address: 0x7fdc, name: 'pp', type: 'int**', size: 8, value: 0x7fe4, isPointer: true, changed: true },
        ],
        label: 'Double Pointer (**)',
        codeNote: 'int **pp = &p;',
        explanation: 'pp stores 0x7fe4—the address of pointer p. Hover pp to highlight the full 2-hop chain: pp → p → a.',
      },
      {
        cells: [
          { id: 'a', region: 'stack', address: 0x7ff0, name: 'a', type: 'int', size: 4, value: 42, isPointer: false, changed: true },
          { id: 'b', region: 'stack', address: 0x7fec, name: 'b', type: 'int', size: 4, value: 100, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fe4, name: 'p', type: 'int*', size: 8, value: 0x7ff0, isPointer: true },
          { id: 'pp', region: 'stack', address: 0x7fdc, name: 'pp', type: 'int**', size: 8, value: 0x7fe4, isPointer: true },
        ],
        label: 'Double Dereference',
        codeNote: '**pp = 42;',
        explanation: 'First * (*pp) reaches p (0x7fe4) and reads 0x7ff0. Second * (**pp) reaches a (0x7ff0) and writes 42.',
      },
      {
        cells: [
          { id: 'a', region: 'stack', address: 0x7ff0, name: 'a', type: 'int', size: 4, value: 42, isPointer: false },
          { id: 'b', region: 'stack', address: 0x7fec, name: 'b', type: 'int', size: 4, value: 100, isPointer: false },
          { id: 'p', region: 'stack', address: 0x7fe4, name: 'p', type: 'int*', size: 8, value: 0x7fec, isPointer: true, changed: true },
          { id: 'pp', region: 'stack', address: 0x7fdc, name: 'pp', type: 'int**', size: 8, value: 0x7fe4, isPointer: true },
        ],
        label: 'Retargeting via Single *',
        codeNote: '*pp = &b;',
        explanation: 'Dereferencing pp once (*pp) accesses p itself at 0x7fe4 and overwrites its stored address with 0x7fec (&b).',
      },
    ],
  },

  hazards: {
    code: [
      'int *hp = malloc(sizeof(int));',
      '*hp = 55;',
      'free(hp);',
      'hp = NULL;',
      'int *leak = malloc(sizeof(int)); *leak = 88;',
      'leak = NULL;',
    ],
    steps: [
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x2000, isPointer: true, changed: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 0, isPointer: false, freed: false, changed: true },
        ],
        label: 'Heap Allocation',
        codeNote: 'int *hp = malloc(sizeof(int));',
        explanation: 'malloc() reserves 4 bytes on the Heap at 0x2000 and returns its address. Stack pointer hp stores 0x2000.',
      },
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x2000, isPointer: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 55, isPointer: false, freed: false, changed: true },
        ],
        label: 'Heap Write',
        codeNote: '*hp = 55;',
        explanation: 'Dereferences hp to write 55 into the heap block at 0x2000.',
      },
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x2000, isPointer: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 55, isPointer: false, freed: true, changed: true },
        ],
        label: 'Dangling Pointer (Use-After-Free)',
        codeNote: 'free(hp);',
        explanation: 'free() returns 0x2000 to the allocator, but does NOT clear hp. hp still holds 0x2000, making it a dangling pointer.',
        hazardMode: 'dangling',
      },
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x0000, isPointer: true, changed: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 55, isPointer: false, freed: true },
        ],
        label: 'NULL Sentinel',
        codeNote: 'hp = NULL;',
        explanation: 'Setting hp to NULL (0x0000) detaches it from freed memory. Dereferencing NULL is a predictable segfault rather than silent corruption.',
        hazardMode: 'null',
      },
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x0000, isPointer: true },
          { id: 'leak', region: 'stack', address: 0x7fe8, name: 'leak', type: 'int*', size: 8, value: 0x2004, isPointer: true, changed: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 55, isPointer: false, freed: true },
          { id: 'heap1', region: 'heap', address: 0x2004, name: 'heap[1]', type: 'int', size: 4, value: 88, isPointer: false, freed: false, changed: true },
        ],
        label: 'Second Heap Allocation',
        codeNote: 'int *leak = malloc(sizeof(int)); *leak = 88;',
        explanation: 'Allocates 0x2004 on the Heap and stores 88. Stack pointer leak is its sole reference.',
      },
      {
        cells: [
          { id: 'hp', region: 'stack', address: 0x7ff0, name: 'hp', type: 'int*', size: 8, value: 0x0000, isPointer: true },
          { id: 'leak', region: 'stack', address: 0x7fe8, name: 'leak', type: 'int*', size: 8, value: 0x0000, isPointer: true, changed: true },
          { id: 'heap0', region: 'heap', address: 0x2000, name: 'heap[0]', type: 'int', size: 4, value: 55, isPointer: false, freed: true },
          { id: 'heap1', region: 'heap', address: 0x2004, name: 'heap[1]', type: 'int', size: 4, value: 88, isPointer: false, freed: false },
        ],
        label: 'Memory Leak (Unreachable Heap)',
        codeNote: 'leak = NULL;',
        explanation: 'Overwriting leak without calling free(leak) leaves 0x2004 allocated with 0 incoming pointers. It can never be freed.',
        hazardMode: 'null',
      },
    ],
  },
};
