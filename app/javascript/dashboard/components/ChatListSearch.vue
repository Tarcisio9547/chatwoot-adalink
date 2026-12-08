<script setup>
// Trama: campo de busca no topo da lista de conversas (cara de WhatsApp).
// Não filtra a lista carregada (ela é paginada e só teria parte das conversas):
// ao apertar Enter, abre a busca completa do Chatwoot (rota "search") já com o
// termo, que procura em conversas, mensagens e contatos.
// Dentro do CRM, a partir de 2 letras a coluna mostra os contatos encontrados.
// O <form> é a âncora do seletor de caixa que o CRM injeta: não renomear.
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useMapGetter } from 'dashboard/composables/store.js';
import { useEmitter } from 'dashboard/composables/emitter';
import { isTramaEmbutido } from 'dashboard/helper/tramaNovaConversaHelper';
import TramaResultadosContatos from './trama/TramaResultadosContatos.vue';

const props = defineProps({
  // Recolhida (76 px) o campo some; os resultados somem junto.
  listaRecolhida: { type: Boolean, default: false },
});

const emit = defineEmits(['buscaAtiva']);

const router = useRouter();
const accountId = useMapGetter('getCurrentAccountId');

const term = ref('');
const input = ref(null);
const embutido = isTramaEmbutido();

const buscandoContatos = computed(
  () => embutido && !props.listaRecolhida && term.value.trim().length >= 2
);
watch(buscandoContatos, ativa => emit('buscaAtiva', ativa));

const openSearch = () => {
  const q = term.value.trim();
  router.push({
    name: 'search',
    params: { accountId: accountId.value },
    ...(q && { query: { q } }),
  });
};

useEmitter('clearSearchInput', () => {
  term.value = '';
});

useEmitter('tramaFocarBusca', () => {
  input.value?.focus();
});
</script>

<template>
  <form
    class="trama-lista-busca relative mx-3 mb-1.5"
    role="search"
    @submit.prevent="openSearch"
  >
    <span
      class="i-lucide-search trama-lista-busca-icone absolute size-4 top-2.5 ltr:left-3.5 rtl:right-3.5 pointer-events-none"
      aria-hidden="true"
    />
    <input
      ref="input"
      v-model="term"
      type="search"
      enterkeyhint="search"
      class="reset-base trama-lista-busca-campo block w-full h-9 m-0 border-0 rounded-lg ltr:pl-11 ltr:pr-3 rtl:pr-11 rtl:pl-3 py-0 text-sm"
      :placeholder="$t('CHAT_LIST.SEARCH.LIST_PLACEHOLDER')"
      :aria-label="$t('CHAT_LIST.SEARCH.LIST_PLACEHOLDER')"
      @keydown.esc="term = ''"
    />
  </form>
  <TramaResultadosContatos
    v-if="buscandoContatos"
    :termo="term"
    @buscar-mensagens="openSearch"
  />
</template>
