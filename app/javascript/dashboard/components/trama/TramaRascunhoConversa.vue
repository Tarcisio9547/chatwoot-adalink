<script setup>
// Trama: conversa ainda não criada, no painel central. No WhatsApp oficial fica
// travada como a janela de 24 h fechada (só modelo); nas demais caixas, texto.
import { computed, defineAsyncComponent, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { vOnClickOutside } from '@vueuse/components';
import { useMapGetter } from 'dashboard/composables/store';
import { useUISettings } from 'dashboard/composables/useUISettings';
import {
  descartarRascunho,
  useTramaNovaConversa,
} from 'dashboard/composables/useTramaNovaConversa';
import {
  isCaixaOficial,
  nomeValido,
} from 'dashboard/helper/tramaNovaConversaHelper';
import {
  appendSignature,
  getEffectiveChannelType,
} from 'dashboard/helper/editorHelper';
import { REPLY_POLICY } from 'shared/constants/links';
import Avatar from 'next/avatar/Avatar.vue';
import Banner from 'dashboard/components/ui/Banner.vue';
import WhatsappTemplates from 'dashboard/components/widgets/conversation/WhatsappTemplates/Modal.vue';

defineProps({
  isOnExpandedLayout: { type: Boolean, default: false },
});

const EmojiInput = defineAsyncComponent(
  () => import('shared/components/emoji/EmojiInput.vue')
);

const { t } = useI18n();
const { rascunho, enviando, trocarCaixa, enviar } = useTramaNovaConversa();
const { fetchSignatureFlagFromUISettings, isEditorHotKeyEnabled } =
  useUISettings();
const messageSignature = useMapGetter('getMessageSignature');

const menuAberto = ref(false);
const emojiAberto = ref(false);
const modelosAbertos = ref(false);

const contato = computed(() => rascunho.value?.contato || {});
const caixas = computed(() => rascunho.value?.caixas || []);
const caixa = computed(() =>
  caixas.value.find(item => item.id === rascunho.value?.caixaId)
);
const oficial = computed(() => isCaixaOficial(caixa.value));
// Número novo precisa de nome antes do envio. No oficial ele é digitado no
// próprio modal do modelo; nas caixas sem modelo, no centro do painel.
const numeroNovo = computed(() => !contato.value.id);
const pedeNomeNoCentro = computed(
  () => numeroNovo.value && !!caixa.value && !oficial.value
);
const faltaNome = computed(
  () => pedeNomeNoCentro.value && !nomeValido(rascunho.value?.nome)
);
const nomeRecusado = computed(
  () => faltaNome.value && !!rascunho.value?.nome?.trim()
);
const nomeDoCliente = computed(
  () => contato.value.name || rascunho.value?.nome?.trim() || ''
);
const travado = computed(
  () => !caixa.value || oficial.value || faltaNome.value
);
const titulo = computed(
  () => contato.value.name || contato.value.phoneNumber || contato.value.email
);
const subtitulo = computed(() =>
  [contato.value.name ? contato.value.phoneNumber : '', caixa.value?.name]
    .filter(Boolean)
    .join(' · ')
);

const placeholder = computed(() => {
  if (!caixa.value) return t('CONVERSATION.TRAMA_NOVA.ESCOLHA_CAIXA');
  if (oficial.value) {
    return t('CONVERSATION.FOOTER.MESSAGING_RESTRICTED_WHATSAPP');
  }
  return faltaNome.value
    ? t('CONVERSATION.TRAMA_NOVA.NOME_FALTA')
    : t('CONVERSATION.TRAMA_BARRA.PLACEHOLDER');
});

const podeEnviar = computed(
  () => !travado.value && !enviando.value && !!rascunho.value?.texto?.trim()
);

// "Enviar por" é um menu próprio: o CRM esconde o WhatsApp pessoal alheio por
// [role=option], e o Safari ignora isso num <option> nativo. O gatilho é um div
// porque o mesmo script some com a/button/li que citem "WhatsApp Pessoal".
const caixasAbertas = ref(false);
const gatilhoDasCaixas = ref(null);

const alternarCaixas = () => {
  if (enviando.value) return;
  caixasAbertas.value = !caixasAbertas.value;
};
const fecharCaixas = () => {
  caixasAbertas.value = false;
};
const escolherCaixaDoMenu = id => {
  if (enviando.value) return;
  fecharCaixas();
  gatilhoDasCaixas.value?.focus();
  trocarCaixa(id);
};
const onEscNasCaixas = event => {
  if (!caixasAbertas.value) return;
  event.stopPropagation();
  fecharCaixas();
  gatilhoDasCaixas.value?.focus();
};
watch(enviando, valor => {
  if (valor) fecharCaixas();
});

// Menu e modelo escolhido não podem sobreviver à troca de contato ou de caixa.
const chaveDoModal = computed(
  () => `${rascunho.value?.chave}-${caixa.value?.id}`
);
watch(chaveDoModal, () => {
  menuAberto.value = false;
  emojiAberto.value = false;
  modelosAbertos.value = false;
  fecharCaixas();
});

// O campo é recriado a cada contato (key), então o foco volta para ele.
const campoNome = ref(null);
watch(campoNome, campo => campo?.focus(), { flush: 'post' });

const abrirModelos = () => {
  menuAberto.value = false;
  modelosAbertos.value = true;
};

const enviarModelo = modelo => enviar({ modelo });
const guardarNome = nome => {
  if (rascunho.value) rascunho.value.nome = nome;
};

// Mesma assinatura que a janela "Nova conversa" acrescenta quando ligada.
const comAssinatura = texto => {
  const { channelType, medium } = caixa.value;
  if (
    !messageSignature.value ||
    !fetchSignatureFlagFromUISettings(channelType)
  ) {
    return texto;
  }
  return appendSignature(
    texto,
    messageSignature.value,
    getEffectiveChannelType(channelType, medium || '')
  );
};

const enviarTexto = () => {
  if (!podeEnviar.value) return;
  emojiAberto.value = false;
  enviar({ texto: comAssinatura(rascunho.value.texto) });
};

const onKeydown = event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  const atalho = isEditorHotKeyEnabled('cmd_enter')
    ? event.metaKey || event.ctrlKey
    : !event.shiftKey;
  if (!atalho) return;
  event.preventDefault();
  enviarTexto();
};

