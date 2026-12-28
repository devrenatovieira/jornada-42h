/** Fundos disponíveis para o Início, o modo PC e o painel. */

/** Fundo padrão: paisagem de Manaus que muda com a hora e o tempo (ui/sky.js). */
export const LIVE_BACKGROUND = 'manaus';
/** Quantas imagens próprias o usuário pode guardar. */
export const MAX_CUSTOM_BACKGROUNDS = 3;

/** Temas do sistema: cada um tem as ilustrações assets/fundos/<id>.svg e <id>-celular.svg (telas em pé) e a cor de base em css/app.css. */
export const SYSTEM_BACKGROUNDS = Object.freeze([
  { id: 'aurora', name: 'Aurora' },
  { id: 'floresta', name: 'Floresta' },
  { id: 'encontro-das-aguas', name: 'Encontro das Águas' },
  { id: 'galaxia', name: 'Galáxia' },
  { id: 'por-do-sol', name: 'Pôr do sol' },
  { id: 'grafite', name: 'Grafite' },
]);

/** @param {string} id */
export const isSystemBackground = (id) => SYSTEM_BACKGROUNDS.some((b) => b.id === id);

/** Dimensões com o maior lado limitado a `max`, sem ampliar. @param {number} width @param {number} height @param {number} max */
export function fitWithin(width, height, max) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Nome exibido a partir do arquivo: sem extensão e com até 40 caracteres. @param {string} fileName */
export const backgroundName = (fileName) => fileName.replace(/\.[^.]+$/, '').trim().slice(0, 40) || 'Minha imagem';
