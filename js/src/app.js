/* DGL Telhadista · animações e interações
   GSAP + ScrollTrigger + SplitText para o movimento, Lenis para a rolagem suave
   e Three.js (roof-scene.js) para o telhado em 3D. Empacotado com esbuild em dois arquivos:
   js/app.js (página e animações, carrega primeiro) e js/scene.js (cena 3D, carregada em seguida). */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { LEVELS, MAX, tierOf, detect, createMonitor } from './quality.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

const WHATSAPP = '5519993101979';
const systemReduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const forceMotion = (() => { try { return /[?&]animar\b/.test(location.search) || localStorage.getItem('dgl-animar') === '1'; } catch (e) { return /[?&]animar\b/.test(location.search); } })();
const reduce = systemReduce && !forceMotion;
if (forceMotion) document.documentElement.classList.add('force-motion');
const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement;
window.__dglReady = true;
// se a página já caiu para a versão estática (o script demorou demais), volta ao modo animado
if (window.__dglFailed) root.classList.add('js');
const unlock = () => { root.classList.remove('is-loading'); document.body.classList.remove('is-loading'); };

/* ---------- rolagem suave ---------- */
let lenis = null;
if (!reduce) {
  lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const scrollToTarget = (hash) => {
  const el = hash === '#topo' ? 0 : $(hash);
  if (el === null) return;
  if (lenis) lenis.scrollTo(el, { offset: hash === '#topo' ? 0 : -70, duration: 1.4 });
  else if (el === 0) window.scrollTo(0, 0);
  else el.scrollIntoView();
};
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const hash = a.getAttribute('href');
  if (hash.length < 2) return;
  e.preventDefault();
  scrollToTarget(hash);
  if (hash !== '#topo') { const alvo = $(hash); if (alvo) setTimeout(() => { alvo.setAttribute('tabindex', '-1'); alvo.focus({ preventScroll: true }); }, 900); }
}));

/* ---------- cena 3D: o arquivo pesado (three.js e texturas) carrega depois da página ---------- */
const want3D = !reduce && !/sem3d/.test(location.search);
const isMobile = window.innerWidth < 760;
// faixa de qualidade (quality.js; ?qualidade=alta, media, baixa ou 0 a 5 força um nível). A detecção cria um
// contexto WebGL de teste, que custa um instante: por isso roda depois da abertura, antes de baixar as texturas,
// para o aparelho fraco já baixar as leves.
let det = { level: MAX }, startLvl = MAX, lowTex = true;
const runDetect = () => {
  det = detect({ mobile: isMobile || matchMedia('(pointer: coarse)').matches });
  startLvl = det.level; lowTex = LEVELS[startLvl].textures === 'low';
};
// A cena 3D começa a baixar e a montar assim que a página abre. A tela da logo fica até o primeiro quadro do 3D
// estar desenhado (com um limite de tempo): quando a cortina sobe, a animação já está na tela, sem imagem no lugar.
const sceneSrc = (() => { const me = document.querySelector('script[src*="js/app.js"]'); return me ? me.getAttribute('src').replace('app.js', 'scene.js') : 'js/scene.js'; })();
if (want3D && !window.DGLScene) {
  root.classList.add('scene-wait');
  const pre = document.createElement('link'); pre.rel = 'preload'; pre.as = 'script'; pre.href = sceneSrc; pre.fetchPriority = 'high';
  document.head.appendChild(pre);
}
// resolve quando o primeiro quadro do 3D foi desenhado, ou quando o site decide usar as imagens (sem WebGL/placa)
/* Porcentagem da tela de carregamento. Cada etapa real (arquivo do 3D baixado, texturas prontas, cena montada, shaders
   prontos, primeiro quadro) empurra o destino para frente. O número sobe suave até o destino e devagar entre uma etapa
   e outra (para não parecer parado), nunca passa de 97% antes do fim e nunca volta. */
