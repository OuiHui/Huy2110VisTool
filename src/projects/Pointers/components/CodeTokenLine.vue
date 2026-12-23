<script setup lang="ts">
import { computed } from 'vue';
import { tokenizeC } from '../memoryGraph';

const props = defineProps<{
  code: string;
}>();

const tokens = computed(() => tokenizeC(props.code));
</script>

<template>
  <template v-for="(tok, i) in tokens" :key="i">
    <span v-if="tok.cls" :class="tok.cls">{{ tok.text }}</span>
    <template v-else>{{ tok.text }}</template>
  </template>
</template>
