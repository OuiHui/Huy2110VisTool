<template>
  <div class="kmap-root">
    <div class="container">
    <header>
      <h1>Karnaugh Map Simplifier</h1>
      <p class="subtitle">Click cells to cycle 0, 1, and X (don't care) — groupings and expressions update automatically.</p>
    </header>

    <div class="controls">
      <div class="control-group">
        <label>Number of Variables</label>
        <div class="variable-controls">
          <Button 
            v-for="num in [2, 3, 4]" 
            :key="num"
            :class="{ active: variables === num }"
            @click="setVariables(num)"
            :severity="variables === num ? 'primary' : 'secondary'"
          >
            {{ num }} Variables
          </Button>
        </div>
      </div>
      <div class="control-group">
        <label>Actions</label>
        <div class="action-controls">
          <Button @click="clearKMap">Clear K-Map</Button>
          <Button @click="randomFill">Random Fill</Button>
          <Button 
            @click="showGroups = !showGroups"
            :class="{ active: showGroups }"
            :severity="showGroups ? 'primary' : 'secondary'"
          >{{ showGroups ? 'Hide Groups' : 'Show Groups' }}</Button>
        </div>
      </div>
    </div>

    <div class="main-content">
      <div class="kmap-section">
        <h2 class="section-title">Karnaugh Map</h2>
        <KMapGrid 
          :variables="variables"
          :kmap="kmap"
          :groups="groups"
          :show-groups="showGroups"
          :visible-group-indices="visibleGroupIndices"
          :hovered-group-index="hoveredGroupIndex"
          @toggle-cell="toggleCell"
        />
        <p class="kmap-instructions">
          Click any cell to cycle between 0, 1, and X (don't care).
        </p>

        <!-- K-map Groupings Section -->
        <div class="groups-container" style="margin-top: 2rem;">
          <h4 class="groupings-title">K-map Groupings</h4>
          <div>
            <div 
              v-if="groups.length === 0"
              class="group-item no-groupings"
            >
              <strong>No K-map Groupings Found</strong><br>
            </div>
            <button 
              v-else
              v-for="(group, index) in groups" 
              :key="index"
              type="button"
              class="group-item group-item-btn fade-in"
              :class="{ 
                'group-item--hidden': showGroups && !visibleGroupIndices.has(index) && hoveredGroupIndex !== index,
                'group-item--visible': showGroups && visibleGroupIndices.has(index),
                'group-item--hovered': hoveredGroupIndex === index,
              }"
              :style="groupItemStyle(index)"
              @click="toggleGroupVisibility(index)"
              @mouseenter="setHoveredGroup(index)"
              @mouseleave="clearHoveredGroup(index)"
              @focus="setHoveredGroup(index)"
              @blur="clearHoveredGroup(index)"
              :title="`${groupStyle(index).borderLabel} — ${showGroups && visibleGroupIndices.has(index) ? 'Click to hide this group' : 'Click to show this group'}`"
            >
              <div class="group-item-header">
                <span 
                  class="group-style-swatch"
                  :style="{
                    background: hexToRgba(groupStyle(index).color, 0.22),
                    borderColor: groupStyle(index).color,
                    borderStyle: groupStyle(index).borderStyle,
                  }"
                  aria-hidden="true"
                ></span>
                <span class="group-item-title">
                  <strong>Grouping {{ index + 1 }}:</strong>
                  <template v-for="(term, ti) in group.terms" :key="term">
                    <span v-if="ti > 0">, </span>
                    <span>{{ term }}</span>
                    <span v-if="kmap[term] === 'X'" class="group-dc-tag" title="Don't care">(X)</span>
                  </template>
                </span>
                <span class="group-border-tag">{{ groupStyle(index).borderName }}</span>
                <span class="group-eye-icon">
                  <!-- Eye open: only when actively shown on the map -->
                  <svg v-if="showGroups && visibleGroupIndices.has(index)" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M1 12C1 12 5 4 12 4C19 4 23 12 23 12C23 12 19 20 12 20C5 20 1 12 1 12Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="2"/>
                  </svg>
                  <!-- Eye closed: when hidden or overlay is off -->
                  <svg v-else viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M17.94 17.94A10.07 10.07 0 0112 20C5 20 1 12 1 12a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19M1 1l22 22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </span>
              </div>
              <em>Simplified Form: {{ group.expression }}</em>
            </button>
          </div>
        </div>
      </div>

      <div class="analysis-section">
        <h2 class="section-title">Analysis</h2>
        
        <TruthTable 
          :variables="variables"
          :kmap="kmap"
          :groups="groups"
          :hovered-group-index="hoveredGroupIndex"
        />

        <div>
          <h4 class="expression-title">Simplified Expression</h4>
          <div class="expression-display" :aria-label="simplifiedExpression">
            <span class="expression-prefix">F = </span>
            <span v-if="groups.length === 0">0</span>
            <template v-else>
              <template v-for="(group, index) in groups" :key="`${index}-${group.expression}`">
                <span v-if="index > 0" class="expression-operator"> + </span>
                <button
                  type="button"
                  class="expression-term"
                  :class="{
                    'expression-term--hovered': hoveredGroupIndex === index,
                    'expression-term--active': showGroups && visibleGroupIndices.has(index),
                  }"
                  :style="expressionTermStyle(index)"
                  :title="`Term ${group.expression} (${groupStyle(index).borderLabel}) — hover to highlight, click to toggle loop`"
                  :aria-label="`Term ${group.expression}, ${groupStyle(index).borderLabel}`"
                  @mouseenter="setHoveredGroup(index)"
                  @mouseleave="clearHoveredGroup(index)"
                  @focus="setHoveredGroup(index)"
                  @blur="clearHoveredGroup(index)"
                  @click="toggleGroupVisibility(index)"
                >{{ group.expression }}</button>
              </template>
            </template>
          </div>
          <p v-if="groups.length > 0" class="expression-hint">
            Hover a term to highlight its loop and matching truth table rows.
          </p>
        </div>
      </div>
    </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch } from 'vue'
