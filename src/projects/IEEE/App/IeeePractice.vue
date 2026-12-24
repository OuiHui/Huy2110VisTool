<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue'
import {
  type PracticeMode,
  type Difficulty,
  type PracticeProblem,
  type DecimalCheckResult,
  type IeeeCheckResult,
  DIFFICULTY_CONFIGS,
  generateProblem,
  checkDecimalAnswer,
  checkIeeeAnswer,
  getHints,
} from './practiceEngine'

const emit = defineEmits<{
  (e: 'open-in-visualizer', value: string): void
}>()

const mode = ref<PracticeMode>('ieee-to-dec')
const difficulty = ref<Difficulty>('easy')
const includeSpecial = ref(false)
const showHexInPrompt = ref(true)

const problem = ref<PracticeProblem>(generateProblem(mode.value, difficulty.value, includeSpecial.value))

// Student inputs
const decInput = ref('')
const signInput = ref<'0' | '1'>('0')
const expInput = ref('')
const manInput = ref('')

// Feedback & reveal state
const decResult = ref<DecimalCheckResult | null>(null)
const ieeeResult = ref<IeeeCheckResult | null>(null)
const revealed = ref(false)
const hintsShown = ref(0)
const countedForProblem = ref(false)

// Session stats
const attempted = ref(0)
const correctCount = ref(0)
const streak = ref(0)
const bestStreak = ref(0)

const decInputEl = ref<HTMLInputElement | null>(null)
const expInputEl = ref<HTMLInputElement | null>(null)

const bitLabels = Array.from({ length: 32 }, (_, i) => 31 - i)
const modes: { id: PracticeMode; label: string }[] = [
  { id: 'ieee-to-dec', label: 'IEEE → Decimal' },
  { id: 'bin-to-ieee', label: 'Binary → IEEE' },
  { id: 'mixed', label: 'Mixed' },
]
const difficulties: Difficulty[] = ['easy', 'medium', 'hard']

const allHints = computed(() => getHints(problem.value))
const visibleHints = computed(() => allHints.value.slice(0, hintsShown.value))
const hasMoreHints = computed(() => hintsShown.value < allHints.value.length)

const isAnswered = computed(() => {
  if (revealed.value) return true
  return problem.value.kind === 'ieee-to-dec' ? decResult.value !== null : ieeeResult.value !== null
})

const isCurrentCorrect = computed(() => {
  if (problem.value.kind === 'ieee-to-dec') return decResult.value?.correct === true
  return ieeeResult.value?.correct === true
})

const showSolution = computed(() => revealed.value || isAnswered.value)

const accuracyPct = computed(() => {
  if (attempted.value === 0) return null
  return Math.round((correctCount.value / attempted.value) * 100)
})

const previewExponentBits = computed(() => {
  const clean = expInput.value.replace(/[^01]/g, '').slice(0, 8)
  return clean.padEnd(8, '·').split('')
})

const previewMantissaBits = computed(() => {
  const clean = manInput.value.replace(/[^01]/g, '').slice(0, 23)
  return Array.from({ length: 23 }, (_, i) => ({
    char: i < clean.length ? clean[i] : '0',
    padded: i >= clean.length,
  }))
})

const expPreviewInt = computed(() => {
  const clean = expInput.value.trim()
  if (/^[01]{8}$/.test(clean)) {
    const biased = parseInt(clean, 2)
    if (biased === 0) return '0 (zero / subnormal)'
    if (biased === 255) return '255 (Inf / NaN)'
    return `${biased} (k = ${biased - 127})`
  }
  return null
})

const mantissaZerosRemaining = computed(() => {
  const len = manInput.value.replace(/[^01]/g, '').length
  return Math.max(0, 23 - len)
})

function recordAttempt(isCorrect: boolean) {
  if (countedForProblem.value) return
  countedForProblem.value = true
  attempted.value++
  if (isCorrect) {
    correctCount.value++
    streak.value++
    if (streak.value > bestStreak.value) bestStreak.value = streak.value
  } else {
    streak.value = 0
  }
}

function resetQuestionState() {
  decInput.value = ''
  signInput.value = '0'
  expInput.value = ''
  manInput.value = ''
  decResult.value = null
  ieeeResult.value = null
  revealed.value = false
  hintsShown.value = 0
  countedForProblem.value = false
}

