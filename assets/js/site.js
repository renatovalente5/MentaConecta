// O QUE TODAS AS PÁGINAS FAZEM: cabeçalho, painel dos produtos, menu do
// telemóvel, entradas ao aparecer, «Pausar movimento», estado do atendimento,
// a gaveta do orçamento (carregada quando é precisa) e o logótipo do visitante.
import { contar, ouvirOrcamento, abrirGaveta, corDoAcento } from './orcamento.js';
import { aplicarLogo, abrirJanelaLogo } from './logotipo.js';

const html = document.documentElement;
const reduz = matchMedia('(prefers-reduced-motion: reduce)');

/* ——— Cabeçalho que encolhe ——— */
const cab = document.querySelector('.cabecalho');
let rolouAntes = null;
const aoRolar = () => { const r = scrollY > 12; if (r !== rolouAntes) { rolouAntes = r; cab?.classList.toggle('rolou', r); } };
addEventListener('scroll', aoRolar, { passive: true }); aoRolar();

/* ——— Painel dos produtos (divulgação: botão + região) ——— */
const botaoProdutos = document.querySelector('.nav-produtos');
const painel = document.getElementById('painel-produtos');
function fecharPainel(foco) {
  if (!painel || painel.hidden) return;
  painel.hidden = true; botaoProdutos.setAttribute('aria-expanded', 'false');
  if (foco) botaoProdutos.focus();
}
botaoProdutos?.addEventListener('click', () => {
  const abrir = painel.hidden;
  painel.hidden = !abrir; botaoProdutos.setAttribute('aria-expanded', String(abrir));
  if (abrir) painel.querySelectorAll('.icone-familia').forEach((s) => s.classList.add('visivel'));
});
document.addEventListener('click', (e) => { if (painel && !painel.hidden && !painel.contains(e.target) && !botaoProdutos.contains(e.target)) fecharPainel(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharPainel(true); });
painel?.addEventListener('focusout', (e) => { if (!painel.contains(e.relatedTarget) && e.relatedTarget !== botaoProdutos) fecharPainel(false); });

/* ——— Menu do telemóvel: ecrã inteiro, foco preso, abre em círculo ——— */
const menu = document.getElementById('menu-telemovel');
const botaoMenu = document.querySelector('.botao-menu');
function abrirMenu() {
  menu.hidden = false; menu.classList.remove('a-fechar'); menu.classList.add('a-abrir');
  html.classList.add('menu-aberto'); botaoMenu.setAttribute('aria-expanded', 'true');
  for (const el of document.body.children) if (el !== menu && !el.matches('script, .sprite-desenhos, .aviso')) el.inert = true;
  menu.querySelector('[data-menu-fechar]').focus();
}
function fecharMenu() {
  if (menu.hidden) return;
  for (const el of document.body.children) el.inert = false;
  html.classList.remove('menu-aberto'); botaoMenu.setAttribute('aria-expanded', 'false');
  const fim = () => { menu.hidden = true; menu.classList.remove('a-fechar', 'a-abrir'); botaoMenu.focus(); };
  if (reduz.matches) return fim();
  menu.classList.add('a-fechar'); menu.addEventListener('animationend', fim, { once: true }); setTimeout(fim, 450);
}
botaoMenu?.addEventListener('click', abrirMenu);
menu?.querySelector('[data-menu-fechar]')?.addEventListener('click', fecharMenu);
menu?.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharMenu(); });
menu?.addEventListener('click', (e) => { if (e.target.closest('a')) for (const el of document.body.children) el.inert = false; });

