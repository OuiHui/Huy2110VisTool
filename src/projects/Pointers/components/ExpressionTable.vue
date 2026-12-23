<script setup lang="ts">
import type { ExpressionRow } from '../types';

defineProps<{
  rows: ExpressionRow[];
}>();
</script>

<template>
  <div class="ptr-right-section">
    <div class="ptr-pane-header">
      <span>Live Expression Evaluator</span>
      <span class="ptr-pane-header-meta">Real-time</span>
    </div>
    <div class="ptr-expr-scroll">
      <table class="ptr-expr-table">
        <thead>
          <tr>
            <th>Expr</th>
            <th>Type</th>
            <th style="text-align: right;">Value</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in rows" :key="`${row.expr}-${i}`">
            <td :class="row.exprClass">{{ row.expr }}</td>
            <td style="color: var(--text-muted);">{{ row.type }}</td>
            <td style="text-align: right;" :class="row.valClass">{{ row.value }}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
