import { mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import { createStore } from 'vuex';
import TemplatesPicker from '../TemplatesPicker.vue';

vi.mock('dashboard/composables', () => ({ useAlert: vi.fn() }));

const buildTemplate = (id, name, body, category = 'UTILITY') => ({
  id,
  name,
  category,
  language: 'pt_BR',
  status: 'approved',
  components: [{ type: 'BODY', text: body }],
});

const TEMPLATES = [
  buildTemplate(
    1,
    'segunda_via_boleto_envio',
    'Olá, {{1}}! Segue a segunda via do seu boleto de condomínio.'
  ),
  buildTemplate(
    2,
    'atualizacao_processo',
    'Olá, {{1}}! Aqui é {{2}}. Etapa atual do processo: {{3}}'
  ),
  buildTemplate(
    3,
    'boas_vindas',
    'Seja bem-vindo à Imobiliária Exemplo!',
    'MARKETING'
  ),
];

const mountPicker = async (templates = TEMPLATES) => {
  const wrapper = mount(TemplatesPicker, {
    props: { inboxId: 1 },
    attachTo: document.body,
    global: {
      stubs: { 'fluent-icon': true },
      plugins: [
        createStore({
          getters: {
            'inboxes/getFilteredWhatsAppTemplates': () => () => templates,
          },
        }),
      ],
    },
  });
  await nextTick();
  return wrapper;
};

const titles = wrapper =>
  wrapper.findAll('[data-test-id="template-title"]').map(el => el.text());

describe('TemplatesPicker', () => {
  it('mostra títulos legíveis em ordem alfabética', async () => {
    const wrapper = await mountPicker();

    expect(titles(wrapper)).toEqual([
      'Atualizacao processo',
      'Boas vindas',
      'Segunda via boleto envio',
    ]);
    wrapper.unmount();
  });

  it('mostra a categoria em texto e uma linha do corpo', async () => {
    const wrapper = await mountPicker();
    const options = wrapper.findAll('[data-test-id="template-option"]');

    expect(options[1].text()).toContain('Marketing');
    expect(options[1].text()).toContain(
      'Seja bem-vindo à Imobiliária Exemplo!'
    );
    expect(options[0].text()).toContain('Utility');
    wrapper.unmount();
  });

  it('busca por trecho do corpo sem acento e sem caixa', async () => {
    const wrapper = await mountPicker();

    await wrapper
      .find('[data-test-id="template-search"]')
      .setValue('CONDOMINIO');

    expect(titles(wrapper)).toEqual(['Segunda via boleto envio']);
    wrapper.unmount();
  });

  it('busca pelo título legível', async () => {
    const wrapper = await mountPicker();

    await wrapper.find('[data-test-id="template-search"]').setValue('boas vin');

    expect(titles(wrapper)).toEqual(['Boas vindas']);
    wrapper.unmount();
  });

  it('foca o campo de busca ao abrir', async () => {
    const wrapper = await mountPicker();
    await nextTick();

    expect(document.activeElement).toBe(
      wrapper.find('[data-test-id="template-search"]').element
    );
    wrapper.unmount();
  });

  it('navega com as setas e escolhe com Enter', async () => {
    const wrapper = await mountPicker();
    const search = wrapper.find('[data-test-id="template-search"]');

    await search.trigger('keydown', { key: 'ArrowDown' });
    await search.trigger('keydown', { key: 'ArrowDown' });
    await search.trigger('keydown', { key: 'ArrowUp' });
    await search.trigger('keydown', { key: 'Enter' });

    expect(wrapper.emitted('onSelect')[0][0].name).toBe('boas_vindas');
    wrapper.unmount();
  });

  it('escolhe com clique', async () => {
    const wrapper = await mountPicker();

    await wrapper
      .findAll('[data-test-id="template-option"]')[2]
      .trigger('click');

    expect(wrapper.emitted('onSelect')[0][0].name).toBe(
      'segunda_via_boleto_envio'
    );
    wrapper.unmount();
  });
});
