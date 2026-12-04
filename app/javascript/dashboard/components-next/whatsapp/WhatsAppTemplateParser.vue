<script setup>
/**
 * This component handles parsing and sending WhatsApp message templates.
 * It works as follows:
 * 1. Displays the template text with variable placeholders.
 * 2. Generates input fields for each variable in the template.
 * 3. Validates that all variables are filled before sending.
 * 4. Replaces placeholders with user-provided values.
 * 5. Emits events to send the processed message or reset the template.
 */
import { ref, computed, onMounted, watch } from 'vue';
import { useVuelidate } from '@vuelidate/core';
import { requiredIf } from '@vuelidate/validators';
import { useI18n } from 'vue-i18n';

import Input from 'dashboard/components-next/input/Input.vue';
import {
  buildTemplateParameters,
  allKeysRequired,
  replaceTemplateVariables,
  DEFAULT_LANGUAGE,
  DEFAULT_CATEGORY,
  COMPONENT_TYPES,
  MEDIA_FORMATS,
  findComponentByType,
  processVariable,
} from 'dashboard/helper/templateHelper';
import {
  PREFILL_ROLES,
  buildPrefillValues,
  getVariableLabel,
  humanizeTemplateName,
} from 'dashboard/helper/templatePrefillHelper';

const props = defineProps({
  template: {
    type: Object,
    default: () => ({}),
    validator: value => {
      if (!value || typeof value !== 'object') return false;
      if (!value.components || !Array.isArray(value.components)) return false;
      return true;
    },
  },
  // Dados para preencher sozinho as variáveis do corpo, ex.:
  // { contactName: 'Maria Souza', agentName: 'Ana' }.
  // Vazio (padrão, usado em Campanhas) mantém o comportamento original.
  prefill: {
    type: Object,
    default: () => ({}),
  },
});

const emit = defineEmits(['sendMessage', 'resetTemplate', 'back']);

const { t } = useI18n();

const processedParams = ref({});
// Variáveis preenchidas automaticamente: { [key]: 'contact' | 'agent' }
const autoFilledRoles = ref({});
const showAutoFilledFields = ref(false);

const isPrefillMode = computed(
  () => !!props.prefill && Object.keys(props.prefill).length > 0
);

const templateTitle = computed(() =>
  isPrefillMode.value
    ? humanizeTemplateName(props.template.name)
    : props.template.name
);

const languageLabel = computed(() => {
  return `${t('WHATSAPP_TEMPLATES.PARSER.LANGUAGE')}: ${props.template.language || DEFAULT_LANGUAGE}`;
});

const categoryLabel = computed(() => {
  return `${t('WHATSAPP_TEMPLATES.PARSER.CATEGORY')}: ${props.template.category || DEFAULT_CATEGORY}`;
});

const headerComponent = computed(() => {
  return findComponentByType(props.template, COMPONENT_TYPES.HEADER);
});

const bodyComponent = computed(() => {
  return findComponentByType(props.template, COMPONENT_TYPES.BODY);
});

const bodyText = computed(() => {
  return bodyComponent.value?.text || '';
});

const hasMediaHeader = computed(() =>
  MEDIA_FORMATS.includes(headerComponent.value?.format)
);

const formatType = computed(() => {
  const format = headerComponent.value?.format;
  return format ? format.charAt(0) + format.slice(1).toLowerCase() : '';
});

const isDocumentTemplate = computed(() => {
  return headerComponent.value?.format?.toLowerCase() === 'document';
});

const hasVariables = computed(() => {
  return bodyText.value?.match(/{{([^}]+)}}/g) !== null;
});

const renderedTemplate = computed(() => {
  return replaceTemplateVariables(bodyText.value, processedParams.value);
});

// Prévia em trechos para destacar valores aplicados e variáveis faltando.
const previewSegments = computed(() =>
  bodyText.value
    .split(/({{[^}]+}})/g)
    .filter(Boolean)
    .map(part => {
      const match = part.match(/^{{([^}]+)}}$/);
      if (!match) return { text: part, kind: 'text' };
      const value = processedParams.value.body?.[processVariable(match[1])];
      return value
        ? { text: value, kind: 'filled' }
        : { text: part, kind: 'missing' };
    })
);

const previewSegmentClass = kind => ({
  'font-semibold': kind === 'filled',
  'text-n-amber-11 font-medium': kind === 'missing',
});

const bodyVariableKeys = computed(() =>
  Object.keys(processedParams.value.body || {})
);

const pendingVariableKeys = computed(() =>
  bodyVariableKeys.value.filter(key => !autoFilledRoles.value[key])
);

const autoFilledVariableKeys = computed(() =>
  bodyVariableKeys.value.filter(key => autoFilledRoles.value[key])
);

