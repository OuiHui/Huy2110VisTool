const GRAY_TO_POS = { '00': 0, '01': 1, '11': 2, '10': 3 }
const VAR_NAMES = ['A', 'B', 'C', 'D']

export function isPowerOfTwo(n) {
  return n > 0 && (n & (n - 1)) === 0
}

function isContiguous(sortedArr) {
  for (let i = 1; i < sortedArr.length; i++) {
    if (sortedArr[i] !== sortedArr[i - 1] + 1) return false
  }
  return true
}

export function termToCoord(term, variables) {
  if (variables === 2) {
    return { r: parseInt(term[0], 10), c: parseInt(term[1], 10) }
  }
  if (variables === 3) {
    return { r: parseInt(term[0], 10), c: GRAY_TO_POS[term[1] + term[2]] }
  }
  return {
    r: GRAY_TO_POS[term[0] + term[1]],
    c: GRAY_TO_POS[term[2] + term[3]],
  }
}

export function getRectTerms(startTerm, endTerm, variables) {
  const numRows = variables === 4 ? 4 : 2
  const numCols = variables === 2 ? 2 : 4
  const a = termToCoord(startTerm, variables)
  const b = termToCoord(endTerm, variables)
  const minR = Math.min(a.r, b.r)
  const maxR = Math.max(a.r, b.r)
  const minC = Math.min(a.c, b.c)
  const maxC = Math.max(a.c, b.c)

  const gray = ['00', '01', '11', '10']
  const terms = []
  for (let r = minR; r <= maxR && r < numRows; r++) {
    for (let c = minC; c <= maxC && c < numCols; c++) {
      if (variables === 2) terms.push(`${r}${c}`)
      else if (variables === 3) terms.push(`${r}${gray[c]}`)
      else terms.push(`${gray[r]}${gray[c]}`)
    }
  }
  return terms
}

export function getConstantBitsCount(terms, variables) {
  if (terms.length === 0) return 0
  let count = 0
  for (let i = 0; i < variables; i++) {
    const bit = terms[0][i]
    if (terms.every((t) => t[i] === bit)) count++
  }
  return count
}

export function isValidSubcube(terms, variables) {
  if (!terms || terms.length === 0) return false
  const unique = [...new Set(terms)]
  if (unique.length !== terms.length) return false
  if (!isPowerOfTwo(unique.length)) return false
  if (unique.some((t) => t.length !== variables)) return false
  const requiredConstants = variables - Math.log2(unique.length)
  return getConstantBitsCount(unique, variables) === requiredConstants
}

export function groupWrapsAround(terms, variables) {
  const numRows = variables === 4 ? 4 : 2
  const numCols = variables === 2 ? 2 : 4
  const coords = terms.map((t) => termToCoord(t, variables))
  const rows = [...new Set(coords.map((c) => c.r))].sort((a, b) => a - b)
  const cols = [...new Set(coords.map((c) => c.c))].sort((a, b) => a - b)
  const rowWrap = rows.includes(0) && rows.includes(numRows - 1) && !isContiguous(rows)
  const colWrap = cols.includes(0) && cols.includes(numCols - 1) && !isContiguous(cols)
  return {
    rowWrap,
    colWrap,
    wraps: rowWrap || colWrap,
  }
}

export function termsToExpression(terms, variables) {
  if (!terms || terms.length === 0) return ''
  const constants = []
  for (let i = 0; i < variables; i++) {
    const bit = terms[0][i]
    if (terms.every((t) => t[i] === bit)) {
      constants.push(bit === '1' ? VAR_NAMES[i] : `${VAR_NAMES[i]}'`)
    }
  }
  return constants.length === 0 ? '1' : constants.join('')
}

/**
 * Exhaustively finds all prime implicants for 2–4 variables using ternary cubes
 * (at most 3^4 = 81 cubes total, so this is exact and instantaneous).
 */
export function findAllPrimeImplicants(kmap, variables) {
  const validCubes = []
  const pattern = new Array(variables)

  const enumerate = (idx) => {
    if (idx === variables) {
      const terms = []
      const expand = (bIdx, cur) => {
        if (bIdx === variables) {
          terms.push(cur)
          return
        }
        if (pattern[bIdx] === '-') {
          expand(bIdx + 1, cur + '0')
          expand(bIdx + 1, cur + '1')
        } else {
          expand(bIdx + 1, cur + pattern[bIdx])
        }
      }
      expand(0, '')

      const hasZero = terms.some((t) => (kmap[t] || '0') === '0')
      const hasOne = terms.some((t) => kmap[t] === '1')
      if (!hasZero && hasOne) {
        const sorted = [...terms].sort()
        validCubes.push({
          terms: sorted,
          termSet: new Set(sorted),
          size: sorted.length,
          expression: termsToExpression(sorted, variables),
          wrap: groupWrapsAround(sorted, variables),
        })
      }
      return
    }
    for (const ch of ['0', '1', '-']) {
      pattern[idx] = ch
      enumerate(idx + 1)
    }
  }

  enumerate(0)

  return validCubes.filter(
    (cube) =>
      !validCubes.some(
        (other) => other.size > cube.size && cube.terms.every((t) => other.termSet.has(t))
      )
  )
}

