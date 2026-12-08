// Trama: abrir um contato pela busca da lista (conversa existente ou rascunho no
// painel central) e enviar o rascunho. Contato novo e conversa só são criados no
// envio, com o mesmo payload e a mesma action da janela "Nova conversa".
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useI18n } from 'vue-i18n';
import camelcaseKeys from 'camelcase-keys';
import { useStore } from 'dashboard/composables/store';
import { useAlert } from 'dashboard/composables';
import ContactAPI from 'dashboard/api/contacts';
import { emitter } from 'shared/helpers/mitt';
import { conversationUrl, frontendURL } from 'dashboard/helper/URLHelper';
import {
  createNewContact,
  fetchContactableInboxes,
  mergeInboxDetails,
  prepareNewMessagePayload,
  prepareWhatsAppMessagePayload,
} from 'dashboard/components-next/NewConversation/helpers/composeConversationHelper';
import {
  caixasDeWhatsApp,
  caminhoDaLista,
  conversaMaisRecente,
  escolherCaixa,
  isCaixaOficial,
  nomeValido,
} from 'dashboard/helper/tramaNovaConversaHelper';

// Estado único: a busca (lista) abre, o painel central mostra.
const rascunho = ref(null);
const abrindo = ref('');
const enviando = ref(false);
let ultimoPedido = 0;

export const chaveDoContato = contato =>
  String(contato?.id || contato?.phoneNumber || '');

export const descartarRascunho = () => {
  rascunho.value = null;
};

export function useTramaNovaConversa() {
  const store = useStore();
  const router = useRouter();
  const route = useRoute();
  const { t } = useI18n();

  const caminhoDaConversa = (conversaId, inboxId) =>
    frontendURL(
      conversationUrl({
        accountId: store.getters.getCurrentAccountId,
        activeInbox:
          Number(route.params.inbox_id) === inboxId ? inboxId : undefined,
        id: conversaId,
      })
    );

  const abrirConversa = conversa => {
    descartarRascunho();
    return router.push(caminhoDaConversa(conversa.id, conversa.inbox_id));
  };

  const caixasContataveis = async contactId =>
    caixasDeWhatsApp(
      mergeInboxDetails(
        await fetchContactableInboxes(contactId),
        store.getters['inboxes/getInboxes']
      )
    );

  const abrirContato = async contato => {
    ultimoPedido += 1;
    const pedido = ultimoPedido;
    // Clicar de novo no mesmo número mantém o rascunho (nome, texto e o contato
    // que um envio com erro já tenha criado).
    if (!contato.id && rascunho.value?.chave === chaveDoContato(contato)) {
      abrindo.value = '';
      return;
    }
    const caminhoInicial = route.path;
    const caixaDaRotaId = route.params.inbox_id;
    // Outro clique ou troca de tela durante a busca: este pedido já não vale.
    const superado = () =>
      pedido !== ultimoPedido || route.path !== caminhoInicial;

    abrindo.value = chaveDoContato(contato);
    try {
      let caixas;
      let conversas = [];
      if (contato.id) {
        // Se a lista de conversas falhar, não abre rascunho: poderia duplicar.
        const [contataveis, resposta] = await Promise.all([
          caixasContataveis(contato.id),
          ContactAPI.getConversations(contato.id),
        ]);
        caixas = contataveis;
        conversas = resposta.data.payload || [];
      } else {
        caixas = caixasDeWhatsApp(
          camelcaseKeys(store.getters['inboxes/getInboxes'], { deep: true })
        );
      }
      if (superado()) return;

      if (!caixas.length) {
        useAlert(t('CONVERSATION.TRAMA_NOVA.SEM_CAIXA'));
        return;
      }

      const caixa = escolherCaixa({ caixas, caixaDaRotaId, conversas });
      const existente = caixa && conversaMaisRecente(conversas, [caixa.id]);
      if (existente) {
        await abrirConversa(existente);
        return;
      }

      const rota = caminhoDaLista(caminhoInicial);
      if (rota !== caminhoInicial) await router.push(rota);
      if (pedido !== ultimoPedido) return;

      store.dispatch('clearSelectedState');
      rascunho.value = {
        // Não muda quando o contato novo ganha id no meio do envio.
        chave: chaveDoContato(contato),
        contato,
        caixas,
        conversas,
        caixaId: caixa?.id || null,
        // Só usado por número novo, que precisa de nome antes do envio.
        nome: '',
        texto: '',
        rota,
      };
    } catch (error) {
      useAlert(t('CONVERSATION.TRAMA_NOVA.ERRO_ABRIR'));
    } finally {
      if (pedido === ultimoPedido) abrindo.value = '';
    }
  };

  // "Enviar por": se a caixa escolhida já tem conversa, abre a conversa.
  const trocarCaixa = async caixaId => {
    const atual = rascunho.value;
    if (!atual || enviando.value) return;
    const existente = conversaMaisRecente(atual.conversas, [caixaId]);
    if (existente) {
      await abrirConversa(existente);
      return;
    }
    atual.caixaId = caixaId;
  };

  // modelo = { message, templateParams } (oficial); texto = demais caixas.
  const enviar = async ({ texto = '', modelo = null }) => {
    const atual = rascunho.value;
    if (!atual || enviando.value) return false;
    let caixa = atual.caixas.find(item => item.id === atual.caixaId);
    if (!caixa) return false;
    // Oficial só abre conversa com modelo.
    if (!modelo && (isCaixaOficial(caixa) || !texto.trim())) return false;
    // Número novo não vira contato sem nome.
    const nome = atual.nome.trim();
    if (!atual.contato.id && !nomeValido(nome)) return false;

    enviando.value = true;
    try {
      if (!atual.contato.id) {
        // Guardado no rascunho: tentar de novo não recria o contato.
        atual.contato = await createNewContact(atual.contato.phoneNumber, nome);
      }
      if (!caixa.sourceId) {
        atual.caixas = await caixasContataveis(atual.contato.id);
        caixa = atual.caixas.find(item => item.id === atual.caixaId);
        if (!caixa) throw new Error('caixa indisponível');
      }

      const comum = {
        targetInbox: caixa,
        selectedContact: atual.contato,
        currentUser: store.getters.getCurrentUser,
      };
      const params = modelo
        ? prepareWhatsAppMessagePayload({ ...comum, ...modelo })
        : prepareNewMessagePayload({
            ...comum,
            message: texto,
            subject: '',
            ccEmails: '',
            bccEmails: '',
          });

      const conversa = await store.dispatch('contactConversations/create', {
        params,
        isFromWhatsApp: !!modelo,
      });

      const destino = caminhoDaConversa(conversa.id, caixa.id);
      if (rascunho.value === atual) {
        descartarRascunho();
        emitter.emit('clearSearchInput');
        await router.push(destino);
      } else {
        // O atendente saiu do rascunho durante o envio: não puxar de volta.
        useAlert(t('COMPOSE_NEW_CONVERSATION.FORM.SUCCESS_MESSAGE'), {
          type: 'link',
          to: destino,
          message: t('COMPOSE_NEW_CONVERSATION.FORM.GO_TO_CONVERSATION'),
        });
      }
      return true;
    } catch (error) {
      useAlert(
        error?.response?.data?.message ||
          t('COMPOSE_NEW_CONVERSATION.FORM.ERROR_MESSAGE')
      );
      return false;
    } finally {
      enviando.value = false;
    }
  };

  return { rascunho, abrindo, enviando, abrirContato, trocarCaixa, enviar };
}