const autoFilledToggleLabel = computed(() => {
  const roles = new Set(Object.values(autoFilledRoles.value));
  if (roles.has(PREFILL_ROLES.CONTACT) && roles.has(PREFILL_ROLES.AGENT)) {
    return t('WHATSAPP_TEMPLATES.PARSER.PREFILL.CHANGE_BOTH');
  }
  if (roles.has(PREFILL_ROLES.AGENT)) {
    return t('WHATSAPP_TEMPLATES.PARSER.PREFILL.CHANGE_AGENT');
  }
  return t('WHATSAPP_TEMPLATES.PARSER.PREFILL.CHANGE_CONTACT');
});

const getVariableFieldLabel = key => {
  const role = autoFilledRoles.value[key];
  if (role === PREFILL_ROLES.CONTACT) {
    return t('WHATSAPP_TEMPLATES.PARSER.PREFILL.CONTACT_NAME_LABEL');
  }
  if (role === PREFILL_ROLES.AGENT) {
    return t('WHATSAPP_TEMPLATES.PARSER.PREFILL.AGENT_NAME_LABEL');
  }
  return (
    getVariableLabel(bodyText.value, key) ||
    t('WHATSAPP_TEMPLATES.PARSER.VARIABLE_PLACEHOLDER', { variable: key })
  );
};

const isFormInvalid = computed(() => {
  if (!hasVariables.value && !hasMediaHeader.value) return false;

  if (hasMediaHeader.value && !processedParams.value.header?.media_url) {
    return true;
  }

  if (hasVariables.value && processedParams.value.body) {
    const hasEmptyBodyVariable = Object.values(processedParams.value.body).some(
      value => !value
    );
    if (hasEmptyBodyVariable) return true;
  }

  if (processedParams.value.buttons) {
    const hasEmptyButtonParameter = processedParams.value.buttons.some(
      button => !button.parameter
    );
    if (hasEmptyButtonParameter) return true;
  }

  return false;
});

const v$ = useVuelidate(
  {
    processedParams: {
      requiredIfKeysPresent: requiredIf(hasVariables),
      allKeysRequired,
    },
  },
  { processedParams }
);

const initializeTemplateParameters = () => {
  const params = buildTemplateParameters(props.template, hasMediaHeader.value);
  const roles = {};

  if (isPrefillMode.value && params.body) {
    const prefilled = buildPrefillValues(
      bodyText.value,
      Object.keys(params.body),
      props.prefill
    );
    Object.entries(prefilled).forEach(([key, { role, value }]) => {
      params.body[key] = value;
      roles[key] = role;
    });
  }

  autoFilledRoles.value = roles;
  showAutoFilledFields.value = false;
  processedParams.value = params;
};

const updateMediaUrl = value => {
  processedParams.value.header ??= {};
  processedParams.value.header.media_url = value;
};

const updateMediaName = value => {
  processedParams.value.header ??= {};
  processedParams.value.header.media_name = value;
};

const sendMessage = () => {
  v$.value.$touch();
  if (v$.value.$invalid) return;

  const { name, category, language, namespace } = props.template;

  const payload = {
    message: renderedTemplate.value,
    templateParams: {
      name,
      category,
      language,
      namespace,
      processed_params: processedParams.value,
    },
  };
  emit('sendMessage', payload);
};

const resetTemplate = () => {
  emit('resetTemplate');
};

const goBack = () => {
  emit('back');
};

onMounted(initializeTemplateParameters);

watch(
  () => props.template,
  () => {
    initializeTemplateParameters();
    v$.value.$reset();
  },
  { deep: true }
);

defineExpose({
  processedParams,
  hasVariables,
  hasMediaHeader,
  isDocumentTemplate,
  headerComponent,
  renderedTemplate,
  autoFilledRoles,
  pendingVariableKeys,
  isFormInvalid,
  v$,
  updateMediaUrl,
  updateMediaName,
  sendMessage,
  resetTemplate,
  goBack,
});
</script>

