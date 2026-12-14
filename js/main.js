/* =========================================================
   RYKE Sistemas — interface
   - tema, menu, topo, barra de progresso
   - revelações com IntersectionObserver
   - cartões com inclinação 3D, filtros e detalhe (modal)
   - carrega as cenas 3D (Three.js) só quando chegam perto da tela
   ========================================================= */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;

/* ---------- Tema ---------- */
const themeBtn = $('#theme-toggle');
themeBtn?.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('ryke-theme', next); } catch (e) { /* modo privado */ }
    $('meta[name="theme-color"]').setAttribute('content', next === 'dark' ? '#07070b' : '#f3f1ec');
    window.dispatchEvent(new CustomEvent('ryke:theme', { detail: next }));
});
const currentTheme = () => root.getAttribute('data-theme') || 'dark';

/* ---------- Espaço de fundo (estrelas, galáxias, foguete) em todas as seções ---------- */
import('./cosmos.js?v=20261218')
    .then(m => m.initCosmos($('#cosmos'), { reduced, mobile: !finePointer }))
    .catch(err => console.warn('[cosmos]', err));

/* ---------- Menu de celular ---------- */
const burger = $('#burger');
const menu = $('#menu-full');
function setMenu(open) {
    burger.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
}
burger?.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
$$('a', menu).forEach(a => a.addEventListener('click', () => setMenu(false)));

/* ---------- Topo + progresso ---------- */
const topbar = $('#topbar');
const progress = $('#progress');
let lastY = 0;
let ticking = false;
function onScroll() {
    const y = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    topbar.classList.toggle('scrolled', y > 30);
    topbar.classList.toggle('hide', y > 500 && y > lastY && menu.hidden);
    lastY = y;
    ticking = false;
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();

/* Link ativo na navegação */
const navLinks = $$('.topnav a');
const navObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
        if (!e.isIntersecting) return;
        navLinks.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id));
    });
}, { rootMargin: '-45% 0px -50% 0px' });
['projetos', 'jogos', 'ia', 'servicos', 'contato'].forEach(id => { const el = document.getElementById(id); if (el) navObs.observe(el); });

/* ---------- Títulos divididos em palavras ---------- */
function splitWords(el) {
    let i = 0;
    const walk = node => {
        [...node.childNodes].forEach(n => {
            if (n.nodeType === 3) {
                const parts = n.textContent.split(/(\s+)/);
                const frag = document.createDocumentFragment();
                parts.forEach(p => {
                    if (!p) return;
                    if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
                    const w = document.createElement('span');
                    w.className = 'w';
                    const inner = document.createElement('span');
                    inner.textContent = p;
                    inner.style.setProperty('--i', i++);
                    w.appendChild(inner);
                    frag.appendChild(w);
                });
                n.replaceWith(frag);
            } else if (n.nodeType === 1 && n.tagName !== 'BR') {
                walk(n);
            }
        });
    };
    walk(el);
    el.classList.add('split');
}
if (!reduced) $$('[data-split]').forEach(splitWords);

/* ---------- Revelações ---------- */
const revObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        revObs.unobserve(e.target);
    });
}, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
$$('.rv, .split').forEach(el => revObs.observe(el));
// O título do topo aparece já na abertura
requestAnimationFrame(() => $$('.hero .split').forEach(el => el.classList.add('in')));

/* Contadores */
const countObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
        if (!e.isIntersecting) return;
        countObs.unobserve(e.target);
        const el = e.target;
        const end = +el.dataset.count;
        if (reduced) { el.textContent = end; return; }
        const t0 = performance.now();
        const dur = 1400;
        const step = t => {
            const k = Math.min(1, (t - t0) / dur);
            el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
            if (k < 1) requestAnimationFrame(step);
        };
        el.textContent = '0';
        requestAnimationFrame(step);
    });
}, { threshold: 0.6 });
$$('[data-count]').forEach(el => countObs.observe(el));

