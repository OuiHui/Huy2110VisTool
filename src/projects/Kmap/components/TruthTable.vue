<template>
  <div class="truth-table-container">
    <table class="truth-table">
      <thead>
        <tr>
          <th v-for="variable in variableNames" :key="variable">
            {{ variable }}
          </th>
          <th>F</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="row in truthTableRows"
          :key="row.minterm"
          :class="{ 'truth-row--highlighted': isRowHighlighted(row.minterm) }"
          :style="rowHighlightStyle(row.minterm)"
        >
          <td v-for="(bit, bitIndex) in row.inputs" :key="bitIndex">{{ bit }}</td>
          <td
            class="truth-output"
            :style="{
              fontWeight: '600',
              color: outputColor(row.output),
            }"
            :title="row.output === 'X' ? 'Don\'t care' : undefined"
          >
            {{ row.output }}
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
import { computed } from 'vue'
import { getGroupStyle, hexToRgba } from '../groupStyles.js'

export default {
  name: 'TruthTable',
  props: {
    variables: {
      type: Number,
      required: true,
    },
    kmap: {
      type: Object,
      required: true,
    },
    groups: {
      type: Array,
      default: () => [],
    },
    hoveredGroupIndex: {
      type: Number,
      default: null,
    },
  },
  setup(props) {
    const variableNames = computed(() => {
      return ['A', 'B', 'C', 'D'].slice(0, props.variables)
    })

    const truthTableRows = computed(() => {
      const numRows = Math.pow(2, props.variables)
      const rows = []

      for (let i = 0; i < numRows; i++) {
        const binary = i.toString(2).padStart(props.variables, '0')
        const inputs = binary.split('')
        const output = props.kmap[binary] || '0'

        rows.push({
          minterm: binary,
          inputs,
          output,
        })
      }

      return rows
    })

    const hoveredGroup = computed(() => {
      const idx = props.hoveredGroupIndex
      if (idx === null || idx < 0 || idx >= props.groups.length) return null
      const style = getGroupStyle(idx)
      return {
        terms: new Set(props.groups[idx].terms),
        styleVars: {
          '--row-highlight-bg': hexToRgba(style.color, 0.2),
          '--row-highlight-color': style.color,
          '--row-highlight-border-style': style.borderStyle,
        },
      }
    })

    const isRowHighlighted = (minterm) => {
      return Boolean(hoveredGroup.value && hoveredGroup.value.terms.has(minterm))
    }

    const rowHighlightStyle = (minterm) => {
      return isRowHighlighted(minterm) ? hoveredGroup.value.styleVars : null
    }

    const outputColor = (output) => {
      if (output === '1') return '#10B981'
      if (output === 'X') return '#CBD5E1'
      return '#EF4444'
    }

    return {
      variableNames,
      truthTableRows,
      isRowHighlighted,
      rowHighlightStyle,
      outputColor,
    }
  },
}
</script>
