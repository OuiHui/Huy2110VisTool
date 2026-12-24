<template>
  <div class="ieee-root">
    <div class="container">
      <div class="ieee-header">
        <h1>IEEE 754 Floating Point {{ activeTab === 'practice' ? 'Practice' : 'Visualizer' }}</h1>
        <div class="mode-toggle" role="tablist" aria-label="IEEE tool mode">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'visualizer'"
            class="mode-btn"
            :class="{ active: activeTab === 'visualizer' }"
            @click="switchTab('visualizer')"
          >
            Visualizer
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'practice'"
            class="mode-btn"
            :class="{ active: activeTab === 'practice' }"
            @click="switchTab('practice')"
          >
            Practice
          </button>
        </div>
      </div>

      <template v-if="activeTab === 'visualizer'">
        <IeeeControls
          v-model="inputValue"
          @set-sign="setSign"
          @input="updateVisualization"
          @keypress="handleKeypress"
        />

        <IeeeVisualization :html="visualizationHtml" />
      </template>

      <IeeePractice
        v-else
        @open-in-visualizer="openInVisualizer"
      />
    </div>
  </div>
</template>

<style src="./style.css"></style>

<script setup>
import { ref, nextTick } from 'vue'
import { useIEEE } from './App/useIEEE'
import IeeeControls from './App/IeeeControls.vue'
import IeeeVisualization from './App/IeeeVisualization.vue'
import IeeePractice from './App/IeeePractice.vue'

const activeTab = ref('visualizer')

const {
  inputValue,
  visualizationHtml,
  updateVisualization,
  handleKeypress,
  setSign
} = useIEEE()

const switchTab = (tab) => {
  activeTab.value = tab
  if (tab === 'visualizer') {
    nextTick(() => updateVisualization())
  }
}

const openInVisualizer = (value) => {
  inputValue.value = value
  activeTab.value = 'visualizer'
  nextTick(() => updateVisualization())
}
</script>