const loadBar = document.querySelector('[data-load-bar]'), loadPct = document.querySelector('[data-load-pct]');
let progTarget = 6, progShown = 5, progDone = false;
const prog = (v) => { progTarget = Math.max(progTarget, Math.min(v, 100)); };
const progTick = () => {
  if (!loadBar) return;
  const ceil = progDone ? 100 : Math.min(97, progTarget + 6);
  progShown = progDone ? Math.min(100, progShown + 6) : Math.max(progShown, Math.min(ceil, progShown + Math.max(0.12, (progTarget - progShown) * 0.07)));
  const n = Math.round(progShown);
  loadBar.style.transform = 'scaleX(' + Math.max(0.04, progShown / 100).toFixed(3) + ')';
  if (loadPct) loadPct.textContent = n + '%';
  if (progShown < 100) requestAnimationFrame(progTick);
};
requestAnimationFrame(progTick);
let sceneShownResolve;
const sceneShown = new Promise((r) => { sceneShownResolve = r; });
let startScene;
const sceneGo = new Promise((go) => { startScene = go; });
const sceneReady = sceneGo.then(() => new Promise((resolve) => {
  if (!want3D) return resolve(null);
  runDetect();
  if (det.software || det.noGL) return resolve(null);
  if (window.DGLScene) return resolve(window.DGLScene);
  const s = document.createElement('script');
  s.src = sceneSrc;
  s.async = true;
  s.onload = () => {
    prog(45);
    const sc = window.DGLScene;
    if (!sc) return resolve(null);
    // espera as texturas (no máximo 6 s; se demorarem, segue e elas aparecem quando chegarem)
    Promise.race([sc.preload(lowTex ? sc.LOW : sc.BAKED), new Promise((ok) => setTimeout(ok, 6000))]).then(() => { prog(65); resolve(sc); });
  };
  s.onerror = () => resolve(null);
  document.head.appendChild(s);
}));
startScene(); // o 3D começa a baixar e montar já, por trás da tela da logo (não espera as fontes)
// imagens de reserva da história: só baixam se o 3D não for usado
const loadFallbacks = () => $$('[data-fb][data-src]').forEach((img) => { img.srcset = img.dataset.srcset; img.src = img.dataset.src; img.removeAttribute('data-src'); });
let introDone = false;
let buildIntro = null;
let roofWarm = false;
/* ---------- cena 3D ---------- */
const story = $('[data-story]');
const canvas = $('[data-canvas]');
let roof = null;
if (reduce) story.classList.add('is-static');
// ?fps: mostra quadros por segundo e o nível em uso, para testar em aparelhos de verdade
function makeHud() {
  const d = document.createElement('div');
  d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2000;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:12px/1.4 monospace;pointer-events:none';
  document.body.appendChild(d); return d;
}
// Do nível 2 em diante, o cabeçalho e os cartões sobre o 3D deixam de desfocar o fundo (o desfoque é refeito a cada
// quadro da cena e pesa muito em aparelho fraco) e ficam um pouco mais opacos: a aparência é praticamente a mesma.
function liteFx(lvl) { root.classList.toggle('fx-lite', !LEVELS[lvl].blur); }
function initRoof(scene) {
  if (reduce) return;
  if (!scene) { root.classList.add('no-webgl'); root.classList.remove('scene-wait'); loadFallbacks(); sceneShownResolve(); return; }
  const { createRoofScene, BAKED, LOW, useLowTextures } = scene;
  try {
    useLowTextures(lowTex);
    // a grama solta nasce com o que o nível de um degrau acima usaria, para o sistema poder subir um degrau
    const grassFrac = LEVELS[Math.max(0, startLvl - 1)].grass;
    const quality = isMobile || startLvl >= 2 ? 'medium' : 'high';
    roof = createRoofScene(canvas, {
      level: startLvl,
      dprMax: window.devicePixelRatio || 1,
      // celular: tabela própria de resolução (quality.js, dprM); o topo de linha desenha em 2x já no nível 2
      dprOf: isMobile ? (L, n) => (det.top && n === 2 ? 2 : L.dprM) : null,
      quality,
      // computador fraco: sem antisserrilhado no canvas (no celular ele custa pouco e fica ligado)
      antialias: isMobile || startLvl < 3,
      debug: /[?&]debug\b/.test(location.search),
      // nos níveis leves a grama solta já nasce com a quantidade que vai ser usada (menos trabalho para abrir)
      grass: Math.round((quality === 'high' ? 40000 : 12000) * grassFrac),
      baked: lowTex ? LOW : BAKED,
      anisotropy: lowTex ? 4 : 8
    });
    liteFx(roof.getLevel());
    roof.state.build = 0;
    prog(80);
  } catch (err) {
    roof = null;
  }
  if (!roof) { root.classList.add('no-webgl'); root.classList.remove('scene-wait'); loadFallbacks(); sceneShownResolve(); return; }
  if (/[?&]debug\b/.test(location.search)) window.__dglRoof = roof;

  const resize = () => roof.resize(canvas.clientWidth, canvas.clientHeight);
  resize();
  window.addEventListener('resize', resize);
  // telas estreitas: câmera um pouco mais afastada para a casa caber
  // e alvo mais baixo, para a casa subir na tela e ficar acima dos textos e dos cartões de serviço
  if (isMobile) Object.entries(roof.shots).forEach(([k, s]) => { s.pos = s.pos.map((v, i) => (i === 1 ? v * 1.15 : v * 1.3)); s.look = s.look.slice(); s.look[1] -= k === 'hero' ? 0.8 : 1.9; });
  roof.setShot('hero');
  // a cena só começa a ser desenhada depois que os shaders estão prontos; até lá fica a imagem de reserva
  roof.warm().then(() => {
    roofWarm = true; prog(93);
    if (introDone && !buildIntro && roof.state.build < 1) buildIntro = gsap.to(roof.state, { build: 1, duration: 3.2, ease: 'power2.out' });
  });

  // paralaxe com o mouse e uma órbita bem lenta
  const pointer = { x: 0, y: 0 };
  if (fine) window.addEventListener('pointermove', (e) => { pointer.x = e.clientX / window.innerWidth - 0.5; pointer.y = e.clientY / window.innerHeight - 0.5; });
  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(story);

  // Parado (sem rolar nem mexer o mouse), só a órbita lenta e o vento se mexem: abaixo do nível completo,
  // a cena desenha 30 quadros por segundo nesse tempo, sem diferença visível e com metade do trabalho.
  // Rolando, volta na hora para a taxa cheia. Na faixa baixa fica sempre em 30, estável em vez de oscilar.
  let lastInput = 0;
  const poke = () => { lastInput = performance.now(); };
  window.addEventListener('scroll', poke, { passive: true });
  if (fine) window.addEventListener('pointermove', poke, { passive: true });
  window.addEventListener('touchmove', poke, { passive: true });

  // Qualidade adaptativa em tempo real (quality.js): desce rápido se os quadros passam do tempo, sobe devagar
  // quando sobra folga durante a rolagem. A subida nunca cria o pós-processamento num aparelho que começou sem ele
  // (criar compila shaders pesados e daria uma pausa justamente ao rolar).
  let lastDraw = 0, dead = false;
  const monitor = createMonitor({
    start: startLvl,
    minUp: det.forced ? startLvl : (startLvl <= 1 ? 0 : 2),
    getLevel: () => roof.getLevel(),
    setLevel: (n) => { const l = roof.setLevel(n); liteFx(l); return l; },
    // nem o nível mais leve roda liso: sai o 3D e entram as imagens da casa (o mesmo caminho de quem não tem WebGL)
    onStall: () => {
      dead = true;
      root.classList.add('no-webgl', 'fx-lite'); root.classList.remove('scene-wait', 'scene-fade');
      loadFallbacks(); sceneShownResolve();
      try { roof.renderer.dispose(); roof.renderer.forceContextLoss(); } catch (e) { /* já perdido */ }
    }
  });
  const hud = /[?&]fps\b/.test(location.search) ? makeHud() : null;
  if (/[?&]debug\b/.test(location.search)) window.__dglMonitor = monitor;
  let hudN = 0, hudT = performance.now();
  gsap.ticker.add((time, deltaMs) => {
    // fora da tela ou com a aba em segundo plano: não desenha nada
    if (dead || !visible || !roofWarm || document.hidden) { lastDraw = 0; return; }
    const now = performance.now();
    const lvl = roof.getLevel();
    const busy = now - lastInput < 700 || (buildIntro && buildIntro.isActive());
    if (!det.forced) monitor.tick(now, busy);
    const cap30 = tierOf(lvl) === 'baixa' || (lvl >= 1 && !busy);
    if (cap30 && now - lastDraw < 31) return;
    const gap = lastDraw ? now - lastDraw : 0;
    const dt = gap ? Math.min(gap, 50) : deltaMs;
    lastDraw = now;
    roof.state.mx += (pointer.x * 2 - roof.state.mx) * 0.05;
    roof.state.my += (-pointer.y * 1.4 - roof.state.my) * 0.05;
    roof.state.orbit = Math.sin(time * 0.12) * 0.35;
    roof.render(dt / 1000);
    // a cena aparece por cima da imagem da casa; a imagem só sai depois do esmaecimento (sem fundo azul no meio)
    if (root.classList.contains('scene-wait')) { root.classList.add('scene-fade'); root.classList.remove('scene-wait'); setTimeout(() => root.classList.remove('scene-fade'), 1000); requestAnimationFrame(() => sceneShownResolve()); }
    if (hud) { hudN++; if (now - hudT > 500) { hud.textContent = Math.round(hudN * 1000 / (now - hudT)) + ' qps · nível ' + lvl + ' (' + tierOf(lvl) + ') · ' + roof.renderer.getPixelRatio().toFixed(2) + 'x'; hudN = 0; hudT = now; } }
    if (!det.forced) monitor.frame(now, gap, cap30);
  });
}

