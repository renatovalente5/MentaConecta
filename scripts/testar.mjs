// A BATERIA (Playwright, Chromium e WebKit; computador e telemóvel).
// `node scripts/testar.mjs` — serve uma cópia do _site/ numa porta própria e
// percorre o que o visitante faz: filtros de cor, configurador, orçamento,
// mensagem, ligação partilhada, kits, logótipo, menu, transbordo, pedidos para
// fora e erros na consola. Uma bateria de cada vez (nunca duas no mesmo _site/).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { RAIZ, BASE, marca, familias, kits, produtos } from './site.mjs';
const require = createRequire(import.meta.url);
let pw;
for (const c of [process.env.PLAYWRIGHT, join(homedir(), 'Websites/carimbo/node_modules/playwright'), 'playwright'].filter(Boolean)) { try { pw = require(c); break; } catch { /* tenta o seguinte */ } }
if (!pw) { console.error('Sem Playwright (PLAYWRIGHT=… ou ~/Websites/carimbo/node_modules/playwright)'); process.exit(1); }

const PORTA = Number(process.env.PORTA || 8941);
const RAIZ_URL = `http://localhost:${PORTA}${BASE}/`;
const servidor = spawn(process.execPath, [join(RAIZ, 'scripts/servir.mjs'), String(PORTA)], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 600));

let ok = 0, mal = 0;
const certo = (cond, msg) => { if (cond) ok++; else { mal++; console.log(`  ✗ ${msg}`); } return cond; };