function newProblem() {
  const prevBits = problem.value.parts.bits
  problem.value = generateProblem(mode.value, difficulty.value, includeSpecial.value, prevBits)
  resetQuestionState()
  nextTick(() => {
    if (problem.value.kind === 'ieee-to-dec') {
      decInputEl.value?.focus()
    } else {
      expInputEl.value?.focus()
    }
  })
}

watch([mode, difficulty, includeSpecial], () => {
  newProblem()
})

function onExpInput(e: Event) {
  const target = e.target as HTMLInputElement
  const filtered = target.value.replace(/[^01]/g, '').slice(0, 8)
  expInput.value = filtered
  if (target.value !== filtered) target.value = filtered
}

function onManInput(e: Event) {
  const target = e.target as HTMLInputElement
  const filtered = target.value.replace(/[^01]/g, '').slice(0, 23)
  manInput.value = filtered
  if (target.value !== filtered) target.value = filtered
}

function padMantissa() {
  const clean = manInput.value.replace(/[^01]/g, '').slice(0, 23)
  manInput.value = clean.padEnd(23, '0')
}

function checkAnswer() {
  if (problem.value.kind === 'ieee-to-dec') {
    const res = checkDecimalAnswer(problem.value, decInput.value)
    decResult.value = res
    // Don't penalize stats for unparseable empty/invalid text
    if (res.correct || (decInput.value.trim() !== '' && !res.message.startsWith('Enter a decimal'))) {
      recordAttempt(res.correct)
    }
  } else {
    const res = checkIeeeAnswer(problem.value, signInput.value, expInput.value, manInput.value)
    ieeeResult.value = res
    recordAttempt(res.correct)
  }
}

function revealSolution() {
  revealed.value = true
  recordAttempt(false)
}

function showNextHint() {
  if (hasMoreHints.value) hintsShown.value++
}

function resetStats() {
  attempted.value = 0
  correctCount.value = 0
  streak.value = 0
  bestStreak.value = 0
}

function openInVisualizer() {
  emit('open-in-visualizer', problem.value.visualizerInput)
}

function handleEnter(e: KeyboardEvent) {
  if (e.key !== 'Enter') return
  e.preventDefault()
  if (isCurrentCorrect.value || revealed.value) {
    newProblem()
  } else {
    checkAnswer()
  }
}

function bitMismatchClass(expectedBits: string, actualBits: string, idx: number, isValid: boolean): string {
  if (!isValid || idx >= actualBits.length) return ''
  return expectedBits[idx] !== actualBits[idx] ? 'bit-mismatch' : ''
}
</script>

