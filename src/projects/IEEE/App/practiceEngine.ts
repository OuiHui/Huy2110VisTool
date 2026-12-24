export type PracticeMode = 'ieee-to-dec' | 'bin-to-ieee' | 'mixed'
export type QuestionKind = 'ieee-to-dec' | 'bin-to-ieee'
export type Difficulty = 'easy' | 'medium' | 'hard'
export type SpecialKind = 'none' | 'pos-zero' | 'neg-zero' | 'pos-inf' | 'neg-inf' | 'nan'

export interface IeeeParts {
  bits: number // unsigned 32-bit int
  hex: string // e.g. "0x40C80000"
  sign: 0 | 1
  exponent: number // biased 0..255
  exponentBits: string // 8 chars
  actualExponent: number // unbiased (exponent - 127, or -126 for subnormal)
  mantissa: number // 23-bit unsigned int
  mantissaBits: string // 23 chars
  mantissaShort: string // trimmed trailing zeros, at least ""
  special: SpecialKind
}

export interface PowerTerm {
  power: number
  value: number
  label: string // e.g. "2^2 = 4" or "2^-2 = 0.25"
}

export interface PracticeProblem {
  id: number
  kind: QuestionKind
  difficulty: Difficulty
  parts: IeeeParts
  binaryLiteral: string // e.g. "-110.01", "0.011", "inf", "nan"
  normalizedDisplay: string // e.g. "-1.1001 × 2^2"
  normalizedFraction: string // e.g. "1001" (bits after "1.")
  decimalValue: number
  decimalString: string // exact readable decimal, e.g. "-6.25"
  terms: PowerTerm[]
  visualizerInput: string // string that loads cleanly in the IEEE Visualizer
}

export interface FieldCheck {
  correct: boolean
  expected: string
  actual: string
  note?: string
}

export interface DecimalCheckResult {
  correct: boolean
  parsedLabel: string
  message: string
  hint?: string
}

export interface IeeeCheckResult {
  correct: boolean
  sign: FieldCheck
  exponent: FieldCheck
  mantissa: FieldCheck
  paddedMantissa: string
  zerosPadded: number
  message: string
}

export interface DifficultyConfig {
  label: string
  summary: string
  minExp: number
  maxExp: number
  minBitPower: number // lowest nonzero power of 2 allowed
  maxTailLen: number // max index of last 1 bit after the leading 1.
  maxExtraOnes: number // max number of additional 1 bits after leading 1
}

export const DIFFICULTY_CONFIGS: Record<Difficulty, DifficultyConfig> = {
  easy: {
    label: 'Easy',
    summary: 'Halves & quarters only, small exponents (−1 to 3)',
    minExp: -1,
    maxExp: 3,
    minBitPower: -2,
    maxTailLen: 2,
    maxExtraOnes: 2,
  },
  medium: {
    label: 'Medium',
    summary: 'Down to eighths (.125), exponents (−3 to 5)',
    minExp: -3,
    maxExp: 5,
    minBitPower: -3,
    maxTailLen: 3,
    maxExtraOnes: 2,
  },
  hard: {
    label: 'Hard',
    summary: 'Down to sixteenths (.0625), exponents (−4 to 6)',
    minExp: -4,
    maxExp: 6,
    minBitPower: -4,
    maxTailLen: 4,
    maxExtraOnes: 3,
  },
}

let nextProblemId = 1

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

export function bitsToHex(bits: number): string {
  return '0x' + (bits >>> 0).toString(16).toUpperCase().padStart(8, '0')
}

export function partsFromBits(rawBits: number): IeeeParts {
  const bits = rawBits >>> 0
  const sign = ((bits >>> 31) & 1) as 0 | 1
  const exponent = (bits >>> 23) & 0xff
  const mantissa = bits & 0x7fffff
  const exponentBits = exponent.toString(2).padStart(8, '0')
  const mantissaBits = mantissa.toString(2).padStart(23, '0')
  const mantissaShort = mantissaBits.replace(/0+$/, '')

  let special: SpecialKind = 'none'
  if (exponent === 0xff) {
    special = mantissa === 0 ? (sign === 0 ? 'pos-inf' : 'neg-inf') : 'nan'
  } else if (exponent === 0 && mantissa === 0) {
    special = sign === 0 ? 'pos-zero' : 'neg-zero'
  }

  const actualExponent = exponent === 0 ? -126 : exponent - 127

  return {
    bits,
    hex: bitsToHex(bits),
    sign,
    exponent,
    exponentBits,
    actualExponent,
    mantissa,
    mantissaBits,
    mantissaShort,
    special,
  }
}

