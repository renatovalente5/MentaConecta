// Mede os pares de cores da paleta (WCAG 2.x). Corre sozinho para ver a tabela;
// o auditar.mjs importa `PARES` e `medir` e falha a publicação abaixo do mínimo.
export function luminancia(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function medir(a, b) {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
export const COR = {
  branco: '#FFFFFF', papel2: '#F3F5F4', papel3: '#E7EBE9', linhaForte: '#C6CFCB', linhaCampo: '#6F7C76',
  tinta: '#14211D', tinta2: '#45524D', tinta3: '#56635E',
  mentaEscuro: '#137A60', botaoEscuro: '#0D5C48', escuroTexto: '#C5D3CD',
};
// [frente, fundo, mínimo, onde]
export const PARES = [
  ['tinta', 'branco', 4.5, 'texto'], ['tinta2', 'branco', 4.5, 'texto secundário'], ['tinta3', 'branco', 4.5, 'legendas'],
  ['tinta', 'papel2', 4.5, 'texto no cinzento'], ['tinta2', 'papel2', 4.5, 'texto secundário no cinzento'], ['tinta3', 'papel2', 4.5, 'legendas no cinzento'],
  ['tinta2', 'papel3', 4.5, 'texto secundário no cinzento (rato)'], ['tinta', 'linhaForte', 4.5, 'botão cinzento (rato)'],
  ['mentaEscuro', 'branco', 4.5, 'ligações'], ['mentaEscuro', 'papel2', 4.5, 'ligações no cinzento'],
  ['branco', 'mentaEscuro', 4.5, 'botões, capa e escalão escolhido'], ['branco', 'botaoEscuro', 4.5, 'botões (rato)'],
  ['mentaEscuro', 'branco', 3, 'contorno do foco'], ['mentaEscuro', 'papel2', 3, 'contorno do foco no cinzento'], ['linhaCampo', 'branco', 3, 'contorno dos campos'],
  ['branco', 'tinta', 4.5, 'texto no rodapé'], ['escuroTexto', 'tinta', 4.5, 'texto secundário no rodapé'],
];
if (import.meta.url === `file://${process.argv[1]}`) {
  let mal = 0;
  for (const [f, b, min, onde] of PARES) {
    const r = medir(COR[f], COR[b]);
    if (r < min) mal++;
    console.log(`${r >= min ? '✓' : '✗'} ${r.toFixed(2).padStart(5)}  ${f} sobre ${b}  (${onde})`);
  }
  process.exit(mal ? 1 : 0);
}
