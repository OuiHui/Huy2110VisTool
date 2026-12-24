<script setup lang="ts">
import { computed } from 'vue';
import {
  ccToBits,
  hex4,
  type Lc3LiveSnapshot,
  type MacroSampleData,
} from './sampleData';

const {
  sample,
  snapshot,
  hiddenForPredict = false,
  predictCycleNumber = 0,
} = defineProps<{
  sample: MacroSampleData;
  snapshot: Lc3LiveSnapshot;
  hiddenForPredict?: boolean;
  predictCycleNumber?: number;
}>();

const ccBits = computed(() => ccToBits(snapshot.cc));
const ccChanged = computed(() => snapshot.changedSpecial.includes('CC'));
const showNZP = computed(() => ccChanged.value || sample.macroKey === 'BR');
</script>

<template>
  <section class="lc3-live-bar" aria-label="Sample assembly instruction and live bus state">
    <!-- Primary sample instruction (prominent) -->
    <div class="lc3-live-bar-left">
      <div class="lc3-live-bar-asm-row">
        <span class="lc3-live-asm font-mono">{{ sample.assembly }}</span>
        <span class="lc3-live-ir font-mono">{{ hex4(sample.irValue) }}</span>
        <span v-if="hiddenForPredict" class="lc3-live-predict-pill">
          Pre-Cycle {{ predictCycleNumber }}
        </span>
      </div>
      <div class="lc3-live-summary">{{ sample.summary }}</div>
    </div>

    <!-- Active bus readout, cycle equation, and conditional NZP flags -->
    <div class="lc3-live-bar-right">
      <div class="lc3-live-bus-pill" :class="{ 'is-active': snapshot.busValue !== null }">
        <span class="lc3-live-bus-label">BUS</span>
        <span v-if="snapshot.busValue !== null" class="lc3-live-bus-val font-mono">
          {{ hex4(snapshot.busValue) }}
          <span class="lc3-live-bus-src">({{ snapshot.busSource }})</span>
        </span>
        <span v-else class="lc3-live-bus-idle">idle</span>
      </div>

      <div v-if="showNZP" class="lc3-nzp-inline" :class="{ 'is-changed': ccChanged }">
        <span class="lc3-nzp-inline-label">NZP</span>
        <span class="lc3-nzp-chip" :class="{ 'is-on is-n': ccBits.N === 1 }">N={{ ccBits.N }}</span>
        <span class="lc3-nzp-chip" :class="{ 'is-on is-z': ccBits.Z === 1 }">Z={{ ccBits.Z }}</span>
        <span class="lc3-nzp-chip" :class="{ 'is-on is-p': ccBits.P === 1 }">P={{ ccBits.P }}</span>
        <span v-if="ccChanged" class="lc3-live-diff font-mono">
          {{ snapshot.prev.cc }} → {{ snapshot.cc }}
        </span>
      </div>

      <div v-if="snapshot.cycleNote" class="lc3-live-note font-mono">
        {{ snapshot.cycleNote }}
      </div>
    </div>
  </section>
</template>
