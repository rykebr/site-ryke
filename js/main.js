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
    return {
        id: card.dataset.id,
        cat: card.dataset.cat,
        color: card.dataset.color,
        shot: card.dataset.shot,
        shot2: card.dataset.shot2 || null,
        shotM: card.dataset.shotM || null,
        host: $('.browser span', card)?.textContent || '',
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

/* ---------- Detalhe do projeto ---------- */
const modal = $('#modal');
function openProject(id) {
    const p = byId[id];
    if (!p || !modal) return;
    modal.style.setProperty('--mc', p.color);
    $('#modal-host').textContent = p.host;
    $('#modal-shot').src = p.shot;
    $('#modal-shot').alt = `Tela do projeto ${p.title}`;
    const phone = $('#modal-phone');
    phone.hidden = !p.shotM;
    if (p.shotM) { $('#modal-shot-m').src = p.shotM; $('#modal-shot-m').alt = `${p.title} no celular`; }
    $('#modal-cat').textContent = p.catLabel;
    $('#modal-title').textContent = p.title;
    $('#modal-desc').textContent = p.desc;
    const ul = $('#modal-list');
    ul.replaceChildren(...p.more.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
    $('#modal-tags').replaceChildren(...p.tags.map(t => { const s = document.createElement('span'); s.textContent = t; return s; }));
    const links = $('#modal-links');
    links.replaceChildren(...p.links.map(l => {
        const a = document.createElement('a');
        a.href = l.href; a.textContent = l.text;
        a.className = `btn ${l.solid ? 'btn-solid' : 'btn-line'}`;
        if (l.ext) { a.target = '_blank'; a.rel = 'noopener'; }
        if (l.download) a.setAttribute('download', '');
        return a;
    }));
    if (!p.links.length && p.note) {
        const n = document.createElement('p'); n.className = 'note'; n.textContent = p.note; links.appendChild(n);
    }
    if (typeof modal.showModal === 'function') modal.showModal();
    else modal.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
}
function closeModal() {
    if (modal.open) modal.close?.();
    modal.removeAttribute('open');
}
modal?.addEventListener('close', () => { document.body.style.overflow = ''; });
$('#modal-x')?.addEventListener('click', closeModal);
modal?.addEventListener('click', e => { if (e.target === modal) closeModal(); });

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

    const heroCanvas = $('#hero-gl');
    const tip = $('#hero-tip');
    mountWhenNear($('#hero-stage'), async () => {
        const { initHero } = await import('./hero3d.js');
        return initHero(heroCanvas, {
            ...opts,
            projects: projects.map(({ id, title, catLabel, shot, color }) => ({ id, title, catLabel, shot, color })),
            onPick: id => openProject(id),
            onHover: (p, x, y) => {
                if (!p) { tip.classList.remove('on'); return; }
                tip.querySelector('b').textContent = p.title;
                tip.querySelector('span').textContent = p.catLabel;
                tip.style.left = x + 'px';
                tip.style.top = y + 'px';
                tip.classList.add('on');
            },
        });
    });

    mountWhenNear($('#snake-stage'), async () => {
        const { initSnake } = await import('./snake3d.js');
        return initSnake($('#snake-gl'), { ...opts, onScore: n => { $('#snake-score').textContent = n; } });
    });

    mountWhenNear($('.ai-stage'), async () => {
        const { initNeural } = await import('./neural3d.js');
        return initNeural($('#ai-gl'), opts);
    });
}
