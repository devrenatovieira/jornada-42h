/** Escolha do fundo em Configurações: padrão, temas do sistema e até 3 imagens do usuário. */
import { LIVE_BACKGROUND, MAX_CUSTOM_BACKGROUNDS, SYSTEM_BACKGROUNDS, backgroundName } from '../core/backgrounds.js';
import { addBackground, deleteBackground, listBackgrounds } from '../database/backgroundsRepository.js';
import { getBackground, saveBackground } from '../database/settingsRepository.js';
import { applyBackground, prepareImage } from '../services/background.js';
import { confirmDialog } from './dialog.js';
import { escapeHtml, icon } from './dom.js';
import { errorMessage, toast } from './toast.js';

/** @param {string} id @param {string} name @param {string} thumb @param {string} selected */
const option = (id, name, thumb, selected) => `
  <label class="backdrop">
    <input type="radio" name="background" value="${escapeHtml(id)}" ${id === selected ? 'checked' : ''} />
    <span class="backdrop__thumb">${thumb}<i class="backdrop__check">${icon('circle-check', 20)}</i></span>
    <span class="backdrop__name">${escapeHtml(name)}</span>
  </label>`;

/** Miniatura do tema: em pé no celular, como o fundo aparece lá. @param {string} id */
const systemThumb = (id) => `<picture><source media="(max-width: 720px) and (orientation: portrait)" srcset="./assets/fundos/${id}-celular.svg" /><img src="./assets/fundos/${id}.svg" alt="" loading="lazy" /></picture>`;

/** @param {HTMLElement} container */
export async function mountBackgroundPicker(container) {
  async function render() {
    const [stored, custom] = await Promise.all([getBackground(), listBackgrounds()]);
    const known = [...SYSTEM_BACKGROUNDS, ...custom].some((b) => b.id === stored);
    const selected = known ? stored : LIVE_BACKGROUND;
    const full = custom.length >= MAX_CUSTOM_BACKGROUNDS;

    container.innerHTML = `
      <div class="backdrops" role="radiogroup" aria-label="Fundo">
        ${option(LIVE_BACKGROUND, 'Manaus ao vivo', '<i class="backdrop__live"></i>', selected)}
        ${SYSTEM_BACKGROUNDS.map((b) => option(b.id, b.name, systemThumb(b.id), selected)).join('')}
        ${custom
          .map(
            (b) => `<div class="backdrop-item">${option(b.id, b.name, `<img data-image="${escapeHtml(b.id)}" alt="" />`, selected)}
              <button type="button" class="backdrop-item__remove" data-remove="${escapeHtml(b.id)}" aria-label="Remover ${escapeHtml(b.name)}" title="Remover">${icon('trash-2', 16)}</button></div>`,
          )
          .join('')}
      </div>
      <div class="actions">
        <button type="button" class="btn btn--ghost" data-add ${full ? 'disabled' : ''}>${icon('plus', 16)} Adicionar imagem</button>
        <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-testid="background-file" />
        <span class="muted small" data-testid="background-count">${custom.length} de ${MAX_CUSTOM_BACKGROUNDS} imagens suas${full ? '. Remova uma para adicionar outra.' : ''}</span>
      </div>`;

    custom.forEach((b) => {
      const img = /** @type {HTMLImageElement} */ (container.querySelector(`[data-image="${b.id}"]`));
      const url = URL.createObjectURL(b.image);
      img.onload = img.onerror = () => URL.revokeObjectURL(url);
      img.src = url;
    });
  }

  /** @param {string} id */
  async function select(id) {
    await saveBackground(id);
    await applyBackground(id);
  }

  /** @param {File} file */
  async function add(file) {
    const button = /** @type {HTMLButtonElement} */ (container.querySelector('[data-add]'));
    button.disabled = true;
    try {
      const record = await addBackground(backgroundName(file.name), await prepareImage(file));
      await select(record.id);
      toast('Imagem adicionada e em uso como fundo.');
    } finally {
      await render();
    }
  }

  /** @param {string} id */
  async function remove(id) {
    const ok = await confirmDialog({
      title: 'Remover esta imagem?',
      message: 'Ela sai do Zire Timer; o arquivo original continua no seu aparelho.',
      confirmLabel: 'Remover',
    });
    if (!ok) return;
    if ((await getBackground()) === id) await select(LIVE_BACKGROUND);
    await deleteBackground(id);
    await render();
    toast('Imagem removida.');
  }

  /** @param {Promise<void>} work */
  const report = (work) => work.catch((error) => toast(errorMessage(error), 'error'));

  container.addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (input.type === 'file') {
      if (input.files?.[0]) void report(add(input.files[0]));
    } else {
      void report(select(input.value));
    }
  });
  container.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement} */ (e.target);
    if (target.closest('[data-add]')) /** @type {HTMLInputElement} */ (container.querySelector('input[type="file"]')).click();
    const id = target.closest('[data-remove]')?.getAttribute('data-remove');
    if (id) void report(remove(id));
  });

  await render();
}