/* ---------- carregamento e entrada da abertura ---------- */
const loader = $('[data-loader]');
const heroLines = $$('.hero__line');
let heroChars = [];
const splitHero = () => {
  heroLines.forEach((line) => {
    const s = new SplitText(line, { type: 'chars', charsClass: 'char', aria: 'none' });
    const mask = document.createElement('span'); mask.className = 'line-mask';
    line.parentNode.insertBefore(mask, line); mask.appendChild(line);
    heroChars.push(...s.chars);
  });
};

function intro() {
  unlock();
  const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
  tl.from(heroChars, { yPercent: 115, rotate: 6, duration: 1.4, stagger: 0.035 }, 0)
    .from('[data-hero-fade]', { y: 30, autoAlpha: 0, duration: 1.1, stagger: 0.1 }, 0.35)
    .from('.header', { y: -30, autoAlpha: 0, duration: 1, clearProps: 'transform' }, 0.4);
  if (roof && roofWarm) buildIntro = gsap.to(roof.state, { build: 1, duration: 3.2, ease: 'power2.out', delay: 0.1 });
  introDone = true;
}

function runLoader() {
  if (reduce || !loader) { if (loader) loader.remove(); unlock(); if (roof) roof.state.build = 1; if (!loader && !reduce) intro(); return; }
  splitHero();
  gsap.set('[data-hero-fade], .header', { autoAlpha: 1 });
  // a logo e a barra entram por CSS; a cortina só sobe quando o 3D já está desenhado (no máximo 6 s; depois disso, segue com a imagem)
  const minShow = new Promise((r) => setTimeout(r, 650));
  // no celular, a espera máxima é menor: o texto e o botão do WhatsApp aparecem logo e o 3D entra por cima quando ficar pronto
  const maxWait = new Promise((r) => setTimeout(r, isMobile ? 2500 : 6000));
  Promise.all([minShow, Promise.race([sceneShown, maxWait])]).then(() => {
    progDone = true; prog(100);
    gsap.timeline()
      .to(loader, { yPercent: -100, duration: 0.65, ease: 'expo.inOut' }, 0)
      .add(intro, 0.2)
      .add(() => loader.remove());
  });
}
// as fontes vêm do próprio site e chegam rápido; a espera máxima é curta para a logo não ficar parada na tela
const fontsReady = document.fonts ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]) : Promise.resolve();
fontsReady.then(() => {
  runLoader();
  sceneReady.then((scene) => { initRoof(scene); setupStory(); ScrollTrigger.refresh(); });
});