async function percorrer(motor, modo) {
  const b = await pw[motor].launch(motor === 'chromium' ? { channel: 'chrome' } : {});
  const ctx = await b.newContext(modo === 'pc' ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const erros = [], fora = [];
  let a404 = false;
  ctx.on('page', (p) => {
    p.on('pageerror', (e) => erros.push(`${p.url()}: ${e}`));
    p.on('console', (m) => { if (m.type() === 'error' && !(a404 && m.text().includes('404'))) erros.push(`${p.url()}: ${m.text()}`); });
    p.on('request', (r) => { const u = r.url(); if (!/^(http:\/\/localhost|data:|blob:)/.test(u)) fora.push(u); });
  });
  const p = await ctx.newPage();
  const ir = async (c) => { const r = await p.goto(RAIZ_URL + c, { waitUntil: 'load' }); await p.waitForTimeout(250); return r; };
  const nome = `${motor}/${modo}`;
  console.log(`— ${nome}`);

  // Início
  certo((await ir('')).status() === 200, `${nome}: início abre`);
  certo(await p.locator('.amostra').count() === familias.length, `${nome}: as ${familias.length} famílias no início`);
  certo(await p.locator('.palco .desenho').count() === 5, `${nome}: o palco tem 5 peças`);

  // Família: filtro de cor
  await ir('produtos/t-shirts/');
  const total = await p.locator('.cartao').count();
  await p.locator('.catalogo').scrollIntoViewIfNeeded();
  await p.locator('input[name="cor"][value="roxos"]').check({ force: true });
  await p.waitForTimeout(250);
  certo(new URL(p.url()).searchParams.get('cor') === 'roxos', `${nome}: o filtro vai para a morada`);
  const visiveis = await p.locator('.cartao:visible').count();
  certo(visiveis > 0 && visiveis < total, `${nome}: o filtro esconde modelos (${visiveis}/${total})`);
  certo((await p.locator('[data-conta]').textContent()).startsWith(String(visiveis)), `${nome}: o contador acerta`);
  const coresVisiveis = await p.$$eval('.cartao', (cs) => cs.filter((c) => c.offsetParent).map((c) => getComputedStyle(c).getPropertyValue('--cor').trim()));
  certo(coresVisiveis.every((h) => h === '#5B2A86'), `${nome}: os cartões passam a roxo (${coresVisiveis.join(',')})`);
  await p.reload(); await p.waitForTimeout(250);
  certo(await p.locator('.cartao:visible').count() === visiveis, `${nome}: o filtro sobrevive ao recarregar`);

  // Produto: configurador
  await ir('produtos/t-shirts/classica/?cor=preto');
  certo((await p.locator('[data-cor-nome]').textContent()).trim() === 'Preto', `${nome}: ?cor=preto escolhe o preto`);
  const corPalco = await p.$eval('[data-palco-produto]', (e) => getComputedStyle(e).getPropertyValue('--cor').trim());
  certo(corPalco.toUpperCase() === '#1B1D24', `${nome}: o desenho fica preto (${corPalco})`);
  await p.locator('input[name="q"][value="100"]').check({ force: true });
  await p.waitForTimeout(800);
  certo((await p.locator('[data-preco-sem]').textContent()).includes('499,00'), `${nome}: 100 un. = 499,00 € + IVA`);
  /* O IVA é o que a loja escolhe no painel: isento, o preço é um só. */
  const comIva = (c) => (Math.round(c * (100 + (marca.iva ?? 23)) / 100) / 100).toFixed(2).replace('.', ',');
  if (marca.iva === 0) {
    certo(await p.locator('[data-preco-com], [data-barra-com]').count() === 0, `${nome}: isento de IVA, não há segundo preço`);
    certo(!/\+ IVA|com IVA|mais IVA/.test(await p.locator('main').innerText()), `${nome}: isento de IVA, a página não fala de IVA a mais`);
  } else certo((await p.locator('[data-preco-com]').textContent()).includes(comIva(49900)), `${nome}: com IVA = ${comIva(49900)} €`);
  await p.locator('input[name="op0"][value="1"]').check({ force: true });
  await p.waitForTimeout(800);
  certo((await p.locator('[data-preco-sem]').textContent()).includes('719,00'), `${nome}: frente e costas soma 2,20 €/un.`);
  await p.locator('#q-outra').fill('60'); await p.waitForTimeout(800);
  certo((await p.locator('[data-qtd-nota]').textContent()).includes('100'), `${nome}: 60 un. sugere o escalão de 100`);
  certo((await p.locator('[data-preco-sem]').textContent()).includes('458,40'), `${nome}: 60 un. no escalão de 50 com costas (60 × 7,64)`);
  await p.locator('#q-outra').fill('50'); await p.waitForTimeout(300);

  // Uma fotografia por cor (só com um artigo que as tenha: a loja junta-as e tira-as)
  const temCor = (x) => x.fotosDet.some((f) => f.cor);
  const comCores = [produtos.find((x) => temCor(x) && !x.fotosDet[0].cor), produtos.find((x) => temCor(x) && x.fotosDet[0].cor)].filter(Boolean);
  for (const comCor of comCores) {
    const pagina = `produtos/${comCor.familia}/${comCor.slug}/`;
    const f = comCor.fotosDet;
    const daCor = (cor) => f.findIndex((x) => x.cor === cor);
    const vista = () => p.$$eval('[data-vista]', (vs) => vs.filter((v) => v.offsetParent).map((v) => v.dataset.vista).join());
    const minis = () => p.$$eval('[data-ver]', (bs) => bs.filter((b) => b.offsetParent).map((b) => b.dataset.ver).join());
    const esperadas = (cor) => [...f.flatMap((x, k) => (!x.cor || x.cor === cor ? [`foto-${k}`] : [])), 'simular'].join();
    const carregada = async (k) => { await p.waitForFunction((n) => { const i = document.querySelector(`[data-vista="foto-${n}"] img`); return i?.complete && i.naturalWidth > 0; }, k, { timeout: 5000 }).catch(() => {}); return p.$eval(`[data-vista="foto-${k}"] img`, (i) => i.naturalWidth > 0); };
    await ir(pagina);
    certo(await vista() === 'foto-0', `${nome}: ${comCor.slug} abre na fotografia principal (${await vista()})`);
    const inicial = await p.$eval('input[name="cor"]:checked', (i) => i.value);
    if (f[0].cor) certo(inicial === f[0].cor, `${nome}: ${comCor.slug} abre na cor da fotografia principal (${inicial})`);
    certo(await minis() === esperadas(inicial), `${nome}: ${comCor.slug} só mostra as miniaturas da cor e as sem cor (${await minis()})`);
    for (const { chave } of comCor.coresDet) {
      if (chave === await p.$eval('input[name="cor"]:checked', (i) => i.value)) continue;
      await p.locator(`.cor:has(input[value="${chave}"])`).click();
      const k = daCor(chave);
      certo(await vista() === (k < 0 ? 'simular' : `foto-${k}`), `${nome}: ${comCor.slug} em ${chave} mostra ${k < 0 ? 'o desenho' : 'a fotografia dela'} (${await vista()})`);
      certo(await minis() === esperadas(chave), `${nome}: ${comCor.slug} em ${chave}, as miniaturas (${await minis()})`);
      certo(await p.$eval('[data-ver][aria-pressed="true"]', (b) => b.dataset.ver) === await vista(), `${nome}: ${comCor.slug} em ${chave}, a miniatura marcada é a que se vê`);
      if (k >= 0) certo(await carregada(k), `${nome}: ${comCor.slug} em ${chave}, a fotografia carrega`);
    }
    // Chegar por uma ligação com a cor
    for (const { chave } of comCor.coresDet) {
      if (chave === inicial) continue;
      const k = daCor(chave);
      await ir(`${pagina}?cor=${chave}`);
      const certa = k >= 0 ? `foto-${k}` : f[0].cor ? 'simular' : 'foto-0';
      certo(await vista() === certa, `${nome}: ${comCor.slug}?cor=${chave} chega a ${certa} (${await vista()})`);
    }
  }

  // Orçamento
  if (comCores.length) { await ir('produtos/t-shirts/classica/?cor=preto'); await p.locator('input[name="op0"][value="1"]').check({ force: true }); await p.locator('#q-outra').fill('50'); await p.waitForTimeout(300); }
  await p.locator('[data-juntar]').click();
  await p.waitForSelector('.gaveta .linha-orc', { timeout: 5000 });
  certo(await p.locator('.gaveta .linha-orc').count() === 1, `${nome}: a gaveta mostra a linha`);
  certo((await p.locator('[data-contador]').first().textContent()) === '1', `${nome}: o contador do cabeçalho passa a 1`);
  const zap = await p.locator('[data-enviar="whatsapp"]').evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return a.href; });
  const msg = decodeURIComponent(new URL(zap).searchParams.get('text') || '');
  certo(msg.startsWith('[Teste — pré-visualização]'), `${nome}: a mensagem diz que é teste`);
  certo(msg.includes('T-shirt Clássica — Preto · Frente e costas — 50 un.'), `${nome}: a mensagem tem o produto, a cor, a opção e a quantidade`);
  certo(/Ver o orçamento: http.+\/orcamento\/#o=/.test(msg), `${nome}: a mensagem leva a ligação do orçamento`);
  const ligacao = msg.match(/Ver o orçamento: (\S+)/)[1];
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  certo(await p.locator('#orcamento').isHidden(), `${nome}: Esc fecha a gaveta`);

  // Ligação partilhada (noutro contexto, sem nada guardado)
  const p2 = await (await b.newContext()).newPage();
  await p2.goto(ligacao.replace(/^https?:\/\/[^/]+\/MentaConecta\//, RAIZ_URL)); await p2.waitForSelector('.linha-orc', { timeout: 5000 });
  certo((await p2.locator('.linha-orc__nome').first().textContent()).includes('T-shirt Clássica'), `${nome}: a ligação partilhada mostra o orçamento`);
  await p2.context().close();

  // Kits (só com o pack que a prova conhece: a loja apaga e junta packs)
  if (kits.some((k) => k.slug === 'evento')) {
  await ir('packs/');
  const kit = p.locator('[data-kit="evento"]');
  await kit.locator('[data-pessoas]').fill('30'); await kit.locator('[data-pessoas]').dispatchEvent('input');
  certo((await kit.locator('[data-kit-total]').textContent()).includes('537,00'), `${nome}: pack Evento × 30 = 537,00 € + IVA`);
  await kit.locator('[data-kit-juntar]').click();
  await p.waitForSelector('.gaveta .linha-orc >> nth=1', { timeout: 5000 });
  certo(await p.locator('.gaveta .linha-orc').count() === 2, `${nome}: o pack junta-se ao orçamento`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  }

  // Logótipo
  await ir('produtos/garrafas-termicas/termica-500/');
  await p.locator('.produto__logo').click();
  await p.locator('dialog.janela-logo input[type=file]').setInputFiles(join(RAIZ, 'scripts/testes/logo-fundo-branco.png'));
  await p.waitForFunction(() => document.documentElement.classList.contains('tem-logo'), null, { timeout: 8000 }).catch(() => {});
  certo(await p.evaluate(() => document.documentElement.classList.contains('tem-logo')), `${nome}: o logótipo carregado liga html.tem-logo`);
  certo(await p.evaluate(() => (document.querySelector('image.logo-cliente[data-versao="cor"]')?.getAttribute('href') || '').startsWith('blob:')), `${nome}: o símbolo do logótipo recebe a imagem`);
  certo((await p.locator('[data-logo-aviso]').textContent()).includes('fundo'), `${nome}: diz que tirou o fundo branco`);
  await p.locator('dialog.janela-logo button[value="feito"]').click();
  await ir('produtos/t-shirts/');
  certo(await p.evaluate(() => document.documentElement.classList.contains('tem-logo')), `${nome}: o logótipo segue para outras páginas`);

  // Menu do telemóvel
  if (modo === 'tm') {
    await p.locator('.botao-menu').click(); await p.waitForTimeout(500);
    certo(await p.locator('#menu-telemovel').isVisible(), `${nome}: o menu abre`);
    certo(await p.evaluate(() => document.activeElement?.matches('[data-menu-fechar]')), `${nome}: o foco vai para o fecho do menu`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    certo(await p.locator('#menu-telemovel').isHidden(), `${nome}: Esc fecha o menu`);
    // Outra vez, com tempo para o ler: o fim de um fecho nunca pode sobrar para a abertura seguinte
    const aVista = () => p.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest('#menu-telemovel'));
    await p.locator('.botao-menu').click(); await p.waitForTimeout(1500);
    await p.locator('[data-menu-fechar]').click(); await p.waitForTimeout(600);
    await p.locator('.botao-menu').click(); await p.waitForTimeout(1500);
    certo(await aVista(), `${nome}: à vez seguinte, o menu fica aberto`);
    await p.evaluate(() => { document.querySelector('[data-menu-fechar]').click(); setTimeout(() => document.querySelector('.botao-menu').click(), 100); }); await p.waitForTimeout(1500);
    certo(await aVista(), `${nome}: aberto logo a seguir a fechar, o menu fica aberto`);
    await p.evaluate(() => document.querySelector('[data-menu-fechar]').click()); await p.waitForTimeout(600);
    certo(!(await aVista()) && await p.evaluate(() => !document.querySelector('body > [inert]')), `${nome}: fechado o menu, a página fica livre`);
  }

  // Transbordo e 404
  for (const c of ['', 'produtos/', 'produtos/canetas/', 'produtos/garrafas-termicas/termica-500/', 'produtos/porta-chaves/', 'produtos/guarda-chuvas/golfe/', 'produtos/agendas/diaria-a5/', 'packs/', 'orcamento/', 'sobre/', 'contactos/', 'termos/', 'privacidade/', 'ligacoes/']) {
    await ir(c);
    const t = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    certo(t <= 0, `${nome}: ${c || 'início'} sem transbordo (${t}px)`);
  }
  a404 = true;
  certo((await ir('nao-existe/')).status() === 404, `${nome}: endereço errado dá 404`);

  certo(!fora.length, `${nome}: nenhum pedido para fora (${[...new Set(fora)].slice(0, 3).join(', ')})`);
  certo(!erros.length, `${nome}: sem erros na consola\n    ${erros.slice(0, 5).join('\n    ')}`);
  await b.close();
}

try {
  for (const motor of (process.env.MOTORES || 'chromium,webkit').split(',')) for (const modo of (process.env.MODOS || 'pc,tm').split(',')) {
    try { await percorrer(motor, modo); } catch (e) { mal++; console.log(`  ✗ ${motor}/${modo} parou: ${String(e.message || e).split('\n')[0]}`); }
  }
} finally { servidor.kill(); }
console.log(`\n${mal ? '✗' : '✓'} ${ok} certas, ${mal} erradas`);
process.exit(mal ? 1 : 0);
