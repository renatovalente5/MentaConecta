// A BATERIA (Playwright, Chromium e WebKit; computador e telemóvel).
// `node scripts/testar.mjs` — serve uma cópia do _site/ numa porta própria e
// percorre o que o visitante faz: procura, categorias, filtros de cor, configurador, orçamento,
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
  const nCategorias = familias.length + (kits.length ? 1 : 0);
  certo(await p.locator('.categorias-grelha .categoria').count() === nCategorias, `${nome}: as ${nCategorias} categorias no início`);
  certo(await p.$eval('.capa__foto', async (i) => { await i.decode().catch(() => {}); return i.naturalWidth > 0; }), `${nome}: a fotografia da capa carrega`);

  // Procura
  const campo = p.locator('[data-procura] input:visible');
  certo(await campo.count() === 1, `${nome}: há um campo de procura à vista`);
  const procurado = produtos.find((x) => /\s/.test(x.titulo)) || produtos[0];
  await campo.fill(procurado.titulo.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const itens = p.locator('.procura__lista:visible [role="option"]');
  await itens.first().waitFor({ timeout: 6000 }).catch(() => {});
  certo((await itens.first().locator('b').textContent().catch(() => '')) === procurado.titulo, `${nome}: a procura encontra «${procurado.titulo}» em maiúsculas e sem acentos`);
  await campo.press('ArrowDown');
  certo(await campo.getAttribute('aria-activedescendant') === await itens.first().getAttribute('id') && await itens.first().getAttribute('aria-selected') === 'true', `${nome}: a seta marca o primeiro resultado`);
  await campo.press('Escape');
  certo(await p.locator('.procura__lista:visible').count() === 0, `${nome}: Esc fecha a procura`);
  await campo.fill(procurado.titulo); await itens.first().waitFor({ timeout: 6000 }); await campo.press('ArrowDown');
  await Promise.all([p.waitForURL((x) => x.pathname.endsWith(`/${procurado.slug}/`), { timeout: 6000 }).catch(() => {}), campo.press('Enter')]);
  certo(new URL(p.url()).pathname.endsWith(`/produtos/${procurado.familia}/${procurado.slug}/`), `${nome}: Enter abre o artigo marcado`);
  const fam = familias[0], daFam = produtos.filter((x) => x.familia === fam.slug).length;
  await ir(''); await campo.fill(fam.nome);
  await Promise.all([p.waitForURL('**/produtos/?q=*', { timeout: 6000 }).catch(() => {}), campo.press('Enter')]);
  await p.locator('[data-resultados] .cartao').first().waitFor({ timeout: 6000 }).catch(() => {});
  certo(await p.locator('[data-resultados] .cartao').count() >= daFam && await p.locator('[data-familias]').isHidden(), `${nome}: «${fam.nome}» mostra os modelos todos (${await p.locator('[data-resultados] .cartao').count()} ≥ ${daFam})`);
  certo((await p.locator('h1').textContent()).includes(fam.nome), `${nome}: o título diz o que se procurou`);
  await ir(`produtos/?q=${encodeURIComponent('<img src=x onerror=alert(1)>')}`);
  certo(await p.locator('main img[src="x"]').count() === 0 && await p.locator('[data-familias]').isVisible(), `${nome}: uma procura sem resultados mostra as categorias, e o texto não vira página`);
  await ir('produtos/'); await campo.fill('zzzqqq'); await p.locator('.procura__nada').waitFor({ timeout: 6000 }).catch(() => {});
  certo(await p.locator('.procura__nada').isVisible(), `${nome}: sem resultados, diz-o`);

  // As categorias no cabeçalho
  if (modo === 'pc') {
    await ir('');
    const grupos = p.locator('[data-grupo]');
    if (await grupos.count() > 1) {
      const aberta = () => p.$$eval('.categorias__grupo ul', (l) => l.filter((x) => x.offsetParent).length);
      await grupos.nth(0).click(); certo(await aberta() === 1 && await grupos.nth(0).getAttribute('aria-expanded') === 'true', `${nome}: um grupo abre a lista dele`);
      await grupos.nth(1).click(); certo(await aberta() === 1 && await grupos.nth(1).getAttribute('aria-expanded') === 'true', `${nome}: abrir outro fecha o primeiro`);
      certo(await p.evaluate(() => { const u = [...document.querySelectorAll('.categorias__grupo ul')].find((x) => x.offsetParent), r = u.getBoundingClientRect(); return u.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height - 20)); }), `${nome}: a lista fica por cima da página`);
      await p.keyboard.press('Escape'); certo(await aberta() === 0, `${nome}: Esc fecha a lista`);
      await grupos.nth(0).click(); await p.mouse.click(700, 700); certo(await aberta() === 0, `${nome}: carregar fora fecha a lista`);
      await grupos.nth(0).focus(); await p.keyboard.press('Enter'); await p.keyboard.press(motor === 'webkit' ? 'Alt+Tab' : 'Tab'); // no Safari, o Tab só passa pelas ligações com o Alt
      certo(await p.evaluate(() => !!document.activeElement.closest('.categorias__grupo ul')), `${nome}: com o teclado, o Tab entra na lista`);
    }
  }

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
  certo(await p.locator('.gaveta [data-campo="tamanhos"]').count() === 1, `${nome}: com roupa, pede os tamanhos`);
  await p.waitForTimeout(600); // a gaveta acaba de entrar
  certo(await p.evaluate(() => { const r = document.querySelector('.gaveta .linha-orc').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && !!document.elementFromPoint(r.x + r.width / 2, r.bottom - 12)?.closest('.linha-orc'); }), `${nome}: na gaveta, o artigo vê-se inteiro`);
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

  // Sob consulta (só com um artigo que o seja: é a loja que o liga). Noutro contexto, com o orçamento vazio.
  const semPreco = produtos.find((x) => x.sobConsulta);
  if (semPreco) {
    const c3 = await b.newContext(modo === 'pc' ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const s = await c3.newPage();
    s.on('pageerror', (e) => erros.push(`${s.url()}: ${e}`));
    s.on('console', (m) => { if (m.type() === 'error') erros.push(`${s.url()}: ${m.text()}`); });
    const endereco = `produtos/${semPreco.familia}/${semPreco.slug}/`;
    const mensagemDe = async () => { const h = await s.locator('[data-enviar="whatsapp"]').evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return a.href; }); return decodeURIComponent(new URL(h).searchParams.get('text') || ''); };
    await s.goto(`${RAIZ_URL}produtos/${semPreco.familia}/`, { waitUntil: 'load' });
    const cartao = await s.locator(`.cartao:has(a[href$="/${endereco}"])`).first().innerText();
    certo(/Preço sob consulta/.test(cartao) && !/€/.test(cartao), `${nome}: ${semPreco.slug}, na lista, sob consulta e sem preço`);
    const ordenar = s.locator('[name="ordem"]');
    if (await ordenar.count() && produtos.some((x) => x.familia === semPreco.familia && !x.sobConsulta)) {
      for (const o of ['preco', '-preco']) {
        await ordenar.first().evaluate((e, v) => { if (e.type === 'radio') document.querySelector(`[name="ordem"][value="${v}"]`).click(); else { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } }, o);
        await s.waitForTimeout(150);
        const precos = await s.$$eval('.cartao', (l) => l.map((x) => x.dataset.preco));
        const nums = precos.filter(Boolean).map(Number);
        certo(precos.at(-1) === '' && precos.findIndex((x) => !x) === nums.length && nums.every((x, k) => !k || (o === 'preco' ? x >= nums[k - 1] : x <= nums[k - 1])), `${nome}: por preço (${o}), os sob consulta ficam no fim (${precos.join(',')})`);
      }
    }
    await s.goto(RAIZ_URL + endereco, { waitUntil: 'load' }); await s.waitForTimeout(250);
    certo(/Sob consulta/.test(await s.locator('.ficha-preco').innerText()) && await s.locator('[data-configurador] :is(.preco-num, .escalao, .opcao__mais), [data-barra] .preco-num').count() === 0, `${nome}: ${semPreco.slug}, a página diz «Sob consulta» e não tem nenhum preço`);
    certo(!/"(?:acrescimo|fator|preco)":/.test(await s.locator('#dados-produto').textContent()), `${nome}: nem nos dados da página`);
    await s.locator('[data-juntar]').click(); await s.waitForTimeout(700);
    certo(await s.locator('.gaveta .linha-orc').count() === 0 && await s.evaluate(() => document.activeElement?.id === 'q-outra'), `${nome}: sem quantidade, pede-a`);
    await s.locator('#q-outra').fill('37');
    certo((await s.locator('[data-preco-rotulo]').textContent()).startsWith('37 '), `${nome}: a quantidade fica ao pé do preço`);
    await s.locator('#q-outra').fill('');
    certo((await s.locator('[data-preco-rotulo]').textContent()).trim() === 'Preço', `${nome}: apagada, volta a faltar`);
    await s.locator('#q-outra').fill('37');
    if (await s.locator('input[name="op0"][value="1"]').count()) await s.locator('input[name="op0"][value="1"]').check({ force: true });
    await s.locator('[data-juntar]').click();
    await s.waitForSelector('.gaveta .linha-orc', { timeout: 5000 });
    const so = await s.locator('.gaveta').innerText();
    if (semPreco.desenho === 'caneca') certo(await s.locator('.gaveta [data-campo="tamanhos"]').count() === 0, `${nome}: sem roupa, não pede tamanhos`);
    const m1 = await mensagemDe();
    certo(/Sob consulta/.test(so) && !/€/.test(so) && !/mínimo/.test(so), `${nome}: no orçamento, sob consulta e sem total em euros`);
    certo(m1.includes(`— 37 `) && m1.includes('— preço sob consulta') && !m1.includes('Total indicativo'), `${nome}: a mensagem diz a quantidade e que é sob consulta`);
    /* Com outro que tem preço: o total é só o dele, e di-lo. */
    const comPreco = produtos.find((x) => !x.sobConsulta);
    if (comPreco) {
      await s.goto(`${RAIZ_URL}produtos/${comPreco.familia}/${comPreco.slug}/`, { waitUntil: 'load' }); await s.waitForTimeout(250);
      await s.locator('[data-juntar]').click(); await s.waitForSelector('.gaveta .linha-orc >> nth=1', { timeout: 5000 });
      certo(/sem os artigos sob consulta/.test(await s.locator('.gaveta .orc-total').innerText()) && /€/.test(await s.locator('.gaveta .orc-total').innerText()), `${nome}: com outro artigo, o total diz que não os conta`);
      certo(/Total indicativo \(sem os artigos sob consulta\): .+€/.test(await mensagemDe()), `${nome}: e a mensagem também`);
    }
    await s.goto(`${RAIZ_URL}orcamento/`, { waitUntil: 'load' }); await s.waitForSelector('.linha-orc');
    certo(await s.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${nome}: a página do orçamento sem transbordo`);
    await c3.close();
  }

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
  if (await p.locator('.produto__logo').isHidden()) await p.locator('[data-ver="simular"]').click(); // com fotografias, o desenho está em «Simular»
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

  // No telemóvel estreito, e entre o telemóvel e o computador
  for (const largura of modo === 'pc' ? [1100, 1000, 768] : [320, 360]) {
    await p.setViewportSize({ width: largura, height: 800 });
    for (const c of ['', 'produtos/', 'produtos/canetas/', 'produtos/t-shirts/classica/', 'packs/', 'contactos/']) { await ir(c); const t = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); certo(t <= 0, `${nome}: ${c || 'início'} a ${largura}px sem transbordo (${t}px)`); }
  }
  await p.setViewportSize(modo === 'pc' ? { width: 1440, height: 900 } : { width: 390, height: 844 });

  // A frase curta de um artigo está por baixo do nome: sozinha, ou já dentro da descrição
  const comFrase = produtos.filter((x) => x.frase);
  const letras = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const x of [comFrase.find((y) => !letras(y.descricao).includes(letras(y.frase))), comFrase.find((y) => letras(y.descricao).includes(letras(y.frase)))].filter(Boolean)) {
    await ir(`produtos/${x.familia}/${x.slug}/`);
    const t = await p.locator('.produto__frase, .produto__descricao').allInnerTexts();
    certo(letras(t.join(' ')).split(letras(x.frase)).length === 2, `${nome}: ${x.slug} mostra a frase curta, uma vez só (${JSON.stringify(t).slice(0, 160)})`);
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