/* ---------- a história: o telhado em 3D conta os serviços ---------- */
const chapters = $$('[data-chapter]');
const rail = $('[data-rail]');
function setupStory() {
  if (reduce) return;
  const fallbacks = Object.fromEntries($$('[data-fb]').map((img) => [img.dataset.fb, img]));
  const showFallback = (key) => Object.entries(fallbacks).forEach(([k, img]) => img.classList.toggle('is-on', k === key));
  showFallback('hero');

  const tl = gsap.timeline({
    defaults: { ease: 'power2.inOut' },
    scrollTrigger: {
      trigger: story, start: 'top top', end: 'bottom bottom', scrub: 1.1,
      onUpdate: (self) => {
        const p = self.progress;
        // rolou para dentro da história: a montagem da entrada termina na hora e a rolagem assume
        if (buildIntro && p > 0.03) { buildIntro.progress(1).kill(); buildIntro = null; }
        showFallback(p < 0.14 ? 'hero' : p < 0.42 ? 'construcao' : p < 0.7 ? 'manutencao' : 'reforma');
      }
    }
  });
  const cam = (shot, at, dur = 0.12) => {
    if (!roof) return;
    const s = roof.shots[shot];
    tl.to(roof.camState, { px: s.pos[0], py: s.pos[1], pz: s.pos[2], lx: s.look[0], ly: s.look[1], lz: s.look[2], duration: dur }, at);
  };
  const cardIn = (el, at) => tl.fromTo(el, { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 0.06, ease: 'power3.out' }, at);
  const cardOut = (el, at) => tl.to(el, { autoAlpha: 0, y: -50, duration: 0.05, ease: 'power2.in' }, at);

  // abertura sai
  tl.to('[data-hero]', { autoAlpha: 0, y: -80, duration: 0.08, ease: 'power2.in' }, 0.04)
    .to('.chapters__rail', { autoAlpha: 1, duration: 0.04 }, 0.1)
    .fromTo(rail, { scaleY: 0 }, { scaleY: 1, duration: 0.88, ease: 'none' }, 0.1);

  // construção: o telhado é desmontado e volta a ser montado com a rolagem
  cam('construcao', 0.06, 0.12);
  // valores de partida explícitos: se a pessoa rolar enquanto o telhado ainda se monta na entrada,
  // a volta ao topo mostra o telhado completo (antes ficava travado no meio, com a cumeeira flutuando)
  if (roof) tl.fromTo(roof.state, { build: 1 }, { build: 0.18, duration: 0.08, ease: 'power1.in', immediateRender: false }, 0.08).fromTo(roof.state, { build: 0.18 }, { build: 1, duration: 0.24, ease: 'none', immediateRender: false }, 0.17);
  cardIn(chapters[0], 0.14); cardOut(chapters[0], 0.4);

  // manutenção: algumas telhas saem, ganham cor nova e voltam ao lugar
  cam('manutencao', 0.4, 0.1);
  if (roof) tl.to(roof.state, { lift: 1, duration: 0.1 }, 0.46).to(roof.state, { glow: 1, duration: 0.06 }, 0.5).to(roof.state, { lift: 0, duration: 0.1 }, 0.58).to(roof.state, { glow: 0, duration: 0.06 }, 0.66);
  cardIn(chapters[1], 0.44); cardOut(chapters[1], 0.68);

  // reforma: o telhado envelhece e uma onda de telhas novas passa por ele
  cam('reforma', 0.68, 0.1);
  if (roof) tl.to(roof.state, { renew: 0, duration: 0.05 }, 0.7).to(roof.state, { renew: 1, duration: 0.2, ease: 'none' }, 0.76);
  cardIn(chapters[2], 0.72);
  cam('hero', 0.92, 0.08);
  tl.to({}, { duration: 0.02 }, 0.98);
}

