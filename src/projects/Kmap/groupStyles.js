export const GROUP_COLORS = [
  '#61afef', // sky blue
  '#e69f00', // amber orange
  '#e06c75', // coral red
  '#c678dd', // lavender purple
  '#2ec4b6', // teal
  '#f0e442', // warm yellow
  '#fb923c', // tangerine
  '#cbd5e1', // light slate
]

export const GROUP_BORDER_STYLES = [
  {
    name: 'solid',
    label: 'Solid border',
    cssStyle: 'solid',
    dasharray: '',
    hoverDasharray: '',
    linecap: 'butt',
  },
  {
    name: 'dashed',
    label: 'Dashed border',
    cssStyle: 'dashed',
    dasharray: '9,5',
    hoverDasharray: '11,6',
    linecap: 'butt',
  },
  {
    name: 'dotted',
    label: 'Dotted border',
    cssStyle: 'dotted',
    dasharray: '0.01,6.5',
    hoverDasharray: '0.01,8',
    linecap: 'round',
  },
]

export const getGroupStyle = (index) => {
  const color = GROUP_COLORS[index % GROUP_COLORS.length]
  const border = GROUP_BORDER_STYLES[index % GROUP_BORDER_STYLES.length]
  return {
    color,
    borderStyle: border.cssStyle,
    borderName: border.name,
    borderLabel: border.label,
    dasharray: border.dasharray,
    hoverDasharray: border.hoverDasharray,
    linecap: border.linecap,
  }
}

export const hexToRgba = (hex, alpha) => {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}