import KMapGrid from './components/KMapGrid.vue'
import TruthTable from './components/TruthTable.vue'
import { useKMapLogic } from './composables/useKMapLogic'
import { GROUP_COLORS, getGroupStyle, hexToRgba } from './groupStyles.js'

export { GROUP_COLORS }

export default {
  name: 'App',
  components: {
    KMapGrid,
    TruthTable
  },
  setup() {
    const variables = ref(3)
    const kmap = reactive({})
    const showGroups = ref(false)
    const visibleGroupIndices = ref(new Set())
    const hoveredGroupIndex = ref(null)
    
    const { 
      findGroups, 
      generateSimplifiedExpression 
    } = useKMapLogic()

    const groups = ref([])
    
    const simplifiedExpression = computed(() => {
      return generateSimplifiedExpression(kmap, groups.value, variables.value)
    })

    const setVariables = (num) => {
      variables.value = num
      clearKMap()
    }

    const toggleCell = (minterm) => {
      if (kmap[minterm] === '1') {
        kmap[minterm] = 'X'
      } else if (kmap[minterm] === 'X') {
        delete kmap[minterm]
      } else {
        kmap[minterm] = '1'
      }
      updateGroups()
    }

    const clearKMap = () => {
      Object.keys(kmap).forEach(key => delete kmap[key])
      groups.value = []
      visibleGroupIndices.value = new Set()
      hoveredGroupIndex.value = null
    }

    const randomFill = () => {
      clearKMap()
      const numCells = Math.pow(2, variables.value)
      
      for (let i = 0; i < numCells; i++) {
        const binary = i.toString(2).padStart(variables.value, '0')
        const r = Math.random()
        if (r < 0.4) {
          kmap[binary] = '1'
        } else if (r < 0.6) {
          kmap[binary] = 'X'
        }
      }
      updateGroups()
    }

    const updateGroups = () => {
      const ones = Object.keys(kmap).filter(key => kmap[key] === '1')
      const dontCares = Object.keys(kmap).filter(key => kmap[key] === 'X')
      groups.value = findGroups(ones, variables.value, dontCares)
      // Reset visibility and hover state when groupings change
      visibleGroupIndices.value = new Set(groups.value.map((_, i) => i))
      hoveredGroupIndex.value = null
    }

    const toggleGroupVisibility = (index) => {
      // Auto-enable the overlay when clicking a group item while it's off
      if (!showGroups.value) {
        showGroups.value = true
        visibleGroupIndices.value = new Set([index])  // show only clicked group
        return
      }
      const next = new Set(visibleGroupIndices.value)
      if (next.has(index)) {
        // Already visible — hide it
        next.delete(index)
      } else {
        // Hidden — make it visible
        next.add(index)
      }
      visibleGroupIndices.value = next
    }

    const setHoveredGroup = (index) => {
      hoveredGroupIndex.value = index
    }

    const clearHoveredGroup = (index) => {
      if (hoveredGroupIndex.value === index) {
        hoveredGroupIndex.value = null
      }
    }

    const groupItemStyle = (index) => {
      const style = getGroupStyle(index)
      const isHovered = hoveredGroupIndex.value === index
      return {
        borderLeftColor: style.color,
        borderLeftStyle: style.borderStyle,
        background: isHovered ? hexToRgba(style.color, 0.18) : hexToRgba(style.color, 0.06),
      }
    }

    const expressionTermStyle = (index) => {
      const style = getGroupStyle(index)
      const isHovered = hoveredGroupIndex.value === index
      const isVisible = showGroups.value && visibleGroupIndices.value.has(index)
      return {
        borderBottomColor: style.color,
        borderBottomStyle: style.borderStyle,
        background: isHovered
          ? hexToRgba(style.color, 0.28)
          : isVisible
            ? hexToRgba(style.color, 0.12)
            : 'transparent',
        color: isHovered ? '#ffffff' : undefined,
        boxShadow: isHovered ? `0 0 0 1px ${hexToRgba(style.color, 0.7)}` : undefined,
      }
    }

    // Watch for changes in variables to update groups
    watch(variables, () => {
      updateGroups()
    })

    // When showGroups is turned on from the master button, make all groups visible
    watch(showGroups, (v) => {
      if (v && visibleGroupIndices.value.size === 0) {
        visibleGroupIndices.value = new Set(groups.value.map((_, i) => i))
      }
    })

    return {
      variables,
      kmap,
      groups,
      showGroups,
      visibleGroupIndices,
      hoveredGroupIndex,
      simplifiedExpression,
      setVariables,
      toggleCell,
      clearKMap,
      randomFill,
      toggleGroupVisibility,
      setHoveredGroup,
      clearHoveredGroup,
      groupStyle: getGroupStyle,
      groupItemStyle,
      expressionTermStyle,
      hexToRgba,
      GROUP_COLORS,
    }
  }
}
</script>

<style>
@import url('./style.css');
</style>
