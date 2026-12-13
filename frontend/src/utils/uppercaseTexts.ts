/**
 * "Textos en mayúscula" (config por empresa). El backend guarda en mayúscula;
 * acá solo se marca el documento para que los inputs de esos campos se vean en
 * mayúscula mientras se escribe (ver `.uppercase-texts` en index.css).
 */
export const UPPERCASE_TEXTS_CLASS = 'uppercase-texts';

export function applyUppercaseTextsClass(enabled: boolean): void {
  document.documentElement.classList.toggle(UPPERCASE_TEXTS_CLASS, enabled);
}
