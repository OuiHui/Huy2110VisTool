<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { useRoute } from 'vue-router';
import {
  clearStoredConfig,
  getStoredConfig,
  hasCustomStoredConfig,
  isConfigReady,
  saveStoredConfig,
  submitFeedbackToGoogleForm,
} from '../utils/googleFormConfig';
import type {
  FeedbackPayload,
  GoogleFormConfig,
  SubmitFeedbackResult,
} from '../utils/googleFormConfig';
import FeedbackSettingsDrawer from './FeedbackSettingsDrawer.vue';
import FeedbackSuccessView from './FeedbackSuccessView.vue';
import './feedbackForm.css';

const route = useRoute();

const isOpen = ref(false);
const showSettings = ref(false);
const isSubmitting = ref(false);
const isSubmitted = ref(false);
const submitMode = ref<SubmitFeedbackResult['mode']>('google_form');
const submitReason = ref<SubmitFeedbackResult['reason']>(undefined);
const errorMessage = ref('');
const hasSavedConfig = ref(false);

const triggerBtnRef = ref<HTMLButtonElement | null>(null);
const textareaRef = ref<HTMLTextAreaElement | null>(null);

const categories = [
  { id: 'General', label: 'General' },
  { id: 'Bug Report', label: 'Bug report' },
  { id: 'Feature Request', label: 'Feature request' },
  { id: 'Course Feedback', label: 'Course feedback' },
];

const form = reactive<FeedbackPayload>({
  category: 'General',
  message: '',
});

const configState = reactive<GoogleFormConfig>({
  formId: '',
  actionUrl: '',
  entries: {
    category: '',
    message: '',
    targetModule: '',
  },
});

function syncConfigFromStorage() {
  const loaded = getStoredConfig();
  configState.formId = loaded.formId;
  configState.actionUrl = loaded.actionUrl;
  configState.entries = { ...loaded.entries };
  hasSavedConfig.value = hasCustomStoredConfig();
}

onMounted(() => {
  syncConfigFromStorage();
  window.addEventListener('keydown', handleKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown);
});

const isConfigured = computed(() => isConfigReady(configState));
const trimmedLength = computed(() => form.message.trim().length);
const canSubmit = computed(() => trimmedLength.value >= 3 && !isSubmitting.value);
const needsMoreChars = computed(() => trimmedLength.value > 0 && trimmedLength.value < 3);

const modalTitle = computed(() => {
  if (showSettings.value) return 'Form setup';
  if (isSubmitted.value) return 'Feedback';
  return 'Send feedback';
});

function openModal() {
  syncConfigFromStorage();
  isOpen.value = true;
  showSettings.value = false;
  errorMessage.value = '';
  nextTick(() => {
    textareaRef.value?.focus();
  });
}

defineExpose({ openModal });