/* ---------- faixas que correm (velocidade acompanha a rolagem) ---------- */
$$('[data-marquee]').forEach((row) => {
  const track = $('.marquee__track', row);
  const dir = Number(row.dataset.marquee);
  track.parentNode.appendChild(track.cloneNode(true)).setAttribute('aria-hidden', 'true');
  const tracks = $$('.marquee__track', row);
  if (reduce) return;
  const loop = gsap.to(tracks, { xPercent: -100, duration: 52, ease: 'none', repeat: -1 });
  if (dir < 0) { loop.progress(0.5); loop.timeScale(-1); }
  // fora da tela a faixa fica parada (antes seguia mexendo no estilo a cada quadro sem ninguém ver)
  loop.pause();
  ScrollTrigger.create({
    trigger: row, start: 'top bottom', end: 'bottom top',
    onToggle: (self) => (self.isActive ? loop.resume() : loop.pause()),
    onUpdate: (self) => {
      const v = self.getVelocity() / 600;
      gsap.to(loop, { timeScale: dir * (1 + Math.min(Math.abs(v), 1.8)), duration: 0.4, overwrite: true,
        onComplete: () => gsap.to(loop, { timeScale: dir, duration: 1.2, ease: 'power2.out' }) });
      gsap.to(tracks, { skewX: gsap.utils.clamp(-3, 3, -v * 1.2), duration: 0.5, overwrite: 'auto',
        onComplete: () => gsap.to(tracks, { skewX: 0, duration: 0.8 }) });
    }
  });
});

/* ---------- textos ---------- */
if (!reduce) {
  // títulos de seção: linhas sobem de trás de uma máscara
  $$('[data-split-lines]').forEach((h) => {
    SplitText.create(h, {
      type: 'lines', mask: 'lines', linesClass: 'split-line', autoSplit: true,
      onSplit: (self) => gsap.from(self.lines, { yPercent: 110, duration: 1.2, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: h, start: 'top 85%', once: true } })
    });
  });
  // frase dos diferenciais: as palavras acendem conforme a rolagem
  const statement = $('[data-words]');
  if (statement) {
    const s = new SplitText(statement, { type: 'words', wordsClass: 'word' });
    gsap.to(s.words, { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: statement, start: 'top 80%', end: 'bottom 40%', scrub: true } });
  }
  // entradas em lote
  gsap.set('[data-reveal]', { opacity: 0, y: 40 });
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%', once: true,
    onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09 })
  });
  // imagens: a moldura abre e a foto assenta
  $$('[data-reveal-img]').forEach((fig) => {
    gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 85%', once: true } })
      .to(fig, { clipPath: 'inset(0% 0% 0% 0% round 24px)', duration: 1.4, ease: 'expo.out' })
      .to($('img', fig), { scale: 1, duration: 1.8, ease: 'expo.out' }, 0);
  });
  // paralaxe
  $$('[data-parallax]').forEach((img) => gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: 'none', scrollTrigger: { trigger: img.closest('figure'), start: 'top bottom', end: 'bottom top', scrub: true } }));
  $$('[data-parallax-strong]').forEach((img) => gsap.fromTo(img, { yPercent: -10, scale: 1.08 }, { yPercent: 10, scale: 1, ease: 'none', scrollTrigger: { trigger: img.closest('section'), start: 'top bottom', end: 'bottom top', scrub: true } }));
}