export function partsFromFields(sign: 0 | 1, exponent: number, mantissa: number): IeeeParts {
  const bits = (((sign & 1) << 31) | ((exponent & 0xff) << 23) | (mantissa & 0x7fffff)) >>> 0
  return partsFromBits(bits)
}

export function formatPowerValue(power: number): string {
  const v = Math.pow(2, power)
  return formatExactNumber(v)
}

export function formatExactNumber(num: number): string {
  if (Number.isNaN(num)) return 'NaN'
  if (!Number.isFinite(num)) return num > 0 ? 'Infinity' : '-Infinity'
  if (Object.is(num, -0)) return '-0'
  if (num === 0) return '0'
  // All generated dyadic rationals have minBitPower >= -4 and maxExp <= 6,
  // so JS Number.prototype.toString() emits exact non-scientific decimals.
  const absStr = Math.abs(num).toString()
  return num < 0 ? '-' + absStr : absStr
}

function buildBinaryLiteral(sign: 0 | 1, actualExp: number, tail: string): string {
  const prefix = sign === 1 ? '-' : ''
  const trimmedTail = tail.replace(/0+$/, '')
  const sig = '1' + trimmedTail

  if (actualExp >= 0) {
    if (actualExp >= sig.length - 1) {
      const zeros = '0'.repeat(actualExp - (sig.length - 1))
      return prefix + sig + zeros
    }
    const intPart = sig.slice(0, actualExp + 1)
    const fracPart = sig.slice(actualExp + 1).replace(/0+$/, '')
    return prefix + intPart + (fracPart ? '.' + fracPart : '')
  }

  const leadingZeros = '0'.repeat(-actualExp - 1)
  const fracPart = (leadingZeros + sig).replace(/0+$/, '')
  return prefix + '0.' + fracPart
}

function buildPowerTerms(actualExp: number, tail: string): PowerTerm[] {
  const terms: PowerTerm[] = []
  const sig = '1' + tail.replace(/0+$/, '')
  for (let i = 0; i < sig.length; i++) {
    if (sig[i] === '1') {
      const power = actualExp - i
      const value = Math.pow(2, power)
      const valStr = formatPowerValue(power)
      terms.push({
        power,
        value,
        label: `2^${power} = ${valStr}`,
      })
    }
  }
  return terms
}

function buildSpecialProblem(kind: QuestionKind, difficulty: Difficulty, special: SpecialKind): PracticeProblem {
  const id = nextProblemId++
  let parts: IeeeParts
  let binaryLiteral: string
  let decimalValue: number
  let decimalString: string
  let visualizerInput: string

  if (special === 'pos-zero') {
    parts = partsFromFields(0, 0, 0)
    binaryLiteral = '0'
    decimalValue = 0
    decimalString = '0'
    visualizerInput = '0'
  } else if (special === 'neg-zero') {
    parts = partsFromFields(1, 0, 0)
    binaryLiteral = '-0'
    decimalValue = -0
    decimalString = '-0'
    visualizerInput = '-0'
  } else if (special === 'pos-inf') {
    parts = partsFromFields(0, 0xff, 0)
    binaryLiteral = 'inf'
    decimalValue = Infinity
    decimalString = 'inf'
    visualizerInput = 'inf'
  } else if (special === 'neg-inf') {
    parts = partsFromFields(1, 0xff, 0)
    binaryLiteral = '-inf'
    decimalValue = -Infinity
    decimalString = '-inf'
    visualizerInput = '-inf'
  } else {
    // Canonical quiet NaN
    parts = partsFromFields(0, 0xff, 0x400000)
    binaryLiteral = 'nan'
    decimalValue = NaN
    decimalString = 'nan'
    visualizerInput = 'nan'
  }

  return {
    id,
    kind,
    difficulty,
    parts,
    binaryLiteral,
    normalizedDisplay: 'Special value',
    normalizedFraction: '',
    decimalValue,
    decimalString,
    terms: [],
    visualizerInput,
  }
}

interface NormalCandidate {
  sign: 0 | 1
  actualExp: number
  tail: string // trimmed trailing zeros, e.g. "", "1", "01", "101"
}

