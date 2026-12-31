// A PROCURA: por baixo do campo aparecem os artigos à medida que se escreve (até seis); o Enter abre a página
// dos produtos com todos (?q=…). Lê o catálogo publicado (o mesmo do orçamento), só quando se toca no campo.
// Nada sai do aparelho: não há servidor de procura.
import { carregarCatalogo, garantirFormas } from './orcamento.js';
import { desde, euros, comIva } from './preco.js';

const raizSite = new URL('../../', import.meta.url);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/* Sem acentos nem hífenes, e sem o «s» do fim: «canecas», «Caneca» e «t shirt» encontram o mesmo. */
const simples = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const raizes = (t) => simples(t).split(' ').filter(Boolean).map((p) => (p.length > 3 ? p.replace(/s$/, '') : p));

let indice = null;
async function carregar() {
  if (!indice) indice = carregarCatalogo().then((cat) => {
    const nomes = Object.fromEntries(cat.familias.map((f) => [f.slug, `${f.nome} ${f.grupo || ''}`]));
    return { cat, linhas: cat.produtos.map((p) => { const t = simples(`${p.titulo} ${p.tipo} ${nomes[p.familia]}`); return { p, titulo: simples(p.titulo), tudo: ` ${t} ${t.replace(/ /g, '')}`, cores: ` ${simples(p.cores.map((c) => c.nome).join(' '))}` }; }) };
  }).catch((e) => { indice = null; throw e; });
  return indice;
}
/* Todas as palavras têm de aparecer. Primeiro os que as têm no nome, depois os da família, por fim os que só têm a cor. */
export async function procurar(texto) {
  const { cat, linhas } = await carregar();
  const ps = raizes(texto); if (!ps.length) return { cat, achados: [] };
  const juntas = ps.join('');
  const pontos = (l) => {
    if (ps.every((x) => ` ${l.titulo}`.includes(` ${x}`))) return 4;
    if (ps.every((x) => l.tudo.includes(` ${x}`)) || (juntas.length > 3 && l.tudo.includes(juntas))) return 3;
    if (ps.every((x) => l.tudo.includes(` ${x}`) || l.cores.includes(` ${x}`))) return 2;
    return ps.every((x) => x.length > 2 && l.tudo.includes(x)) ? 1 : 0;
  };
  const achados = linhas.map((l, i) => ({ p: l.p, n: pontos(l), i })).filter((x) => x.n).sort((a, b) => b.n - a.n || a.i - b.i).map((x) => x.p);
  return { cat, achados };
}
const endereco = (p) => new URL(`produtos/${p.familia}/${p.slug}/`, raizSite).pathname;
async function imagem(p) {
  if (p.capa?.foto) return `<img src="${esc(new URL(p.capa.foto, raizSite).pathname)}" alt="" loading="lazy" decoding="async">`;
  const { instancia } = await import('./desenhos.js');
  const dentro = p.alvo === 'dentro';
  return instancia(p.desenho, { cor: dentro ? '#FFFFFF' : p.capa?.cor, corDentro: dentro ? p.capa?.cor : '' });
}
const preco = (p, iva) => { const d = desde(p); return d == null ? 'Sob consulta' : `desde ${euros(d)}${iva ? ' + IVA' : ''}`; };