/* ---------- Projetos: leitura dos cartões ---------- */
const cards = $$('.card');
const projects = cards.map(card => {
    const links = $$('.card-links a', card).map(a => ({ href: a.getAttribute('href'), text: a.textContent.trim(), solid: a.classList.contains('btn-solid'), download: a.hasAttribute('download'), ext: a.target === '_blank' }));
    const d = card.dataset;
    return {
        id: d.id, cat: d.cat, color: d.color, planet: d.planet, short: d.short, host: d.host || '',
        shotD: d.shotD, shotM: d.shotM || null, fullD: d.fullD || null, fullM: d.fullM || null, live: d.live || null,
        catLabel: $('.tag-cat', card)?.textContent || '',
        title: $('h3', card).textContent,
        desc: $('.card-body > p', card).textContent,
        more: $$('.card-more li', card).map(li => li.textContent),
        tags: $$('.tags span', card).map(s => s.textContent),
        note: $('.note', card)?.textContent || '',
        links,
        card,
    };
});
const byId = Object.fromEntries(projects.map(p => [p.id, p]));
cards.forEach(c => c.style.setProperty('--c', c.dataset.color));

/* Inclinação 3D + brilho seguindo o ponteiro */
if (finePointer && !reduced) {
    cards.forEach(card => {
        card.addEventListener('pointermove', e => {
            const r = card.getBoundingClientRect();
            const x = (e.clientX - r.left) / r.width;
            const y = (e.clientY - r.top) / r.height;
            card.classList.add('tilting');
            card.style.setProperty('--ry', `${(x - 0.5) * 9}deg`);
            card.style.setProperty('--rx', `${(0.5 - y) * 7}deg`);
            card.style.setProperty('--gx', `${x * 100}%`);
            card.style.setProperty('--gy', `${y * 100}%`);
        });
        card.addEventListener('pointerleave', () => {
            card.classList.remove('tilting');
            card.style.setProperty('--rx', '0deg');
            card.style.setProperty('--ry', '0deg');
        });
    });
}