function generateNormalCandidate(difficulty: Difficulty): NormalCandidate {
  const cfg = DIFFICULTY_CONFIGS[difficulty]
  const sign: 0 | 1 = Math.random() < 0.45 ? 1 : 0
  const actualExp = randInt(cfg.minExp, cfg.maxExp)

  // Keep the lowest nonzero bit power >= cfg.minBitPower so decimals stay clean
  const maxAllowedTailLen = Math.max(0, Math.min(cfg.maxTailLen, actualExp - cfg.minBitPower))

  // Choose tail length, gently favoring non-empty tails so problems aren't all powers of 2
  let tailLen = 0
  if (maxAllowedTailLen > 0) {
    const roll = Math.random()
    if (difficulty === 'easy' && roll < 0.2) {
      tailLen = 0
    } else if (roll < 0.1) {
      tailLen = 0
    } else {
      tailLen = randInt(1, maxAllowedTailLen)
    }
  }

  let tail = ''
  if (tailLen > 0) {
    const positions = Array.from({ length: tailLen }, (_, i) => i)
    // Last bit must be '1' so the tail length is exact (no trailing zeros)
    const chosen = new Set<number>([tailLen - 1])
    const remainingSlots = positions.slice(0, -1)
    const maxAdditional = Math.max(0, cfg.maxExtraOnes - 1)
    if (remainingSlots.length > 0 && maxAdditional > 0) {
      const targetAdditional = randInt(0, Math.min(maxAdditional, remainingSlots.length))
      const shuffled = [...remainingSlots].sort(() => Math.random() - 0.5)
      for (let i = 0; i < targetAdditional; i++) {
        chosen.add(shuffled[i])
      }
    }
    tail = positions.map((i) => (chosen.has(i) ? '1' : '0')).join('')
  }

  return { sign, actualExp, tail }
}

export function generateProblem(
  mode: PracticeMode,
  difficulty: Difficulty,
  includeSpecial: boolean,
  previousBits?: number
): PracticeProblem {
  const kind: QuestionKind =
    mode === 'mixed' ? (Math.random() < 0.5 ? 'ieee-to-dec' : 'bin-to-ieee') : mode

  // Optional special values (~15% chance when toggled on)
  if (includeSpecial && Math.random() < 0.15) {
    const specials: SpecialKind[] = ['pos-zero', 'neg-zero', 'pos-inf', 'neg-inf', 'nan']
    // Pick one different from previous if possible
    const options = specials.filter((s) => {
      if (previousBits === undefined) return true
      const p = buildSpecialProblem(kind, difficulty, s)
      return p.parts.bits !== previousBits
    })
    return buildSpecialProblem(kind, difficulty, pickRandom(options.length ? options : specials))
  }

  let candidate = generateNormalCandidate(difficulty)
  for (let attempt = 0; attempt < 20; attempt++) {
    const biased = candidate.actualExp + 127
    const mantissaBits = candidate.tail.padEnd(23, '0')
    const mantissa = parseInt(mantissaBits, 2)
    const parts = partsFromFields(candidate.sign, biased, mantissa)
    if (previousBits === undefined || parts.bits !== previousBits) {
      const terms = buildPowerTerms(candidate.actualExp, candidate.tail)
      const mag = terms.reduce((acc, t) => acc + t.value, 0)
      const decimalValue = candidate.sign === 1 ? -mag : mag
      const decimalString = formatExactNumber(decimalValue)
      const binaryLiteral = buildBinaryLiteral(candidate.sign, candidate.actualExp, candidate.tail)
      const normalizedSign = candidate.sign === 1 ? '-' : ''
      const normalizedDisplay = `${normalizedSign}1.${candidate.tail || '0'} × 2^${candidate.actualExp}`
      const visualizerInput = binaryLiteral.startsWith('-') ? binaryLiteral : '+' + binaryLiteral

      return {
        id: nextProblemId++,
        kind,
        difficulty,
        parts,
        binaryLiteral,
        normalizedDisplay,
        normalizedFraction: candidate.tail,
        decimalValue,
        decimalString,
        terms,
        visualizerInput,
      }
    }
    candidate = generateNormalCandidate(difficulty)
  }

  // Fallback (guaranteed distinct rarely needed)
  const biased = candidate.actualExp + 127
  const mantissa = parseInt(candidate.tail.padEnd(23, '0'), 2)
  const parts = partsFromFields(candidate.sign, biased, mantissa)
  const terms = buildPowerTerms(candidate.actualExp, candidate.tail)
  const mag = terms.reduce((acc, t) => acc + t.value, 0)
  const decimalValue = candidate.sign === 1 ? -mag : mag
  const binaryLiteral = buildBinaryLiteral(candidate.sign, candidate.actualExp, candidate.tail)
  const normalizedSign = candidate.sign === 1 ? '-' : ''

  return {
    id: nextProblemId++,
    kind,
    difficulty,
    parts,
    binaryLiteral,
    normalizedDisplay: `${normalizedSign}1.${candidate.tail || '0'} × 2^${candidate.actualExp}`,
    normalizedFraction: candidate.tail,
    decimalValue,
    decimalString: formatExactNumber(decimalValue),
    terms,
    visualizerInput: binaryLiteral.startsWith('-') ? binaryLiteral : '+' + binaryLiteral,
  }
}

