<template>
  <svg
    class="kmap-group-overlay"
    :width="svgWidth"
    :height="svgHeight"
    :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <g
      v-for="hint in renderedHints"
      :key="`hint-${hint.hi}`"
      class="kmap-group-layer kmap-group-hint"
    >
      <rect
        v-for="(r, ri) in hint.rects"
        :key="ri"
        :x="r.x + 1"
        :y="r.y + 1"
        :width="Math.max(0, r.w - 2)"
        :height="Math.max(0, r.h - 2)"
        :rx="RADIUS"
        :ry="RADIUS"
        fill="#2dd4bf"
        fill-opacity="0.1"
        stroke="#2dd4bf"
        stroke-width="3"
        stroke-dasharray="7,5"
      />
    </g>

    <g
      v-for="item in renderedGroups"
      :key="item.gi"
      :class="{
        'kmap-group-layer': true,
        'kmap-group-layer--dimmed': hoveredGroupIndex !== null && !item.isHovered,
        'kmap-group-layer--hovered': item.isHovered,
      }"
      :style="item.isHovered ? { filter: `drop-shadow(0 0 5px ${item.color})` } : null"
    >
      <rect
        v-for="(r, ri) in item.rects"
        :key="ri"
        :x="r.x + item.inset"
        :y="r.y + item.inset"
        :width="Math.max(0, r.w - item.inset * 2)"
        :height="Math.max(0, r.h - item.inset * 2)"
        :rx="RADIUS"
        :ry="RADIUS"
        :fill="item.color"
        :fill-opacity="item.isHovered ? 0.28 : item.fillOpacity"
        :stroke="item.color"
        :stroke-width="item.isHovered ? 3.5 : item.strokeWidth"
        :stroke-dasharray="item.isHovered ? item.hoverDasharray : item.dasharray"
        :stroke-linecap="item.linecap"
      />
    </g>

    <g v-if="draftRects.length > 0" class="kmap-group-layer">
      <rect
        v-for="(r, ri) in draftRects"
        :key="`draft-${ri}`"
        :x="r.x + 3"
        :y="r.y + 3"
        :width="Math.max(0, r.w - 6)"
        :height="Math.max(0, r.h - 6)"
        :rx="RADIUS"
        :ry="RADIUS"
        fill="#38bdf8"
        fill-opacity="0.22"
        stroke="#38bdf8"
        stroke-width="2.5"
        stroke-dasharray="5,4"
      />
    </g>

    <g v-if="uncoveredRects.length > 0" class="kmap-group-layer">
      <rect
        v-for="(r, ri) in uncoveredRects"
        :key="`uncov-${ri}`"
        :x="r.x + 2"
        :y="r.y + 2"
        :width="Math.max(0, r.w - 4)"
        :height="Math.max(0, r.h - 4)"
        :rx="RADIUS"
        :ry="RADIUS"
        fill="none"
        stroke="#ef4444"
        stroke-width="2.5"
        stroke-dasharray="3,3"
      />
    </g>
  </svg>
</template>

<script>
import { computed } from 'vue'
import { getGroupStyle } from '../groupStyles.js'

const BASE_INSET = 2
const STAGGER_STEP = 1.25
const RADIUS = 7

