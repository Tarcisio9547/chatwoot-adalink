// Trama: regras da busca de contatos na lista e do rascunho de conversa
// (Atendimento embutido no CRM). Funções puras.
import { INBOX_TYPES } from 'dashboard/helper/inbox';
import { isPhoneLike } from 'dashboard/helper/templatePrefillHelper';

export const isTramaEmbutido = () => {
  try {
    return window.self !== window.top;
  } catch (e) {
    return true;
  }
};

// Telefone digitado -> E.164. Sem DDI, assume Brasil. null = não é telefone.
export const normalizarTelefone = valor => {
  const texto = String(valor || '').trim();
  if (!isPhoneLike(texto)) return null;

  let digitos = texto.replace(/\D/g, '');
  const comDdi = texto.startsWith('+') || digitos.startsWith('00');
  digitos = digitos.replace(/^0+/, '');
  if (digitos.length < 10 || digitos.length > 15) return null;

  // 10 ou 11 dígitos = DDD + número (inclusive o DDD 55).
  if (comDdi || digitos.length > 11) return `+${digitos}`;
  return `+55${digitos}`;
};

// O banco guarda "+5543998112040": telefone com máscara só acha pelos dígitos.
export const termoDeBusca = valor => {
  const texto = String(valor || '').trim();
  if (!isPhoneLike(texto)) return texto;
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '');
  return digitos.length >= 4 ? digitos : texto;
};

// Celular brasileiro pode estar salvo sem (ou com) o 9º dígito: procurar a
// outra forma antes de oferecer "número novo" evita contato duplicado.
export const variantesNonoDigito = telefone => {
  const partes = /^\+55(\d{2})(\d{8,9})$/.exec(telefone || '');
  if (!partes) return [];
  const [, ddd, numero] = partes;
  if (numero.length === 9 && numero[0] === '9') {
    return [`${ddd}${numero.slice(1)}`];
  }
  if (numero.length === 8 && '6789'.includes(numero[0])) {
    return [`${ddd}9${numero}`];
  }
  return [];
};

export const isCaixaOficial = caixa =>
  caixa?.channelType === INBOX_TYPES.WHATSAPP;

// Número novo só vira contato com um nome de verdade: 2+ caracteres e alguma letra.
export const nomeValido = (nome = '') => {
  const texto = nome.trim();
  return [...texto].length >= 2 && /\p{L}/u.test(texto);
};

export const caixasDeWhatsApp = (caixas = []) =>
  caixas
    .filter(caixa =>
      [INBOX_TYPES.WHATSAPP, INBOX_TYPES.API].includes(caixa.channelType)
    )
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

export const conversaMaisRecente = (conversas = [], caixaIds = []) =>
  conversas
    .filter(conversa => caixaIds.includes(conversa.inbox_id))
    .sort((a, b) => (b.last_activity_at || 0) - (a.last_activity_at || 0))[0] ||
  null;

// Caixa da rota; senão a oficial (havendo várias, a da conversa mais recente
// com o contato); senão a única possível. null = o atendente escolhe: entre
// várias caixas de WhatsApp pessoal não dá para adivinhar de quem enviar.
export const escolherCaixa = ({ caixas, caixaDaRotaId, conversas = [] }) => {
  const daRota = caixas.find(caixa => caixa.id === Number(caixaDaRotaId));
  if (daRota) return daRota;

  const oficiais = caixas.filter(isCaixaOficial);
  if (oficiais.length) {
    const ultima = conversaMaisRecente(
      conversas,
      oficiais.map(caixa => caixa.id)
    );
    return oficiais.find(caixa => caixa.id === ultima?.inbox_id) || oficiais[0];
  }

  return caixas.length === 1 ? caixas[0] : null;
};

// Tira a conversa aberta do caminho, mantendo a mesma lista.
export const caminhoDaLista = caminho =>
  caminho
    .replace(
      /(\/(?:mentions|unattended|participating)\/conversations)\/\d+\/?$/,
      '$1'
    )
    .replace(/(\/accounts\/\d+)\/conversations\/\d+\/?$/, '$1/dashboard')
    .replace(
      /(\/(?:inbox|label|team|custom_view)\/[^/]+)\/conversations\/\d+\/?$/,
      '$1'
    );
