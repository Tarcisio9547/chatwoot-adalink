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

  // 14 modelos: três páginas (6, 6 e 2).
  const MUITOS = Array.from({ length: 14 }, (_, i) =>
    buildTemplate(
      i + 1,
      `modelo_${String(i + 1).padStart(2, '0')}`,
      `Texto do modelo ${i + 1}`
    )
  );

  const find = (wrapper, id) => wrapper.find(`[data-test-id="${id}"]`);
  const rodape = wrapper => [
    find(wrapper, 'template-total').text(),
    find(wrapper, 'template-page').text(),
  ];

  it('mostra 6 por página, com total e posição', async () => {
    const wrapper = await mountPicker(MUITOS);

    expect(titles(wrapper)).toHaveLength(6);
    expect(rodape(wrapper)).toEqual(['14 templates', 'Page 1 of 3']);
    expect(find(wrapper, 'template-prev').element.disabled).toBe(true);

    await find(wrapper, 'template-next').trigger('click');
    await find(wrapper, 'template-next').trigger('click');

    expect(titles(wrapper)).toEqual(['Modelo 13', 'Modelo 14']);
    expect(rodape(wrapper)).toEqual(['14 templates', 'Page 3 of 3']);
    expect(find(wrapper, 'template-next').element.disabled).toBe(true);

    await find(wrapper, 'template-prev').trigger('click');

    expect(titles(wrapper)[0]).toBe('Modelo 07');
    wrapper.unmount();
  });

  it('as setas do teclado atravessam as páginas', async () => {
    const wrapper = await mountPicker(MUITOS);
    const search = find(wrapper, 'template-search');

    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await search.trigger('keydown', { key: 'ArrowDown' });
    }
    expect(rodape(wrapper)[1]).toBe('Page 2 of 3');

    await search.trigger('keydown', { key: 'Enter' });
    expect(wrapper.emitted('onSelect')[0][0].name).toBe('modelo_07');

    await search.trigger('keydown', { key: 'ArrowUp' });
    expect(rodape(wrapper)[1]).toBe('Page 1 of 3');
    wrapper.unmount();
  });

  it('buscar volta para a página 1', async () => {
    const wrapper = await mountPicker(MUITOS);

    await find(wrapper, 'template-next').trigger('click');
    await find(wrapper, 'template-search').setValue('modelo');

    expect(rodape(wrapper)[1]).toBe('Page 1 of 3');
    expect(titles(wrapper)[0]).toBe('Modelo 01');
    wrapper.unmount();
  });

  it('sem resultado mostra a mensagem e trava as setas', async () => {
    const wrapper = await mountPicker(MUITOS);

    await find(wrapper, 'template-search').setValue('xyz');

    expect(wrapper.text()).toContain('No templates found for xyz');
    expect(rodape(wrapper)).toEqual(['No templates', 'Page 1 of 1']);
    expect(find(wrapper, 'template-prev').element.disabled).toBe(true);
    expect(find(wrapper, 'template-next').element.disabled).toBe(true);
    wrapper.unmount();
  });
});