const inserirEmoji = emoji => {
  rascunho.value.texto += emoji;
};
</script>

<template>
  <div
    v-if="rascunho"
    class="conversation-details-wrap flex flex-col min-w-0 w-full h-full bg-n-surface-1 relative"
    :class="{
      'border-l rtl:border-l-0 rtl:border-r border-n-weak': !isOnExpandedLayout,
    }"
    data-test-id="trama-rascunho"
  >
    <div
      class="trama-conv-h trama-rascunho-cab flex items-center w-full min-w-0 gap-3 ltr:pl-4 ltr:pr-2.5 rtl:pr-4 rtl:pl-2.5"
    >
      <button
        v-if="isOnExpandedLayout"
        type="button"
        class="trama-ib"
        :aria-label="t('GENERAL_SETTINGS.BACK')"
        data-test-id="trama-rascunho-voltar"
        @click="descartarRascunho"
      >
        <span class="i-lucide-chevron-left size-5" aria-hidden="true" />
      </button>
      <Avatar
        :name="contato.name || ''"
        :src="contato.thumbnail"
        :size="40"
        solido
        rounded-full
      />
      <span class="flex flex-col flex-1 min-w-0 overflow-hidden">
        <span class="truncate trama-conv-who-nome">{{ titulo }}</span>
        <span class="truncate trama-conv-who-sub">{{ subtitulo }}</span>
      </span>
      <div v-if="caixas.length > 1" class="trama-rascunho-caixa">
        <span class="hidden lg:inline">
          {{ t('CONVERSATION.TRAMA_NOVA.ENVIAR_POR') }}
        </span>
        <div
          v-on-click-outside="fecharCaixas"
          class="trama-rascunho-seletor"
          @keydown.esc="onEscNasCaixas"
        >
          <div
            ref="gatilhoDasCaixas"
            role="button"
            tabindex="0"
            class="trama-rascunho-gatilho"
            aria-haspopup="listbox"
            :aria-expanded="caixasAbertas"
            :aria-disabled="enviando"
            data-test-id="trama-rascunho-caixa"
            @click="alternarCaixas"
            @keydown.enter.prevent="alternarCaixas"
            @keydown.space.prevent="alternarCaixas"
          >
            <span class="truncate">
              {{ caixa?.name || t('CONVERSATION.TRAMA_NOVA.ESCOLHA_CAIXA') }}
            </span>
            <span
              class="i-lucide-chevron-down size-4 shrink-0"
              aria-hidden="true"
            />
          </div>
          <ul
            v-if="caixasAbertas"
            role="listbox"
            class="reset-base trama-rascunho-opcoes ltr:right-0 rtl:left-0"
            :aria-label="t('CONVERSATION.TRAMA_NOVA.ENVIAR_POR')"
          >
            <!-- O CRM compara o texto da opção: nada além do nome aqui. -->
            <li
              v-for="item in caixas"
              :key="item.id"
              role="option"
              tabindex="0"
              class="trama-rascunho-opcao"
              :aria-selected="item.id === rascunho.caixaId"
              @click="escolherCaixaDoMenu(item.id)"
              @keydown.enter.prevent="escolherCaixaDoMenu(item.id)"
              @keydown.space.prevent="escolherCaixaDoMenu(item.id)"
            >
              {{ item.name }}
            </li>
          </ul>
        </div>
      </div>
    </div>

    <div
      class="trama-chat-fundo flex flex-1 justify-center items-start min-h-0 overflow-y-auto"
    >
      <div
        v-if="pedeNomeNoCentro"
        :key="rascunho.chave"
        class="trama-rascunho-nome"
      >
        <label for="trama-rascunho-nome">
          {{ t('CONVERSATION.TRAMA_NOVA.NOME_LABEL') }}
        </label>
        <input
          id="trama-rascunho-nome"
          ref="campoNome"
          v-model="rascunho.nome"
          type="text"
          class="reset-base"
          maxlength="255"
          autocomplete="off"
          aria-required="true"
          :aria-invalid="nomeRecusado"
          aria-describedby="trama-rascunho-nome-ajuda"
          :disabled="enviando"
          data-test-id="trama-rascunho-nome"
        />
        <p
          id="trama-rascunho-nome-ajuda"
          :class="{ 'is-erro': nomeRecusado }"
          data-test-id="trama-rascunho-nome-ajuda"
        >
          {{
            nomeRecusado
              ? t('CONVERSATION.TRAMA_NOVA.NOME_INVALIDO')
              : t('CONVERSATION.TRAMA_NOVA.NOME_AJUDA')
          }}
        </p>
      </div>
      <span v-else class="trama-sistema px-3 py-1 text-xs text-center">
        {{ t('CONVERSATION.TRAMA_NOVA.SEM_MENSAGENS') }}
      </span>
    </div>

    <div class="trama-wa-area flex relative flex-col">
      <Banner
        v-if="oficial"
        color-scheme="alert"
        class="trama-wa-aviso"
        :banner-message="t('CONVERSATION.TWILIO_WHATSAPP_CAN_REPLY')"
        :href-link="REPLY_POLICY.WHATSAPP_CLOUD"
        :href-link-text="t('CONVERSATION.24_HOURS_WINDOW')"
      />
      <div class="reply-box trama-wa-barra relative">
        <div class="trama-wa-linha">
          <div class="trama-wa-esquerda">
            <div v-if="oficial" class="relative">
              <button
                type="button"
                class="trama-wa-icone-btn"
                :class="{ 'is-active': menuAberto }"
                :aria-label="t('CONVERSATION.TRAMA_BARRA.MAIS_ACOES')"
                :aria-expanded="menuAberto"
                aria-haspopup="menu"
                :disabled="enviando"
                data-test-id="trama-rascunho-mais"
                @click.stop="menuAberto = !menuAberto"
              >
                <span class="i-ph-plus size-6" />
              </button>
              <div
                v-if="menuAberto"
                v-on-click-outside="() => (menuAberto = false)"
                class="trama-wa-pop"
                role="menu"
                @keydown.esc="menuAberto = false"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="trama-wa-pop-item"
                  data-test-id="trama-rascunho-modelo"
                  @click="abrirModelos"
                >
                  <span class="trama-wa-pop-circulo bg-[#00a884]">
                    <span class="i-ph-whatsapp-logo size-4" />
                  </span>
                  {{ t('CONVERSATION.TRAMA_BARRA.MODELO_WHATSAPP') }}
                </button>
              </div>
            </div>
            <button
              type="button"
              class="trama-wa-icone-btn"
              :disabled="travado"
              :aria-label="t('CONVERSATION.REPLYBOX.TIP_EMOJI_ICON')"
              data-test-id="trama-rascunho-emoji"
              @click.stop="emojiAberto = !emojiAberto"
            >
              <span class="i-ph-smiley size-6" />
            </button>
          </div>
          <div class="trama-wa-campo relative">
            <div
              v-if="emojiAberto"
              v-on-click-outside="() => (emojiAberto = false)"
              class="trama-rascunho-emojis"
            >
              <EmojiInput :on-click="inserirEmoji" />
            </div>
            <textarea
              v-model="rascunho.texto"
              rows="1"
              class="reset-base trama-rascunho-texto"
              :placeholder="placeholder"
              :aria-label="placeholder"
              :disabled="travado || enviando"
              data-test-id="trama-rascunho-texto"
              @keydown="onKeydown"
            />
          </div>
          <div class="trama-wa-direita">
            <button
              type="button"
              class="trama-wa-enviar"
              :disabled="!podeEnviar"
              :aria-label="t('CONVERSATION.REPLYBOX.SEND')"
              data-test-id="trama-rascunho-enviar"
              @click="enviarTexto"
            >
              <span class="i-ph-paper-plane-right-fill size-6" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <WhatsappTemplates
      v-if="oficial"
      :key="chaveDoModal"
      :inbox-id="caixa.id"
      :show="modelosAbertos"
      :contact-name="nomeDoCliente"
      :ask-contact-name="numeroNovo"
      @on-send="enviarModelo"
      @contact-name-input="guardarNome"
      @cancel="modelosAbertos = false"
    />
  </div>
</template>
