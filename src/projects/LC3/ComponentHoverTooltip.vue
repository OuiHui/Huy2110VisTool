<script setup lang="ts">
import { computed } from 'vue';
import {
  ccToBits,
  hex4,
  type Lc3LiveSnapshot,
  type MacroSampleData,
} from './sampleData';
import type { InspectTooltipData } from './hoverInspect';

const { data, sample, snapshot } = defineProps<{
  data: InspectTooltipData;
  sample: MacroSampleData;
  snapshot: Lc3LiveSnapshot;
}>();

const ccBits = computed(() => ccToBits(snapshot.cc));
</script>

<template>
  <div v-if="data.wire" class="lc3-hover-wire" :class="{ 'is-active': data.wire.active }" role="tooltip">
    <span class="lc3-hover-wire-dot" aria-hidden="true"></span>
    <span class="lc3-hover-wire-label">{{ data.wire.label }}</span>
    <span class="lc3-hover-wire-val font-mono">{{ data.wire.value }}</span>
  </div>
  <div v-else class="lc3-hover-card" role="tooltip">
    <div class="lc3-hover-head">
      <div class="min-w-0">
        <div class="lc3-hover-title">{{ data.title }}</div>
        <div v-if="data.subtitle" class="lc3-hover-subtitle font-mono">{{ data.subtitle }}</div>
      </div>
      <span v-if="data.badge" class="lc3-hover-badge" :class="`tone-${data.badge.tone}`">
        {{ data.badge.text }}
      </span>
    </div>

    <div v-if="data.primaryValue" class="lc3-hover-primary font-mono">
      <div class="lc3-hover-primary-main">
        <span v-if="data.prevValue" class="lc3-hover-prev">{{ data.prevValue }} →</span>
        <span>{{ data.primaryValue }}</span>
      </div>
      <span v-if="data.primaryMeta" class="lc3-hover-meta">{{ data.primaryMeta }}</span>
    </div>

    <!-- IR 16-bit field breakdown -->
    <div v-if="data.bitfields" class="lc3-hover-bits">
      <div
        v-for="f in data.bitfields"
        :key="`${f.range}-${f.name}`"
        class="lc3-hover-bf"
        :class="{ 'is-lit': f.isLiteral }"
      >
        <div class="lc3-hover-bf-range font-mono">{{ f.range }}</div>
        <div class="lc3-hover-bf-name">{{ f.name }}</div>
        <div class="lc3-hover-bf-bits font-mono">{{ f.bits }}</div>
        <div v-if="f.meaning" class="lc3-hover-bf-meaning font-mono">{{ f.meaning }}</div>
      </div>
    </div>

    <!-- SEXT / ZEXT sign or zero extension breakdown -->
    <div v-if="data.extension" class="lc3-hover-ext">
      <div class="lc3-hover-ext-line">
        <span class="lc3-hover-ext-label">{{ data.extension.sourceLabel }}</span>
        <span class="lc3-hover-ext-raw font-mono">{{ data.extension.rawBits }}</span>
      </div>
      <div class="lc3-hover-ext-bits font-mono" aria-label="16-bit extended result">
        <span class="lc3-hover-ext-pad" :class="`kind-${data.extension.prefixKind}`">{{ data.extension.prefixBits }}</span>
        <span class="lc3-hover-ext-orig">{{ data.extension.rawBits }}</span>
      </div>
      <div class="lc3-hover-ext-legend">
        <span>
          <i class="lc3-ext-swatch" :class="`kind-${data.extension.prefixKind}`"></i>
          {{ data.extension.prefixKind === 'zero' ? 'Zero-filled bits' : 'Sign-extended bits' }}
        </span>
        <span class="font-mono font-bold">{{ data.extension.hexResult }} · {{ data.extension.decResult }}</span>
      </div>
    </div>

    <!-- Register File R0–R7 grid -->
    <div v-if="data.showRegisters" class="lc3-hover-reg-grid">
      <div
        v-for="(val, idx) in snapshot.regs"
        :key="idx"
        class="lc3-hover-reg"
        :class="{
          'is-changed': snapshot.changedRegs.includes(idx),
          'is-focus': sample.focusRegs.includes(idx) && !snapshot.changedRegs.includes(idx),
        }"
      >
        <span class="lc3-hover-reg-name">R{{ idx }}</span>
        <span class="lc3-hover-reg-val font-mono">{{ hex4(val) }}</span>
        <span
          v-if="snapshot.changedRegs.includes(idx) && snapshot.prev.regs[idx] !== val"
          class="lc3-hover-reg-prev font-mono"
        >
          {{ hex4(snapshot.prev.regs[idx]) }}→
        </span>
      </div>
    </div>

    <!-- Small sample memory rows -->
    <div v-if="data.memoryRows" class="lc3-hover-mem">
      <div v-for="row in data.memoryRows" :key="row.addr" class="lc3-hover-mem-row font-mono">
        <span class="lc3-hover-mem-addr">{{ row.addr }}</span>
        <span class="lc3-hover-mem-right">
          <span v-if="row.prevVal" class="lc3-hover-prev">{{ row.prevVal }}→</span>
          <span class="lc3-hover-mem-val">{{ row.val }}</span>
          <span
            v-for="tag in row.tags"
            :key="tag.text"
            class="lc3-hover-badge"
            :class="`tone-${tag.tone}`"
          >
            {{ tag.text }}
          </span>
        </span>
      </div>
    </div>

    <!-- NZP condition codes -->
    <div v-if="data.showCC" class="lc3-hover-cc">
      <div class="lc3-hover-cc-cell" :class="{ 'is-on is-n': ccBits.N === 1 }">
        <span>N</span><strong class="font-mono">{{ ccBits.N }}</strong>
      </div>
      <div class="lc3-hover-cc-cell" :class="{ 'is-on is-z': ccBits.Z === 1 }">
        <span>Z</span><strong class="font-mono">{{ ccBits.Z }}</strong>
      </div>
      <div class="lc3-hover-cc-cell" :class="{ 'is-on is-p': ccBits.P === 1 }">
        <span>P</span><strong class="font-mono">{{ ccBits.P }}</strong>
      </div>
    </div>

    <!-- Key/value rows (MUX options, ALU/ADDR operands, PC+1, etc.) -->
    <div v-if="data.rows?.length" class="lc3-hover-rows">
      <div
        v-for="r in data.rows"
        :key="r.label"
        class="lc3-hover-row"
        :class="{ 'is-active': r.active }"
      >
        <span class="lc3-hover-row-label font-mono">{{ r.label }}</span>
        <span class="lc3-hover-row-val font-mono">{{ r.value }}</span>
      </div>
    </div>

    <!-- Active control signal chips (FSM) -->
    <div v-if="data.tags?.length" class="lc3-hover-tags">
      <span v-for="tag in data.tags" :key="tag" class="lc3-hover-tag font-mono">
        {{ tag }}
      </span>
    </div>

    <div v-if="data.note" class="lc3-hover-note">{{ data.note }}</div>
  </div>
</template>