export function parseDecimalAnswer(raw: string): { valid: boolean; value: number; isNegZero: boolean; isSpecial: SpecialKind } {
  const s = raw.trim().toLowerCase().replace(/,/g, '')
  if (!s) return { valid: false, value: NaN, isNegZero: false, isSpecial: 'none' }

  if (s === 'nan') return { valid: true, value: NaN, isNegZero: false, isSpecial: 'nan' }
  if (s === 'inf' || s === '+inf' || s === 'infinity' || s === '+infinity') {
    return { valid: true, value: Infinity, isNegZero: false, isSpecial: 'pos-inf' }
  }
  if (s === '-inf' || s === '-infinity') {
    return { valid: true, value: -Infinity, isNegZero: false, isSpecial: 'neg-inf' }
  }

  // Allow simple fraction e.g. -13/4 or 3 / 8
  const fracMatch = s.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/)
  if (fracMatch) {
    const num = Number(fracMatch[1])
    const den = Number(fracMatch[2])
    if (den === 0 || !Number.isFinite(num) || !Number.isFinite(den)) {
      return { valid: false, value: NaN, isNegZero: false, isSpecial: 'none' }
    }
    const val = num / den
    const isNegZero = val === 0 && s.startsWith('-')
    return {
      valid: true,
      value: isNegZero ? -0 : val,
      isNegZero,
      isSpecial: val === 0 ? (isNegZero ? 'neg-zero' : 'pos-zero') : 'none',
    }
  }

  // Standard decimal number (including optional sign and leading dot like .5)
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s)) {
    const val = Number(s)
    if (!Number.isFinite(val)) {
      return { valid: false, value: NaN, isNegZero: false, isSpecial: 'none' }
    }
    const isNegZero = val === 0 && s.startsWith('-')
    return {
      valid: true,
      value: isNegZero ? -0 : val,
      isNegZero,
      isSpecial: val === 0 ? (isNegZero ? 'neg-zero' : 'pos-zero') : 'none',
    }
  }

  return { valid: false, value: NaN, isNegZero: false, isSpecial: 'none' }
}

