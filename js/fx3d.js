/* =========================================================
   Utilidades das cenas 3D
   - bloom (só desktop), com MSAA preservado
   - texturas desenhadas em canvas: ruído, mapa de relevo → mapa de normais
   ========================================================= */
import * as THREE from 'three';

/* Brilho real (bloom) por pós-processamento. Carrega os módulos só quando pedido. */
export async function makeBloom(renderer, scene, camera, { strength = 0.6, radius = 0.5, threshold = 0.85 } = {}) {
    const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
        import('three/addons/postprocessing/EffectComposer.js'),
        import('three/addons/postprocessing/RenderPass.js'),
        import('three/addons/postprocessing/UnrealBloomPass.js'),
        import('three/addons/postprocessing/OutputPass.js'),
    ]);
    // alvo com MSAA: sem isso o composer perde o antisserrilhado
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), strength, radius, threshold);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    return {
        composer, bloom,
        setSize(w, h) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); bloom.resolution.set(w / 2, h / 2); },
        render() { composer.render(); },
    };
}

/* Ruído de valor 2D com oitavas, repetível (para texturas que se repetem sem emenda) */
export function makeNoise(seed = 1) {
    let s = seed >>> 0 || 1;
    const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    const P = 256, tab = new Float32Array(P * P);
    for (let i = 0; i < tab.length; i++) tab[i] = rnd();
    const at = (x, y) => tab[((y % P + P) % P) * P + ((x % P + P) % P)];
    function value(x, y, period) {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
        const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
        const P2 = period ? Math.max(1, Math.round(period)) : 0;   // período inteiro (senão o índice vira fração → NaN)
        const w = (a) => P2 ? ((a % P2) + P2) % P2 : a;
        const a = at(w(xi), w(yi)), b = at(w(xi + 1), w(yi)), c = at(w(xi), w(yi + 1)), d = at(w(xi + 1), w(yi + 1));
        return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    }
    function fbm(x, y, oct = 4, period = 0) {
        let sum = 0, amp = 0.5, f = 1, norm = 0;
        for (let i = 0; i < oct; i++) { sum += amp * value(x * f, y * f, period ? period * f : 0); norm += amp; amp *= 0.5; f *= 2; }
        return sum / norm;
    }
    return { rnd, value, fbm };
}

export function canvas2d(w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    return [c, c.getContext('2d', { willReadFrequently: true })];
}

/* Converte um canvas de altura (tons de cinza) num mapa de normais (Sobel) */
export function heightToNormal(src, strength = 2) {
    const w = src.width, h = src.height;
    const sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const [c, g] = canvas2d(w, h);
    const out = g.createImageData(w, h), od = out.data;
    const H = (x, y) => sd[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (H(x + 1, y - 1) + 2 * H(x + 1, y) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x - 1, y) + H(x - 1, y + 1));
        const dy = (H(x - 1, y + 1) + 2 * H(x, y + 1) + H(x + 1, y + 1)) - (H(x - 1, y - 1) + 2 * H(x, y - 1) + H(x + 1, y - 1));
        let nx = -dx * strength, ny = dy * strength, nz = 1;
        const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        const i = (y * w + x) * 4;
        od[i] = (nx * 0.5 + 0.5) * 255; od[i + 1] = (ny * 0.5 + 0.5) * 255; od[i + 2] = (nz * 0.5 + 0.5) * 255; od[i + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    return c;
}

export function tex(c, { srgb = false, repeat = null, aniso = 8 } = {}) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    t.anisotropy = aniso;
    return t;
}

/* Brilho radial suave (sprites de luz) */
export function glowTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]) {
    const [c, g] = canvas2d(128, 128);
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [o, col] of stops) r.addColorStop(o, col);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    return tex(c, { srgb: true, aniso: 1 });
}

/* Qualidade adaptativa: mede o FPS real depois de aquecer; se ficar abaixo do alvo, desce um nível
   (1: sem bloom e menos pixels; 2: sem sombras). ?hq na URL desliga (para testes). */
export function makeGovernor(onLevel, { target = 40, max = 2 } = {}) {
    const off = location.search.includes('hq');
    let n = 0, acc = 0, level = 0, warm = 40;
    return {
        reset() { n = 0; acc = 0; warm = 40; },
        tick(rawDt) {
            if (off || level >= max) return;
            if (warm > 0) { warm--; return; }
            if (rawDt > 0.5) return;              // aba voltou do segundo plano
            acc += rawDt; n++;
            if (n >= 90) {
                const fps = n / acc;
                n = 0; acc = 0;
                if (fps < target) { level++; onLevel(level); warm = 40; }
            }
        },
        get level() { return level; },
    };
}
