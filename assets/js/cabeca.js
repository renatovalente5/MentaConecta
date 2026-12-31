/* EM LINHA NO <head> (o gerador mete-o lá): o que tem de estar decidido antes da
   primeira pintura.
   · html.js — há JavaScript.
   · ?cor=azuis — o filtro de cor da família, aplicado pelo CSS sem esperar pelo JS.
   · A cor com que se chega à página de um produto: a do cartão em que se carregou. */
(() => {
  const h = document.documentElement;
  h.classList.remove('sem-js'); h.classList.add('js');
  try { const c = new URLSearchParams(location.search).get('cor'); if (c && /^[a-z]{3,12}$/.test(c)) h.dataset.cor = c; } catch { /* sem filtro */ }
  const slugDe = (href) => { try { return /\/produtos\/[a-z0-9-]+\/([a-z0-9-]+)\/?$/.exec(new URL(href, location.href).pathname)?.[1] || null; } catch { return null; } };
  const corChegada = () => {
    try {
      const v = sessionStorage.getItem('menta:cor-vt'); sessionStorage.removeItem('menta:cor-vt');
      const o = v && JSON.parse(v);
      if (o && o.slug === slugDe(location.href) && /^#[0-9a-f]{6}$/i.test(o.hex)) { h.style.setProperty('--cor-vt', o.hex); h.dataset.corVt = o.chave; }
    } catch { /* fica a cor da página */ }
  };
  corChegada();
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target instanceof Element ? e.target.closest('a.cartao__ligacao') : null;
    const slug = a && slugDe(a.href), cartao = a?.closest('[data-hex]');
    if (slug && cartao) try { sessionStorage.setItem('menta:cor-vt', JSON.stringify({ slug, hex: cartao.dataset.hex, chave: cartao.dataset.chave })); } catch { /* só não há a cor */ }
  });
  addEventListener('pagereveal', corChegada);
})();
