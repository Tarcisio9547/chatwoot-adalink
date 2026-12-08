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

const PER_PAGE = 6;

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

// A página é a do item marcado: as setas do teclado atravessam as páginas sem
// um segundo estado para manter em sincronia.
const pageCount = computed(() =>
  Math.max(1, Math.ceil(filteredItems.value.length / PER_PAGE))
);
const page = computed(() => Math.floor(activeIndex.value / PER_PAGE));
const pageStart = computed(() => page.value * PER_PAGE);
const pageItems = computed(() =>
  filteredItems.value.slice(pageStart.value, pageStart.value + PER_PAGE)
);

// Sincronizar os modelos pode encurtar a lista com a última página aberta.
watch(
  () => filteredItems.value.length,
  total => {
    if (activeIndex.value >= total) activeIndex.value = Math.max(total - 1, 0);
  }
);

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

const goToPage = target => {
  activeIndex.value = target * PER_PAGE;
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

const focusSearch = () => {
  nextTick(() => searchInput.value?.focus());
};

onMounted(focusSearch);

defineExpose({ filteredItems, activeIndex, focusSearch });
</script>

<template>
  <div class="trama-tpl-picker w-full min-w-0">
    <div class="trama-tpl-busca flex gap-2">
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
      class="trama-tpl-lista flex overflow-x-hidden overflow-y-auto flex-col flex-1 min-h-0"
    >
      <button
        v-for="(item, offset) in pageItems"
        :key="item.key"
        type="button"
        role="option"
        :data-index="pageStart + offset"
        data-test-id="template-option"
        :aria-selected="pageStart + offset === activeIndex"
        class="flex flex-col grow-0 shrink basis-[52px] justify-center px-5 w-full min-w-0 min-h-[42px] text-left cursor-pointer"
        :class="
          pageStart + offset === activeIndex
            ? 'bg-n-alpha-2 dark:bg-n-solid-3'
            : 'hover:bg-n-alpha-1 dark:hover:bg-n-solid-2'
        "
        @mousemove="activeIndex = pageStart + offset"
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
        <span class="block text-xs truncate text-n-slate-11">
          {{ item.body }}
        </span>
      </button>
      <div v-if="!filteredItems.length" class="px-5 py-8 text-center">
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
    <div class="trama-modelos-rodape trama-tpl-paginas">
      <span class="trama-tpl-total" data-test-id="template-total">
        {{ t('WHATSAPP_TEMPLATES.PICKER.TOTAL', filteredItems.length) }}
      </span>
      <button
        type="button"
        class="trama-tpl-seta"
        data-test-id="template-prev"
        :disabled="page === 0"
        :aria-label="t('WHATSAPP_TEMPLATES.PICKER.PREVIOUS_PAGE')"
        @mousedown.prevent
        @click="goToPage(page - 1)"
      >
        <span class="i-lucide-chevron-left size-4" aria-hidden="true" />
      </button>
      <span class="trama-tpl-pagina" data-test-id="template-page">
        {{
          t('WHATSAPP_TEMPLATES.PICKER.PAGE', {
            page: page + 1,
            pages: pageCount,
          })
        }}
      </span>
      <button
        type="button"
        class="trama-tpl-seta"
        data-test-id="template-next"
        :disabled="page + 1 >= pageCount"
        :aria-label="t('WHATSAPP_TEMPLATES.PICKER.NEXT_PAGE')"
        @mousedown.prevent
        @click="goToPage(page + 1)"
      >
        <span class="i-lucide-chevron-right size-4" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
