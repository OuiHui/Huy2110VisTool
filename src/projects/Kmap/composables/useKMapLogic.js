export function useKMapLogic() {
  
  const findGroups = (ones, variables, dontCares = []) => {
    if (ones.length === 0) return []
    const oneNums = [...new Set(ones.map(t => parseInt(t, 2)))]
    const oneSet = new Set(oneNums)
    const allowedNums = [...new Set([...oneNums, ...dontCares.map(t => parseInt(t, 2))])]
    const allowedSet = new Set(allowedNums)

    // Generate all power-of-two sized valid groups (only 1s and Xs, containing at least one 1)
    const candidateGroups = findAllPossibleGroups(allowedSet, oneSet, variables)

    // Deduplicate identical cell sets and attach metadata
    const uniqueMap = new Map()
    for (const cells of candidateGroups) {
      const sorted = [...cells].sort((a, b) => a - b)
      const key = sorted.join(',')
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          cells,
          cellSet: new Set(sorted),
          literals: variables - Math.log2(cells.length),
          expr: groupToExpression(cells, variables),
        })
      }
    }
    const candidates = [...uniqueMap.values()]

    // Keep only prime implicants (not strictly contained in any larger valid group)
    const primes = candidates.filter((g) => {
      return !candidates.some(
        other => other.cells.length > g.cells.length && g.cells.every(c => other.cellSet.has(c))
      )
    })

    // Build bitmask coverage over required minterms (1s only — never require covering Xs)
    const minterms = oneNums.sort((a, b) => a - b)
    let requiredMask = 0
    for (const m of minterms) requiredMask |= (1 << m)

    const primeData = primes.map((p) => {
      let coverMask = 0
      for (const c of p.cells) {
        if (oneSet.has(c)) coverMask |= (1 << c)
      }
      return { ...p, coverMask }
    })

    const chosen = []
    let uncoveredMask = requiredMask

    // 1. Essential prime implicants: minterms covered by only one prime
    let added = true
    while (added && uncoveredMask !== 0) {
      added = false
      for (const m of minterms) {
        const bit = 1 << m
        if ((uncoveredMask & bit) === 0) continue
        const covering = primeData.filter(p => (p.coverMask & bit) !== 0)
        if (covering.length === 1) {
          const pi = covering[0]
          if (!chosen.includes(pi)) {
            chosen.push(pi)
            uncoveredMask &= ~pi.coverMask
            added = true
          }
        }
      }
    }

    // 2. Exact minimum cover for any remaining uncovered 1s (minimizes term count, then total literals)
    if (uncoveredMask !== 0) {
      const remaining = primeData
        .filter(p => !chosen.includes(p) && (p.coverMask & uncoveredMask) !== 0)
        .map((p, idx) => ({
          ...p,
          remMask: p.coverMask & uncoveredMask,
          origIdx: idx,
        }))

      // Dominance pruning: drop primes whose uncovered coverage is a subset of another prime with <= literals
      const pruned = remaining.filter((p) => {
        return !remaining.some((q) => {
          if (q === p) return false
          const coversAll = (p.remMask & q.remMask) === p.remMask
          if (!coversAll || q.literals > p.literals) return false
          return q.remMask !== p.remMask || q.literals < p.literals || q.origIdx < p.origIdx
        })
      })

      let bestPicks = null
      let bestCount = Infinity
      let bestLiterals = Infinity
      let nodesVisited = 0
      const MAX_NODES = 10000

      const search = (remMask, picks, curLiterals) => {
        if (remMask === 0) {
          if (
            picks.length < bestCount ||
            (picks.length === bestCount && curLiterals < bestLiterals)
          ) {
            bestPicks = [...picks]
            bestCount = picks.length
            bestLiterals = curLiterals
          }
          return
        }
        if (picks.length >= bestCount) return
        if (++nodesVisited > MAX_NODES) return

        // Choose uncovered minterm with fewest covering primes (MRV heuristic)
        let targetBit = 0
        let targetChoices = null
        for (const m of minterms) {
          const bit = 1 << m
          if ((remMask & bit) === 0) continue
          const choices = pruned.filter(p => (p.remMask & bit) !== 0)
          if (targetChoices === null || choices.length < targetChoices.length) {
            targetBit = bit
            targetChoices = choices
            if (choices.length <= 1) break
          }
        }
        if (!targetBit || !targetChoices || targetChoices.length === 0) return

        // Order choices by most remaining minterms covered, then fewest literals
        targetChoices.sort((a, b) => {
          const covA = countBits(a.remMask & remMask)
          const covB = countBits(b.remMask & remMask)
          return covB - covA || a.literals - b.literals || a.expr.localeCompare(b.expr)
        })

        for (const p of targetChoices) {
          picks.push(p)
          search(remMask & ~p.remMask, picks, curLiterals + p.literals)
          picks.pop()
        }
      }

      search(uncoveredMask, [], 0)

      if (bestPicks) {
        chosen.push(...bestPicks)
        for (const p of bestPicks) uncoveredMask &= ~p.coverMask
      } else {
        // Fallback greedy cover if search hit node budget
        while (uncoveredMask !== 0) {
          let best = null
          let bestCover = 0
          for (const p of pruned) {
            if (chosen.includes(p)) continue
            const cov = countBits(p.coverMask & uncoveredMask)
            if (cov > bestCover || (cov === bestCover && p.cells.length > (best?.cells.length || 0))) {
              best = p
              bestCover = cov
            }
          }
          if (!best || bestCover === 0) break
          chosen.push(best)
          uncoveredMask &= ~best.coverMask
        }
      }
    }

    // Sort by descending size then expression for stable UI
    chosen.sort((a, b) => b.cells.length - a.cells.length || a.expr.localeCompare(b.expr))

    return chosen.map(p => ({
      terms: p.cells.map(num => num.toString(2).padStart(variables, '0')),
      size: p.cells.length,
      expression: p.expr,
    }))
  }

  const countBits = (mask) => {
    let n = 0
    let x = mask
    while (x !== 0) {
      x &= x - 1
      n++
    }
    return n
  }

  const findAllPossibleGroups = (allowedSet, oneSet, variables) => {
    const allGroups = []
    const maxSize = Math.pow(2, variables)
    
    for (let size = maxSize; size >= 1; size /= 2) {
      const groupsOfSize = findAllGroupsOfSize(allowedSet, oneSet, size, variables)
      allGroups.push(...groupsOfSize)
    }
    
    return allGroups
  }

  const findAllGroupsOfSize = (allowedSet, oneSet, targetSize, variables) => {
    let patterns = {}
    
    if (variables === 2) {
      patterns = {
        1: [...oneSet].map(num => [num]),
        2: [
          [0, 1], [2, 3], // horizontal pairs
          [0, 2], [1, 3]  // vertical pairs
        ],
        4: [[0, 1, 2, 3]]
      }
    } else if (variables === 3) {
      patterns = {
        1: [...oneSet].map(num => [num]),
        2: [
          [0, 1], [1, 3], [3, 2], [2, 0], // top row adjacencies
          [4, 5], [5, 7], [7, 6], [6, 4], // bottom row adjacencies
          [0, 4], [1, 5], [2, 6], [3, 7]  // vertical pairs
        ],
        4: [
          [0, 1, 3, 2], [4, 5, 7, 6], // horizontal rectangles
          [0, 1, 4, 5], [1, 3, 5, 7], [3, 2, 7, 6], [2, 0, 6, 4] // vertical & wrap rectangles
        ],
        8: [[0, 1, 2, 3, 4, 5, 6, 7]]
      }
    } else if (variables === 4) {
      patterns = {
        1: [...oneSet].map(num => [num]),
        2: generate4VarPairs(),
        4: generate4VarQuads(),
        8: generate4VarOctets(),
        16: [[...Array(16).keys()]]
      }
    }

    const validGroups = []
    for (const pattern of patterns[targetSize] || []) {
      if (pattern.every(num => allowedSet.has(num)) && pattern.some(num => oneSet.has(num))) {
        validGroups.push(pattern)
      }
    }
    return validGroups
  }

  const generate4VarPairs = () => {
    const pairs = []
    const gray = [0, 1, 3, 2]

    // Horizontal pairs
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const a = (gray[row] << 2) | gray[col]
        const b = (gray[row] << 2) | gray[(col + 1) % 4]
        pairs.push([a, b])
      }
    }
    // Vertical pairs
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 4; row++) {
        const a = (gray[row] << 2) | gray[col]
        const b = (gray[(row + 1) % 4] << 2) | gray[col]
        pairs.push([a, b])
      }
    }
    return pairs
  }

  const generate4VarQuads = () => {
    const quads = []
    const gray = [0, 1, 3, 2]

    // 2x2 blocks
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        quads.push([
          (gray[row] << 2) | gray[col],
          (gray[row] << 2) | gray[(col + 1) % 4],
          (gray[(row + 1) % 4] << 2) | gray[col],
          (gray[(row + 1) % 4] << 2) | gray[(col + 1) % 4]
        ])
      }
    }

    // 1x4 horizontal (entire row)
    for (let row = 0; row < 4; row++) {
      quads.push([
        (gray[row] << 2) | gray[0],
        (gray[row] << 2) | gray[1],
        (gray[row] << 2) | gray[2],
        (gray[row] << 2) | gray[3]
      ])
    }

    // 4x1 vertical (entire column)
    for (let col = 0; col < 4; col++) {
      quads.push([
        (gray[0] << 2) | gray[col],
        (gray[1] << 2) | gray[col],
        (gray[2] << 2) | gray[col],
        (gray[3] << 2) | gray[col]
      ])
    }

    return quads
  }

  const generate4VarOctets = () => {
    const octets = []
    const gray = [0, 1, 3, 2]

    // 2x4 blocks (two rows)
    for (let row = 0; row < 4; row++) {
      const octet = []
      for (let dr = 0; dr < 2; dr++) {
        for (let col = 0; col < 4; col++) {
          octet.push((gray[(row + dr) % 4] << 2) | gray[col])
        }
      }
      octets.push(octet)
    }

    // 4x2 blocks (two columns)
    for (let col = 0; col < 4; col++) {
      const octet = []
      for (let row = 0; row < 4; row++) {
        for (let dc = 0; dc < 2; dc++) {
          octet.push((gray[row] << 2) | gray[(col + dc) % 4])
        }
      }
      octets.push(octet)
    }

    return octets
  }

  const groupToExpression = (group, variables) => {
    if (group.length === 1) {
      return termToExpression(group[0].toString(2).padStart(variables, '0'), variables)
    }
    
    const firstTerm = group[0].toString(2).padStart(variables, '0')
    const constants = []
    
    for (let i = 0; i < variables; i++) {
      const bit = firstTerm[i]
      if (group.every(num => {
        const term = num.toString(2).padStart(variables, '0')
        return term[i] === bit
      })) {
        constants.push({
          variable: ['A', 'B', 'C', 'D'][i],
          value: bit
        })
      }
    }
    
    if (constants.length === 0) return '1'
    
    return constants.map(c => c.value === '1' ? c.variable : c.variable + "'").join('')
  }

  const termToExpression = (term, variables) => {
    const variableNames = ['A', 'B', 'C', 'D'].slice(0, variables)
    return term.split('').map((bit, index) => {
      return bit === '1' ? variableNames[index] : variableNames[index] + "'"
    }).join('')
  }

  const generateSimplifiedExpression = (kmap, groups, variables) => {
    const ones = Object.keys(kmap).filter(key => kmap[key] === '1')
    
    if (ones.length === 0) {
      return 'F = 0'
    }
    
    if (groups.length === 0) {
      const minterms = ones.map(term => termToExpression(term, variables))
      return 'F = ' + minterms.join(' + ')
    } else {
      const expressions = groups.map(group => group.expression)
      return 'F = ' + expressions.join(' + ')
    }
  }

  return {
    findGroups,
    generateSimplifiedExpression
  }
}