/* ---------- cartões que inclinam e botões magnéticos ---------- */
if (fine && !reduce) {
  $$('[data-tilt]').forEach((el) => {
    const target = $('.card__link', el) || el;
    const rx = gsap.quickTo(target, 'rotationX', { duration: 0.6, ease: 'power3' });
    const ry = gsap.quickTo(target, 'rotationY', { duration: 0.6, ease: 'power3' });
    gsap.set(target, { transformPerspective: 1000 });
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); ry(((e.clientX - r.left) / r.width - 0.5) * 8); rx(-((e.clientY - r.top) / r.height - 0.5) * 8); });
    el.addEventListener('pointerleave', () => { rx(0); ry(0); });
  });
  $$('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3' });
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - r.left - r.width / 2) * 0.28); y((e.clientY - r.top - r.height / 2) * 0.35);
      el.style.setProperty('--x', `${e.clientX - r.left}px`); el.style.setProperty('--y', `${e.clientY - r.top}px`);
    });
    el.addEventListener('pointerenter', (e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--x', `${e.clientX - r.left}px`); el.style.setProperty('--y', `${e.clientY - r.top}px`); });
    el.addEventListener('pointerleave', () => { gsap.to(el, { x: 0, y: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)' }); });
  });

}

/* ---------- cabeçalho, progresso e botão flutuante ---------- */
const header = $('[data-header]');
const progressEl = $('[data-progress]');
const setProgress = progressEl ? gsap.quickSetter(progressEl, 'scaleX') : () => {};
let solid = null, hidden = null;
ScrollTrigger.create({
  start: 0, end: 'max',
  onUpdate: (self) => {
    const y = self.scroll();
    const s = y > 40, h = self.direction === 1 && y > 600 && !document.body.classList.contains('menu-open');
    if (s !== solid) header.classList.toggle('is-solid', (solid = s));
    if (h !== hidden) header.classList.toggle('is-hidden', (hidden = h));
    setProgress(self.progress);
  }
});
const float = $('[data-float]');
const zones = ['.story', '.quote', '.footer'].map((s) => $(s));
const inZone = new Set();
new IntersectionObserver((entries) => {
  entries.forEach((e) => (e.isIntersecting ? inZone.add(e.target) : inZone.delete(e.target)));
  const show = inZone.size === 0;
  float.classList.toggle('is-hidden', !show);
  float.tabIndex = show ? 0 : -1;
}, { rootMargin: '-20% 0px -20% 0px' }).observe(zones[0]);
zones.slice(1).forEach((z) => new IntersectionObserver((entries) => {
  entries.forEach((e) => (e.isIntersecting ? inZone.add(e.target) : inZone.delete(e.target)));
  const show = inZone.size === 0; float.classList.toggle('is-hidden', !show); float.tabIndex = show ? 0 : -1;
}, { rootMargin: '-20% 0px -20% 0px' }).observe(z));
float.classList.add('is-hidden'); float.tabIndex = -1;

/* ---------- menu do celular ---------- */
const burger = $('[data-burger]');
const menu = $('[data-menu]');
const menuLinks = $$('[data-menu-link] span');
let menuTl = null;
const buildMenu = () => gsap.timeline({ paused: true })
  .set(menu, { visibility: 'visible' })
  .fromTo(menu, { clipPath: 'circle(0% at calc(100% - 44px) 40px)' }, { clipPath: 'circle(150% at calc(100% - 44px) 40px)', duration: reduce ? 0.01 : 0.9, ease: 'expo.inOut' })
  .from(menuLinks, { yPercent: 110, duration: reduce ? 0.01 : 0.8, stagger: 0.06, ease: 'expo.out' }, reduce ? 0 : 0.35)
  .from('[data-menu-foot]', { autoAlpha: 0, y: 20, duration: 0.6, ease: 'expo.out' }, reduce ? 0 : 0.6);
const setMenu = (open) => {
  if (!menuTl) menuTl = buildMenu();
  document.body.classList.toggle('menu-open', open);
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  menu.setAttribute('aria-hidden', String(!open));
  if (open) { lenis && lenis.stop(); menuTl.timeScale(1).play(); setTimeout(() => { const a = $('a', menu); if (a) a.focus(); }, 450); }
  else { lenis && lenis.start(); menuTl.timeScale(1.6).reverse(); }
};
burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
$$('[data-menu-link]').forEach((a) => a.addEventListener('click', () => setMenu(false)));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' && e.key !== 'Tab') return;
  if (burger.getAttribute('aria-expanded') !== 'true') return;
  if (e.key === 'Escape') { setMenu(false); burger.focus(); return; }
  const f = [burger, ...$$('a', menu)]; const i = f.indexOf(document.activeElement);
  if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
});

