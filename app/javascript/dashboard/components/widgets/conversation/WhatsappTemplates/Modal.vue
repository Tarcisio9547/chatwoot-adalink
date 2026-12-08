<script>
import { mapGetters } from 'vuex';
import { humanizeTemplateName } from 'dashboard/helper/templatePrefillHelper';
import TemplatesPicker from './TemplatesPicker.vue';
import WhatsAppTemplateReply from './WhatsAppTemplateReply.vue';
export default {
  components: {
    TemplatesPicker,
    WhatsAppTemplateReply,
  },
  props: {
    show: {
      type: Boolean,
      default: false,
    },
    inboxId: {
      type: Number,
      default: undefined,
    },
    // Trama: nome do cliente quando ainda não há conversa (rascunho). Sem a
    // prop, vale o nome da conversa aberta.
    contactName: {
      type: String,
      default: null,
    },
    // Trama: número sem contato ainda, o modal pede o nome do cliente.
    askContactName: {
      type: Boolean,
      default: false,
    },
  },
  emits: ['onSend', 'cancel', 'update:show', 'contactNameInput'],
  data() {
    return {
      selectedWaTemplate: null,
    };
  },
  computed: {
    ...mapGetters({
      currentChat: 'getSelectedChat',
      currentUser: 'getCurrentUser',
    }),
    // Nomes usados para preencher sozinho as variáveis do modelo.
    templatePrefill() {
      return {
        contactName:
          this.contactName ?? (this.currentChat?.meta?.sender?.name || ''),
        agentName:
          this.currentUser?.available_name || this.currentUser?.name || '',
      };
    },
    localShow: {
      get() {
        return this.show;
      },
      set(value) {
        this.$emit('update:show', value);
      },
    },
    modalHeaderContent() {
      return this.selectedWaTemplate
        ? humanizeTemplateName(this.selectedWaTemplate.name)
        : this.$t('WHATSAPP_TEMPLATES.MODAL.SUBTITLE');
    },
  },
  methods: {
    pickTemplate(template) {
      this.selectedWaTemplate = template;
    },
    onResetTemplate() {
      this.selectedWaTemplate = null;
      this.$refs.picker?.focusSearch();
    },
    onSendMessage(message) {
      this.$emit('onSend', message);
    },
    onClose() {
      this.$emit('cancel');
    },
    // Mesmo efeito do X do woot-modal, que aqui fica na faixa.
    fechar() {
      this.localShow = false;
      this.onClose();
    },
  },
};
</script>

<template>
  <woot-modal
    v-model:show="localShow"
    :on-close="onClose"
    :show-close-button="false"
    size="trama-modelos"
  >
    <header class="trama-modelos-faixa">
      <span class="trama-modelos-icone" aria-hidden="true">
        <span class="i-ph-whatsapp-logo size-5" />
      </span>
      <div class="flex-1 min-w-0">
        <h2 class="trama-modelos-titulo font-sora">
          {{ $t('WHATSAPP_TEMPLATES.MODAL.TITLE') }}
        </h2>
        <p class="trama-modelos-sub truncate">{{ modalHeaderContent }}</p>
      </div>
      <button
        type="button"
        class="trama-modelos-fechar"
        :aria-label="$t('WHATSAPP_TEMPLATES.MODAL.CLOSE')"
        @click="fechar"
      >
        <span class="i-lucide-x size-4" aria-hidden="true" />
      </button>
    </header>
    <!-- v-show: Voltar encontra a mesma busca e a mesma página. -->
    <TemplatesPicker
      v-show="!selectedWaTemplate"
      ref="picker"
      :inbox-id="inboxId"
      @on-select="pickTemplate"
    />
    <WhatsAppTemplateReply
      v-if="selectedWaTemplate"
      :template="selectedWaTemplate"
      :prefill="templatePrefill"
      :ask-contact-name="askContactName"
      @reset-template="onResetTemplate"
      @send-message="onSendMessage"
      @contact-name-input="$emit('contactNameInput', $event)"
    />
  </woot-modal>
</template>
