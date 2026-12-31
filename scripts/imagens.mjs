// As imagens que não se desenham no browser: ícones da aplicação (PNG) e a
// imagem de partilha (1200×630) do site. Corre-se à mão quando a marca muda (`node scripts/imagens.mjs`); os PNG ficam
// em assets/ e vão para o git.
//
// O WhatsApp mostra a imagem de partilha num QUADRADO cortado ao centro (x 285–915):
// o logótipo e o título ficam no meio.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, marca } from './site.mjs';
const require = createRequire(import.meta.url);
const pw = require(process.env.PLAYWRIGHT || join(process.env.HOME, 'Websites/carimbo/node_modules/playwright'));
const css = ['base', 'desenhos', 'componentes', 'paginas'].map((n) => readFileSync(join(RAIZ, `assets/css/${n}.css`), 'utf8')).join('\n').replaceAll('../fontes/', `file://${RAIZ}/assets/fontes/`);
const M = `file://${RAIZ}/assets/logo/menta-m.png`;
mkdirSync(join(RAIZ, 'assets/og'), { recursive: true });
mkdirSync(join(RAIZ, '_fonte'), { recursive: true });
const b = await pw.chromium.launch({ channel: 'chrome' });
const foto = async (html, w, h, saida, { transparente = false } = {}) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  // Por ficheiro (e não setContent): só assim a página pode ler a letra e as imagens em file://.
  const tmp = join(RAIZ, '_fonte/og-tmp.html');
  writeFileSync(tmp, `<!doctype html><html lang="pt-PT"><meta charset="utf-8"><style>${css} html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;${transparente ? 'background:transparent' : ''}}</style>${html}</html>`);
  await p.goto(`file://${tmp}`);
  await p.evaluate(async () => { await document.fonts.load('800 44px Bricolage'); await document.fonts.load('300 40px Bricolage'); await document.fonts.load('750 58px Figtree'); await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  await p.waitForTimeout(150);
  await p.screenshot({ path: join(RAIZ, saida), omitBackground: transparente }); await p.close();
};

// Ícones: o M inteiro, com folga, em fundo branco (o iPhone pinta de preto o transparente).
const icone = (t, folga = .16) => `<div style="width:${t}px;height:${t}px;display:grid;place-items:center;background:#fff"><img src="${M}" style="width:${t * (1 - 2 * folga)}px;height:auto;display:block" alt=""></div>`;
for (const [t, f] of [[180, 'assets/apple-touch-icon.png'], [192, 'assets/icone-192.png'], [512, 'assets/icone-512.png']]) await foto(icone(t), t, t, f);
await foto(`<div style="width:64px;height:64px;display:grid;place-items:center"><img src="${M}" style="width:62px;height:auto;display:block" alt=""></div>`, 64, 64, 'assets/favicon.png', { transparente: true });

// Uma só, e sem preços: os preços mudam no painel e a imagem ficava com os antigos.
await foto(`<div style="width:1200px;height:630px;position:relative;background:#137A60;overflow:hidden;color:#fff">
  <img src="file://${RAIZ}/assets/img/capa-caneca-1100.webp" style="position:absolute;right:0;bottom:-10px;width:560px;height:auto" alt="">
  <div style="position:absolute;inset:0 0 auto;height:164px;background:#fff"></div>
  <div style="position:absolute;left:300px;top:40px;color:#14211D;display:flex;align-items:center;gap:16px"><img src="${M}" style="height:84px;width:auto" alt=""><span style="font:300 44px/1 Bricolage,sans-serif;letter-spacing:-.025em">${marca.nome.split(' ')[0]}<b style="font-weight:800;margin-left:.2em">${marca.nome.split(' ').slice(1).join(' ')}</b></span></div>
  <div style="position:absolute;left:300px;top:226px;width:340px;font:750 58px/1.04 Figtree,sans-serif;letter-spacing:-.02em">Fardas e brindes com a sua marca</div>
</div>`, 1200, 630, 'assets/og/menta.png');
await b.close();
console.log('imagens feitas');
