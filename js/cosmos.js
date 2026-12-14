/* =========================================================
   Espaço de fundo do site inteiro (sem WebGL)
   - camadas de estrelas em blocos repetidos, com paralaxe na rolagem
   - galáxias espirais e nebulosas desenhadas uma vez em canvas
   - estrelas cintilando, estrelas cadentes e um foguete que cruza a tela
   Tudo anda só com transform/opacity: o navegador compõe na GPU,
   sem redesenhar nada a cada quadro.
   ========================================================= */

export function initCosmos(el, { reduced = false, mobile = false } = {}) {
    if (!el) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let seed = 1337;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const pick = (a, b) => a + (b - a) * rnd();

    const toURL = cv => new Promise(res => cv.toBlob(b => res(b ? URL.createObjectURL(b) : cv.toDataURL()), 'image/png'));
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); const g = c.getContext('2d'); g.scale(dpr, dpr); return [c, g]; };

    /* ---------- Estrelas: um bloco que se repete sem emenda ---------- */
    const STAR_TINTS = ['255,255,255', '255,244,228', '214,228,255', '255,226,196', '196,214,255'];
    function starTile(T, count, rMin, rMax, aMin, aMax, glow) {
        const [c, g] = canvas(T, T);
        for (let i = 0; i < count; i++) {
            const x = rnd() * T, y = rnd() * T;
            const r = pick(rMin, rMax) * (rnd() < 0.08 ? 1.7 : 1);
            const a = pick(aMin, aMax);
            const tint = STAR_TINTS[(rnd() * STAR_TINTS.length) | 0];
            // desenha também do outro lado da borda para repetir sem corte
            for (const dx of [0, -T, T]) for (const dy of [0, -T, T]) {
                const px = x + dx, py = y + dy;
                if (px < -12 || px > T + 12 || py < -12 || py > T + 12) continue;
                if (glow && r > rMax * 0.8) {
                    const gr = g.createRadialGradient(px, py, 0, px, py, r * 5);
                    gr.addColorStop(0, `rgba(${tint},${a * 0.45})`);
                    gr.addColorStop(1, `rgba(${tint},0)`);
                    g.fillStyle = gr;
                    g.fillRect(px - r * 5, py - r * 5, r * 10, r * 10);
                }
                g.fillStyle = `rgba(${tint},${a})`;
                g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill();
            }
        }
        return toURL(c);
    }

    /* ---------- Galáxia espiral (partículas ao longo de braços logarítmicos) ---------- */
    function spiralGalaxy(S, { arms = 2, twist = 2.6, tilt = 0.42, rot = 0, core = '255,226,180', arm = '170,196,255', hii = '255,120,170', n = 2600 } = {}) {
        const [c, g] = canvas(S, S);
        g.translate(S / 2, S / 2);
        g.rotate(rot);
        g.scale(1, tilt);
        g.globalCompositeOperation = 'lighter';
        const R = S * 0.46;
        // halo difuso do disco
        let gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
        gr.addColorStop(0, `rgba(${arm},.22)`); gr.addColorStop(0.5, `rgba(${arm},.06)`); gr.addColorStop(1, `rgba(${arm},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < n; i++) {
            const t = Math.pow(rnd(), 0.8);
            const k = (i % arms) / arms * Math.PI * 2;
            const ang = k + t * twist * Math.PI + (rnd() - 0.5) * (0.55 - t * 0.25);
            const rr = t * R + (rnd() - 0.5) * R * 0.08;
            const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
            const s = pick(0.4, 1.3) * (1 - t * 0.4);
            const isH = rnd() < 0.04 && t > 0.25;
            g.fillStyle = isH ? `rgba(${hii},${pick(0.4, 0.8)})` : `rgba(${t < 0.18 ? core : arm},${pick(0.25, 0.7) * (1 - t * 0.5)})`;
            g.beginPath(); g.arc(x, y, isH ? s * 1.4 : s, 0, Math.PI * 2); g.fill();
        }
        // núcleo
        gr = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.28);
        gr.addColorStop(0, `rgba(255,250,235,.95)`); gr.addColorStop(0.25, `rgba(${core},.55)`); gr.addColorStop(1, `rgba(${core},0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R * 0.28, 0, Math.PI * 2); g.fill();
        return toURL(c);
    }

    /* ---------- Nebulosa: nuvens sobrepostas ---------- */
    function nebula(S, colors) {
        const [c, g] = canvas(S, S);
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 26; i++) {
            const x = S / 2 + (rnd() - 0.5) * S * 0.55, y = S / 2 + (rnd() - 0.5) * S * 0.5;
            const r = pick(0.12, 0.3) * S;
            const col = colors[i % colors.length];
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(${col},${pick(0.05, 0.12)})`);
            gr.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        // algumas estrelas jovens dentro da nuvem
        for (let i = 0; i < 40; i++) {
            const x = S / 2 + (rnd() - 0.5) * S * 0.5, y = S / 2 + (rnd() - 0.5) * S * 0.45;
            g.fillStyle = `rgba(255,255,255,${pick(0.3, 0.9)})`;
            g.beginPath(); g.arc(x, y, pick(0.4, 1.2), 0, Math.PI * 2); g.fill();
        }
        return toURL(c);
    }

    /* ---------- Montagem das camadas ---------- */
    const layers = [];
    function addTiled(T, k, cls) {
        const d = document.createElement('div');
        d.className = 'cz-layer ' + cls;
        d.style.height = `calc(100% + ${T}px)`;
        d.style.backgroundSize = `${T}px ${T}px`;
        el.appendChild(d);
        layers.push({ d, k, T });
        return d;
    }

    const deep = document.createElement('div');
    deep.className = 'cz-deep';
    el.appendChild(deep);
    const DEEP_K = 0.12;

    const far = addTiled(mobile ? 420 : 560, 0.04, 'cz-far');
    const mid = mobile ? null : addTiled(700, 0.1, 'cz-mid');
    const near = addTiled(mobile ? 520 : 900, 0.2, 'cz-near');

    Promise.all([
        starTile(mobile ? 420 : 560, mobile ? 170 : 300, 0.35, 0.8, 0.25, 0.75, false),
        mid ? starTile(700, 140, 0.5, 1.05, 0.35, 0.85, true) : null,
        starTile(mobile ? 520 : 900, mobile ? 22 : 36, 0.8, 1.6, 0.6, 1, true),
    ]).then(([a, b, c]) => {
        far.style.backgroundImage = `url(${a})`;
        if (mid) mid.style.backgroundImage = `url(${b})`;
        near.style.backgroundImage = `url(${c})`;
        el.classList.add('on');
    });

    /* Objetos distantes: galáxias e nebulosas espalhadas pela página inteira, nas laterais */
    const OBJ = [
        { type: 'gal', size: 300, o: { arms: 2, twist: 2.4, tilt: 0.38, rot: -0.5 } },
        { type: 'neb', size: 620, o: ['255,90,60', '139,108,255', '255,150,80'] },
        { type: 'gal', size: 220, o: { arms: 3, twist: 1.8, tilt: 0.62, rot: 0.9, arm: '200,210,255', core: '255,236,200' } },
        { type: 'neb', size: 560, o: ['60,140,255', '139,108,255', '90,220,255'] },
        { type: 'gal', size: 260, o: { arms: 2, twist: 3.1, tilt: 0.28, rot: 0.3, arm: '255,210,190', hii: '255,140,190' } },
        { type: 'ell', size: 130 },
        { type: 'neb', size: 600, o: ['255,80,140', '255,140,60', '120,90,255'] },
        { type: 'gal', size: 240, o: { arms: 2, twist: 2.0, tilt: 0.5, rot: -1.2 } },
    ];
    const objEls = [];
    let built = false;
    async function buildObjects() {
        if (built) return;
        built = true;
        seed = 4242;
        for (const ob of OBJ) {
            const S = Math.round(ob.size * (mobile ? 0.72 : 1));
            const node = document.createElement('div');
            node.className = 'cz-obj cz-' + ob.type;
            node.style.width = node.style.height = S + 'px';
            if (ob.type === 'gal') node.style.backgroundImage = `url(${await spiralGalaxy(S, { ...ob.o, n: mobile ? 1500 : 2600 })})`;
            else if (ob.type === 'neb') node.style.backgroundImage = `url(${await nebula(S, ob.o)})`;
            deep.appendChild(node);
            objEls.push(node);
        }
        placeObjects();
    }
    function placeObjects() {
        const H = innerHeight, W = innerWidth;
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - H);
        // faixa que a camada profunda percorre: começa depois da primeira tela (o topo já tem o sistema solar)
        const span = maxScroll * DEEP_K + H;
        objEls.forEach((n, i) => {
            const S = n.offsetWidth;
            const t = (i + 0.8) / (objEls.length + 0.3);
            const y = H * 0.6 + t * (span - H * 0.6) - S / 2;
            // alterna os lados para não ficar atrás do texto central
            const side = i % 2 ? 1 : 0;
            const x = side ? W - S * (mobile ? 0.5 : 0.72) : -S * (mobile ? 0.5 : 0.55);
            n.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
        });
    }

    /* ---------- Estrelas que cintilam (duas cópias empilhadas para repetir) ---------- */
    const tw = document.createElement('div');
    tw.className = 'cz-tw';
    el.appendChild(tw);
    const TW_N = mobile ? 10 : 18;
    const twStars = [];
    for (let i = 0; i < TW_N; i++) twStars.push({ x: rnd() * 100, y: rnd() * 100, s: pick(0.7, 1.3), d: pick(2.4, 5.5), dl: -pick(0, 6) });
    for (const copy of [0, 1]) {
        for (const s of twStars) {
            const i = document.createElement('i');
            i.style.cssText = `left:${s.x}%;top:${(s.y + copy * 100) / 2}%;--s:${s.s};animation-duration:${s.d}s;animation-delay:${s.dl}s`;
            tw.appendChild(i);
        }
    }
    const TW_K = 0.16;
    layers.push({ d: tw, k: TW_K, T: 0, vh: true });

    /* ---------- Rolagem: paralaxe ---------- */
    let vh = innerHeight;
    function apply() {
        const y = reduced ? 0 : scrollY;
        for (const l of layers) {
            const T = l.vh ? vh : l.T;
            const off = (y * l.k) % T;
            l.d.style.transform = `translate3d(0, ${-off.toFixed(1)}px, 0)`;
        }
        deep.style.transform = `translate3d(0, ${(-y * DEEP_K).toFixed(1)}px, 0)`;
    }
    let tick = false;
    addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(() => { tick = false; apply(); }); } }, { passive: true });
    let rT;
    addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { vh = innerHeight; placeObjects(); apply(); }, 150); });
    apply();

    // as galáxias são desenhadas sem pressa, depois que a página assentou
    const later = window.requestIdleCallback || (f => setTimeout(f, 600));
    later(() => buildObjects().then(apply), { timeout: 2500 });
    addEventListener('load', () => { placeObjects(); apply(); });
    if ('ResizeObserver' in window) {
        let last = 0;
        new ResizeObserver(() => {
            const h = document.documentElement.scrollHeight;
            if (Math.abs(h - last) > 200) { last = h; placeObjects(); }
        }).observe(document.body);
    }

    if (reduced) return;

    /* ---------- Estrelas cadentes e o foguete ---------- */
    const visible = () => !document.hidden && document.documentElement.getAttribute('data-theme') !== 'light';

    function shootingStar() {
        if (visible()) {
            const s = document.createElement('i');
            s.className = 'cz-shoot';
            el.appendChild(s);
            const W = innerWidth, H = innerHeight;
            const x0 = pick(0.25, 1.0) * W, y0 = pick(-0.05, 0.45) * H;
            const ang = pick(2.45, 2.85);                       // para a esquerda e para baixo
            const len = pick(0.35, 0.6) * Math.max(W, H);
            const x1 = x0 + Math.cos(ang) * len, y1 = y0 + Math.sin(ang) * len;
            const deg = ang * 180 / Math.PI;
            s.animate([
                { transform: `translate3d(${x0}px,${y0}px,0) rotate(${deg}deg) scaleX(.2)`, opacity: 0 },
                { opacity: 1, offset: 0.15 },
                { transform: `translate3d(${x1}px,${y1}px,0) rotate(${deg}deg) scaleX(1)`, opacity: 0 },
            ], { duration: pick(900, 1500), easing: 'cubic-bezier(.3,.1,.6,1)' }).finished.then(() => s.remove(), () => s.remove());
        }
        setTimeout(shootingStar, pick(4500, 11000));
    }
    setTimeout(shootingStar, 3500);

    const rocket = document.createElement('div');
    rocket.className = 'cz-rocket';
    rocket.innerHTML = `<span class="cz-trail"></span><svg viewBox="0 0 64 24" width="64" height="24" aria-hidden="true">
        <defs>
            <linearGradient id="czb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#d9dbe4"/><stop offset="1" stop-color="#8d90a0"/></linearGradient>
            <radialGradient id="czf" cx="1" cy=".5" r="1"><stop offset="0" stop-color="#fff6d0"/><stop offset=".35" stop-color="#ffb347"/><stop offset="1" stop-color="#ff5b1f" stop-opacity="0"/></radialGradient>
        </defs>
        <path class="cz-flame" d="M14 12 L0 7.5 Q4 12 0 16.5 Z" fill="url(#czf)"/>
        <path d="M16 8 L19 3.5 L26 8 Z M16 16 L19 20.5 L26 16 Z" fill="#ff5b1f"/>
        <path d="M14 8.5 H44 Q56 9 62 12 Q56 15 44 15.5 H14 Z" fill="url(#czb)"/>
        <path d="M50 9.3 Q57 10 62 12 Q57 14 50 14.7 Z" fill="#ff5b1f"/>
        <rect x="14" y="8.5" width="3" height="7" fill="#3a3d4a"/>
        <circle cx="38" cy="12" r="2.2" fill="#0d1a33" stroke="#9fd4ff" stroke-width=".8"/>
    </svg>`;
    el.appendChild(rocket);

    function launch() {
        if (visible()) {
            const W = innerWidth, H = innerHeight;
            const ltr = rnd() < 0.6;
            const x0 = ltr ? -120 : W + 120, x1 = ltr ? W + 120 : -120;
            const y0 = pick(0.55, 0.95) * H, y1 = pick(0.02, 0.4) * H;
            const deg = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI;
            const sc = pick(0.85, 1.2) * (mobile ? 0.75 : 1);
            rocket.style.opacity = '1';
            rocket.animate([
                { transform: `translate3d(${x0}px,${y0}px,0) rotate(${deg}deg) scale(${sc})` },
                { transform: `translate3d(${x1}px,${y1}px,0) rotate(${deg}deg) scale(${sc})` },
            ], { duration: pick(9000, 13000), easing: 'cubic-bezier(.45,0,.75,1)' })
                .finished.then(() => { rocket.style.opacity = '0'; }, () => { rocket.style.opacity = '0'; });
        }
        setTimeout(launch, pick(22000, 36000));
    }
    setTimeout(launch, 9000);
}
