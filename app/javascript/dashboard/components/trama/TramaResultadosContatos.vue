<script setup>
// Trama: contatos encontrados pela busca da lista, no lugar das conversas.
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { debounce } from '@chatwoot/utils';
import { useAlert } from 'dashboard/composables';
import Avatar from 'next/avatar/Avatar.vue';
import Spinner from 'dashboard/components-next/spinner/Spinner.vue';
import { createContactSearcher } from 'dashboard/components-next/NewConversation/helpers/composeConversationHelper';
import {
  chaveDoContato,
  useTramaNovaConversa,
} from 'dashboard/composables/useTramaNovaConversa';
import {
  normalizarTelefone,
  termoDeBusca,
  variantesNonoDigito,
} from 'dashboard/helper/tramaNovaConversaHelper';

const props = defineProps({
  termo: { type: String, required: true },
});

const emit = defineEmits(['buscarMensagens']);

const { t } = useI18n();
const { rascunho, abrindo, abrirContato } = useTramaNovaConversa();

const buscar = createContactSearcher();
const contatos = ref([]);
const buscando = ref(true);
const falhou = ref(false);
let versao = 0;

const termoLimpo = computed(() => props.termo.trim());
const telefone = computed(() => normalizarTelefone(termoLimpo.value));
const chaveSelecionada = computed(() =>
  chaveDoContato(rascunho.value?.contato)
);

const executarBusca = debounce(
  async () => {
    const minha = versao;
    const tentativas = [
      termoDeBusca(termoLimpo.value),
      ...variantesNonoDigito(telefone.value),
    ];
    try {
      let encontrados = [];
      // eslint-disable-next-line no-restricted-syntax
      for (const tentativa of tentativas) {
        // eslint-disable-next-line no-await-in-loop
        encontrados = await buscar(tentativa);
        if (minha !== versao || encontrados === null) return;
        if (encontrados.length) break;
      }
      contatos.value = encontrados;
      buscando.value = false;
    } catch (error) {
      if (minha !== versao) return;
      falhou.value = true;
      buscando.value = false;
      useAlert(t('COMPOSE_NEW_CONVERSATION.CONTACT_SEARCH.ERROR_MESSAGE'));
    }
  },
  400,
  false
);

watch(
  termoLimpo,
  () => {
    versao += 1;
    contatos.value = [];
    buscando.value = true;
    falhou.value = false;
    executarBusca();
  },
  { immediate: true }
);

const abrirNumero = () =>
  abrirContato({ id: null, name: '', phoneNumber: telefone.value });
</script>

<template>
  <div
    class="trama-contatos flex-1 min-h-0 overflow-y-auto"
    data-test-id="trama-contatos"
  >
    <p v-if="buscando" class="trama-contatos-aviso" aria-live="polite">
      {{ t('CONVERSATION.TRAMA_NOVA.BUSCANDO') }}
    </p>
    <template v-else>
      <button
        v-for="contato in contatos"
        :key="contato.id"
        type="button"
        class="trama-contatos-linha"
        :class="{ 'is-ativa': chaveSelecionada === chaveDoContato(contato) }"
        data-test-id="trama-contato"
        @click="abrirContato(contato)"
      >
        <Avatar
          :name="contato.name"
          :src="contato.thumbnail"
          :size="40"
          solido
          rounded-full
        />
        <span class="flex-1 min-w-0">
          <span class="block truncate trama-contatos-nome">
            {{ contato.name || contato.phoneNumber }}
          </span>
          <span class="block truncate trama-contatos-sub">
            {{ contato.phoneNumber || contato.email }}
          </span>
        </span>
        <Spinner
          v-if="abrindo === chaveDoContato(contato)"
          class="text-n-brand"
        />
      </button>
      <button
        v-if="!contatos.length && !falhou && telefone"
        type="button"
        class="trama-contatos-linha"
        data-test-id="trama-contato-numero"
        @click="abrirNumero"
      >
        <span class="trama-contatos-icone">
          <span class="i-ph-whatsapp-logo size-5" aria-hidden="true" />
        </span>
        <span class="flex-1 min-w-0">
          <span class="block truncate trama-contatos-nome">
            {{ telefone }}
          </span>
          <span class="block truncate trama-contatos-sub">
            {{ t('CONVERSATION.TRAMA_NOVA.CONVERSAR_NUMERO') }}
          </span>
        </span>
        <Spinner v-if="abrindo === telefone" class="text-n-brand" />
      </button>
      <p
        v-else-if="!contatos.length && !falhou"
        class="trama-contatos-aviso"
        data-test-id="trama-contatos-vazio"
      >
        <span class="block">{{
          t('CONVERSATION.TRAMA_NOVA.SEM_RESULTADO')
        }}</span>
        <span class="block">
          {{ t('CONVERSATION.TRAMA_NOVA.SEM_RESULTADO_DICA') }}
        </span>
      </p>
    </template>
    <button
      type="button"
      class="trama-contatos-linha trama-contatos-mensagens"
      data-test-id="trama-buscar-mensagens"
      @click="emit('buscarMensagens')"
    >
      <span class="trama-contatos-icone">
        <span class="i-lucide-search size-4" aria-hidden="true" />
      </span>
      <span class="flex-1 min-w-0 truncate">
        {{
          t('CONVERSATION.TRAMA_NOVA.BUSCAR_MENSAGENS', { termo: termoLimpo })
        }}
      </span>
    </button>
  </div>
</template>
