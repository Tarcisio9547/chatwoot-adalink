<script setup>
import { ref, computed, toRef, watch, nextTick, onMounted } from 'vue';
import { useAlert } from 'dashboard/composables';
import { useFunctionGetter, useStore } from 'dashboard/composables/store';
import {
  COMPONENT_TYPES,
  findComponentByType,
} from 'dashboard/helper/templateHelper';
import {
  humanizeTemplateName,
  normalizeText,
} from 'dashboard/helper/templatePrefillHelper';
import Icon from 'dashboard/components-next/icon/Icon.vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  inboxId: {
    type: Number,
    default: undefined,
  },
});

const emit = defineEmits(['onSelect']);

const { t } = useI18n();
const store = useStore();
const query = ref('');
const isRefreshing = ref(false);
const activeIndex = ref(0);
const searchInput = ref(null);
const listRef = ref(null);

const whatsAppTemplateMessages = useFunctionGetter(
  'inboxes/getFilteredWhatsAppTemplates',
  toRef(props, 'inboxId')
);

const getTemplateBody = template =>
  findComponentByType(template, COMPONENT_TYPES.BODY)?.text || '';

const CATEGORY_LABELS = {
  UTILITY: () => t('WHATSAPP_TEMPLATES.PICKER.CATEGORIES.UTILITY'),
  MARKETING: () => t('WHATSAPP_TEMPLATES.PICKER.CATEGORIES.MARKETING'),
  AUTHENTICATION: () =>
    t('WHATSAPP_TEMPLATES.PICKER.CATEGORIES.AUTHENTICATION'),
};

const getCategoryLabel = category => {
  const label = CATEGORY_LABELS[String(category || '').toUpperCase()];
  return label ? label() : category || '';
};

// Modelos com o mesmo nome (idiomas diferentes) mostram o idioma para
// o atendente conseguir distinguir.
const duplicatedNames = computed(() => {
  const counts = {};
  (whatsAppTemplateMessages.value || []).forEach(template => {
    counts[template.name] = (counts[template.name] || 0) + 1;
  });
  return new Set(Object.keys(counts).filter(name => counts[name] > 1));
});

const templateItems = computed(() =>
  (whatsAppTemplateMessages.value || [])
    .map(template => {
      const title = humanizeTemplateName(template.name);
      const body = getTemplateBody(template);
      const meta = [getCategoryLabel(template.category)];
      if (duplicatedNames.value.has(template.name) && template.language) {
        meta.push(template.language);
      }
      return {
        template,
        key: template.id ?? `${template.name}-${template.language}`,
        title,
        body: body.replace(/\s+/g, ' ').trim(),
        meta: meta.filter(Boolean).join(' · '),
        searchText: normalizeText(`${title} ${template.name} ${body}`),
      };
    })
    .sort((a, b) =>
      a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' })
    )
);

const filteredItems = computed(() => {
  const terms = normalizeText(query.value).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return templateItems.value;
  return templateItems.value.filter(item =>
    terms.every(term => item.searchText.includes(term))
  );
});

watch(query, () => {
  activeIndex.value = 0;
});

const scrollActiveIntoView = () => {
  nextTick(() => {
    const element = listRef.value?.querySelector(
      `[data-index="${activeIndex.value}"]`
    );
    element?.scrollIntoView?.({ block: 'nearest' });
  });
};

const selectTemplate = item => {
  if (item) emit('onSelect', item.template);
};

const moveActive = step => {
  const total = filteredItems.value.length;
  if (!total) return;
  activeIndex.value = (activeIndex.value + step + total) % total;
  scrollActiveIntoView();
};

const onSearchKeydown = event => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveActive(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveActive(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    selectTemplate(filteredItems.value[activeIndex.value]);
  }
};

