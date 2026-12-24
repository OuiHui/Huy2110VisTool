<script setup lang="ts">
import { reactive, ref, computed, watch } from 'vue';
import {
  cloneConfig,
  isValidEntryId,
  normalizeEntryId,
  resolveGoogleFormUrl,
} from '../utils/googleFormConfig';
import type { GoogleFormConfig } from '../utils/googleFormConfig';

const props = defineProps<{
  config: GoogleFormConfig;
  hasSavedConfig: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'save', config: GoogleFormConfig): void;
  (e: 'clear'): void;
}>();

const draft = reactive<GoogleFormConfig>(cloneConfig(props.config));
const validationError = ref('');
const autofillNote = ref('');

watch(
  () => props.config,
  (next) => {
    const copy = cloneConfig(next);
    draft.formId = copy.formId;
    draft.actionUrl = copy.actionUrl;
    draft.entries = copy.entries;
    validationError.value = '';
    autofillNote.value = '';
  }
);

const urlCheck = computed(() => resolveGoogleFormUrl(draft.formId));

watch(
  () => draft.formId,
  (val) => {
    validationError.value = '';
    autofillNote.value = '';
    const resolved = resolveGoogleFormUrl(val);
    if (resolved.extractedEntries.length === 0) return;

    const filled: string[] = [];
    if (!draft.entries.category && resolved.extractedEntries[0]) {
      draft.entries.category = resolved.extractedEntries[0];
      filled.push('category');
    }
    if (!draft.entries.message && resolved.extractedEntries[1]) {
      draft.entries.message = resolved.extractedEntries[1];
      filled.push('message');
    }
    if (!draft.entries.targetModule && resolved.extractedEntries[2]) {
      draft.entries.targetModule = resolved.extractedEntries[2];
      filled.push('page');
    }

    if (filled.length > 0) {
      autofillNote.value = `Detected entry IDs from pre-filled link (${filled.join(', ')}). Double-check they match your questions.`;
    }
  }
);

function handleSave() {
  validationError.value = '';
  const trimmedForm = draft.formId.trim();
  const normalizedCategory = normalizeEntryId(draft.entries.category);
  const normalizedMessage = normalizeEntryId(draft.entries.message);
  const normalizedModule = normalizeEntryId(draft.entries.targetModule);

  if (trimmedForm) {
    if (!urlCheck.value.url) {
      validationError.value = urlCheck.value.error || 'Enter a valid Google Form URL or ID.';
      return;
    }
    if (!normalizedMessage) {
      validationError.value = 'Message entry ID is required so Google Forms saves the feedback text.';
      return;
    }
  }

  if (!isValidEntryId(normalizedCategory)) {
    validationError.value = 'Category entry ID must look like entry.123456789.';
    return;
  }
  if (!isValidEntryId(normalizedMessage)) {
    validationError.value = 'Message entry ID must look like entry.123456789.';
    return;
  }
  if (!isValidEntryId(normalizedModule)) {
    validationError.value = 'Page entry ID must look like entry.123456789.';
    return;
  }

  emit('save', {
    formId: trimmedForm,
    actionUrl: urlCheck.value.url ?? '',
    entries: {
      ...draft.entries,
      category: normalizedCategory,
      message: normalizedMessage,
      targetModule: normalizedModule,
    },
  });
}
</script>

<template>
  <form class="fb-settings" @submit.prevent="handleSave">
    <p class="fb-settings-intro">
      Connect a published Google Form to collect submissions from this browser.
      Without one, notes are saved to local storage only.
    </p>

    <div class="fb-field">
      <label for="fb-form-id" class="fb-label">Form URL or responder ID</label>
      <input
        id="fb-form-id"
        v-model="draft.formId"
        type="text"
        placeholder="https://docs.google.com/forms/d/e/.../viewform"
        class="fb-input"
        autocomplete="off"
        spellcheck="false"
      />
      <p v-if="draft.formId.trim() && urlCheck.error" class="fb-hint fb-hint-error">
        {{ urlCheck.error }}
      </p>
      <p v-else-if="autofillNote" class="fb-hint fb-hint-info">
        {{ autofillNote }}
      </p>
      <p v-else class="fb-hint">
        Paste the responder link, form ID, or a pre-filled link to detect entry IDs.
      </p>
    </div>

    <div class="fb-entries-grid">
      <div class="fb-field">
        <label for="fb-entry-message" class="fb-label">Message entry ID</label>
        <input
          id="fb-entry-message"
          v-model="draft.entries.message"
          type="text"
          placeholder="entry.123456789"
          class="fb-input fb-mono"
          autocomplete="off"
          spellcheck="false"
        />
      </div>

      <div class="fb-field">
        <label for="fb-entry-category" class="fb-label">
          Category entry ID <span class="fb-optional">(optional)</span>
        </label>
        <input
          id="fb-entry-category"
          v-model="draft.entries.category"
          type="text"
          placeholder="entry.987654321"
          class="fb-input fb-mono"
          autocomplete="off"
          spellcheck="false"
        />
      </div>

      <div class="fb-field fb-field-full">
        <label for="fb-entry-module" class="fb-label">
          Page / module entry ID <span class="fb-optional">(optional)</span>
        </label>
        <input
          id="fb-entry-module"
          v-model="draft.entries.targetModule"
          type="text"
          placeholder="entry.555666777"
          class="fb-input fb-mono"
          autocomplete="off"
          spellcheck="false"
        />
      </div>
    </div>

    <div v-if="validationError" class="fb-error" role="alert">
      {{ validationError }}
    </div>

    <div class="fb-footer fb-settings-footer">
      <button
        v-if="hasSavedConfig"
        type="button"
        class="fb-link-btn fb-link-danger"
        @click="emit('clear')"
      >
        Clear saved setup
      </button>
      <span v-else></span>

      <div class="fb-footer-actions">
        <button type="button" class="fb-btn fb-btn-secondary" @click="emit('close')">
          Cancel
        </button>
        <button type="submit" class="fb-btn fb-btn-primary">
          Save
        </button>
      </div>
    </div>
  </form>
</template>