export function validateUserGroups(userGroups, kmap, variables, optimalGroups = []) {
  const numCells = Math.pow(2, variables)
  const ones = []
  for (let i = 0; i < numCells; i++) {
    const bin = i.toString(2).padStart(variables, '0')
    if (kmap[bin] === '1') ones.push(bin)
  }
  const oneSet = new Set(ones)
  const allPrimes = findAllPrimeImplicants(kmap, variables)

  const seenKeys = new Set()
  const results = userGroups.map((group, index) => {
    const terms = [...new Set(group.terms || [])].sort()
    const key = terms.join(',')
    const zeroTerms = terms.filter((t) => (kmap[t] || '0') === '0')
    const oneTerms = terms.filter((t) => oneSet.has(t))
    const issues = []

    const empty = terms.length === 0
    const nonPowerOfTwo = !empty && !isPowerOfTwo(terms.length)
    const invalidShape = !empty && isPowerOfTwo(terms.length) && !isValidSubcube(terms, variables)
    const onlyDontCares = !empty && zeroTerms.length === 0 && oneTerms.length === 0
    const isDuplicate = !empty && seenKeys.has(key)

    if (empty) {
      issues.push({ code: 'empty', message: 'Group is empty.' })
    }
    if (zeroTerms.length > 0) {
      issues.push({
        code: 'contains-zero',
        message: `Contains 0 cell${zeroTerms.length === 1 ? '' : 's'}: ${zeroTerms.join(', ')}. Groups may only include 1s and Xs.`,
      })
    }
    if (onlyDontCares) {
      issues.push({
        code: 'only-dont-cares',
        message: "Contains only don't-cares (X). Every group must cover at least one 1.",
      })
    }
    if (nonPowerOfTwo) {
      const validSizes = Array.from({ length: variables + 1 }, (_, k) => Math.pow(2, k)).join(', ')
      issues.push({
        code: 'non-power-of-2',
        message: `Size ${terms.length} is not a power of 2 (valid sizes: ${validSizes}).`,
      })
    } else if (invalidShape) {
      issues.push({
        code: 'invalid-shape',
        message: `Cells (${terms.join(', ')}) do not form a valid adjacent or wrap-around rectangle.`,
      })
    }
    if (isDuplicate) {
      issues.push({
        code: 'duplicate',
        message: 'Duplicate of an earlier group.',
      })
    }

    const isValid =
      !empty &&
      zeroTerms.length === 0 &&
      oneTerms.length > 0 &&
      !nonPowerOfTwo &&
      !invalidShape &&
      !isDuplicate

    if (isValid) seenKeys.add(key)

    let expression = ''
    let wrapInfo = { rowWrap: false, colWrap: false, wraps: false }
    let isPrime = false
    let missedWrapPrime = null
    let bestLargerPrime = null

    if (isValid) {
      expression = termsToExpression(terms, variables)
      wrapInfo = groupWrapsAround(terms, variables)
      const containingPrimes = allPrimes.filter(
        (p) => p.size > terms.length && terms.every((t) => p.termSet.has(t))
      )
      isPrime = containingPrimes.length === 0
      if (!isPrime) {
        const wrapCandidates = containingPrimes
          .filter(
            (p) =>
              (p.wrap.rowWrap && !wrapInfo.rowWrap) ||
              (p.wrap.colWrap && !wrapInfo.colWrap)
          )
          .sort((a, b) => b.size - a.size)
        missedWrapPrime = wrapCandidates[0] || null
        bestLargerPrime =
          missedWrapPrime || [...containingPrimes].sort((a, b) => b.size - a.size)[0]

        if (missedWrapPrime) {
          issues.push({
            code: 'missed-wrap',
            message: `Missed wrap-around! Expand into the ${missedWrapPrime.size}-cell wrap-around group (${missedWrapPrime.terms.join(', ')}) = ${missedWrapPrime.expression}.`,
          })
        } else if (bestLargerPrime) {
          issues.push({
            code: 'not-prime',
            message: `Can be expanded to a ${bestLargerPrime.size}-cell prime implicant (${bestLargerPrime.terms.join(', ')}) = ${bestLargerPrime.expression}.`,
          })
        }
      }
    }

    return {
      index,
      id: group.id,
      terms,
      oneTerms,
      zeroTerms,
      expression,
      isValid,
      isDuplicate,
      nonPowerOfTwo,
      invalidShape,
      onlyDontCares,
      isPrime,
      isRedundant: false,
      wrapInfo,
      missedWrapPrime,
      bestLargerPrime,
      issues,
      status: isValid ? (isPrime ? 'valid' : missedWrapPrime ? 'expand-wrap' : 'expand') : 'invalid',
    }
  })

  // Check redundancy: a valid group is redundant if every 1 it covers is already covered by other valid groups
  const validResults = results.filter((r) => r.isValid)
  for (const r of validResults) {
    const othersCover = new Set()
    for (const o of validResults) {
      if (o.index === r.index) continue
      for (const m of o.oneTerms) othersCover.add(m)
    }
    if (r.oneTerms.every((m) => othersCover.has(m))) {
      r.isRedundant = true
      r.status = 'redundant'
      r.issues.push({
        code: 'redundant',
        message: r.isPrime
          ? 'Redundant (non-essential) prime implicant: all of its 1s are already covered by your other groups.'
          : 'Redundant group: all of its 1s are already covered by your other groups.',
      })
    }
  }

  // Coverage over required 1s
  const coveredOnes = new Set()
  for (const r of validResults) {
    for (const m of r.oneTerms) coveredOnes.add(m)
  }
  const uncoveredOnes = ones.filter((m) => !coveredOnes.has(m))

  // Gather unique missed wrap-around hints (both from expandable user groups and optimal wrap groups covering uncovered 1s)
  const hintMap = new Map()
  for (const r of validResults) {
    if (r.missedWrapPrime) {
      const k = r.missedWrapPrime.terms.join(',')
      if (!hintMap.has(k)) {
        hintMap.set(k, {
          terms: r.missedWrapPrime.terms,
          expression: r.missedWrapPrime.expression,
          reason: `Wraps across the edge to replace ${r.expression || 'smaller group'}`,
        })
      }
    }
  }
  if (uncoveredOnes.length > 0) {
    const uncoveredSet = new Set(uncoveredOnes)
    for (const opt of optimalGroups) {
      const sorted = [...opt.terms].sort()
      const wrap = groupWrapsAround(sorted, variables)
      if (wrap.wraps && sorted.some((t) => uncoveredSet.has(t))) {
        const k = sorted.join(',')
        if (!hintMap.has(k)) {
          hintMap.set(k, {
            terms: sorted,
            expression: opt.expression,
            reason: `Optimal wrap-around group covering uncovered 1s`,
          })
        }
      }
    }
  }
  const missedWrapHints = [...hintMap.values()]

  const hasInvalid = results.some((r) => !r.isValid)
  const hasNonPowerOfTwo = results.some((r) => r.nonPowerOfTwo)
  const hasRedundant = validResults.some((r) => r.isRedundant)
  const hasMissedWrap = missedWrapHints.length > 0
  const hasExpandable = validResults.some((r) => !r.isPrime)
  const hasSuboptimalCount =
    ones.length > 0 &&
    uncoveredOnes.length === 0 &&
    !hasInvalid &&
    !hasRedundant &&
    !hasExpandable &&
    optimalGroups.length > 0 &&
    validResults.length > optimalGroups.length

  const summaryIssues = []
  if (hasNonPowerOfTwo) summaryIssues.push('Contains group(s) with non-power-of-2 size')
  if (results.some((r) => r.invalidShape)) summaryIssues.push('Contains non-rectangular / non-adjacent group(s)')
  if (results.some((r) => r.zeroTerms.length > 0)) summaryIssues.push('Contains group(s) covering a 0 cell')
  if (results.some((r) => r.onlyDontCares)) summaryIssues.push("Contains group(s) made only of don't-cares (X)")
  if (results.some((r) => r.isDuplicate)) summaryIssues.push('Contains duplicate group(s)')
  if (uncoveredOnes.length > 0) summaryIssues.push(`Missing coverage for 1 cell(s): ${uncoveredOnes.join(', ')}`)
  if (hasMissedWrap) summaryIssues.push('Missed wrap-around group opportunity')
  if (hasExpandable && !hasMissedWrap) summaryIssues.push('Some valid groups can be expanded into larger prime implicants')
  if (hasRedundant) summaryIssues.push('Contains redundant (non-essential) group(s)')
  if (hasSuboptimalCount) {
    summaryIssues.push(
      `All 1s covered, but a minimal cover uses ${optimalGroups.length} term${optimalGroups.length === 1 ? '' : 's'} instead of ${validResults.length}.`
    )
  }

  const isOptimal =
    ones.length === 0
      ? results.length === 0
      : uncoveredOnes.length === 0 &&
        !hasInvalid &&
        !hasRedundant &&
        !hasExpandable &&
        !hasSuboptimalCount

  const userExpression =
    ones.length === 0
      ? 'F = 0'
      : validResults.length === 0
        ? 'F = (no valid groups)'
        : 'F = ' + validResults.map((r) => r.expression).join(' + ')

  return {
    results,
    uncoveredOnes,
    missedWrapHints,
    hasInvalid,
    hasNonPowerOfTwo,
    hasRedundant,
    hasMissedWrap,
    hasExpandable,
    hasSuboptimalCount,
    isOptimal,
    summaryIssues,
    userExpression,
    optimalCount: optimalGroups.length,
    validCount: validResults.length,
    onesCount: ones.length,
  }
}