/* ——— Entradas ao aparecer ——— */
const ALVOS = '.seccao .titulo, .pagina-topo .titulo, .familia-topo .titulo, .produto__nome, .amostra, .cartao, .kit, .passo, .duvida, .valor, .contacto, .kit-config, .fecho, .outra, .horario';
const vistos = new WeakSet();
const io = 'IntersectionObserver' in window ? new IntersectionObserver((entradas) => {
  let d = 0;
  for (const en of entradas) {
    if (!en.isIntersecting) continue;
    const el = en.target;
    if (el.classList.contains('revelar')) el.style.setProperty('--d', String(d++));
    el.classList.add('visivel'); io.unobserve(el);
  }
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }) : null;
function observar(raiz = document) {
  for (const el of raiz.querySelectorAll(ALVOS)) {
    if (vistos.has(el)) continue; vistos.add(el);
    if (!el.matches('.titulo, .produto__nome')) el.classList.add('revelar');
    if (io) io.observe(el); else el.classList.add('visivel');
  }
}
observar();
// Salvaguarda: nada fica escondido se o observador falhar.
setTimeout(() => document.querySelectorAll('.revelar:not(.visivel), .titulo:not(.visivel)').forEach((el) => {
  const r = el.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) el.classList.add('visivel');
}), 2500);
export { observar };

/* ——— O que se repete pára fora do ecrã ——— */
if ('IntersectionObserver' in window) {
  const fora = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('fora', !e.isIntersecting)), { rootMargin: '120px 0px' });
  document.querySelectorAll('.palco, .seccao, .familia-topo').forEach((el) => fora.observe(el));
}

/* ——— «Pausar movimento» (lembrado só se o visitante o escolher) ——— */
const botoesMov = document.querySelectorAll('[data-movimento]');
function marcarMovimento() {
  const parado = html.dataset.movimento === 'parado';
  botoesMov.forEach((b) => { b.setAttribute('aria-pressed', String(parado)); b.querySelector('span').textContent = parado ? 'Retomar movimento' : 'Pausar movimento'; });
  dispatchEvent(new CustomEvent('menta:movimento', { detail: { parado } }));
}
botoesMov.forEach((b) => b.addEventListener('click', () => {
  const parado = html.dataset.movimento !== 'parado';
  if (parado) html.dataset.movimento = 'parado'; else delete html.dataset.movimento;
  try { if (parado) localStorage.setItem('menta:movimento', 'parado'); else localStorage.removeItem('menta:movimento'); } catch { /* fica só nesta página */ }
  marcarMovimento();
}));
marcarMovimento();

/* ——— Estado do atendimento (a partir do horário) ———
   Os dias do horário são os das regras (scripts/regras.mjs): 1 = segunda … 7 = domingo. Um dia pode
   ter mais de uma linha (de manhã e à tarde); uma linha sem horas é «por marcação» e não conta. */
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function agoraLisboa() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: Number(p.hour) * 60 + Number(p.minute) };
}
const minutos = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
function estadoAtendimento(HORARIO) {
  const { dia, min } = agoraLisboa();
  const abertos = HORARIO.filter((h) => h.abre && h.fecha);
  // O domingo do relógio (0) é o 7 do horário.
  const doDia = (d) => abertos.filter((h) => h.dias.includes(d || 7)).sort((a, b) => minutos(a.abre) - minutos(b.abre));
  if (doDia(dia).some((h) => min >= minutos(h.abre) && min < minutos(h.fecha))) return { aberto: true, texto: 'Atendimento aberto agora' };
  for (let k = 0; k < 8; k++) {
    const d = (dia + k) % 7;
    const h = doDia(d).find((x) => k > 0 || min < minutos(x.abre));
    if (!h) continue;
    const quando = k === 0 ? 'hoje' : k === 1 ? 'amanhã' : DIAS[d];
    return { aberto: false, texto: `Respondemos ${quando} a partir das ${h.abre.replace(':', 'h')}` };
  }
  return null;
}
document.querySelectorAll('[data-atendimento]').forEach((p) => {
  let est = null; try { est = estadoAtendimento(JSON.parse(p.dataset.atendimento)); } catch { /* sem horário */ }
  if (!est) return;
  p.hidden = false; p.classList.toggle('aberto', est.aberto); p.querySelector('span').textContent = est.texto;
});