/* ---------- perguntas: acordeão com altura animada ---------- */
const qas = $$('.qa');
const toggleQa = (qa, open) => {
  const btn = $('.qa__q', qa); const panel = $('.qa__a', qa);
  btn.setAttribute('aria-expanded', String(open));
  gsap.killTweensOf(panel);
  if (open) {
    panel.hidden = false;
    gsap.fromTo(panel, { height: 0, opacity: 0 }, { height: 'auto', opacity: 1, duration: reduce ? 0 : 0.7, ease: 'expo.out', onComplete: () => { panel.style.height = ''; ScrollTrigger.refresh(); } });
    gsap.fromTo($('p', panel), { y: reduce ? 0 : -12 }, { y: 0, duration: 0.7, ease: 'expo.out' });
  } else {
    gsap.to(panel, { height: 0, opacity: 0, duration: reduce ? 0 : 0.45, ease: 'expo.inOut', onComplete: () => { panel.hidden = true; panel.style.height = ''; ScrollTrigger.refresh(); } });
  }
};
qas.forEach((qa) => $('.qa__q', qa).addEventListener('click', () => {
  const open = $('.qa__q', qa).getAttribute('aria-expanded') !== 'true';
  if (open) qas.forEach((o) => { if (o !== qa && $('.qa__q', o).getAttribute('aria-expanded') === 'true') toggleQa(o, false); });
  toggleQa(qa, open);
}));

/* ---------- orçamento: prévia da conversa e validação na hora ---------- */
const form = $('#form');
if (form) {
  const nome = $('#f-nome'), tel = $('#f-tel'), cidade = $('#f-cidade'), msg = $('#f-msg');
  const out = Object.fromEntries($$('[data-out]').map((b) => [b.dataset.out, b]));
  const preview = $('[data-preview]'), typing = $('[data-typing]'), ok = $('[data-ok]');
  const padrao = { nome: '…', telefone: '…', servico: 'um serviço', perfil: 'a minha residência', cidade: '…' };
  const campos = { nome, telefone: tel, cidade };
  const aceite = $('#f-aceite'), telPart = $('[data-tel-part]');
  const valor = (n) => (campos[n] ? campos[n].value.trim() : (form.querySelector(`input[name="${n}"]:checked`) || {}).value || '');
  // telefone do Brasil: DDD + 8 ou 9 dígitos (celular começa com 9); aceita +55 na frente
  const telValido = () => { let d = tel.value.replace(/\D/g, ''); if (d.length > 11 && d.startsWith('55')) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return (d.length === 10 && /^[1-9]{2}[2-5]/.test(d)) || (d.length === 11 && /^[1-9]{2}9/.test(d)); };
  let typingTimer;
  const atualizar = () => {
    Object.entries(out).forEach(([k, el]) => { const v = valor(k); el.textContent = v || padrao[k]; el.classList.toggle('is-empty', !v); });
    if (telPart) telPart.hidden = !valor('telefone');
    typing.classList.add('is-on');
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => { typing.classList.remove('is-on'); preview.classList.remove('pop'); void preview.offsetWidth; preview.classList.add('pop'); }, 550);
  };
  const regras = {
    nome: [nome, () => nome.value.trim().length > 1, 'Escreva o seu nome para a DGL saber com quem fala.'],
    telefone: [tel, () => !tel.value.trim() || telValido(), 'Escreva o telefone com DDD, por exemplo (19) 99999-9999, ou deixe em branco.'],
    cidade: [cidade, () => cidade.value.trim().length > 1, 'Escreva a cidade da obra, por exemplo Santa Bárbara d\'Oeste.'],
    servico: [null, () => !!valor('servico'), 'Escolha o tipo de serviço.'],
    aceite: [aceite, () => aceite.checked, 'Para continuar, marque que leu e aceita a Política de Privacidade e os Termos de Uso.']
  };
  const marcar = (k, mostrar) => {
    const [input, teste, msg] = regras[k];
    const box = input ? input.closest('.field, .consent') : form.querySelector('fieldset.chips');
    const err = box.querySelector('.field__err');
    const valido = teste();
    box.classList.toggle('is-valid', valido);
    if (mostrar || box.classList.contains('is-invalid')) {
      box.classList.toggle('is-invalid', !valido);
      if (input) input.setAttribute('aria-invalid', String(!valido));
      err.textContent = valido ? '' : msg;
    }
    return valido;
  };
  Object.entries(campos).forEach(([k, i]) => {
    i.addEventListener('input', () => { atualizar(); marcar(k, false); });
    i.addEventListener('blur', () => { if (i.value.trim()) marcar(k, true); });
  });
  aceite.addEventListener('change', () => marcar('aceite', false));
  $$('input[type="radio"]', form).forEach((r) => r.addEventListener('change', () => { atualizar(); if (r.name === 'servico') marcar('servico', false); }));
  // escolher um público nos cartões já marca no formulário
  $$('[data-pick]').forEach((a) => a.addEventListener('click', () => {
    const map = { 'Residência': 'a minha residência', 'Profissional autônomo': 'uma obra (sou profissional autônomo)', 'Empresa': 'a minha empresa' };
    const radio = form.querySelector(`input[name="perfil"][value="${map[a.dataset.pick]}"]`);
    if (radio) { radio.checked = true; atualizar(); }
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const res = ['nome', 'telefone', 'cidade', 'servico', 'aceite'].map((k) => [k, marcar(k, true)]);
    const erro = res.find(([, v]) => !v);
    if (erro) {
      const [input] = regras[erro[0]];
      const box = input ? input.closest('.field, .consent') : form.querySelector('fieldset.chips');
      box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
      (input || form.querySelector('input[name="servico"]')).focus();
      return;
    }
    const texto = `Olá, DGL! Vim pelo site da DGL Telhadista.\n\nMeu nome é ${valor('nome')}. Preciso de ${valor('servico')} para ${valor('perfil')}, em ${valor('cidade')}.${valor('telefone') ? ` Meu telefone é ${valor('telefone')}.` : ''}${msg.value.trim() ? `\n\nSobre o serviço: ${msg.value.trim()}` : ''}`;
    const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;
    // o site não tem como saber se a mensagem foi enviada: só abre o WhatsApp e sempre deixa um link de reserva
    let aba = null;
    try { aba = window.open(url, '_blank'); if (aba) aba.opener = null; } catch (err) { aba = null; }
    ok.replaceChildren();
    const link = document.createElement('a');
    link.className = 'ulink'; link.href = url; link.target = '_blank'; link.rel = 'noopener';
    if (aba) {
      ok.append('O WhatsApp foi aberto com a sua mensagem. Para concluir, toque em enviar por lá. Não abriu? ');
      link.textContent = 'Abrir o WhatsApp';
    } else {
      ok.append('O navegador não deixou abrir o WhatsApp automaticamente. ');
      link.textContent = 'Toque aqui para abrir a conversa com a mensagem pronta';
    }
    ok.append(link, '.');
  });
  Object.entries(out).forEach(([k, el]) => el.classList.toggle('is-empty', !valor(k)));
}

