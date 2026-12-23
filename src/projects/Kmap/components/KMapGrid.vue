<template>
  <div class="kmap-wrapper" ref="wrapperRef">
    <div 
      class="kmap" 
      :class="[`kmap-${variables}var`, { 'kmap--draw-mode': drawMode }]"
      ref="gridRef"
      @pointerdown="onPointerDown"
    >
      <!-- Headers and cells based on variables -->
      <template v-if="variables === 2">
        <div class="kmap-header"></div>
        <div class="kmap-header">B'</div>
        <div class="kmap-header">B</div>
        
        <div class="kmap-label">A'</div>
        <KMapCell 
          minterm="00" 
          :value="kmap['00'] || '0'"
          :highlight-color="cellHighlightColor('00')"
          @toggle="onCellToggle('00')"
        />
        <KMapCell 
          minterm="01" 
          :value="kmap['01'] || '0'"
          :highlight-color="cellHighlightColor('01')"
          @toggle="onCellToggle('01')"
        />
        
        <div class="kmap-label">A</div>
        <KMapCell 
          minterm="10" 
          :value="kmap['10'] || '0'"
          :highlight-color="cellHighlightColor('10')"
          @toggle="onCellToggle('10')"
        />
        <KMapCell 
          minterm="11" 
          :value="kmap['11'] || '0'"
          :highlight-color="cellHighlightColor('11')"
          @toggle="onCellToggle('11')"
        />
      </template>

      <template v-else-if="variables === 3">
        <div class="kmap-header"></div>
        <div class="kmap-header">B'C'</div>
        <div class="kmap-header">B'C</div>
        <div class="kmap-header">BC</div>
        <div class="kmap-header">BC'</div>
        
        <div class="kmap-label">A'</div>
        <KMapCell v-for="term in ['000', '001', '011', '010']" 
          :key="term"
          :minterm="term" 
          :value="kmap[term] || '0'"
          :highlight-color="cellHighlightColor(term)"
          @toggle="onCellToggle(term)"
        />
        
        <div class="kmap-label">A</div>
        <KMapCell v-for="term in ['100', '101', '111', '110']" 
          :key="term"
          :minterm="term" 
          :value="kmap[term] || '0'"
          :highlight-color="cellHighlightColor(term)"
          @toggle="onCellToggle(term)"
        />
      </template>

      <template v-else-if="variables === 4">
        <div class="kmap-header"></div>
        <div class="kmap-header">C'D'</div>
        <div class="kmap-header">C'D</div>
        <div class="kmap-header">CD</div>
        <div class="kmap-header">CD'</div>
        
        <template v-for="(rowLabel, i) in rowLabels" :key="i">
          <div class="kmap-label">{{ rowLabel }}</div>
          <KMapCell 
            v-for="term in cellMappings[i]" 
            :key="term"
            :minterm="term" 
            :value="kmap[term] || '0'"
            :highlight-color="cellHighlightColor(term)"
            @toggle="onCellToggle(term)"
          />
        </template>
      </template>
    </div>

    <!-- Group overlay SVG -->
    <KMapGroupOverlay
      v-if="shouldShowOverlay && cellMetrics.cellW > 0"
      :groups="groups"
      :variables="variables"
      :showGroups="showGroups"
      :visibleGroupIndices="visibleGroupIndices"
      :hoveredGroupIndex="hoveredGroupIndex"
      :groupOverrides="groupOverrides"
      :draftTerms="activeDraftTerms"
      :hintGroups="hintGroups"
      :uncoveredTerms="uncoveredTerms"
      :cellW="cellMetrics.cellW"
      :cellH="cellMetrics.cellH"
      :numCols="numCols"
      :numRows="numRows"
      :offsetX="cellMetrics.offsetX"
      :offsetY="cellMetrics.offsetY"
      :svgWidth="cellMetrics.svgWidth"
      :svgHeight="cellMetrics.svgHeight"
    />
  </div>
</template>