/* ——— A página de ligações sabe que veio do Instagram (sem estatísticas) ——— */
if (new URLSearchParams(location.search).get('origem') === 'instagram') {
  document.querySelectorAll('a[href*="wa.me/"]').forEach((a) => { const u = new URL(a.href); u.searchParams.set('text', `${u.searchParams.get('text') || ''} (vim do Instagram)`); a.href = u.toString(); });
}

/* ——— O orçamento: contador, gaveta, a cor de acento ——— */
document.querySelectorAll('[data-orcamento-abrir]').forEach((b) => b.addEventListener('click', () => abrirGaveta()));
ouvirOrcamento(() => { contar(); const c = corDoAcento(); if (c) html.style.setProperty('--acento', c); });
contar();
{ const c = corDoAcento(); if (c) html.style.setProperty('--acento', c); }

/* ——— O logótipo do visitante ——— */
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-logo-carregar], [data-logo-abrir]');
  if (b) { e.preventDefault(); abrirJanelaLogo(); }
});
aplicarLogo();

// Ao voltar pela cache do «voltar», o orçamento e o logótipo podem ter mudado noutra página.
addEventListener('pageshow', (e) => { if (e.persisted) { contar(); aplicarLogo(); } });

/* ——— assinatura-r-digital 1.3.1: vem de ~/Websites/_ferramentas/assinatura-r-digital; atualiza-se com o instalar.mjs de lá ——— */
/* No iPhone, por trás da barra do Safari via-se a cor da página, e a faixa parecia cortada. O Safari pinta essa zona com a cor do que estiver fixo no
   fundo do ecrã, mas não a lê enquanto a página ressalta no fim: por isso a cor entra mal o rodapé lá chega, numa tira de 12 px, e já está certa quando
   a faixa aparece. Por baixo da faixa vai mais um bocado da mesma cor, que só se vê no ressalto. Noutros programas do iPhone, sem essa zona, a tira só
   entra quando a faixa a tapa. O fundo da página não se muda, porque o Safari usa-o também na faixa da hora. Num rodapé em cartão não faz nada.
   Em todos os aparelhos, o <html> tem a classe assinatura-rd-rodape enquanto o rodapé está no ecrã, e assinatura-rd-vista enquanto está a faixa: com a
   primeira sai a barra de compra, com a segunda desviam-se os botões. O ponto e vírgula do princípio separa-o do que o site tiver antes. */
