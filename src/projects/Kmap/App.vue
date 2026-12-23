<template>
  <div class="kmap-root">
    <div class="container">
    <header>
      <h1>Karnaugh Map Simplifier</h1>
      <p class="subtitle">
        {{ practiceMode
          ? 'Draw your own groups (click cells for wrap-around, or drag rectangles) and validate against common exam mistakes.'
          : "Click cells to cycle 0, 1, and X (don't care) — groupings and expressions update automatically." }}
      </p>
    </header>

    <div class="controls">
      <div class="control-group">
        <label>Mode</label>
        <div class="variable-controls">
          <Button
            :class="{ active: !practiceMode }"
            :severity="!practiceMode ? 'primary' : 'secondary'"
            @click="setPracticeMode(false)"
          >
            Auto Mode
          </Button>
          <Button
            :class="{ active: practiceMode }"
            :severity="practiceMode ? 'primary' : 'secondary'"
            @click="setPracticeMode(true)"
          >
            Practice Mode
          </Button>
        </div>
      </div>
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
          <Button @click="randomFill">{{ practiceMode ? 'New Problem' : 'Random Fill' }}</Button>
          <Button
            v-if="practiceMode"
            @click="editCellsInPractice = !editCellsInPractice"
            :class="{ active: editCellsInPractice }"
            :severity="editCellsInPractice ? 'primary' : 'secondary'"
          >{{ editCellsInPractice ? 'Done Editing' : 'Edit Cells' }}</Button>
          <Button 
            v-else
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
          :groups="displayedGroups"
          :show-groups="displayedShowGroups"
          :visible-group-indices="displayedVisibleIndices"
          :hovered-group-index="hoveredGroupIndex"
          :draw-mode="isDrawingCells"
          :draft-terms="draftTerms"
          :group-overrides="displayedGroupOverrides"
          :hint-groups="displayedHintGroups"
          :uncovered-terms="displayedUncoveredTerms"
          @toggle-cell="toggleCell"
          @toggle-draft-term="toggleDraftTerm"
          @merge-draft-terms="mergeDraftTerms"
        />
        <p v-if="!practiceMode" class="kmap-instructions">
          Click any cell to cycle between 0, 1, and X (don't care).
        </p>
        <p v-else-if="editCellsInPractice" class="kmap-instructions">
          Editing cells: click to cycle 0, 1, and X. Click <strong>Done Editing</strong> to resume drawing groups.
        </p>
        <p v-else class="kmap-instructions">
          <strong>Click or drag</strong> cells to build a group — keep selecting the opposite edge to wrap around — then click <strong>{{ editingGroupIndex !== null ? 'Save Group' : 'Add Group' }}</strong> (Enter). Click any saved group below to edit it.
        </p>

        <!-- Practice drawing toolbar -->
        <div
          v-if="practiceMode && !editCellsInPractice"
          class="practice-toolbar"
          :class="{ 'practice-toolbar--editing': editingGroupIndex !== null }"
        >
          <span class="practice-draft-chip">
            <template v-if="editingGroupIndex !== null">
              Editing Group {{ editingGroupIndex + 1 }} ({{ draftTerms.length }}): {{ draftTerms.length ? draftTerms.join(', ') : 'none selected' }}
            </template>
            <template v-else>
              Draft ({{ draftTerms.length }}): {{ draftTerms.length ? draftTerms.join(', ') : 'none selected' }}
            </template>
            <span v-if="draftIsWrapAround" class="practice-wrap-pill">Wrap-around</span>
          </span>
          <Button
            size="small"
            :severity="draftTerms.length > 0 ? 'primary' : 'secondary'"
            :disabled="draftTerms.length === 0"
            @click="addDraftGroup"
          >{{ editingGroupIndex !== null ? 'Save Group' : 'Add Group' }}</Button>
          <Button
            v-if="editingGroupIndex !== null"
            size="small"
            severity="secondary"
            @click="cancelEditGroup"
          >Cancel</Button>
          <Button
            size="small"
            severity="secondary"
            :disabled="draftTerms.length === 0"
            @click="clearDraft"
          >Clear Draft</Button>
          <Button
            v-if="editingGroupIndex === null"
            size="small"
            severity="secondary"
            :disabled="userGroups.length === 0"
            @click="clearUserGroups"
          >Clear Groups</Button>
        </div>

        <!-- Practice Validation Controls & User Groups -->
        <div v-if="practiceMode" class="groups-container" style="margin-top: 1.25rem;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; flex-wrap: wrap; margin-bottom: 0.75rem;">
            <h4 class="groupings-title" style="margin-bottom: 0;">Your Groupings ({{ userGroups.length }})</h4>
            <div style="display: flex; gap: 0.4rem; flex-wrap: wrap;">
              <Button
                size="small"
                severity="primary"
                @click="checkUserGroups"
              >Validate Groups</Button>
              <Button
                v-if="validation && validation.missedWrapHints.length > 0"
                size="small"
                :class="{ active: showWrapHint }"
                :severity="showWrapHint ? 'primary' : 'secondary'"
                @click="showWrapHint = !showWrapHint"
              >{{ showWrapHint ? 'Hide Wrap Hint' : 'Wrap-Around Hint' }}</Button>
              <Button
                size="small"
                :class="{ active: showSolution }"
                :severity="showSolution ? 'primary' : 'secondary'"
                @click="showSolution = !showSolution"
              >{{ showSolution ? 'Hide Solution' : 'Show Solution' }}</Button>
            </div>
          </div>

          <div v-if="userGroups.length === 0" class="group-item no-groupings">
            Draw groups on the K-map above, then click <strong>Validate Groups</strong> to check for mistakes.
          </div>

          <div
            v-else
            v-for="(ug, index) in userGroups"
            :key="ug.id"
            class="practice-group-row fade-in"
            :class="{ 'practice-group-row--editing': editingGroupIndex === index }"
            :style="practiceGroupRowStyle(index)"
            :title="editingGroupIndex === index ? 'Currently editing — click Cancel to stop' : 'Click to edit or add wrap-around cells to this group'"
            @click="editingGroupIndex === index ? cancelEditGroup() : startEditGroup(index)"
            @mouseenter="setHoveredGroup(index)"
            @mouseleave="clearHoveredGroup(index)"
          >
            <div class="practice-group-header">
              <span
                class="group-style-swatch"
                :style="{
                  background: hexToRgba(practiceGroupColor(index), 0.22),
                  borderColor: practiceGroupColor(index),
                  borderStyle: practiceGroupBorderStyle(index),
                }"
                aria-hidden="true"
              ></span>
              <span class="group-item-title">
                <strong>Group {{ index + 1 }}:</strong>
                {{ ug.terms.join(', ') }}
                <span v-if="validationResultFor(index)?.expression" class="opacity-75">
                  &nbsp;&rarr; <code>{{ validationResultFor(index).expression }}</code>
                </span>
              </span>
              <span
                v-if="editingGroupIndex === index"
                class="practice-badge practice-badge--editing"
              >Editing</span>
              <span
                v-else-if="validationResultFor(index)"
                class="practice-badge"
                :class="practiceBadgeClass(validationResultFor(index).status)"
              >{{ practiceBadgeLabel(validationResultFor(index).status) }}</span>
              <button
                type="button"
                class="practice-group-edit"
                :title="editingGroupIndex === index ? 'Stop editing' : 'Edit cells in this group'"
                @click.stop="editingGroupIndex === index ? cancelEditGroup() : startEditGroup(index)"
              >{{ editingGroupIndex === index ? 'Done' : 'Edit' }}</button>
              <button
                type="button"
                class="practice-group-remove"
                title="Remove this group"
                @click.stop="removeUserGroup(index)"
              >&times;</button>
            </div>
            <template v-if="validationResultFor(index)?.issues.length">
              <div
                v-for="(issue, ii) in validationResultFor(index).issues"
                :key="ii"
                class="practice-group-note"
                :class="{ 'practice-group-note--error': !validationResultFor(index).isValid }"
              >
                &bull; {{ issue.message }}
              </div>
            </template>
          </div>

          <div
            v-if="validation"
            class="practice-summary"
            :class="validation.isOptimal ? 'practice-summary--pass' : (validation.hasInvalid ? 'practice-summary--error' : 'practice-summary--warn')"
          >
            <strong>
              {{ validation.isOptimal
                ? 'Optimal solution! Every 1 is covered using minimal prime implicants.'
                : 'Issues found — review your groupings:' }}
            </strong>
            <ul v-if="validation.summaryIssues.length" class="practice-issues-list">
              <li v-for="(msg, mi) in validation.summaryIssues" :key="mi">{{ msg }}</li>
            </ul>
          </div>
        </div>

        <!-- Auto Mode K-map Groupings Section -->
        <div v-else class="groups-container" style="margin-top: 2rem;">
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
          :groups="displayedGroups"
          :hovered-group-index="hoveredGroupIndex"
        />

        <div v-if="!practiceMode">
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

        <div v-else>
          <h4 class="expression-title">Your Expression</h4>
          <div class="expression-display">
            <span>{{ validation ? validation.userExpression : liveUserExpression }}</span>
          </div>
          <p class="expression-hint">
            Solution is hidden while practicing so you can test yourself first.
          </p>

          <div v-if="showSolution" class="practice-solution-box">
            <h4 class="expression-title">Optimal Reference Solution</h4>
            <div class="expression-display">
              <span>{{ simplifiedExpression }}</span>
            </div>
            <div style="margin-top: 0.6rem;">
              <div
                v-for="(g, gi) in groups"
                :key="`opt-${gi}`"
                class="group-item"
                :style="groupItemStyle(gi)"
              >
                <strong>Optimal {{ gi + 1 }}:</strong> {{ g.terms.join(', ') }} &rarr; <code>{{ g.expression }}</code>
              </div>
              <div v-if="groups.length === 0" class="group-item no-groupings">
                F = 0 (no groups needed)
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue'
import KMapGrid from './components/KMapGrid.vue'
import TruthTable from './components/TruthTable.vue'
import { useKMapLogic } from './composables/useKMapLogic'
import { validateUserGroups, isValidSubcube, groupWrapsAround, termsToExpression } from './composables/useKMapValidator.js'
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

    // Practice (manual drawing & validation) mode state
    const practiceMode = ref(false)
    const editCellsInPractice = ref(false)
    const draftTerms = ref([])
    const editingGroupIndex = ref(null)
    const userGroups = ref([])
    const validation = ref(null)
    const showWrapHint = ref(false)
    const showSolution = ref(false)
    let nextGroupId = 1

    const isDrawingCells = computed(() => practiceMode.value && !editCellsInPractice.value)

    const displayedGroups = computed(() => (practiceMode.value ? userGroups.value : groups.value))
    const displayedShowGroups = computed(() => (practiceMode.value ? userGroups.value.length > 0 : showGroups.value))
    const displayedVisibleIndices = computed(() => {
      if (!practiceMode.value) return visibleGroupIndices.value
      const set = new Set()
      userGroups.value.forEach((_, i) => {
        if (i !== editingGroupIndex.value) set.add(i)
      })
      return set
    })
    const draftIsWrapAround = computed(() =>
      draftTerms.value.length >= 2 &&
      isValidSubcube(draftTerms.value, variables.value) &&
      groupWrapsAround(draftTerms.value, variables.value).wraps
    )
    const displayedGroupOverrides = computed(() => {
      if (!practiceMode.value || !validation.value) return []
      return validation.value.results.map((r) => {
        if (!r.isValid) {
          return {
            color: '#ef4444',
            dasharray: '6,4',
            hoverDasharray: '6,4',
            fillOpacity: 0.16,
            strokeWidth: 2.75,
            forcePerCell: r.invalidShape || r.nonPowerOfTwo,
          }
        }
        if (r.isRedundant) {
          return {
            color: '#f59e0b',
            dasharray: '7,4',
            hoverDasharray: '7,4',
            fillOpacity: 0.12,
            strokeWidth: 2.5,
          }
        }
        if (r.status === 'expand-wrap' || r.status === 'expand') {
          return {
            color: '#eab308',
            dasharray: '4,4',
            hoverDasharray: '4,4',
            fillOpacity: 0.12,
            strokeWidth: 2.5,
          }
        }
        return null
      })
    })
    const displayedHintGroups = computed(() => {
      if (!practiceMode.value || !showWrapHint.value || !validation.value) return []
      return validation.value.missedWrapHints
    })
    const displayedUncoveredTerms = computed(() => {
      if (!practiceMode.value || !validation.value) return []
      return validation.value.uncoveredOnes
    })
    const liveUserExpression = computed(() => {
      const ones = Object.keys(kmap).filter((k) => kmap[k] === '1')
      if (ones.length === 0) return 'F = 0'
      const exprs = userGroups.value
        .filter((g) => isValidSubcube(g.terms, variables.value) && g.terms.every((t) => (kmap[t] || '0') !== '0'))
        .map((g) => termsToExpression(g.terms, variables.value))
      return exprs.length > 0 ? 'F = ' + exprs.join(' + ') : 'F = (draw groups to build expression)'
    })
    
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

    const resetPracticeState = () => {
      draftTerms.value = []
      editingGroupIndex.value = null
      userGroups.value = []
      validation.value = null
      showWrapHint.value = false
      showSolution.value = false
      hoveredGroupIndex.value = null
    }

    const setPracticeMode = (enabled) => {
      practiceMode.value = enabled
      editCellsInPractice.value = false
      resetPracticeState()
      if (enabled) {
        const hasOne = Object.values(kmap).some((v) => v === '1')
        if (!hasOne) {
          randomFill()
        }
      }
    }

    const toggleDraftTerm = (term) => {
      const idx = draftTerms.value.indexOf(term)
      if (idx >= 0) {
        draftTerms.value = draftTerms.value.filter((t) => t !== term)
      } else {
        draftTerms.value = [...draftTerms.value, term].sort()
      }
    }

    const mergeDraftTerms = (terms) => {
      draftTerms.value = [...new Set(terms)].sort()
    }

    const clearDraft = () => {
      draftTerms.value = []
    }

    const startEditGroup = (index) => {
      const target = userGroups.value[index]
      if (!target) return
      editCellsInPractice.value = false
      editingGroupIndex.value = index
      draftTerms.value = [...target.terms].sort()
      hoveredGroupIndex.value = null
    }

    const cancelEditGroup = () => {
      editingGroupIndex.value = null
      draftTerms.value = []
    }

    const addDraftGroup = () => {
      const unique = [...new Set(draftTerms.value)].sort()
      if (unique.length === 0) return

      if (editingGroupIndex.value !== null) {
        const idx = editingGroupIndex.value
        userGroups.value = userGroups.value.map((g, i) =>
          i === idx ? { ...g, terms: unique } : g
        )
        editingGroupIndex.value = null
        draftTerms.value = []
        if (validation.value) {
          validation.value = validateUserGroups(userGroups.value, kmap, variables.value, groups.value)
        }
        showWrapHint.value = false
        return
      }

      userGroups.value = [...userGroups.value, { id: nextGroupId++, terms: unique }]
      draftTerms.value = []
      validation.value = null
      showWrapHint.value = false
    }

    const removeUserGroup = (index) => {
      if (editingGroupIndex.value === index) {
        editingGroupIndex.value = null
        draftTerms.value = []
      } else if (editingGroupIndex.value !== null && index < editingGroupIndex.value) {
        editingGroupIndex.value -= 1
      }
      userGroups.value = userGroups.value.filter((_, i) => i !== index)
      hoveredGroupIndex.value = null
      if (validation.value) {
        validation.value = validateUserGroups(userGroups.value, kmap, variables.value, groups.value)
      }
      showWrapHint.value = false
    }

    const clearUserGroups = () => {
      userGroups.value = []
      editingGroupIndex.value = null
      draftTerms.value = []
      validation.value = null
      showWrapHint.value = false
      hoveredGroupIndex.value = null
    }

    const checkUserGroups = () => {
      validation.value = validateUserGroups(userGroups.value, kmap, variables.value, groups.value)
      showWrapHint.value = false
    }

    const validationResultFor = (index) => {
      return validation.value?.results[index] || null
    }

    const practiceGroupColor = (index) => {
      if (editingGroupIndex.value === index) return '#38bdf8'
      const res = validationResultFor(index)
      if (!res) return getGroupStyle(index).color
      if (!res.isValid) return '#ef4444'
      if (res.isRedundant) return '#f59e0b'
      if (res.status === 'expand-wrap' || res.status === 'expand') return '#eab308'
      return getGroupStyle(index).color
    }

    const practiceGroupBorderStyle = (index) => {
      if (editingGroupIndex.value === index) return 'dashed'
      const res = validationResultFor(index)
      if (res && (!res.isValid || res.isRedundant || res.status === 'expand-wrap' || res.status === 'expand')) {
        return 'dashed'
      }
      return getGroupStyle(index).borderStyle
    }

    const practiceGroupRowStyle = (index) => {
      const color = practiceGroupColor(index)
      const isHovered = hoveredGroupIndex.value === index
      return {
        borderLeftColor: color,
        borderLeftStyle: practiceGroupBorderStyle(index),
        background: isHovered ? hexToRgba(color, 0.18) : hexToRgba(color, 0.06),
      }
    }

    const practiceBadgeClass = (status) => {
      if (status === 'valid') return 'practice-badge--valid'
      if (status === 'invalid') return 'practice-badge--invalid'
      return 'practice-badge--warn'
    }

    const practiceBadgeLabel = (status) => {
      if (status === 'valid') return 'Valid Prime'
      if (status === 'redundant') return 'Redundant'
      if (status === 'expand-wrap') return 'Wrap-around!'
      if (status === 'expand') return 'Can Expand'
      return 'Invalid'
    }

    const handlePracticeKeydown = (event) => {
      if (!isDrawingCells.value) return
      const target = event.target
      if (target && (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName) || target.closest?.('.kmap-cell'))) return
      if (event.key === 'Enter' && draftTerms.value.length > 0) {
        event.preventDefault()
        addDraftGroup()
      } else if (event.key === 'Escape' && (draftTerms.value.length > 0 || editingGroupIndex.value !== null)) {
        event.preventDefault()
        if (editingGroupIndex.value !== null) cancelEditGroup()
        else clearDraft()
      }
    }

    onMounted(() => window.addEventListener('keydown', handlePracticeKeydown))
    onUnmounted(() => window.removeEventListener('keydown', handlePracticeKeydown))

    const clearKMap = () => {
      Object.keys(kmap).forEach(key => delete kmap[key])
      groups.value = []
      visibleGroupIndices.value = new Set()
      hoveredGroupIndex.value = null
      resetPracticeState()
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
      if (practiceMode.value && validation.value) {
        validation.value = validateUserGroups(userGroups.value, kmap, variables.value, groups.value)
      }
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
      if (practiceMode.value && editingGroupIndex.value === index) return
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
      practiceMode,
      editCellsInPractice,
      isDrawingCells,
      draftTerms,
      editingGroupIndex,
      draftIsWrapAround,
      userGroups,
      validation,
      showWrapHint,
      showSolution,
      displayedGroups,
      displayedShowGroups,
      displayedVisibleIndices,
      displayedGroupOverrides,
      displayedHintGroups,
      displayedUncoveredTerms,
      liveUserExpression,
      setPracticeMode,
      toggleDraftTerm,
      mergeDraftTerms,
      clearDraft,
      startEditGroup,
      cancelEditGroup,
      addDraftGroup,
      removeUserGroup,
      clearUserGroups,
      checkUserGroups,
      validationResultFor,
      practiceGroupColor,
      practiceGroupBorderStyle,
      practiceGroupRowStyle,
      practiceBadgeClass,
      practiceBadgeLabel,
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