export default {
  name: 'KMapGroupOverlay',
  props: {
    groups: {
      type: Array,
      default: () => [],
    },
    variables: {
      type: Number,
      required: true,
    },
    cellW: { type: Number, default: 0 },
    cellH: { type: Number, default: 0 },
    numCols: { type: Number, default: 0 },
    numRows: { type: Number, default: 0 },
    offsetX: { type: Number, default: 0 },
    offsetY: { type: Number, default: 0 },
    svgWidth: { type: Number, default: 0 },
    svgHeight: { type: Number, default: 0 },
    showGroups: {
      type: Boolean,
      default: false,
    },
    visibleGroupIndices: {
      type: Set,
      default: () => new Set(),
    },
    hoveredGroupIndex: {
      type: Number,
      default: null,
    },
    groupOverrides: {
      type: Array,
      default: () => [],
    },
    draftTerms: {
      type: Array,
      default: () => [],
    },
    hintGroups: {
      type: Array,
      default: () => [],
    },
    uncoveredTerms: {
      type: Array,
      default: () => [],
    },
  },
  setup(props) {
    // Gray code position maps:
    // For cols/rows: gray index 00→0, 01→1, 11→2, 10→3
    const grayToPos = { '00': 0, '01': 1, '11': 2, '10': 3 }

    const mintermsToGridCoords = (terms) => {
      const v = props.variables
      return terms.map((term) => {
        if (v === 2) {
          const r = parseInt(term[0], 10)
          const c = parseInt(term[1], 10)
          return { r, c }
        } else if (v === 3) {
          const r = parseInt(term[0], 10)
          const bc = term[1] + term[2]
          const c = grayToPos[bc]
          return { r, c }
        } else {
          const ab = term[0] + term[1]
          const cd = term[2] + term[3]
          const r = grayToPos[ab]
          const c = grayToPos[cd]
          return { r, c }
        }
      })
    }

    const coordsToPerCellRects = (coords) => {
      const { cellW, cellH, offsetX, offsetY } = props
      return coords.map((coord) => ({
        x: offsetX + coord.c * cellW,
        y: offsetY + coord.r * cellH,
        w: cellW,
        h: cellH,
      }))
    }

    const countGaps = (sortedArr) => {
      let gaps = 0
      for (let i = 1; i < sortedArr.length; i++) {
        if (sortedArr[i] !== sortedArr[i - 1] + 1) gaps++
      }
      return gaps
    }

    const isAxisValidForRect = (sortedArr, size) => {
      const gaps = countGaps(sortedArr)
      if (gaps === 0) return true
      return gaps === 1 && sortedArr.includes(0) && sortedArr.includes(size - 1)
    }

    const coordsToRects = (coords, forcePerCell = false) => {
      if (coords.length === 0) return []
      const rows = [...new Set(coords.map((c) => c.r))].sort((a, b) => a - b)
      const cols = [...new Set(coords.map((c) => c.c))].sort((a, b) => a - b)
      const { cellW, cellH, offsetX, offsetY, numCols, numRows } = props

      // If not a valid contiguous/wrap-around torus rectangle (e.g., L-shape, diagonal, or non-wrap gap),
      // draw per-cell boxes so the overlay never falsely highlights unselected cells.
      const isValidTorusRect =
        coords.length === rows.length * cols.length &&
        isAxisValidForRect(rows, numRows) &&
        isAxisValidForRect(cols, numCols)

      if (forcePerCell || !isValidTorusRect) {
        return coordsToPerCellRects(coords)
      }

      const rowWrap = rows.includes(0) && rows.includes(numRows - 1) && !isContiguous(rows)
      const colWrap = cols.includes(0) && cols.includes(numCols - 1) && !isContiguous(cols)

      const rowSegments = rowWrap ? splitWrap(rows) : [rows]
      const colSegments = colWrap ? splitWrap(cols) : [cols]

      const rects = []
      for (const rs of rowSegments) {
        for (const cs of colSegments) {
          const minR = Math.min(...rs)
          const maxR = Math.max(...rs)
          const minC = Math.min(...cs)
          const maxC = Math.max(...cs)

          rects.push({
            x: offsetX + minC * cellW,
            y: offsetY + minR * cellH,
            w: (maxC - minC + 1) * cellW,
            h: (maxR - minR + 1) * cellH,
          })
        }
      }
      return rects
    }

    const isContiguous = (sortedArr) => {
      for (let i = 1; i < sortedArr.length; i++) {
        if (sortedArr[i] !== sortedArr[i - 1] + 1) return false
      }
      return true
    }

    const splitWrap = (sortedArr) => {
      let breakIdx = -1
      for (let i = 1; i < sortedArr.length; i++) {
        if (sortedArr[i] !== sortedArr[i - 1] + 1) {
          breakIdx = i
          break
        }
      }
      if (breakIdx === -1) return [sortedArr]
      return [sortedArr.slice(0, breakIdx), sortedArr.slice(breakIdx)]
    }

    const renderedGroups = computed(() => {
      if (!props.cellW || !props.cellH) return []
      const items = []
      props.groups.forEach((group, gi) => {
        const isHovered = props.hoveredGroupIndex === gi
        const isVisible = props.showGroups && props.visibleGroupIndices.has(gi)
        if (!isVisible && !isHovered) return

        const baseStyle = getGroupStyle(gi)
        const override = props.groupOverrides[gi] || null
        const coords = mintermsToGridCoords(group.terms)
        items.push({
          gi,
          isHovered,
          color: override?.color ?? baseStyle.color,
          dasharray: override?.dasharray ?? baseStyle.dasharray,
          hoverDasharray: override?.hoverDasharray ?? baseStyle.hoverDasharray,
          linecap: override?.linecap ?? baseStyle.linecap,
          fillOpacity: override?.fillOpacity ?? 0.14,
          strokeWidth: override?.strokeWidth ?? 2.5,
          inset: BASE_INSET + (gi % 3) * STAGGER_STEP,
          rects: coordsToRects(coords, Boolean(override?.forcePerCell)),
        })
      })

      // Render hovered group last so its loop always sits cleanly on top
      items.sort((a, b) => Number(a.isHovered) - Number(b.isHovered))
      return items
    })

    const renderedHints = computed(() => {
      if (!props.cellW || !props.cellH || props.hintGroups.length === 0) return []
      return props.hintGroups.map((hint, hi) => ({
        hi,
        rects: coordsToRects(mintermsToGridCoords(hint.terms)),
      }))
    })

    const draftRects = computed(() => {
      if (!props.cellW || !props.cellH || props.draftTerms.length === 0) return []
      return coordsToRects(mintermsToGridCoords(props.draftTerms))
    })

    const uncoveredRects = computed(() => {
      if (!props.cellW || !props.cellH || props.uncoveredTerms.length === 0) return []
      return coordsToPerCellRects(mintermsToGridCoords(props.uncoveredTerms))
    })

    return {
      renderedGroups,
      renderedHints,
      draftRects,
      uncoveredRects,
      RADIUS,
    }
  },
}
</script>

<style scoped>
.kmap-group-overlay {
  position: absolute;
  top: 0;
  left: 0;
  pointer-events: none;
  overflow: visible;
}

.kmap-group-layer {
  transition: opacity 0.15s ease;
}

.kmap-group-layer--dimmed {
  opacity: 0.22;
}

.kmap-group-layer rect {
  transition: fill-opacity 0.15s ease, stroke-width 0.15s ease;
}

.kmap-group-hint rect {
  animation: kmap-hint-pulse 1.6s ease-in-out infinite;
}

@keyframes kmap-hint-pulse {
  0%, 100% { stroke-opacity: 0.95; fill-opacity: 0.12; }
  50% { stroke-opacity: 0.45; fill-opacity: 0.04; }
}
</style>