/* ——— A lista por baixo do campo ——— */
for (const form of document.querySelectorAll('[data-procura]')) {
  const campo = form.querySelector('input'), lista = form.querySelector('.procura__lista');
  let vez = 0, marcado = -1;
  const itens = () => [...lista.querySelectorAll('[role="option"]')];
  const fechar = () => { lista.hidden = true; marcado = -1; campo.setAttribute('aria-expanded', 'false'); campo.removeAttribute('aria-activedescendant'); };
  function marcar(n) {
    const l = itens(); if (!l.length) return;
    marcado = (n + l.length) % l.length;
    l.forEach((x, i) => x.setAttribute('aria-selected', String(i === marcado)));
    campo.setAttribute('aria-activedescendant', l[marcado].id); l[marcado].scrollIntoView({ block: 'nearest' });
  }
  async function mostrar() {
    const minha = ++vez, texto = campo.value;
    if (simples(texto).length < 2) return fechar();
    let r; try { r = await procurar(texto); } catch { return fechar(); }
    if (minha !== vez) return;
    const seis = r.achados.slice(0, 6);
    await garantirFormas(seis.filter((p) => !p.capa?.foto).map((p) => p.desenho));
    const html = await Promise.all(seis.map(async (p, i) => `<a class="procura__item" role="option" aria-selected="false" tabindex="-1" id="${lista.id}-${i}" href="${endereco(p)}">${await imagem(p)}<b>${esc(p.titulo)}</b><small>${preco(p, r.cat.marca.iva)}</small></a>`));
    if (minha !== vez) return;
    if (r.achados.length > seis.length) html.push(`<a class="procura__item procura__item--todos" role="option" aria-selected="false" tabindex="-1" id="${lista.id}-todos" href="${form.getAttribute('action')}?q=${encodeURIComponent(texto.trim())}">Ver os ${r.achados.length} resultados</a>`);
    lista.innerHTML = html.join('') || '<p class="procura__nada">Não encontrámos nada com esse nome. Experimente outra palavra ou pergunte-nos no WhatsApp.</p>';
    marcado = -1; campo.removeAttribute('aria-activedescendant');
    lista.hidden = false; campo.setAttribute('aria-expanded', 'true');
  }
  campo.addEventListener('focus', () => { carregar().catch(() => {}); if (campo.value) mostrar(); });
  campo.addEventListener('input', mostrar);
  campo.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (lista.hidden) return; e.preventDefault(); marcar(e.key === 'ArrowDown' ? marcado + 1 : marcado < 0 ? -1 : marcado - 1); }
    else if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); e.stopPropagation(); fechar(); }
    else if (e.key === 'Enter' && marcado >= 0 && !lista.hidden) { e.preventDefault(); itens()[marcado].click(); }
  });
  form.addEventListener('submit', (e) => { if (!campo.value.trim()) { e.preventDefault(); campo.focus(); } });
  form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) fechar(); });
  /* Tocar num resultado não tira o foco ao campo antes de o toque contar. */
  lista.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') e.preventDefault(); });
}

/* ——— A página dos produtos com ?q=… ——— */
const resultados = document.querySelector('[data-resultados]');
if (resultados) {
  const q = (new URLSearchParams(location.search).get('q') || '').trim().slice(0, 60);
  if (q) {
    document.querySelectorAll('[data-procura] input').forEach((i) => { i.value = q; });
    const titulo = document.querySelector('[data-titulo-produtos]'), lead = document.querySelector('[data-lead-produtos]');
    procurar(q).then(async ({ cat, achados }) => {
      titulo.textContent = `Resultados para «${q}»`;
      if (!achados.length) { lead.textContent = 'Não encontrámos nada com esse nome. Experimente outra palavra, ou veja as categorias.'; return; }
      lead.textContent = `${achados.length} ${achados.length === 1 ? 'modelo' : 'modelos'}`;
      await garantirFormas(achados.filter((p) => !p.capa?.foto).map((p) => p.desenho));
      const iva = cat.marca.iva;
      const par = (c) => (iva
        ? `<span class="preco-par"><span><b class="preco-num">${euros(c)}</b> <small>+ IVA</small></span><span><b class="preco-num">${euros(comIva(c, iva))}</b> <small>com IVA</small></span></span>`
        : `<span class="preco-par"><b class="preco-num">${euros(c)}</b> <small>isento de IVA</small></span>`);
      const cartoes = await Promise.all(achados.map(async (p) => {
        const d = desde(p);
        return `<li class="cartao"><a class="cartao__ligacao" href="${endereco(p)}"><span class="${p.capa?.foto ? 'cartao__foto' : 'cartao__desenho'}">${await imagem(p)}</span><span class="cartao__corpo"><span class="cartao__nome">${esc(p.titulo)}</span><span class="cartao__cores"><span class="pontos" aria-hidden="true">${p.cores.slice(0, 5).map((c) => `<i style="--p:${c.hex}"></i>`).join('')}</span>${p.cores.length} ${p.cores.length === 1 ? 'cor' : 'cores'}</span><span class="cartao__preco">${d == null ? '<b class="cartao__consulta">Preço sob consulta</b>' : `desde ${par(d)}<small class="cartao__q">por unidade, em ${p.quantidades.at(-1).q} ${esc(p.unidade)}</small>`}</span></span></a></li>`;
      }));
      resultados.querySelector('[data-resultados-lista]').innerHTML = cartoes.join('');
      resultados.hidden = false; document.querySelector('[data-familias]').hidden = true;
    }).catch(() => { /* sem o catálogo, ficam as categorias */ });
  }
}