<template>
  <div>
    <div class="flex flex-col gap-4 p-4 mb-4 rounded-lg bg-n-alpha-black2">
      <div class="flex justify-between items-center">
        <h3 class="text-sm font-medium text-n-slate-12 break-words min-w-0">
          {{ templateTitle }}
        </h3>
        <span class="text-xs text-n-slate-11 shrink-0">
          {{ languageLabel }}
        </span>
      </div>

      <div class="flex flex-col gap-2">
        <div class="rounded-md">
          <div
            v-if="isPrefillMode"
            data-test-id="template-preview"
            class="text-sm whitespace-pre-wrap break-words text-n-slate-12"
          >
            <!-- prettier-ignore -->
            <template v-for="(segment, index) in previewSegments" :key="`segment-${index}`"><span :class="previewSegmentClass(segment.kind)">{{ segment.text }}</span></template>
          </div>
          <div v-else class="text-sm whitespace-pre-wrap text-n-slate-12">
            {{ renderedTemplate }}
          </div>
        </div>
      </div>

      <div class="text-xs text-n-slate-11">
        {{ categoryLabel }}
      </div>
    </div>

    <div v-if="hasVariables || hasMediaHeader">
      <div v-if="hasMediaHeader" class="mb-4">
        <p class="mb-2.5 text-sm font-semibold">
          {{
            $t('WHATSAPP_TEMPLATES.PARSER.MEDIA_HEADER_LABEL', {
              type: formatType,
            }) || `${formatType} Header`
          }}
        </p>
        <div class="flex items-center mb-2.5">
          <Input
            :model-value="processedParams.header?.media_url || ''"
            type="url"
            class="flex-1"
            :placeholder="
              t('WHATSAPP_TEMPLATES.PARSER.MEDIA_URL_LABEL', {
                type: formatType,
              })
            "
            @update:model-value="updateMediaUrl"
          />
        </div>
        <div v-if="isDocumentTemplate" class="flex items-center mb-2.5">
          <Input
            :model-value="processedParams.header?.media_name || ''"
            type="text"
            class="flex-1"
            :placeholder="
              t('WHATSAPP_TEMPLATES.PARSER.DOCUMENT_NAME_PLACEHOLDER')
            "
            @update:model-value="updateMediaName"
          />
        </div>
      </div>

      <!-- Body Variables Section (com preenchimento automático) -->
      <div v-if="processedParams.body && isPrefillMode">
        <p
          v-if="pendingVariableKeys.length"
          class="mb-2.5 text-sm font-semibold"
        >
          {{ t('WHATSAPP_TEMPLATES.PARSER.PREFILL.PENDING_LABEL') }}
        </p>
        <div
          v-for="key in pendingVariableKeys"
          :key="`pending-${key}`"
          class="mb-2.5"
          data-test-id="pending-variable"
        >
          <Input
            v-model="processedParams.body[key]"
            type="text"
            :label="getVariableFieldLabel(key)"
            :placeholder="t('WHATSAPP_TEMPLATES.PARSER.PREFILL.PLACEHOLDER')"
          />
        </div>
        <div v-if="autoFilledVariableKeys.length" class="mb-2.5">
          <button
            type="button"
            data-test-id="toggle-auto-filled"
            class="p-0 text-xs underline bg-transparent border-0 text-n-slate-11 hover:text-n-slate-12 underline-offset-2"
            :aria-expanded="showAutoFilledFields"
            @click="showAutoFilledFields = !showAutoFilledFields"
          >
            {{ autoFilledToggleLabel }}
          </button>
          <div v-if="showAutoFilledFields" class="mt-2.5">
            <div
              v-for="key in autoFilledVariableKeys"
              :key="`auto-${key}`"
              class="mb-2.5"
              data-test-id="auto-filled-variable"
            >
              <Input
                v-model="processedParams.body[key]"
                type="text"
                :label="getVariableFieldLabel(key)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Body Variables Section -->
      <div v-else-if="processedParams.body">
        <p class="mb-2.5 text-sm font-semibold">
          {{ $t('WHATSAPP_TEMPLATES.PARSER.VARIABLES_LABEL') }}
        </p>
        <div
          v-for="(variable, key) in processedParams.body"
          :key="`body-${key}`"
          class="flex items-center mb-2.5"
        >
          <Input
            v-model="processedParams.body[key]"
            type="text"
            class="flex-1"
            :placeholder="
              t('WHATSAPP_TEMPLATES.PARSER.VARIABLE_PLACEHOLDER', {
                variable: key,
              })
            "
          />
        </div>
      </div>

      <!-- Button Variables Section -->
      <div v-if="processedParams.buttons">
        <p class="mb-2.5 text-sm font-semibold">
          {{ t('WHATSAPP_TEMPLATES.PARSER.BUTTON_PARAMETERS') }}
        </p>
        <div
          v-for="(button, index) in processedParams.buttons"
          :key="`button-${index}`"
          class="flex items-center mb-2.5"
        >
          <Input
            v-model="processedParams.buttons[index].parameter"
            type="text"
            class="flex-1"
            :placeholder="t('WHATSAPP_TEMPLATES.PARSER.BUTTON_PARAMETER')"
          />
        </div>
      </div>
      <p
        v-if="v$.$dirty && v$.$invalid"
        class="p-2.5 text-center rounded-md bg-n-ruby-9/20 text-n-ruby-9"
      >
        {{ $t('WHATSAPP_TEMPLATES.PARSER.FORM_ERROR_MESSAGE') }}
      </p>
    </div>

    <slot
      name="actions"
      :send-message="sendMessage"
      :reset-template="resetTemplate"
      :go-back="goBack"
      :is-valid="!v$.$invalid"
      :disabled="isFormInvalid"
    />
  </div>
</template>