export function checkDecimalAnswer(problem: PracticeProblem, raw: string): DecimalCheckResult {
  const parsed = parseDecimalAnswer(raw)
  if (!parsed.valid) {
    return {
      correct: false,
      parsedLabel: raw.trim() || '(empty)',
      message: 'Enter a decimal (e.g. -6.25), fraction (e.g. -25/4), or special value (inf, -inf, nan).',
    }
  }

  const sp = problem.parts.special
  if (sp === 'nan') {
    const ok = parsed.isSpecial === 'nan'
    return {
      correct: ok,
      parsedLabel: raw.trim(),
      message: ok
        ? 'Correct! All-1s exponent with a nonzero mantissa represents NaN.'
        : 'Not quite — check the exponent and mantissa for special IEEE 754 values.',
    }
  }

  if (sp === 'pos-inf' || sp === 'neg-inf') {
    const ok = parsed.isSpecial === sp
    let hint: string | undefined
    if (parsed.isSpecial === 'pos-inf' || parsed.isSpecial === 'neg-inf') {
      hint = 'Right magnitude, wrong sign bit.'
    }
    return {
      correct: ok,
      parsedLabel: raw.trim(),
      message: ok
        ? `Correct! That bit pattern represents ${problem.decimalString}.`
        : 'Not quite — all-1s exponent with all-0s mantissa is Infinity.',
      hint,
    }
  }

  if (sp === 'pos-zero' || sp === 'neg-zero') {
    const ok = parsed.isSpecial === sp
    let hint: string | undefined
    if (!ok && parsed.value === 0) {
      hint =
        sp === 'neg-zero'
          ? 'The sign bit is 1, so this is negative zero (-0).'
          : 'The sign bit is 0, so this is positive zero (0).'
    }
    return {
      correct: ok,
      parsedLabel: raw.trim(),
      message: ok
        ? `Correct! That bit pattern represents ${problem.decimalString}.`
        : 'Not quite — all-0s exponent and mantissa represent zero.',
      hint,
    }
  }

  // Normal number comparison (exact dyadic rationals)
  const diff = Math.abs(parsed.value - problem.decimalValue)
  if (diff < 1e-12) {
    return {
      correct: true,
      parsedLabel: raw.trim(),
      message: `Exact match! ${problem.decimalString}`,
    }
  }

  let hint: string | undefined
  if (Math.abs(parsed.value + problem.decimalValue) < 1e-12) {
    hint = `Magnitude is right, but check the sign bit (${problem.parts.sign} = ${problem.parts.sign === 0 ? '+' : '−'}).`
  } else if (problem.decimalValue !== 0) {
    const ratio = parsed.value / problem.decimalValue
    if (Math.abs(ratio - 2) < 1e-12 || Math.abs(ratio - 0.5) < 1e-12) {
      hint = 'You are off by a factor of 2 — double-check the exponent (biased − 127).'
    }
  }

  return {
    correct: false,
    parsedLabel: raw.trim(),
    message: `Not quite — expected ${problem.decimalString}.`,
    hint,
  }
}

export function checkIeeeAnswer(
  problem: PracticeProblem,
  signInput: '0' | '1',
  exponentRaw: string,
  mantissaRaw: string
): IeeeCheckResult {
  const expected = problem.parts
  const expClean = exponentRaw.trim().replace(/\s+/g, '')
  const manClean = mantissaRaw.trim().replace(/\s+/g, '')

  const expValid = /^[01]{8}$/.test(expClean)
  const manValid = /^[01]{0,23}$/.test(manClean)

  const signOk = signInput === String(expected.sign)
  const signField: FieldCheck = {
    correct: signOk,
    expected: String(expected.sign),
    actual: signInput,
    note: signOk
      ? undefined
      : expected.sign === 0
        ? 'Positive values use sign bit 0.'
        : 'Negative values use sign bit 1.',
  }

  let expField: FieldCheck
  if (!expValid) {
    expField = {
      correct: false,
      expected: expected.exponentBits,
      actual: expClean || '(empty)',
      note: 'Exponent must be exactly 8 binary bits (0s and 1s).',
    }
  } else {
    const expOk = expClean === expected.exponentBits
    let expNote: string | undefined
    if (!expOk && expected.special === 'none') {
      const enteredBiased = parseInt(expClean, 2)
      if (enteredBiased === expected.actualExponent) {
        expNote = 'Looks like the unbiased exponent — remember to add 127.'
      } else if (enteredBiased === 127 - expected.actualExponent) {
        expNote = 'Biased exponent is actual + 127, not 127 − actual.'
      } else if (Math.abs(enteredBiased - expected.exponent) === 1) {
        expNote = `Off by 1 (${enteredBiased} vs ${expected.exponent}) — double-check your shift count.`
      } else {
        expNote = `You entered ${enteredBiased}; expected ${expected.exponent} (k = ${expected.actualExponent}, + 127).`
      }
    } else if (!expOk && (expected.special === 'pos-inf' || expected.special === 'neg-inf' || expected.special === 'nan')) {
      expNote = 'Infinity and NaN use exponent 11111111 (255).'
    } else if (!expOk) {
      expNote = 'Zero uses exponent 00000000 (0).'
    }
    expField = {
      correct: expOk,
      expected: expected.exponentBits,
      actual: expClean,
      note: expNote,
    }
  }

  const paddedMantissa = manValid ? manClean.padEnd(23, '0') : manClean
  const zerosPadded = manValid ? 23 - manClean.length : 0

  let manField: FieldCheck
  if (!manValid) {
    manField = {
      correct: false,
      expected: expected.mantissaBits,
      actual: manClean,
      note: 'Mantissa must contain only 0s and 1s (up to 23 bits).',
    }
  } else if (expected.special === 'nan') {
    const manOk = /[1]/.test(paddedMantissa)
    manField = {
      correct: manOk,
      expected: 'any nonzero (e.g. 1000...)',
      actual: paddedMantissa,
      note: manOk ? 'Any nonzero mantissa with exponent 255 is valid NaN!' : 'NaN requires at least one 1 bit in the mantissa.',
    }
  } else {
    const manOk = paddedMantissa === expected.mantissaBits
    let manNote: string | undefined
    if (!manOk && expected.special === 'none') {
      const withLeadingOne = ('1' + expected.mantissaBits).slice(0, 23)
      if (paddedMantissa === withLeadingOne) {
        manNote = 'Remember the leading 1 in 1.xxx is implicit and NOT stored in the mantissa.'
      } else if (expected.mantissaBits.startsWith('0') && paddedMantissa === expected.mantissaBits.slice(1) + '0') {
        manNote = 'Keep any leading 0s right after the decimal point in 1.xxx.'
      }
    }
    manField = {
      correct: manOk,
      expected: expected.mantissaBits,
      actual: paddedMantissa,
      note: manNote,
    }
  }

  const allOk = signField.correct && expField.correct && manField.correct
  let message = 'All 32 bits are correct!'
  if (!allOk) {
    const wrong: string[] = []
    if (!signField.correct) wrong.push('Sign')
    if (!expField.correct) wrong.push('Exponent')
    if (!manField.correct) wrong.push('Mantissa')
    message = `Check ${wrong.join(', ')} and compare with the steps below.`
  }

  return {
    correct: allOk,
    sign: signField,
    exponent: expField,
    mantissa: manField,
    paddedMantissa,
    zerosPadded,
    message,
  }
}

