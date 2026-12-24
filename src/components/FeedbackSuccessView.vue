<script setup lang="ts">
import { ref } from 'vue';
import type { FeedbackPayload, SubmitFeedbackResult } from '../utils/googleFormConfig';

const props = defineProps<{
  form: FeedbackPayload;
  submitMode: SubmitFeedbackResult['mode'];
  submitReason?: SubmitFeedbackResult['reason'];
}>();

const emit = defineEmits<{
  (e: 'reset'): void;
  (e: 'close'): void;
  (e: 'open-settings'): void;
}>();

const copied = ref(false);

async function copyMessage() {
  try {
    await navigator.clipboard.writeText(`[${props.form.category}] ${props.form.message}`);
    copied.value = true;
    setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    copied.value = false;
  }
}
</script>

<template>
  <div class="fb-success" aria-live="polite">
    <div
      :class="['fb-status-icon', submitMode === 'google_form' ? 'is-sent' : 'is-local']"
      aria-hidden="true"
    >
      <svg v-if="submitMode === 'google_form'" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M4.5 10.5l3.5 3.5 7.5-8" />
      </svg>
      <svg v-else viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="10" cy="10" r="7.5" />
        <path d="M10 9.5v4" />
        <circle cx="10" cy="6.75" r="0.6" fill="currentColor" stroke="none" />
      </svg>
    </div>

    <h4 class="fb-success-title">
      <template v-if="submitMode === 'google_form'">Feedback sent</template>
      <template v-else-if="submitReason === 'network_error'">Saved locally instead</template>
      <template v-else>Saved locally</template>
    </h4>

    <p class="fb-success-text">
      <template v-if="submitMode === 'google_form'">
        Thanks for taking a moment to report this.
      </template>
      <template v-else-if="submitReason === 'network_error'">
        Could not reach Google Forms right now. Your note is saved in this browser.
      </template>
      <template v-else>
        No Google Form is connected in this browser yet, so this note was stored locally.
        <button type="button" class="fb-inline-link" @click="emit('open-settings')">
          Set up Google Form
        </button>
      </template>
    </p>

    <div class="fb-summary">
      <div class="fb-summary-meta">{{ form.category }}</div>
      <div class="fb-summary-body">{{ form.message }}</div>
    </div>

    <div class="fb-success-actions">
      <button
        v-if="submitReason === 'network_error'"
        type="button"
        class="fb-btn fb-btn-secondary"
        @click="copyMessage"
      >
        {{ copied ? 'Copied' : 'Copy note' }}
      </button>
      <button type="button" class="fb-btn fb-btn-secondary" @click="emit('reset')">
        Send another
      </button>
      <button type="button" class="fb-btn fb-btn-primary" @click="emit('close')">
        Done
      </button>
    </div>
  </div>
</template>
