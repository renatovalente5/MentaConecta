// AS CONTAS DOS PREÇOS — um só ficheiro para o gerador (Node) e para o browser.
// O «desde» do cartão, o preço da página do produto, os dados estruturados e a
// linha do orçamento saem todos daqui; a auditoria confere o texto contra estas
// contas.
//
// Tudo em CÊNTIMOS INTEIROS. O JSON guarda, sem IVA, o valor do conjunto para cada
// escalão (`{ q, preco }`). Ordem das contas:
//   preço do escalão, à proporção de q (na quantidade da tabela, é o que a loja escreveu)
//   → opções: `acrescimo` em euros por unidade, `fator` multiplica
//     (uma opção pode ter a sua tabela, `quantidades`: vale em vez da do artigo, sem somar nada)
//   → total, arredondado ao cêntimo → IVA da linha, arredondado uma vez.
// O preço por unidade é só para mostrar, arredondado: o total nunca se faz com ele (198 € por 400 são
// 0,50 €/un., e o total continua a ser 198 €, e não 200 €).
// Uma quantidade fora dos escalões usa o escalão mais alto que não a ultrapassa.
// Um artigo sob consulta (`sobConsulta`) chega sem tabela nenhuma: não tem mínimo nem máximo, e o total, o preço
// por unidade e o «desde» são null.

const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const euros = (centimos) => EUR.format(centimos / 100);
export const IVA_NORMAL = 23;
export const comIva = (centimos, iva = IVA_NORMAL) => Math.round(centimos * (100 + iva) / 100);

// As opções escolhidas: um índice por grupo (0 = a primeira, a que vem incluída).
export function opcoesEscolhidas(produto, escolhas = []) {
  return (produto.opcoes || []).map((g, i) => g.opcoes[escolhas[i] ?? 0] || g.opcoes[0]);
}

// A tabela que vale: a da opção escolhida que tenha a sua; senão, a do artigo.
export const tabela = (produto, escolhas) => opcoesEscolhidas(produto, escolhas).find((o) => o.quantidades?.length)?.quantidades || produto.quantidades;
export const temTabelas = (grupo) => grupo.opcoes.some((o) => o.quantidades?.length);
export const minimo = (produto, escolhas) => tabela(produto, escolhas)[0]?.q ?? 1;
export const maximo = (produto, escolhas) => tabela(produto, escolhas).at(-1)?.q ?? Infinity;

// O escalão que vale para q (o mais alto que não passa de q); null abaixo do mínimo.
export function escalao(produto, q, escolhas) {
  let e = null;
  for (const l of tabela(produto, escolhas)) if (l.q <= q) e = l;
  return e;
}

// O total de q unidades, sem IVA, em cêntimos; null se q estiver abaixo do mínimo.
export function total(produto, q, escolhas = []) {
  const e = escalao(produto, q, escolhas);
  if (!e) return null;
  let t = Math.round(e.preco * 100) * q / e.q;
  for (const o of opcoesEscolhidas(produto, escolhas)) {
    if (o.acrescimo) t += Math.round(o.acrescimo * 100) * q;
    if (o.fator) t *= o.fator;
  }
  return Math.round(t);
}
// O preço por unidade, para mostrar.
export function unitario(produto, q, escolhas = []) {
  const t = total(produto, q, escolhas);
  return t == null ? null : Math.round(t / q);
}

// O mais barato por unidade: no último escalão, com as opções incluídas.
export const desde = (produto) => unitario(produto, maximo(produto));

// O próximo escalão a partir de q, para o empurrão «Com 50 un. fica a …».
export function seguinte(produto, q, escolhas) {
  return tabela(produto, escolhas).find((l) => l.q > q) || null;
}

// Uma linha da tabela da página do produto, com o preço das opções escolhidas (a unidade já vem escapada).
export function linhaDoEscalao(produto, q, escolhas, unidade, escolhida) {
  return `<label class="escalao"><input type="radio" name="q" value="${q}"${escolhida ? ' checked' : ''}><span class="escalao__q"><b>${q}</b> ${unidade}</span><span class="escalao__un">${euros(unitario(produto, q, escolhas))}/un.</span><span class="escalao__total">${euros(total(produto, q, escolhas))}</span></label>`;
}
// O que uma opção faz ao preço, por baixo do nome dela. Num grupo com tabelas, o melhor preço de cada uma.
export function maisDaOpcao(produto, gi, k) {
  if (produto.sobConsulta) return '';
  const g = produto.opcoes[gi], o = g.opcoes[k];
  if (temTabelas(g)) { const e = produto.opcoes.map((_, i) => (i === gi ? k : 0)); return `desde ${euros(unitario(produto, maximo(produto, e), e))}/un.`; }
  if (o.acrescimo) return `+ ${euros(Math.round(o.acrescimo * 100))}/un.`;
  return o.fator && o.fator !== 1 ? `+ ${Math.round((o.fator - 1) * 100)} %` : 'incluído';
}

// A técnica que manda no aspecto do logótipo: a da opção escolhida, se a disser.
export function tecnica(produto, escolhas, porOmissao = 'cor') {
  for (const o of opcoesEscolhidas(produto, escolhas)) if (o.tecnica) return o.tecnica;
  return porOmissao;
}

// ——— Grupos de cor (os filtros) ———
export const GRUPOS_COR = [
  { chave: 'brancos', nome: 'Brancos', amostra: '#F4F1EA' },
  { chave: 'pretos', nome: 'Pretos e cinzentos', amostra: '#3B3F48' },
  { chave: 'azuis', nome: 'Azuis', amostra: '#1E4FB8' },
  { chave: 'verdes', nome: 'Verdes', amostra: '#2E9E4F' },
  { chave: 'vermelhos', nome: 'Vermelhos e rosas', amostra: '#C8102E' },
  { chave: 'amarelos', nome: 'Amarelos e laranjas', amostra: '#F6B92D' },
  { chave: 'castanhos', nome: 'Castanhos e beges', amostra: '#8A6240' },
  { chave: 'roxos', nome: 'Roxos', amostra: '#5B2A86' },
];

// Luminância (WCAG): escuro/claro para contornos e texto por cima de uma cor.
export function luminancia(hex) {
  const n = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const textoSobre = (hex) => (luminancia(hex) > 0.3 ? '#151A33' : '#FFFFFF');

// O acento (a gema do palco, a etiqueta) toma a cor escolhida, menos as quase brancas e as quase
// pretas (desapareciam no papel ou no rodapé escuro).
export const corParaAcento = (hex) => { const l = luminancia(hex); return l > 0.025 && l < 0.7 ? hex : null; };
