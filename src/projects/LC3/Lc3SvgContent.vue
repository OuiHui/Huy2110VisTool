<script setup lang="ts">
import { onMounted, onUnmounted, ref, shallowRef } from 'vue';
import { loadLc3Svg } from './loadLc3Svg';

const hostRef = ref<HTMLDivElement | null>(null);
const svgRef = shallowRef<SVGSVGElement | null>(null);
const loadError = ref<string | null>(null);
const loading = ref(true);

let isUnmounted = false;

onMounted(async () => {
  try {
    const markup = await loadLc3Svg();
    if (isUnmounted || !hostRef.value) return;

    hostRef.value.innerHTML = markup;
    const svg = hostRef.value.querySelector('svg');
    if (!(svg instanceof SVGSVGElement)) {
      throw new Error('LC-3 diagram SVG element was missing');
    }
    svgRef.value = svg;
  } catch (err) {
    if (!isUnmounted) {
      loadError.value = err instanceof Error ? err.message : 'Failed to load LC-3 diagram';
    }
  } finally {
    if (!isUnmounted) {
      loading.value = false;
    }
  }
});

onUnmounted(() => {
  isUnmounted = true;
});

defineExpose({ svgEl: svgRef });
</script>

<template>
  <div ref="hostRef" class="lc3-svg-host">
    <div v-if="loading" class="lc3-svg-status" role="status">
      Loading LC-3 datapath…
    </div>
    <div v-else-if="loadError" class="lc3-svg-status lc3-svg-error" role="alert">
      {{ loadError }}
    </div>
  </div>
</template>

<style>
.lc3-svg-host {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
}

.lc3-svg-host > svg {
  display: block;
  width: 100%;
  height: 100%;
}

.lc3-svg-status {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 0.9rem;
  color: var(--p-surface-500, #64748b);
}

.lc3-svg-error {
  color: #ef4444;
}
</style>