<template>
  <div class="practice-shell">
    <!-- Controls & Stats Bar -->
    <section class="practice-toolbar">
      <div class="toolbar-row">
        <div class="toolbar-group">
          <span class="toolbar-label">Practice Type</span>
          <div class="segmented" role="tablist" aria-label="Practice type">
            <button
              v-for="m in modes"
              :key="m.id"
              type="button"
              role="tab"
              :aria-selected="mode === m.id"
              class="seg-btn"
              :class="{ active: mode === m.id }"
              @click="mode = m.id"
            >
              {{ m.label }}
            </button>
          </div>
        </div>

        <div class="toolbar-group">
          <span class="toolbar-label">Arithmetic Difficulty</span>
          <div class="segmented" role="tablist" aria-label="Difficulty">
            <button
              v-for="d in difficulties"
              :key="d"
              type="button"
              role="tab"
              :aria-selected="difficulty === d"
              class="seg-btn"
              :class="{ active: difficulty === d }"
              :title="DIFFICULTY_CONFIGS[d].summary"
              @click="difficulty = d"
            >
              {{ DIFFICULTY_CONFIGS[d].label }}
            </button>
          </div>
        </div>

        <label class="special-toggle" title="Include 0, −0, inf, −inf, and NaN occasionally">
          <input v-model="includeSpecial" type="checkbox" />
          <span>Special values (0, ±∞, NaN)</span>
        </label>
      </div>

      <div class="toolbar-meta">
        <span class="difficulty-desc">{{ DIFFICULTY_CONFIGS[difficulty].summary }}</span>
        <div class="stats-bar">
          <span class="stat-pill">
            Score: <strong>{{ correctCount }}/{{ attempted }}</strong>
            <span v-if="accuracyPct !== null" class="stat-muted">({{ accuracyPct }}%)</span>
          </span>
          <span class="stat-pill">
            Streak: <strong>{{ streak }}</strong>
            <span v-if="bestStreak > 1" class="stat-muted">best {{ bestStreak }}</span>
          </span>
          <button
            v-if="attempted > 0"
            type="button"
            class="link-btn"
            @click="resetStats"
          >
            Reset
          </button>
        </div>
      </div>
    </section>

    <!-- Problem Card -->
    <section class="problem-card">
      <div class="problem-header">
        <div>
          <span class="problem-badge">
            {{ problem.kind === 'ieee-to-dec' ? 'IEEE 754 → Decimal' : 'Binary → IEEE 754' }}
          </span>
          <h2 class="problem-title">
            {{
              problem.kind === 'ieee-to-dec'
                ? 'Convert this 32-bit IEEE 754 float to decimal'
                : 'Encode this binary number as 32-bit IEEE 754'
            }}
          </h2>
        </div>

        <div class="problem-header-actions">
          <label
            v-if="problem.kind === 'ieee-to-dec'"
            class="mini-toggle"
          >
            <input v-model="showHexInPrompt" type="checkbox" />
            <span>Show hex</span>
          </label>
          <button type="button" class="action-btn secondary" @click="newProblem">
            New Problem
          </button>
        </div>
      </div>

      <!-- Prompt: IEEE -> Decimal -->
      <div v-if="problem.kind === 'ieee-to-dec'" class="prompt-area">
        <div class="bits-wrapper">
          <div class="bit-labels">
            <div v-for="lbl in bitLabels" :key="lbl" class="bit-label">{{ lbl }}</div>
          </div>

          <div class="bit-display readonly-bits">
            <div class="bit sign-bit">{{ problem.parts.sign }}</div>
            <div
              v-for="(b, idx) in problem.parts.exponentBits"
              :key="'e' + idx"
              class="bit exponent-bit"
            >
              {{ b }}
            </div>
            <div
              v-for="(b, idx) in problem.parts.mantissaBits"
              :key="'m' + idx"
              class="bit mantissa-bit"
              :class="{ 'bit-trailing-zero': problem.parts.special === 'none' && idx >= problem.parts.mantissaShort.length }"
            >
              {{ b }}
            </div>
          </div>

          <div class="bit-brackets">
            <div class="bracket-segment sign" style="width: 3.125%">Sign<br /><small>1 bit</small></div>
            <div class="bracket-segment exponent" style="width: 25%">Exponent<br /><small>8 bits</small></div>
            <div class="bracket-segment mantissa" style="width: 71.875%">Mantissa<br /><small>23 bits</small></div>
          </div>
        </div>

        <div v-if="showHexInPrompt" class="prompt-hex-row">
          <span class="hex-chip">Hex: <code>{{ problem.parts.hex }}</code></span>
          <span class="hex-note">Bias = 127</span>
        </div>
      </div>

      <!-- Prompt: Binary -> IEEE -->
      <div v-else class="prompt-area binary-prompt">
        <div class="binary-prompt-label">Signed Binary Value</div>
        <div class="binary-prompt-value">
          <template v-if="problem.parts.special !== 'none'">
            {{ problem.binaryLiteral }}
          </template>
          <template v-else>
            {{ problem.binaryLiteral }}<span class="radix-sub">2</span>
          </template>
        </div>
        <div class="binary-prompt-sub">
          Encode into Sign (1 bit), Biased Exponent (8 bits, bias 127), and Mantissa (23 bits)
        </div>
      </div>

      <!-- Answer Input: IEEE -> Decimal -->
      <div v-if="problem.kind === 'ieee-to-dec'" class="answer-area">
        <label class="field-label" for="practice-dec-input">
          Decimal Answer <span class="field-hint">(decimals like -6.25, fractions like -25/4, or inf / -inf / nan)</span>
        </label>
        <div class="dec-input-row">
          <input
            id="practice-dec-input"
            ref="decInputEl"
            v-model="decInput"
            type="text"
            inputmode="text"
            autocomplete="off"
            placeholder="e.g., 6.25, -0.375, -3/8"
            @keydown="handleEnter"
          />
          <button type="button" class="action-btn primary" @click="checkAnswer">
            Check Answer
          </button>
          <button
            v-if="hasMoreHints && !showSolution"
            type="button"
            class="action-btn ghost"
            @click="showNextHint"
          >
            Hint ({{ hintsShown }}/{{ allHints.length }})
          </button>
          <button
            v-if="!revealed && !isCurrentCorrect"
            type="button"
            class="action-btn ghost"
            @click="revealSolution"
          >
            Reveal
          </button>
        </div>
      </div>

      <!-- Answer Input: Binary -> IEEE -->
      <div v-else class="answer-area">
        <div class="ieee-fields-grid">
          <div class="ieee-field sign-field">
            <span class="field-label">Sign <small>(1 bit)</small></span>
            <div class="sign-toggle-row">
              <button
                type="button"
                class="sign-choice-btn"
                :class="{ active: signInput === '0' }"
                @click="signInput = '0'"
              >
                0 (+)
              </button>
              <button
                type="button"
                class="sign-choice-btn"
                :class="{ active: signInput === '1' }"
                @click="signInput = '1'"
              >
                1 (−)
              </button>
            </div>
          </div>

          <div class="ieee-field exp-field">
            <label class="field-label" for="practice-exp-input">
              Exponent <small>({{ expInput.length }}/8 bits)</small>
              <span v-if="expPreviewInt" class="exp-live-tag">= {{ expPreviewInt }}</span>
            </label>
            <input
              id="practice-exp-input"
              ref="expInputEl"
              :value="expInput"
              type="text"
              maxlength="8"
              autocomplete="off"
              placeholder="e.g., 10000001"
              @input="onExpInput"
              @keydown="handleEnter"
            />
          </div>

          <div class="ieee-field man-field">
            <label class="field-label" for="practice-man-input">
              Mantissa <small>({{ manInput.length }}/23 bits — right-padded with 0s)</small>
            </label>
            <div class="man-input-row">
              <input
                id="practice-man-input"
                :value="manInput"
                type="text"
                maxlength="23"
                autocomplete="off"
                placeholder="Type leading bits (e.g., 101)"
                @input="onManInput"
                @keydown="handleEnter"
              />
              <button
                type="button"
                class="pad-btn"
                :disabled="mantissaZerosRemaining === 0"
                title="Append 0s to fill all 23 mantissa bits"
                @click="padMantissa"
              >
                Pad {{ mantissaZerosRemaining }}×0
              </button>
            </div>
          </div>
        </div>

        <!-- Live 32-bit preview -->
        <div class="preview-strip-wrap">
          <div class="preview-label">Your 32-bit Preview</div>
          <div class="bits-wrapper compact">
            <div class="bit-display readonly-bits">
              <div class="bit sign-bit">{{ signInput }}</div>
              <div
                v-for="(ch, idx) in previewExponentBits"
                :key="'pe' + idx"
                class="bit exponent-bit"
                :class="{ 'bit-placeholder': ch === '·' }"
              >
                {{ ch }}
              </div>
              <div
                v-for="(item, idx) in previewMantissaBits"
                :key="'pm' + idx"
                class="bit mantissa-bit"
                :class="{ 'bit-placeholder': item.padded }"
              >
                {{ item.char }}
              </div>
            </div>
          </div>
        </div>

        <div class="action-row">
          <button type="button" class="action-btn primary" @click="checkAnswer">
            Check Answer
          </button>
          <button
            v-if="hasMoreHints && !showSolution"
            type="button"
            class="action-btn ghost"
            @click="showNextHint"
          >
            Hint ({{ hintsShown }}/{{ allHints.length }})
          </button>
          <button
            v-if="!revealed && !isCurrentCorrect"
            type="button"
            class="action-btn ghost"
            @click="revealSolution"
          >
            Reveal
          </button>
        </div>
      </div>

      <!-- Progressive Hints -->
      <div v-if="visibleHints.length > 0 && !showSolution" class="hints-box">
        <div class="hints-title">Hints</div>
        <ol class="hints-list">
          <li v-for="(h, i) in visibleHints" :key="i">{{ h }}</li>
        </ol>
      </div>

      <!-- Feedback Banner -->
      <div
        v-if="decResult && problem.kind === 'ieee-to-dec'"
        class="feedback-banner"
        :class="decResult.correct ? 'is-correct' : 'is-wrong'"
      >
        <div class="feedback-main">
          <span class="feedback-icon">{{ decResult.correct ? '✓' : '✕' }}</span>
          <div>
            <div class="feedback-msg">{{ decResult.message }}</div>
            <div v-if="decResult.hint" class="feedback-sub">{{ decResult.hint }}</div>
          </div>
        </div>
        <button
          v-if="decResult.correct"
          type="button"
          class="action-btn primary sm"
          @click="newProblem"
        >
          Next Problem →
        </button>
      </div>

      <div
        v-if="ieeeResult && problem.kind === 'bin-to-ieee'"
        class="feedback-banner"
        :class="ieeeResult.correct ? 'is-correct' : 'is-wrong'"
      >
        <div class="feedback-main">
          <span class="feedback-icon">{{ ieeeResult.correct ? '✓' : '✕' }}</span>
          <div>
            <div class="feedback-msg">{{ ieeeResult.message }}</div>
            <div v-if="ieeeResult.zerosPadded > 0" class="feedback-sub">
              Mantissa auto-padded with {{ ieeeResult.zerosPadded }} trailing zero{{ ieeeResult.zerosPadded === 1 ? '' : 's' }}.
            </div>
          </div>
        </div>
        <button
          v-if="ieeeResult.correct"
          type="button"
          class="action-btn primary sm"
          @click="newProblem"
        >
          Next Problem →
        </button>
      </div>

      <!-- Per-field diff for Binary -> IEEE -->
      <div v-if="ieeeResult && problem.kind === 'bin-to-ieee'" class="field-diff-grid">
        <div class="diff-card" :class="ieeeResult.sign.correct ? 'ok' : 'bad'">
          <div class="diff-head">
            <span>Sign (1 bit)</span>
            <span class="diff-status">{{ ieeeResult.sign.correct ? 'Correct' : 'Wrong' }}</span>
          </div>
          <div class="diff-body">
            <div>Yours: <code>{{ ieeeResult.sign.actual }}</code></div>
            <div v-if="!ieeeResult.sign.correct">Expected: <code>{{ ieeeResult.sign.expected }}</code></div>
            <div v-if="ieeeResult.sign.note" class="diff-note">{{ ieeeResult.sign.note }}</div>
          </div>
        </div>

        <div class="diff-card" :class="ieeeResult.exponent.correct ? 'ok' : 'bad'">
          <div class="diff-head">
            <span>Exponent (8 bits)</span>
            <span class="diff-status">{{ ieeeResult.exponent.correct ? 'Correct' : 'Wrong' }}</span>
          </div>
          <div class="diff-body">
            <div>
              Yours:
              <code class="bit-string">
                <template v-if="/^[01]{8}$/.test(ieeeResult.exponent.actual)">
                  <span
                    v-for="(ch, i) in ieeeResult.exponent.actual"
                    :key="i"
                    :class="bitMismatchClass(problem.parts.exponentBits, ieeeResult.exponent.actual, i, true)"
                  >{{ ch }}</span>
                </template>
                <template v-else>{{ ieeeResult.exponent.actual }}</template>
              </code>
            </div>
            <div v-if="!ieeeResult.exponent.correct">
              Expected: <code>{{ ieeeResult.exponent.expected }}</code>
            </div>
            <div v-if="ieeeResult.exponent.note" class="diff-note">{{ ieeeResult.exponent.note }}</div>
          </div>
        </div>

        <div class="diff-card" :class="ieeeResult.mantissa.correct ? 'ok' : 'bad'">
          <div class="diff-head">
            <span>Mantissa (23 bits)</span>
            <span class="diff-status">{{ ieeeResult.mantissa.correct ? 'Correct' : 'Wrong' }}</span>
          </div>
          <div class="diff-body">
            <div>
              Yours:
              <code class="bit-string wrap">
                <template v-if="/^[01]{23}$/.test(ieeeResult.paddedMantissa) && problem.parts.special !== 'nan'">
                  <span
                    v-for="(ch, i) in ieeeResult.paddedMantissa"
                    :key="i"
                    :class="bitMismatchClass(problem.parts.mantissaBits, ieeeResult.paddedMantissa, i, true)"
                  >{{ ch }}</span>
                </template>
                <template v-else>{{ ieeeResult.paddedMantissa || '(empty)' }}</template>
              </code>
            </div>
            <div v-if="!ieeeResult.mantissa.correct">
              Expected: <code class="bit-string wrap">{{ ieeeResult.mantissa.expected }}</code>
            </div>
            <div v-if="ieeeResult.mantissa.note" class="diff-note">{{ ieeeResult.mantissa.note }}</div>
          </div>
        </div>
      </div>

      <!-- Worked Solution -->
      <div v-if="showSolution" class="solution-box">
        <div class="solution-header">
          <h3>Worked Solution</h3>
          <div class="solution-actions">
            <button type="button" class="action-btn secondary sm" @click="openInVisualizer">
              Open in Visualizer →
            </button>
            <button
              v-if="revealed && !isCurrentCorrect"
              type="button"
              class="action-btn primary sm"
              @click="newProblem"
            >
              Next Problem →
            </button>
          </div>
        </div>

        <!-- Special values solution -->
        <div v-if="problem.parts.special !== 'none'" class="solution-steps">
          <div class="sol-step">
            <span class="sol-num">1</span>
            <div>
              <strong>Sign:</strong> bit <code>{{ problem.parts.sign }}</code> →
              {{ problem.parts.sign === 0 ? 'Positive (+)' : 'Negative (−)' }}
            </div>
          </div>
          <div class="sol-step">
            <span class="sol-num">2</span>
            <div>
              <strong>Exponent:</strong> <code>{{ problem.parts.exponentBits }}</code> ({{ problem.parts.exponent }}) — reserved special exponent.
            </div>
          </div>
          <div class="sol-step">
            <span class="sol-num">3</span>
            <div>
              <strong>Mantissa:</strong> <code>{{ problem.parts.mantissaBits }}</code>
              → <strong>{{ problem.decimalString }}</strong>
            </div>
          </div>
          <div class="sol-step">
            <span class="sol-num">4</span>
            <div>
              <strong>Hex:</strong> <code>{{ problem.parts.hex }}</code>
            </div>
          </div>
        </div>

        <!-- Normal number solution -->
        <div v-else class="solution-steps">
          <template v-if="problem.kind === 'ieee-to-dec'">
            <div class="sol-step">
              <span class="sol-num">1</span>
              <div>
                <strong>Sign:</strong> bit <code>{{ problem.parts.sign }}</code> →
                {{ problem.parts.sign === 0 ? 'positive (+)' : 'negative (−)' }}
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">2</span>
              <div>
                <strong>Exponent:</strong> <code>{{ problem.parts.exponentBits }}</code> =
                <code>{{ problem.parts.exponent }}</code> → actual exponent
                <code>k = {{ problem.parts.exponent }} − 127 = {{ problem.parts.actualExponent }}</code>
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">3</span>
              <div>
                <strong>Significand:</strong> implied <code>1.</code> + mantissa
                <code>{{ problem.parts.mantissaShort || '0' }}</code>
                → <code>{{ problem.normalizedDisplay }}</code>
                (= <code>{{ problem.binaryLiteral }}</code> in binary)
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">4</span>
              <div>
                <strong>Add powers of 2:</strong>
                <span class="terms-inline">
                  <template v-if="problem.parts.sign === 1">−(</template>{{ problem.terms.map((t) => t.label).join(' + ') }}<template v-if="problem.parts.sign === 1">)</template>
                </span>
                → <strong>{{ problem.decimalString }}</strong>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="sol-step">
              <span class="sol-num">1</span>
              <div>
                <strong>Normalize:</strong> <code>{{ problem.binaryLiteral }}</code> =
                <code>{{ problem.normalizedDisplay }}</code>
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">2</span>
              <div>
                <strong>Sign bit:</strong> <code>{{ problem.parts.sign }}</code>
                ({{ problem.parts.sign === 0 ? 'positive' : 'negative' }})
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">3</span>
              <div>
                <strong>Biased Exponent:</strong>
                <code>{{ problem.parts.actualExponent }} + 127 = {{ problem.parts.exponent }}</code>
                = <code>{{ problem.parts.exponentBits }}</code>
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">4</span>
              <div>
                <strong>Mantissa (23 bits):</strong> take bits after <code>1.</code>
                (<code>{{ problem.parts.mantissaShort || '0' }}</code>) and pad with trailing 0s →
                <code class="bit-string wrap">{{ problem.parts.mantissaBits }}</code>
              </div>
            </div>
            <div class="sol-step">
              <span class="sol-num">5</span>
              <div>
                <strong>Result:</strong> <code>{{ problem.parts.hex }}</code>
                (decimal <strong>{{ problem.decimalString }}</strong>)
              </div>
            </div>
          </template>
        </div>
      </div>
    </section>
  </div>
</template>