;(function () {
  var html = document.documentElement, faixa = document.querySelector('.assinatura-rd'), rodape, cedo, tira, cauda, fechada = false, posta = false, pressa = 0, toques, dedo, onde = 0, quando = 0, impulso = 0, largou = 0, calma;
  if (!faixa || !window.IntersectionObserver) return;
  rodape = faixa.closest('footer') || faixa;
  function diz(quem, classe) { new IntersectionObserver(function (es) { html.classList.toggle(classe, es[es.length - 1].isIntersecting); }).observe(quem); }
  diz(rodape, 'assinatura-rd-rodape'); diz(faixa, 'assinatura-rd-vista');
  if (!window.CSS || !CSS.supports('-webkit-touch-callout', 'none')) return;
  cedo = /iPhone.+Version\/(2[6-9]|[3-9]\d)\./.test(navigator.userAgent); // o Safari com a barra por cima da página: desde o iOS 26
  // a cor da faixa tal como se vê: o véu dela por cima do que tiver atrás
  function cor() {
    var soma = [0, 0, 0], falta = 1, e, c, n, k, i;
    for (e = faixa; falta > .001; e = e && e.parentElement) {
      c = e ? getComputedStyle(e).backgroundColor : 'rgb(255, 255, 255)';
      n = (c.match(/[\d.]+(?:e-?\d+)?/g) || []).map(Number); k = /^rgb/.test(c) ? 1 : /^color\(srgb /.test(c) ? 255 : 0;
      if (!k || n.length < 3) return '';
      if (n.length < 4) n[3] = 1;
      for (i = 0; i < 3; i++) soma[i] += n[i] * k * n[3] * falta;
      falta *= 1 - n[3];
    }
    return 'rgb(' + soma.map(Math.round).join(', ') + ')';
  }
  // entra na página e sai dela (display), e não só da vista: o Safari só torna a ler quando uma peça fixa entra ou sai
  function por(c) { tira.style.backgroundColor = c; tira.style.display = c ? 'block' : 'none'; }
  function ver() {
    // a faixa tem de fechar a página, de lado a lado. No Safari a tira entra já com 48 px de rodapé: com menos, via-se por baixo dos cantos redondos
    var f = faixa.getBoundingClientRect(), chao = rodape.getBoundingClientRect().top, c,
      fecha = f.bottom + scrollY >= html.scrollHeight - 1 && f.width >= html.clientWidth - 1,
      quer = fecha && (posta && pressa > 0 || (cedo ? chao - pressa * 120 : f.top) <= innerHeight - (cedo ? 48 : 12) + .5); // depois de entrar, fica enquanto a página descer: há notícias mal medidas, e a cor piscava
    if (fecha === fechada && quer === posta) return;
    c = fecha ? cor() : '';
    cauda.style.color = c; cauda.style.display = c ? 'block' : 'none'; // a cauda está sempre posta: a meio de um impulso, o Safari já não a mostrava a tempo
    if (quer !== posta) {
      html.classList.toggle('assinatura-rd-rodape', quer || chao < innerHeight); // já, e não quando o observador avisar: a barra de compra tem de largar o sítio antes de o Safari ler
      por(quer ? c : '');
    }
    fechada = fecha; posta = quer;
  }
  function peca(nome) { var e = document.createElement('i'); e.className = 'assinatura-rd__' + nome; e.setAttribute('aria-hidden', 'true'); return faixa.appendChild(e); }
  tira = peca('tira'); cauda = peca('cauda'); por(''); cauda.style.display = 'none';
  new IntersectionObserver(ver, { threshold: [0, .1, .2, .3, .4, .5, .6, .7, .8, .9, 1] }).observe(rodape);
  addEventListener('resize', ver);
  // Enquanto encolhe a barra dele, o Safari só diz por onde vai a página de 100 em 100 ms. Num rodapé curto, com um impulso forte, a primeira notícia já
  // vinha do ressalto, tarde demais para ele ler. Por isso conta-se com a pressa do dedo, em px por ms: se o rodapé lá chega antes da notícia seguinte,
  // a cor entra já. Se afinal a página parar antes, sai. Logo depois de levantar o dedo vale a pressa dele: as primeiras notícias ainda vêm atrasadas
  function corre(v) { pressa = Math.max(0, Math.min(v, 12)); ver(); clearTimeout(calma); calma = setTimeout(function () { pressa = 0; if (!toques) dedo = false; ver(); }, 200); }
  addEventListener('scroll', function () {
    var t = performance.now(), v = (scrollY - onde) / Math.max(16, Math.min(t - quando, 100));
    onde = scrollY; quando = t;
    if (dedo && v) corre(t - largou < 200 ? Math.max(v, impulso) : v); else ver();
  }, { passive: true });
  if (cedo) ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (nome, i) {
    addEventListener(nome, function (e) {
      var a;
      if (i < 1) { toques = []; dedo = true; impulso = 0; }
      if (i < 2) { toques = (toques || []).concat([[e.timeStamp, e.touches[0].screenY]]).slice(-4); return; }
      a = toques; toques = null; largou = performance.now();
      if (i < 3 && a && a[1]) impulso = (a[0][1] - a[a.length - 1][1]) / Math.max(16, e.timeStamp - a[0][0]);
      dedo = impulso > .3; // um toque num link não é impulso: o salto que se segue é da própria página
      if (dedo) corre(impulso);
    }, { passive: true });
  });
  // acabou de sair o que estava fixo por cima (a barra de compra, o aviso dos cookies): a tira torna a entrar, para o Safari a ler
  addEventListener('transitionend', function (e) {
    if (posta && e.target.nodeType === 1 && getComputedStyle(e.target).position === 'fixed') { por(''); tira.getBoundingClientRect(); por(cor()); }
  });
})();
/* ——— fim da assinatura-r-digital ——— */