function closeModal() {
  const wasOpen = isOpen.value;
  isOpen.value = false;
  showSettings.value = false;
  errorMessage.value = '';
  if (isSubmitted.value) {
    resetForm();
  }
  if (wasOpen) {
    nextTick(() => {
      triggerBtnRef.value?.focus();
    });
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (!isOpen.value || event.key !== 'Escape') return;
  if (showSettings.value) {
    showSettings.value = false;
    return;
  }
  closeModal();
}

async function handleSubmit() {
  if (!canSubmit.value) return;

  isSubmitting.value = true;
  errorMessage.value = '';

  const pageLabel = typeof route.meta?.title === 'string' && route.meta.title
    ? route.meta.title
    : route.path;

  try {
    const res = await submitFeedbackToGoogleForm({
      category: form.category,
      message: form.message.trim(),
      targetModule: pageLabel,
    });

    if (!res.success) {
      errorMessage.value = res.error || 'Could not send feedback. Check Form setup.';
      return;
    }

    submitMode.value = res.mode;
    submitReason.value = res.reason;
    isSubmitted.value = true;
  } catch (err: unknown) {
    errorMessage.value = err instanceof Error ? err.message : 'Failed to send feedback.';
  } finally {
    isSubmitting.value = false;
  }
}

function resetForm() {
  form.message = '';
  form.category = 'General';
  isSubmitted.value = false;
  submitReason.value = undefined;
  errorMessage.value = '';
  nextTick(() => {
    if (isOpen.value) {
      textareaRef.value?.focus();
    }
  });
}

function openSettings() {
  syncConfigFromStorage();
  errorMessage.value = '';
  showSettings.value = true;
}

function handleSaveSettings(nextConfig: GoogleFormConfig) {
  const saved = saveStoredConfig(nextConfig);
  configState.formId = saved.formId;
  configState.actionUrl = saved.actionUrl;
  configState.entries = { ...saved.entries };
  hasSavedConfig.value = hasCustomStoredConfig();
  showSettings.value = false;
  errorMessage.value = '';
  if (isSubmitted.value) {
    isSubmitted.value = false;
  }
}

function handleClearSettings() {
  const reset = clearStoredConfig();
  configState.formId = reset.formId;
  configState.actionUrl = reset.actionUrl;
  configState.entries = { ...reset.entries };
  hasSavedConfig.value = false;
  showSettings.value = false;
  errorMessage.value = '';
}
</script>

<template>
  <div class="fb-root">
    <button
      ref="triggerBtnRef"
      type="button"
      class="fb-trigger"
      @click="openModal"
      aria-haspopup="dialog"
      :aria-expanded="isOpen"
    >
      <svg class="fb-trigger-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-3.75 2.75V14.5H4.5A1.5 1.5 0 0 1 3 13V6a1.5 1.5 0 0 1 1.5-1.5z" />
      </svg>
      <span>Feedback</span>
    </button>

    <teleport to="body">
      <transition name="fb-modal">
        <div
          v-if="isOpen"
          class="fb-backdrop"
          @click.self="closeModal"
        >
          <div
            class="fb-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fb-dialog-title"
          >
            <div class="fb-header">
              <h3 id="fb-dialog-title" class="fb-title">{{ modalTitle }}</h3>
              <button
                type="button"
                class="fb-icon-btn"
                @click="closeModal"
                aria-label="Close feedback dialog"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                  <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />
                </svg>
              </button>
            </div>

            <FeedbackSettingsDrawer
              v-if="showSettings"
              :config="configState"
              :has-saved-config="hasSavedConfig"
              @close="showSettings = false"
              @save="handleSaveSettings"
              @clear="handleClearSettings"
            />

            <FeedbackSuccessView
              v-else-if="isSubmitted"
              :form="form"
              :submit-mode="submitMode"
              :submit-reason="submitReason"
              @reset="resetForm"
              @close="closeModal"
              @open-settings="openSettings"
            />

            <form v-else class="fb-form" @submit.prevent="handleSubmit">
              <div class="fb-field">
                <span class="fb-label">Category</span>
                <div class="fb-categories" role="group" aria-label="Feedback category">
                  <button
                    v-for="cat in categories"
                    :key="cat.id"
                    type="button"
                    :aria-pressed="form.category === cat.id"
                    :class="['fb-cat-btn', { 'is-active': form.category === cat.id }]"
                    @click="form.category = cat.id"
                  >
                    {{ cat.label }}
                  </button>
                </div>
              </div>

              <div class="fb-field">
                <div class="fb-label-row">
                  <label for="fb-message-input" class="fb-label">Message</label>
                  <span class="fb-counter">{{ form.message.length }} / 1000</span>
                </div>
                <textarea
                  id="fb-message-input"
                  ref="textareaRef"
                  v-model="form.message"
                  rows="4"
                  maxlength="1000"
                  placeholder="Describe a bug, suggest a change, or leave a note..."
                  class="fb-textarea"
                  required
                ></textarea>
                <p v-if="needsMoreChars" class="fb-hint">
                  Write at least 3 characters.
                </p>
              </div>

              <div v-if="errorMessage" class="fb-error" role="alert">
                {{ errorMessage }}
              </div>

              <div class="fb-footer">
                <button
                  type="button"
                  class="fb-setup-trigger"
                  @click="openSettings"
                  :title="isConfigured ? 'Google Form connected' : 'Configure Google Form'"
                >
                  <span :class="['fb-status-dot', { 'is-ready': isConfigured }]" aria-hidden="true"></span>
                  <span>{{ isConfigured ? 'Form connected' : 'Form setup' }}</span>
                </button>

                <div class="fb-footer-actions">
                  <button type="button" class="fb-btn fb-btn-secondary" @click="closeModal">
                    Cancel
                  </button>
                  <button
                    type="submit"
                    class="fb-btn fb-btn-primary"
                    :disabled="!canSubmit"
                  >
                    <span v-if="isSubmitting" class="fb-spinner" aria-hidden="true"></span>
                    <span>{{ isSubmitting ? 'Sending...' : 'Send' }}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      </transition>
    </teleport>
  </div>
</template>
