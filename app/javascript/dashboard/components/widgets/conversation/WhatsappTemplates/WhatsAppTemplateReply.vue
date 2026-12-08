<script setup>
import WhatsAppTemplateParser from 'dashboard/components-next/whatsapp/WhatsAppTemplateParser.vue';
import NextButton from 'dashboard/components-next/button/Button.vue';

defineProps({
  template: {
    type: Object,
    default: () => ({}),
  },
  prefill: {
    type: Object,
    default: () => ({}),
  },
  askContactName: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['sendMessage', 'resetTemplate', 'contactNameInput']);

const handleSendMessage = payload => {
  emit('sendMessage', payload);
};

const handleResetTemplate = () => {
  emit('resetTemplate');
};
</script>

<template>
  <div class="trama-tpl-form w-full">
    <WhatsAppTemplateParser
      :template="template"
      :prefill="prefill"
      :ask-contact-name="askContactName"
      @send-message="handleSendMessage"
      @reset-template="handleResetTemplate"
      @contact-name-input="emit('contactNameInput', $event)"
    >
      <template #actions="{ sendMessage, resetTemplate, disabled, missing }">
        <footer class="trama-modelos-rodape">
          <p class="trama-modelos-falta" aria-live="polite">{{ missing }}</p>
          <div class="trama-modelos-acoes">
            <NextButton
              faded
              slate
              type="reset"
              :label="$t('WHATSAPP_TEMPLATES.PARSER.GO_BACK_LABEL')"
              @click="resetTemplate"
            />
            <NextButton
              type="button"
              class="trama-modelos-enviar"
              :label="$t('WHATSAPP_TEMPLATES.PARSER.SEND_MESSAGE_LABEL')"
              :disabled="disabled"
              @click="sendMessage"
            />
          </div>
        </footer>
      </template>
    </WhatsAppTemplateParser>
  </div>
</template>