<script>
import { ref, computed, onMounted, onUnmounted, watch, nextTick } from 'vue'
import KMapCell from './KMapCell.vue'
import KMapGroupOverlay from './KMapGroupOverlay.vue'
import { getGroupStyle } from '../groupStyles.js'
import { getRectTerms } from '../composables/useKMapValidator.js'

export default {
  name: 'KMapGrid',
  components: {
    KMapCell,
    KMapGroupOverlay
  },
  props: {
    variables: {
      type: Number,
      required: true
    },
    kmap: {
      type: Object,
      required: true
    },
    groups: {
      type: Array,
      default: () => []
    },
    showGroups: {
      type: Boolean,
      default: false
    },
    visibleGroupIndices: {
      type: Set,
      default: () => new Set()
    },
    hoveredGroupIndex: {
      type: Number,
      default: null
    },
    drawMode: {
      type: Boolean,
      default: false
    },
    draftTerms: {
      type: Array,
      default: () => []
    },
    groupOverrides: {
      type: Array,
      default: () => []
    },
    hintGroups: {
      type: Array,
      default: () => []
    },
    uncoveredTerms: {
      type: Array,
      default: () => []
    }
  },
  emits: ['toggle-cell', 'toggle-draft-term', 'merge-draft-terms'],
  setup(props, { emit }) {
    const rowLabels = ["A'B'", "A'B", "AB", "AB'"]
    const cellMappings = [
      ['0000', '0001', '0011', '0010'],
      ['0100', '0101', '0111', '0110'],
      ['1100', '1101', '1111', '1110'],
      ['1000', '1001', '1011', '1010']
    ]

    const gridRef = ref(null)
    const wrapperRef = ref(null)

    const numCols = computed(() => props.variables === 2 ? 2 : 4)
    const numRows = computed(() => props.variables === 2 ? 2 : props.variables === 3 ? 2 : 4)

    const hoveredGroup = computed(() => {
      const idx = props.hoveredGroupIndex
      if (idx === null || idx < 0 || idx >= props.groups.length) return null
      return {
        terms: new Set(props.groups[idx].terms),
        style: getGroupStyle(idx),
      }
    })

    const dragStartTerm = ref(null)
    const dragPreviewTerms = ref([])
    const isDragging = ref(false)
    let dragMoved = false
    let suppressNextClick = false

    const mergeTermsWithDraft = (rectTerms) => {
      const existing = new Set(props.draftTerms)
      const allAlreadySelected = rectTerms.length > 0 && rectTerms.every((t) => existing.has(t))
      if (allAlreadySelected) {
        const removeSet = new Set(rectTerms)
        return props.draftTerms.filter((t) => !removeSet.has(t))
      }
      return [...new Set([...props.draftTerms, ...rectTerms])].sort()
    }

    const activeDraftTerms = computed(() =>
      isDragging.value && dragMoved
        ? mergeTermsWithDraft(dragPreviewTerms.value)
        : props.draftTerms
    )

    const shouldShowOverlay = computed(() => {
      const hasMain = (props.showGroups || props.hoveredGroupIndex !== null) && props.groups.length > 0
      return (
        hasMain ||
        activeDraftTerms.value.length > 0 ||
        props.hintGroups.length > 0 ||
        props.uncoveredTerms.length > 0
      )
    })

    const onCellToggle = (term) => {
      if (suppressNextClick) {
        suppressNextClick = false
        return
      }
      if (props.drawMode) {
        emit('toggle-draft-term', term)
      } else {
        emit('toggle-cell', term)
      }
    }

    const detachWindowDragListeners = () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
    }

    const onPointerDown = (event) => {
      if (!props.drawMode || event.button !== 0) return
      const cell = event.target.closest?.('[data-minterm]')
      if (!cell) return
      dragStartTerm.value = cell.getAttribute('data-minterm')
      dragPreviewTerms.value = [dragStartTerm.value]
      dragMoved = false
      isDragging.value = true
      window.addEventListener('pointermove', onPointerMove)
      window.addEventListener('pointerup', onPointerUp)
      window.addEventListener('pointercancel', onPointerCancel)
    }

    const onPointerMove = (event) => {
      if (!isDragging.value || !dragStartTerm.value) return
      const el = document.elementFromPoint(event.clientX, event.clientY)
      const cell = el?.closest?.('[data-minterm]')
      if (!cell) return
      const hoverTerm = cell.getAttribute('data-minterm')
      if (hoverTerm !== dragStartTerm.value) {
        dragMoved = true
      }
      if (dragMoved) {
        dragPreviewTerms.value = getRectTerms(dragStartTerm.value, hoverTerm, props.variables)
      }
    }

    const onPointerUp = () => {
      if (!isDragging.value) return
      detachWindowDragListeners()
      if (dragMoved && dragPreviewTerms.value.length > 1) {
        suppressNextClick = true
        setTimeout(() => { suppressNextClick = false }, 50)
        emit('merge-draft-terms', mergeTermsWithDraft(dragPreviewTerms.value))
      }
      isDragging.value = false
      dragStartTerm.value = null
      dragPreviewTerms.value = []
      dragMoved = false
    }

    const onPointerCancel = () => {
      detachWindowDragListeners()
      isDragging.value = false
      dragStartTerm.value = null
      dragPreviewTerms.value = []
      dragMoved = false
    }

    const cellHighlightColor = (minterm) => {
      if (!hoveredGroup.value || !hoveredGroup.value.terms.has(minterm)) return ''
      const override = props.groupOverrides[props.hoveredGroupIndex]
      return override?.color ?? hoveredGroup.value.style.color
    }

    const cellMetrics = ref({ cellW: 0, cellH: 0, offsetX: 0, offsetY: 0, svgWidth: 0, svgHeight: 0 })

    const measureGrid = () => {
      const grid = gridRef.value
      const wrapper = wrapperRef.value
      if (!grid || !wrapper) return

      // Find all .kmap-cell elements within the grid
      const cells = grid.querySelectorAll('.kmap-cell')
      if (cells.length === 0) return

      const gridRect = grid.getBoundingClientRect()
      const wrapperRect = wrapper.getBoundingClientRect()

      // The offset from wrapper to grid
      const gridOffsetX = gridRect.left - wrapperRect.left
      const gridOffsetY = gridRect.top - wrapperRect.top

      // Get first cell to determine size
      const firstCell = cells[0]
      const firstRect = firstCell.getBoundingClientRect()
      const cellW = firstRect.width
      const cellH = firstRect.height

      // Offset from wrapper to the first data cell
      const offsetX = gridOffsetX + (firstRect.left - gridRect.left)
      const offsetY = gridOffsetY + (firstRect.top - gridRect.top)

      cellMetrics.value = {
        cellW,
        cellH,
        offsetX,
        offsetY,
        svgWidth: gridRect.width,
        svgHeight: gridRect.height
      }
    }

    let ro = null
    onMounted(() => {
      nextTick(measureGrid)
      ro = new ResizeObserver(measureGrid)
      if (gridRef.value) ro.observe(gridRef.value)
    })

    onUnmounted(() => {
      detachWindowDragListeners()
      if (ro) ro.disconnect()
    })

    watch(() => props.variables, () => nextTick(measureGrid))
    watch(() => props.showGroups, (v) => { if (v) nextTick(measureGrid) })
    watch(shouldShowOverlay, (v) => { if (v && cellMetrics.value.cellW === 0) nextTick(measureGrid) })
    watch(() => props.hoveredGroupIndex, (idx) => {
      if (idx !== null && cellMetrics.value.cellW === 0) nextTick(measureGrid)
    })

    return {
      rowLabels,
      cellMappings,
      gridRef,
      wrapperRef,
      cellMetrics,
      numCols,
      numRows,
      cellHighlightColor,
      activeDraftTerms,
      shouldShowOverlay,
      onCellToggle,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    }
  }
}
</script>
