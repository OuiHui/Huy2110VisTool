<script setup lang="ts">
import { computed } from 'vue';
import { hex16 } from '../simulator';
import type { CallingConventionExample, MachineState } from '../types';

interface StackItem {
  address: number;
  addrHex: string;
  label: string;
  kind: 'initial-sp' | 'arg' | 'return-value' | 'return-addr' | 'old-r5' | 'local' | 'saved-reg';
  owner: 'caller' | 'callee' | 'saved' | 'base';
  r5Offset: string;
  isFrameBoundary?: boolean;
}

const props = defineProps<{
  selectedExample: CallingConventionExample;
  blockIndex: number;
  returnAddr: string;
  current: MachineState;
}>();

const expectedFramePtr = computed(
  () => 0xFE00 - props.selectedExample.numParams - 4
);

const isFpActive = computed(() => props.current.R5 === expectedFramePtr.value);

function formatOffset(offset: number): string {
  if (offset >= 0) return `R5+${offset}`;
  return `R5${offset}`;
}

const stackItems = computed<StackItem[]>(() => {
  const items: StackItem[] = [];
  const { numParams, numLocals, argNames, localNames, usedRegs } = props.selectedExample;
  const fp = expectedFramePtr.value;

  // 1. Saved registers (lowest address first in top-to-bottom layout)
  for (let i = usedRegs.length - 1; i >= 0; i--) {
    const addr = fp - numLocals - i;
    items.push({
      address: addr,
      addrHex: hex16(addr),
      label: `Saved ${usedRegs[i]}`,
      kind: 'saved-reg',
      owner: 'saved',
      r5Offset: ''
    });
  }

  // 2. Locals (lowest address on top)
  for (let i = numLocals - 1; i >= 0; i--) {
    const addr = fp - i;
    items.push({
      address: addr,
      addrHex: hex16(addr),
      label: localNames[i],
      kind: 'local',
      owner: 'callee',
      r5Offset: formatOffset(addr - fp)
    });
  }

  // 3. Old R5
  const oldR5Addr = 0xFE00 - numParams - 3;
  items.push({
    address: oldR5Addr,
    addrHex: hex16(oldR5Addr),
    label: 'Old R5 (caller FP)',
    kind: 'old-r5',
    owner: 'callee',
    r5Offset: formatOffset(oldR5Addr - fp)
  });

  // 4. Return Address
  const retAddrAddr = 0xFE00 - numParams - 2;
  items.push({
    address: retAddrAddr,
    addrHex: hex16(retAddrAddr),
    label: 'Return Addr (R7)',
    kind: 'return-addr',
    owner: 'callee',
    r5Offset: formatOffset(retAddrAddr - fp)
  });

  // 5. Return Value (topmost word before caller's arguments)
  const retValAddr = 0xFE00 - numParams - 1;
  items.push({
    address: retValAddr,
    addrHex: hex16(retValAddr),
    label: 'Return Value',
    kind: 'return-value',
    owner: 'callee',
    r5Offset: formatOffset(retValAddr - fp),
    isFrameBoundary: true
  });

  // 6. Arguments (arg 0 at lowest arg addr, arg n-1 closest to xFE00)
  for (let i = 0; i < numParams; i++) {
    const addr = 0xFE00 - numParams + i;
    items.push({
      address: addr,
      addrHex: hex16(addr),
      label: `Arg: ${argNames[i]}`,
      kind: 'arg',
      owner: 'caller',
      r5Offset: formatOffset(addr - fp)
    });
  }

  // 7. Initial SP / caller frame base
  items.push({
    address: 0xFE00,
    addrHex: 'xFE00',
    label: 'Caller frame',
    kind: 'initial-sp',
    owner: 'base',
    r5Offset: ''
  });

  return items;
});

function getDisplayValue(item: StackItem): string {
  if (item.kind === 'initial-sp') return '';
  const cell = props.current.memory.get(item.address);
  if (cell && cell.value) {
    return cell.value;
  }
  return '';
}

function isAllocated(item: StackItem): boolean {
  if (item.kind === 'initial-sp') return true;
  return item.address >= props.current.R6;
}
</script>

