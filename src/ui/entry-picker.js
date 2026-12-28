/**
 * Campo do horário de entrada: digitação com máscara (0742 → 07:42), botões ±1 minuto,
 * setas ↑/↓ e atalhos. Chama onChange(resultado da validação) a cada alteração.
 */
import { DEFAULT_WINDOW, parseTime, formatTime, quickTimes } from '../core/calculations.js';
import { validateEntry } from '../core/validation.js';
import { icon, escapeHtml, isTouch } from './dom.js';

/**
 * @param {{ value?: string, entryWindow?: import('../core/calculations.js').EntryWindow, onChange: (result: ReturnType<typeof validateEntry>) => void, onSubmit?: () => void }} options
 */
export function createEntryPicker({ value = '', entryWindow = DEFAULT_WINDOW, onChange, onSubmit }) {
  const MIN = parseTime(entryWindow.minimumEntry);
  const MAX = parseTime(entryWindow.maximumEntry);
  const QUICK = quickTimes(entryWindow);
  const root = document.createElement('div');
  root.className = 'entry-picker';
  root.innerHTML = `
    <label class="entry-picker__label" for="entry-input">Que horas você chegou?</label>
    <div class="entry-picker__control">
      <button type="button" class="stepper" data-step="-1" aria-label="Diminuir um minuto">${icon('minus', 20)}</button>
      <input id="entry-input" class="entry-picker__input" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off"
        placeholder="--:--" maxlength="5" aria-describedby="entry-msg" data-testid="entry-input" value="${escapeHtml(value)}" />
      <button type="button" class="stepper" data-step="1" aria-label="Aumentar um minuto">${icon('plus', 20)}</button>
    </div>
    <div class="entry-picker__chips" role="group" aria-label="Atalhos de horário">
      ${QUICK.map((t) => `<button type="button" class="chip" data-quick="${t}">${t}</button>`).join('')}
    </div>
    <p id="entry-msg" class="entry-picker__msg" aria-live="polite"></p>`;

  const input = /** @type {HTMLInputElement} */ (root.querySelector('input'));
  const msg = /** @type {HTMLElement} */ (root.querySelector('.entry-picker__msg'));

  function emit() {
    const incomplete = input.value.replace(/\D/g, '').length < 3;
    const result = incomplete
      ? /** @type {const} */ ({ valid: false, code: 'empty', error: '' })
      : validateEntry(input.value, entryWindow);
    const error = result.valid ? '' : result.error;
    msg.textContent = error || (incomplete ? `Entre ${entryWindow.minimumEntry} e ${entryWindow.maximumEntry}` : '');
    msg.classList.toggle('is-error', Boolean(error));
    root.classList.toggle('is-invalid', Boolean(error));
    input.setAttribute('aria-invalid', String(Boolean(error)));
    root.querySelectorAll('[data-quick]').forEach((chip) =>
      chip.classList.toggle('is-active', result.valid && chip.getAttribute('data-quick') === result.value),
    );
    onChange(result);
  }

  /** @param {string} time */
  function setValue(time) {
    input.value = time;
    emit();
  }

  /** @param {number} delta */
  function step(delta) {
    const current = parseTime(input.value);
    setValue(formatTime(Number.isNaN(current) ? MIN : Math.min(MAX, Math.max(MIN, current + delta))));
  }

  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    input.value = digits.length > 2 ? `${digits.slice(0, 2)}:${digits.slice(2)}` : digits;
    emit();
    // Horário completo no celular: fecha o teclado, que cobre a saída (no iPhone ele nem tem Enter).
    if (digits.length === 4 && isTouch() && validateEntry(input.value, entryWindow).valid) input.blur();
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      step(event.key === 'ArrowUp' ? 1 : -1);
    } else if (event.key === 'Enter') {
      onSubmit?.();
      if (isTouch()) input.blur();
    }
  });
  input.addEventListener('focus', () => input.select());
  root.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => step(Number(b.getAttribute('data-step')))));
  root.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => setValue(/** @type {string} */ (b.getAttribute('data-quick')))));

  queueMicrotask(emit);
  return { element: root, setValue, focus: () => input.focus() };
}