/* recalcula as posições quando as imagens terminam de carregar */
window.addEventListener('load', () => ScrollTrigger.refresh());

/* ---------- aviso para quem está com "reduzir movimento" ligado no aparelho ---------- */
if (systemReduce) {
  const t = document.querySelector('[data-motion-toggle]');
  if (t) {
    t.hidden = false;
    t.textContent = forceMotion ? 'Desligar animações' : 'Ver com animações';
    t.addEventListener('click', () => {
      try { forceMotion ? localStorage.removeItem('dgl-animar') : localStorage.setItem('dgl-animar', '1'); } catch (e) {}
      const u = new URL(location.href);
      forceMotion ? u.searchParams.delete('animar') : u.searchParams.set('animar', '');
      location.href = u.toString().replace('animar=', 'animar');
    });
  }
}

/* ---------- galeria de trabalhos: filtro por tipo e "ver mais" ---------- */
{
  const grid = $('[data-works]');
  const bar = $('[data-works-filters]');
  const more = $('[data-works-more]');
  if (grid && bar && more) {
    const items = $$('.work', grid);
    let filtro = 'todos', aberto = false;
    const aplicar = () => {
      items.forEach((li) => {
        const tipo = filtro === 'todos' || li.dataset.cat === filtro;
        const extra = filtro === 'todos' && !aberto && li.classList.contains('is-extra');
        li.classList.toggle('is-hidden', !tipo || extra);
      });
      more.hidden = !(filtro === 'todos' && !aberto);
      ScrollTrigger.refresh();
    };
    bar.hidden = false;
    $$('[data-filter]', bar).forEach((b) => b.addEventListener('click', () => {
      filtro = b.dataset.filter;
      $$('[data-filter]', bar).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      aplicar();
    }));
    more.addEventListener('click', () => { aberto = true; aplicar(); const prox = items.find((li) => li.classList.contains('is-extra')); if (prox) { prox.setAttribute('tabindex', '-1'); prox.focus({ preventScroll: true }); } });
    aplicar();
  }
}

/* ---------- celular: "O que inclui" abre a lista do serviço dentro do cartão ---------- */
$$('[data-chapter-more]').forEach((b) => {
  const card = b.closest('.chapter');
  b.hidden = false;
  b.addEventListener('click', () => {
    const abrir = !card.classList.contains('is-open');
    card.classList.toggle('is-open', abrir);
    b.setAttribute('aria-expanded', String(abrir));
  });
});

/* ---------- animações em CSS que repetem para sempre: pausadas quando a seção sai da tela ---------- */
{
  const io = new IntersectionObserver((entries) => entries.forEach((e) => e.target.classList.toggle('anim-off', !e.isIntersecting)));
  ['[data-hero]', '.phone'].forEach((sel) => { const el = $(sel); if (el) io.observe(el); });
}