<template>
  <div class="cc-stack-layout">
    <div class="cc-pane-header">
      <span>Stack Frame</span>
      <span class="cc-pane-meta cc-mono">Low addr &uarr; &middot; High addr &darr;</span>
    </div>

    <div class="cc-stack-scroll">
      <div class="cc-stack-cols-head cc-mono" aria-hidden="true">
        <span class="cc-sc-ptr">Ptr</span>
        <span class="cc-sc-addr">Addr</span>
        <span class="cc-sc-label">Slot</span>
        <span class="cc-sc-val">Value</span>
      </div>

      <div class="cc-stack-body cc-mono" role="table" aria-label="LC-3 stack frame">
        <!-- Low memory ellipsis -->
        <div class="cc-stack-row is-ellipsis" aria-hidden="true">
          <div class="cc-sc-ptr"></div>
          <div class="cc-sc-addr">...</div>
          <div class="cc-sc-label cc-stack-ellipsis-text">lower memory</div>
          <div class="cc-sc-val"></div>
        </div>

        <template v-for="item in stackItems" :key="item.address">
          <!-- Caller frame base / initial SP -->
          <div
            v-if="item.kind === 'initial-sp'"
            class="cc-stack-row is-base"
            role="row"
          >
            <div class="cc-sc-ptr">
              <span v-if="current.R6 === item.address" class="cc-ptr-badge r6">R6</span>
              <span v-if="current.R5 === item.address" class="cc-ptr-badge r5">R5</span>
            </div>
            <div class="cc-sc-addr" role="cell">{{ item.addrHex }}</div>
            <div class="cc-sc-label cc-stack-ellipsis-text" role="cell">&hellip; caller frame</div>
            <div class="cc-sc-val" role="cell"></div>
          </div>

          <!-- Active / reservable stack word -->
          <template v-else>
            <div
              class="cc-stack-row"
              :class="[
                `owner-${item.owner}`,
                `kind-${item.kind}`,
                {
                  'is-allocated': isAllocated(item),
                  'is-unallocated': !isAllocated(item),
                  'is-active': current.highlightAddrs.has(item.address),
                  'has-r6': current.R6 === item.address,
                  'has-r5': current.R5 === item.address
                }
              ]"
              role="row"
            >
              <div class="cc-sc-ptr" role="cell">
                <span v-if="current.R6 === item.address" class="cc-ptr-badge r6">R6</span>
                <span v-if="current.R5 === item.address" class="cc-ptr-badge r5">R5</span>
              </div>
              <div class="cc-sc-addr" role="cell">{{ item.addrHex }}</div>
              <div class="cc-sc-label" role="cell">
                <span class="cc-slot-name">{{ item.label }}</span>
                <span
                  v-if="item.r5Offset"
                  class="cc-slot-offset"
                  :class="{ 'is-live': isFpActive }"
                >{{ item.r5Offset }}</span>
              </div>
              <div class="cc-sc-val" role="cell">
                <span v-if="getDisplayValue(item)" class="cc-val-resolved">{{ getDisplayValue(item) }}</span>
                <span v-else class="cc-val-empty" title="Uninitialized memory">&middot;&middot;&middot;&middot;</span>
              </div>
            </div>

            <!-- Subtle boundary rule separating callee frame from caller args -->
            <div
              v-if="item.isFrameBoundary"
              class="cc-frame-divider"
              aria-hidden="true"
            >
              <span>&uarr; callee frame</span>
              <span>caller args &darr;</span>
            </div>
          </template>
        </template>
      </div>
    </div>

    <div class="cc-stack-legend">
      <span class="cc-legend-item">
        <span class="cc-legend-swatch r6"></span>R6 (SP)
      </span>
      <span class="cc-legend-item">
        <span class="cc-legend-swatch r5"></span>R5 (FP)
      </span>
      <span class="cc-legend-item">
        <span class="cc-legend-swatch caller"></span>Caller
      </span>
      <span class="cc-legend-item">
        <span class="cc-legend-swatch callee"></span>Callee
      </span>
      <span class="cc-legend-item">
        <span class="cc-legend-swatch saved"></span>Saved Reg
      </span>
    </div>
  </div>
</template>