/* Clique no cartão abre o detalhe (links continuam funcionando) */
cards.forEach(card => {
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Ver detalhes: ${$('h3', card).textContent}`);
    card.addEventListener('click', e => { if (!e.target.closest('a')) openProject(card.dataset.id); });
    card.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); openProject(card.dataset.id); }
    });
});

/* Filtros */
const chips = $$('.chip');
chips.forEach(chip => chip.addEventListener('click', () => {
    const f = chip.dataset.filter;
    chips.forEach(c => { c.classList.toggle('is-on', c === chip); c.setAttribute('aria-selected', String(c === chip)); });
    cards.forEach((card, i) => {
        const show = f === 'all' || card.dataset.cat === f;
        card.classList.toggle('is-out', !show);
        // Em filtro, todos os cartões ficam do mesmo tamanho
        card.classList.toggle('card-wide', show && f === 'all' && card.dataset.wide === '1');
        if (show && !reduced) {
            card.classList.remove('in');
            card.classList.add('rv');
            requestAnimationFrame(() => setTimeout(() => card.classList.add('in'), 40 + i * 30));
        }
    });
}));
cards.forEach(c => { if (c.classList.contains('card-wide')) c.dataset.wide = '1'; });

/* ---------- Detalhe do projeto: visualizador interativo ---------- */
const modal = $('#modal');
const viewer = $('#viewer');
const vtLive = $('#vt-live');
const vwDesk = $('#vw-desk');
const vwPhone = $('#vw-phone');
let current = null;
let liveOn = false;

function linkButtons(p) {
    return p.links.map(l => {
        const a = document.createElement('a');
        a.href = l.href; a.textContent = l.text;
        a.className = `btn ${l.solid ? 'btn-solid' : 'btn-line'}`;
        if (l.ext) { a.target = '_blank'; a.rel = 'noopener'; }
        if (l.download) a.setAttribute('download', '');
        return a;
    });
}

/* Coloca o site real dentro da tela, renderizado no tamanho de verdade e reduzido */
function mountLive(screen, url, w, h) {
    clearLive(screen);
    const fr = document.createElement('iframe');
    fr.src = url;
    fr.title = `${current.title} ao vivo`;
    fr.setAttribute('allow', 'fullscreen; autoplay');
    fr.style.width = w + 'px';
    fr.style.height = h + 'px';
    const fit = () => {
        const k = screen.clientWidth / w;
        fr.style.transform = `scale(${k})`;
        fr.style.height = (screen.clientHeight / k) + 'px';
    };
    screen.appendChild(fr);
    screen.classList.add('is-live');
    requestAnimationFrame(fit);
    screen._ro = new ResizeObserver(fit);
    screen._ro.observe(screen);
}
function clearLive(screen) {
    const fr = screen.querySelector('iframe');
    if (fr) { fr.src = 'about:blank'; fr.parentNode.removeChild(fr); }
    screen._ro?.disconnect();
    screen.classList.remove('is-live');
}
function unmountLive() { [vwDesk, vwPhone].forEach(clearLive); }
function setView(v) {
    viewer.dataset.view = v;
    $$('.viewer-tabs [data-view]').forEach(b => { const on = b.dataset.view === v; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); });
    if (liveOn) applyLive();
}
function applyLive() {
    unmountLive();
    if (!liveOn || !current?.live) return;
    if (viewer.dataset.view === 'phone') mountLive(vwPhone, current.live, 390, 844);
    else mountLive(vwDesk, current.live, 1440, 900);
}
$$('.viewer-tabs [data-view]').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
vtLive?.addEventListener('click', () => {
    if (!current?.live) return;
    // no celular, abrir o site de verdade numa aba nova é melhor que um site dentro do site
    if (!finePointer) { window.open(current.live, '_blank', 'noopener'); return; }
    liveOn = !liveOn;
    vtLive.setAttribute('aria-pressed', String(liveOn));
    vtLive.classList.toggle('on', liveOn);
    $('#viewer-hint').textContent = liveOn ? 'Este é o site de verdade: clique e navegue dentro da tela' : 'Role dentro da tela para ver a página inteira';
    applyLive();
});

function openProject(id) {
    const p = byId[id];
    if (!p || !modal) return;
    current = p;
    liveOn = false;
    vtLive.classList.remove('on');
    vtLive.setAttribute('aria-pressed', 'false');
    vtLive.hidden = !p.live;
    vtLive.title = p.live ? (finePointer ? 'Carregar o site de verdade dentro da tela' : 'Abrir o site de verdade') : '';
    $('#viewer-hint').textContent = (p.fullD || p.fullM) ? 'Role dentro da tela para ver a página inteira' : 'Tela inicial do projeto';
    modal.style.setProperty('--mc', p.color);
    $('#modal-host').textContent = p.host;
    const imgD = $('#modal-shot'), imgM = $('#modal-shot-m');
    imgD.src = p.fullD || p.shotD; imgD.alt = `Página do projeto ${p.title} no computador`;
    $('#vw-phone-wrap').classList.toggle('vw-land', !p.shotM);
    imgM.src = p.fullM || p.shotM || p.shotD; imgM.alt = `${p.title} no celular`;
    vwDesk.scrollTop = 0; vwPhone.scrollTop = 0;
    unmountLive();
    setView(matchMedia('(max-width: 640px)').matches && p.shotM ? 'phone' : 'desk');
    $('#modal-cat').textContent = p.catLabel;
    $('#modal-title').textContent = p.title;
    $('#modal-desc').textContent = p.desc;
    $('#modal-list').replaceChildren(...p.more.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('#modal-tags').replaceChildren(...p.tags.map(t => { const s = document.createElement('span'); s.textContent = t; return s; }));
    const links = $('#modal-links');
    links.replaceChildren(...linkButtons(p));
    if (!p.links.length && p.note) { const n = document.createElement('p'); n.className = 'note'; n.textContent = p.note; links.appendChild(n); }
    if (typeof modal.showModal === 'function') modal.showModal();
    else modal.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
}
function closeModal() {
    if (modal.open) modal.close?.();
    modal.removeAttribute('open');
}
modal?.addEventListener('close', () => { document.body.style.overflow = ''; unmountLive(); liveOn = false; });
$('#modal-x')?.addEventListener('click', closeModal);
modal?.addEventListener('click', e => { if (e.target === modal) closeModal(); });

/* Telas com página inteira: arrastar com o mouse também rola */
[vwDesk, vwPhone].forEach(sc => {
    let down = false, y0 = 0, s0 = 0;
    sc.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || sc.classList.contains('is-live')) return; down = true; y0 = e.clientY; s0 = sc.scrollTop; sc.classList.add('grab'); });
    addEventListener('pointermove', e => { if (down) sc.scrollTop = s0 - (e.clientY - y0) * 1.6; });
    addEventListener('pointerup', () => { down = false; sc.classList.remove('grab'); });
});

/* ---------- Formulário → WhatsApp ---------- */
$('#formZap')?.addEventListener('submit', e => {
    e.preventDefault();
    const nome = $('#nome').value.trim();
    const projeto = $('#projeto').value.trim();
    const empresa = $('#empresa').value.trim() || 'Não informada';
    const texto =
        `Olá! Vim pelo site da RYKE e quero um orçamento.\n\n` +
        `*Nome:* ${nome}\n*Projeto:* ${projeto}\n*Empresa:* ${empresa}\n\n` +
        `Podemos conversar?`;
    window.open('https://api.whatsapp.com/send?phone=5515981618716&text=' + encodeURIComponent(texto), '_blank', 'noopener');
});

/* =========================================================
   3D — Three.js sob demanda
   ========================================================= */
function hasWebGL() {
    try {
        const c = document.createElement('canvas');
        return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
}

{
    const covering = new Set();
    const waObs = new IntersectionObserver(entries => {
        for (const e of entries) e.isIntersecting ? covering.add(e.target) : covering.delete(e.target);
        root.classList.toggle('wa-hide', covering.size > 0);
    }, { threshold: 0.15 });
    ['#hero', '#contato'].forEach(sel => { const el = $(sel); if (el) waObs.observe(el); });
}

if (!hasWebGL()) {
    root.classList.add('no-webgl');
} else {
    const opts = { reduced, theme: currentTheme(), mobile: !finePointer };

    /* Liga e desliga cada cena conforme ela aparece na tela */
    function mountWhenNear(el, loader) {
        let scene = null;
        let loading = false;
        const obs = new IntersectionObserver(async entries => {
            const vis = entries[0].isIntersecting;
            if (vis && !scene && !loading) {
                loading = true;
                try {
                    scene = await loader();
                } catch (err) {
                    console.warn('[3D] cena não carregou:', err);
                    root.classList.add('no-webgl');
                    obs.disconnect();
                    return;
                }
            }
            scene?.setActive(vis);
        }, { rootMargin: '200px 0px' });
        obs.observe(el);
        window.addEventListener('ryke:theme', e => scene?.setTheme?.(e.detail));
    }

    /* Sistema solar: cada planeta é um projeto */
    const hero = $('#hero');
    const panel = $('#planet-panel');
    let solar = null;
    const planetName = { mercurio: 'Mercúrio', venus: 'Vênus', terra: 'Terra', lua: 'Lua', marte: 'Marte', ceres: 'Ceres', jupiter: 'Júpiter', saturno: 'Saturno', urano: 'Urano', netuno: 'Netuno' };

    function fillPanel(id) {
        const p = byId[id];
        panel.style.setProperty('--c', p.color);
        $('#pp-planet').textContent = `Planeta ${planetName[p.planet] || ''}`;
        $('#pp-cat').textContent = p.catLabel;
        $('#pp-title').textContent = p.title;
        $('#pp-desc').textContent = p.desc;
        const dv = $('#pp-devices');
        const media = $('.card-media', p.card).cloneNode(true);
        media.querySelectorAll('img').forEach(i => { i.loading = 'eager'; });
        dv.replaceChildren(media);
        dv.onclick = () => openProject(id);
        const more = document.createElement('button');
        more.type = 'button'; more.className = 'btn btn-line btn-sm'; more.textContent = 'Prévia interativa';
        more.onclick = () => openProject(id);
        const links = linkButtons(p);
        links.forEach(a => a.classList.add('btn-sm'));
        $('#pp-links').replaceChildren(...links, more);
    }
    function onFocus(id) {
        hero.classList.toggle('is-focus', !!id);
        root.classList.toggle('pl-focus', !!id);
        if (id) {
            fillPanel(id);
            panel.hidden = false;
            requestAnimationFrame(() => panel.classList.add('on'));
            const key = byId[id].planet;
            if (location.hash !== '#planeta-' + key) history.pushState({ planeta: key }, '', '#planeta-' + key);
        } else {
            panel.classList.remove('on');
            setTimeout(() => { if (!panel.classList.contains('on')) panel.hidden = true; }, 500);
            if (location.hash.startsWith('#planeta-')) history.pushState({}, '', location.pathname + location.search);
        }
    }
    function syncHash() {
        if (!solar) return;
        const m = location.hash.match(/^#planeta-([a-z]+)$/);
        if (m) {
            const p = projects.find(x => x.planet === m[1]);
            if (p && solar.focusedId !== p.id) solar.focus(p.id);
        } else if (solar.focusedId) solar.back();
    }
    addEventListener('popstate', syncHash);
    $('#pp-back').addEventListener('click', () => solar?.back());
    $('#pp-prev').addEventListener('click', () => solar?.next(-1));
    $('#pp-next').addEventListener('click', () => solar?.next(1));
    addEventListener('keydown', e => {
        if (!solar?.focusedId || modal.open) return;
        if (e.key === 'Escape') solar.back();
        if (e.key === 'ArrowRight') solar.next(1);
        if (e.key === 'ArrowLeft') solar.next(-1);
    });

    mountWhenNear($('#hero-stage'), async () => {
        const { initSolar } = await import('./sistema-solar.js');
        solar = await initSolar($('#hero-gl'), {
            ...opts,
            labels: $('#pl-labels'),
            avoid: $('.hero-copy'),
            projects: projects.map(({ id, title, short, color, planet }) => ({ id, title, short, color, planet })),
            onFocus,
        });
        setTimeout(syncHash, 400);
        return solar;
    });

    mountWhenNear($('#snake-stage'), async () => {
        const { initSnake } = await import('./snake3d.js');
        return initSnake($('#snake-gl'), { ...opts, onScore: n => { $('#snake-score').textContent = n; } });
    });

    /* Lançamento: a rolagem dentro da seção conduz o foguete */
    const launch = $('#lancamento');
    if (launch && !reduced) {
        const steps = [...launch.querySelectorAll('#launch-steps li')];
        const tLabel = $('#lt-t'), altEl = $('#lt-alt'), velEl = $('#lt-vel');
        let rocket = null, lastStep = -1, launchVisible = false;
        const progress = () => {
            const r = launch.getBoundingClientRect();
            return Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
        };
        const onScroll = () => {
            const p = progress();
            rocket?.setProgress(p);
            const step = p < 0.2 ? 0 : p < 0.44 ? 1 : p < 0.7 ? 2 : 3;
            if (step !== lastStep) {
                lastStep = step;
                steps.forEach((li, i) => { li.classList.toggle('on', i === step); li.classList.toggle('done', i < step); });
            }
            launch.classList.toggle('past-cue', p > 0.04);
        };
        addEventListener('scroll', onScroll, { passive: true });
        onScroll();
        // telemetria: atualiza junto com a cena
        const tick = () => {
            if (!launchVisible) return;
            const p = progress();
            tLabel.textContent = p < 0.72 ? `T-${3 - lastStep}` : p < 0.76 ? 'IGNIÇÃO' : 'DECOLAGEM';
            altEl.textContent = Math.round(rocket.alt).toLocaleString('pt-BR');
            velEl.textContent = Math.round(rocket.vel).toLocaleString('pt-BR');
            requestAnimationFrame(tick);
        };
        mountWhenNear(launch, async () => {
            const { initLaunch } = await import('./foguete3d.js');
            rocket = initLaunch($('#launch-gl'), opts);
            rocket.setProgress(progress());
            return {
                setActive(on) {
                    rocket.setActive(on);
                    if (on && !launchVisible) { launchVisible = true; requestAnimationFrame(tick); }
                    if (!on) launchVisible = false;
                },
            };
        });
    }

    /* Astronauta na seção de contato */
    mountWhenNear($('#contact-space'), async () => {
        const { initAstronaut } = await import('./astronauta3d.js');
        return initAstronaut($('#astro-gl'), { ...opts, stage: $('#contact-space') });
    });

    mountWhenNear($('.ai-stage'), async () => {
        const { initNeural } = await import('./neural3d.js');
        return initNeural($('#ai-gl'), opts);
    });
}
