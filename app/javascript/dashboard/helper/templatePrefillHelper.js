// Preenchimento automático das variáveis de modelos do WhatsApp e utilidades
// de exibição/busca da lista de modelos.
//
// A regra olha o texto imediatamente antes de cada variável {{n}} (mesma
// frase, ~25 caracteres, sem acento/caixa):
//   - saudação ("Olá, {{1}}")          -> primeiro nome do contato
//   - apresentação ("Aqui é {{2}}")    -> primeiro nome do atendente logado
//   - qualquer outro caso              -> vazio (o atendente preenche)

export const PREFILL_ROLES = {
  CONTACT: 'contact',
  AGENT: 'agent',
};

const CONTEXT_WINDOW = 25;
const LABEL_MAX_LENGTH = 60;

const CONTACT_TRIGGERS = [
  'ola',
  'oi',
  'bom dia',
  'boa tarde',
  'boa noite',
  'prezado',
  'prezada',
  'caro',
  'cara',
  'sr',
  'sra',
];

const AGENT_TRIGGERS = [
  'aqui e',
  'sou o',
  'sou a',
  'sou',
  'meu nome e',
  'me chamo',
  'falo com voce',
  'atendente',
];

// Abreviações cujo ponto não encerra a frase ("Prezado Sr. {{1}}").
const ABBREVIATIONS = ['sr', 'sra', 'dr', 'dra', 'srta'];

export const normalizeText = (text = '') =>
  String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const escapeRegExp = str => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildTriggerRegex = triggers =>
  new RegExp(
    `(?:^|[^a-z0-9])(?:${triggers
      .map(trigger => escapeRegExp(trigger).replace(/ /g, '\\s+'))
      .join('|')})(?=[^a-z0-9]|$)`,
    'g'
  );

const CONTACT_REGEX = buildTriggerRegex(CONTACT_TRIGGERS);
const AGENT_REGEX = buildTriggerRegex(AGENT_TRIGGERS);

const isPeriodEndingSentence = (text, index) => {
  const before = normalizeText(text.slice(0, index));
  const lastWord = before.match(/([a-z]+)$/)?.[1];
  return !ABBREVIATIONS.includes(lastWord);
};

// Recorta o texto antes da variável até o início da frase atual (ou até a
// variável anterior), preservando acentos e caixa do original.
export const getSentencePrefix = (bodyText = '', variableKey = '') => {
  const marker = `{{${variableKey}}}`;
  const index = bodyText.indexOf(marker);
  if (index < 0) return '';

  const before = bodyText.slice(0, index);
  let start = 0;

  for (let i = before.length - 1; i >= 0; i -= 1) {
    const char = before[i];
    if (char === '\n' || char === '!' || char === '?') {
      start = i + 1;
      break;
    }
    if (char === '}' && before[i - 1] === '}') {
      start = i + 1;
      break;
    }
    if (char === '.' && isPeriodEndingSentence(before, i)) {
      start = i + 1;
      break;
    }
  }

  return before.slice(start);
};

const lastMatchEnd = (regex, text) => {
  let end = -1;
  regex.lastIndex = 0;
  let match = regex.exec(text);
  while (match) {
    end = match.index + match[0].length;
    match = regex.exec(text);
  }
  return end;
};

export const inferVariableRole = (bodyText, variableKey) => {
  const prefix = getSentencePrefix(bodyText, variableKey);
  const context = normalizeText(prefix).slice(-CONTEXT_WINDOW);
  if (!context.trim()) return null;

  const contactEnd = lastMatchEnd(CONTACT_REGEX, context);
  const agentEnd = lastMatchEnd(AGENT_REGEX, context);

  if (contactEnd < 0 && agentEnd < 0) return null;
  // Vence o gatilho mais próximo da variável.
  return agentEnd >= contactEnd ? PREFILL_ROLES.AGENT : PREFILL_ROLES.CONTACT;
};

export const getVariableLabel = (bodyText, variableKey) => {
  const prefix = getSentencePrefix(bodyText, variableKey)
    .replace(/\s+/g, ' ')
    .trim();
  if (prefix.length <= LABEL_MAX_LENGTH) return prefix;
  return `…${prefix.slice(-LABEL_MAX_LENGTH).trimStart()}`;
};

export const isPhoneLike = (value = '') => {
  const text = String(value).trim();
  return /^[\d+\-\s().]+$/.test(text) && /\d/.test(text);
};

export const getFirstName = (fullName = '') => {
  const text = String(fullName || '').trim();
  if (!text || isPhoneLike(text)) return '';
  // Apelido do WhatsApp costuma vir com "~", emoji etc.: isso não pode ir na
  // saudação enviada ao cliente.
  const first = text
    .split(/\s+/)
    .map(word => word.replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, ''))
    .find(Boolean);
  if (!first) return '';
  return first.charAt(0).toLocaleUpperCase('pt-BR') + first.slice(1);
};

/**
 * Calcula os valores automáticos das variáveis do corpo.
 * @returns {Object} { [key]: { role, value } } só para variáveis reconhecidas
 * e com nome disponível.
 */
export const buildPrefillValues = (bodyText = '', keys = [], prefill = {}) => {
  const contactFirstName = getFirstName(prefill?.contactName);
  const agentFirstName = getFirstName(prefill?.agentName);
  const result = {};

  keys.forEach(key => {
    const role = inferVariableRole(bodyText, key);
    if (role === PREFILL_ROLES.CONTACT && contactFirstName) {
      result[key] = { role, value: contactFirstName };
    } else if (role === PREFILL_ROLES.AGENT && agentFirstName) {
      result[key] = { role, value: agentFirstName };
    }
  });

  return result;
};

// "segunda_via_boleto_envio" -> "Segunda via boleto envio"
export const humanizeTemplateName = (name = '') => {
  const text = String(name || '')
    .replace(/_+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1);
};
