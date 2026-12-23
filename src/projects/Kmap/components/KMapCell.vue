<template>
  <div
    class="kmap-cell"
    :data-minterm="minterm"
    :class="{
      'value-1': value === '1',
      'value-0': value === '0',
      'value-x': value === 'X',
      'kmap-cell--highlighted': Boolean(highlightColor),
    }"
    :style="cellStyle"
    role="button"
    tabindex="0"
    :aria-label="ariaLabel"
    :title="ariaLabel"
    @click="$emit('toggle')"
    @keydown.enter.prevent="$emit('toggle')"
    @keydown.space.prevent="$emit('toggle')"
  >
    {{ value }}
  </div>
</template>

<script>
import { computed } from 'vue'
import { hexToRgba } from '../groupStyles.js'

export default {
  name: 'KMapCell',
  props: {
    minterm: {
      type: String,
      required: true,
    },
    value: {
      type: String,
      required: true,
    },
    highlightColor: {
      type: String,
      default: '',
    },
  },
  emits: ['toggle'],
  setup(props) {
    const valueLabel = computed(() => {
      if (props.value === 'X') return "X (don't care)"
      return props.value
    })

    const ariaLabel = computed(
      () => `Cell ${props.minterm}: ${valueLabel.value}. Click to cycle between 0, 1, and X.`
    )

    const cellStyle = computed(() => {
      if (!props.highlightColor) return null
      return {
        background: hexToRgba(props.highlightColor, 0.24),
        boxShadow: `inset 0 0 0 1px ${hexToRgba(props.highlightColor, 0.65)}`,
      }
    })

    return {
      ariaLabel,
      cellStyle,
    }
  },
}
</script>