export function getHints(problem: PracticeProblem): string[] {
  const { parts } = problem
  if (parts.special === 'nan') {
    return problem.kind === 'ieee-to-dec'
      ? ['Look at the 8 exponent bits: all 1s (255) means a special value.', 'The mantissa is nonzero, so it is not Infinity.']
      : ['NaN uses an all-1s exponent (11111111).', 'Put at least one 1 bit anywhere in the mantissa.']
  }
  if (parts.special === 'pos-inf' || parts.special === 'neg-inf') {
    return problem.kind === 'ieee-to-dec'
      ? [`Sign bit is ${parts.sign} (${parts.sign === 0 ? '+' : '−'}).`, 'Exponent is all 1s (255) and mantissa is all 0s.']
      : [`Sign bit is ${parts.sign}.`, 'Infinity uses exponent 11111111 (255) and an all-0s mantissa.']
  }
  if (parts.special === 'pos-zero' || parts.special === 'neg-zero') {
    return problem.kind === 'ieee-to-dec'
      ? [`Sign bit is ${parts.sign} (${parts.sign === 0 ? '+' : '−'}).`, 'Both exponent and mantissa are all 0s.']
      : [`Sign bit is ${parts.sign}.`, 'Zero uses exponent 00000000 and an all-0s mantissa.']
  }

  if (problem.kind === 'ieee-to-dec') {
    return [
      `Sign bit is ${parts.sign} (${parts.sign === 0 ? 'positive +' : 'negative −'}).`,
      `Exponent field ${parts.exponentBits} = ${parts.exponent} → actual exponent k = ${parts.exponent} − 127 = ${parts.actualExponent}.`,
      `Significant bits are 1.${parts.mantissaShort || '0'} (all remaining bits are 0), so value = ${problem.normalizedDisplay}.`,
    ]
  }

  const shiftDesc =
    parts.actualExponent > 0
      ? `left ${parts.actualExponent} place${parts.actualExponent === 1 ? '' : 's'}`
      : parts.actualExponent < 0
        ? `right ${-parts.actualExponent} place${parts.actualExponent === -1 ? '' : 's'}`
        : '0 places'

  return [
    `Normalize ${problem.binaryLiteral} by moving the binary point ${shiftDesc}: ${problem.normalizedDisplay}.`,
    `Biased exponent = k + 127 = ${parts.actualExponent} + 127 = ${parts.exponent} = ${parts.exponentBits} in binary.`,
    `Drop the implied leading 1. The mantissa starts with "${parts.mantissaShort || '0'}" (remaining bits are 0).`,
  ]
}
