/** Texto para filtros locales. La etiqueta original se conserva al mostrar o guardar. */
export const normalizar = (texto: string): string =>
  texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
