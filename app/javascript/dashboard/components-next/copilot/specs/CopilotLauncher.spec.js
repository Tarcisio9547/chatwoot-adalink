import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import CopilotLauncher from '../CopilotLauncher.vue';

let embutido = false;

vi.mock('dashboard/helper/tramaNovaConversaHelper', () => ({
  isTramaEmbutido: () => embutido,
}));
vi.mock('vue-router', () => ({ useRoute: () => ({ name: 'home' }) }));
vi.mock('dashboard/composables/useUISettings', () => ({
  useUISettings: () => ({ uiSettings: ref({}), updateUISettings: vi.fn() }),
}));
vi.mock('dashboard/composables/store', () => ({
  useMapGetter: nome => ref(nome === 'getCurrentAccountId' ? 1 : () => true),
}));

const montar = () =>
  mount(CopilotLauncher, {
    global: { stubs: { Button: true, ButtonGroup: true } },
  });

describe('CopilotLauncher', () => {
  it('aparece no Chatwoot aberto direto', () => {
    embutido = false;
    expect(montar().find('div').exists()).toBe(true);
  });

  it('não aparece embutido no CRM', () => {
    embutido = true;
    expect(montar().find('div').exists()).toBe(false);
  });
});