const refreshTemplates = async () => {
  isRefreshing.value = true;
  try {
    await store.dispatch('inboxes/syncTemplates', props.inboxId);
    useAlert(t('WHATSAPP_TEMPLATES.PICKER.REFRESH_SUCCESS'));
  } catch (error) {
    useAlert(t('WHATSAPP_TEMPLATES.PICKER.REFRESH_ERROR'));
  } finally {
    isRefreshing.value = false;
  }
};

onMounted(() => {
  nextTick(() => searchInput.value?.focus());
});

defineExpose({ filteredItems, activeIndex });
</script>

<template>
  <div class="trama-tpl-picker w-full min-w-0">
    <div class="trama-tpl-busca flex gap-2 mb-2.5">
      <div
        class="flex flex-1 gap-1 items-center px-2.5 py-0 min-w-0 rounded-lg bg-n-alpha-black2 outline outline-1 outline-n-weak hover:outline-n-slate-6 dark:hover:outline-n-slate-6 focus-within:outline-n-brand dark:focus-within:outline-n-brand"
      >
        <fluent-icon icon="search" class="text-n-slate-12" size="16" />
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          data-test-id="template-search"
          :placeholder="t('WHATSAPP_TEMPLATES.PICKER.SEARCH_PLACEHOLDER')"
          class="reset-base w-full h-9 bg-transparent text-n-slate-12 !text-sm !outline-0"
          @keydown="onSearchKeydown"
        />
      </div>
      <button
        :disabled="isRefreshing"
        class="flex justify-center items-center w-9 h-9 rounded-lg shrink-0 bg-n-alpha-black2 outline outline-1 outline-n-weak hover:outline-n-slate-6 dark:hover:outline-n-slate-6 hover:bg-n-alpha-2 dark:hover:bg-n-solid-2 disabled:opacity-50 disabled:cursor-not-allowed"
        :title="t('WHATSAPP_TEMPLATES.PICKER.REFRESH_BUTTON')"
        @click="refreshTemplates"
      >
        <Icon
          icon="i-lucide-refresh-ccw"
          class="text-n-slate-12 size-4"
          :class="{ 'animate-spin': isRefreshing }"
        />
      </button>
    </div>
    <div
      ref="listRef"
      role="listbox"
      class="trama-tpl-lista bg-n-background outline-n-container outline outline-1 rounded-lg max-h-[min(22rem,55vh)] overflow-y-auto overflow-x-hidden p-1"
    >
      <button
        v-for="(item, index) in filteredItems"
        :key="item.key"
        type="button"
        role="option"
        :data-index="index"
        data-test-id="template-option"
        :aria-selected="index === activeIndex"
        class="block px-2.5 py-2 w-full min-w-0 text-left rounded-md cursor-pointer"
        :class="
          index === activeIndex
            ? 'bg-n-alpha-2 dark:bg-n-solid-3'
            : 'hover:bg-n-alpha-1 dark:hover:bg-n-solid-2'
        "
        @mousemove="activeIndex = index"
        @click="selectTemplate(item)"
      >
        <span class="flex gap-2 justify-between items-baseline min-w-0">
          <span
            class="text-sm font-medium truncate text-n-slate-12"
            data-test-id="template-title"
          >
            {{ item.title }}
          </span>
          <span v-if="item.meta" class="text-xs shrink-0 text-n-slate-10">
            {{ item.meta }}
          </span>
        </span>
        <span class="block mt-0.5 text-xs truncate text-n-slate-11">
          {{ item.body }}
        </span>
      </button>
      <div v-if="!filteredItems.length" class="py-8 text-center">
        <div v-if="query && whatsAppTemplateMessages.length">
          <p>
            {{ t('WHATSAPP_TEMPLATES.PICKER.NO_TEMPLATES_FOUND') }}
            <strong>{{ query }}</strong>
          </p>
        </div>
        <div v-else-if="!whatsAppTemplateMessages.length" class="space-y-4">
          <p class="text-n-slate-11">
            {{ t('WHATSAPP_TEMPLATES.PICKER.NO_TEMPLATES_AVAILABLE') }}
          </p>
        </div>
      </div>
    </div>
  </div>
</template>
