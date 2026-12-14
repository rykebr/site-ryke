/* =========================================================
   Rede neural 3D (Three.js) — fundo da seção de IA
   Nós ligados aos vizinhos mais próximos e sinais que
   percorrem a rede. Gira com o ponteiro.
   ========================================================= */
import * as THREE from 'three';

const PALETTE = {
    dark:  { node: '#b9a8ff', line: '#8b6cff', pulse: '#ff8a3d', lineOp: 0.22, blend: THREE.AdditiveBlending },
    light: { node: '#4b34c9', line: '#5a3ce0', pulse: '#f04a0c', lineOp: 0.42, blend: THREE.NormalBlending },
};

export function initNeural(canvas, { reduced, theme, mobile }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
    renderer.setClearColor(0, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 14);
    const group = new THREE.Group();
    scene.add(group);

    let pal = PALETTE[theme] || PALETTE.dark;

    /* ---------- Nós: dois hemisférios, formato de cérebro ---------- */
    const COUNT = mobile ? 150 : 240;
    const nodes = [];
    for (let i = 0; i < COUNT; i++) {
        const side = i % 2 ? 1 : -1;
        const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1);
        const r = 2.6 * Math.cbrt(0.35 + Math.random() * 0.65);
        nodes.push(new THREE.Vector3(
            side * 1.55 + r * Math.sin(v) * Math.cos(u) * 1.05,
            r * Math.cos(v) * 0.9,
            r * Math.sin(v) * Math.sin(u) * 1.3,
        ));
    }
    // vizinhos mais próximos
    const K = 3;
    const edges = [];
    const adj = nodes.map(() => []);
    const seen = new Set();
    nodes.forEach((a, i) => {
        const near = nodes.map((b, j) => [j, a.distanceToSquared(b)]).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, K);
        near.forEach(([j]) => {
            const key = i < j ? `${i}-${j}` : `${j}-${i}`;
            if (seen.has(key)) return;
            seen.add(key);
            edges.push([i, j]);
            adj[i].push(j); adj[j].push(i);
        });
    });

    const linePos = new Float32Array(edges.length * 6);
    edges.forEach(([a, b], k) => {
        linePos.set([nodes[a].x, nodes[a].y, nodes[a].z, nodes[b].x, nodes[b].y, nodes[b].z], k * 6);
    });
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: pal.line, transparent: true, opacity: pal.lineOp, depthWrite: false, blending: pal.blend });
    group.add(new THREE.LineSegments(lineGeo, lineMat));

    const glowVS = /* glsl */`
        uniform float uSize; uniform float uTime; attribute float aSeed; varying float vA;
        void main(){
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            vA = .6 + .4 * sin(uTime * 1.5 + aSeed * 30.);
            gl_PointSize = uSize * (.7 + aSeed * .6) * (10. / -mv.z);
            gl_Position = projectionMatrix * mv;
        }`;
    const glowFS = /* glsl */`
        uniform vec3 uColor; uniform float uOp; varying float vA;
        void main(){
            float d = length(gl_PointCoord - .5);
            if (d > .5) discard;
            float core = smoothstep(.22, .0, d);
            float glow = smoothstep(.5, .0, d) * .45;
            gl_FragColor = vec4(uColor, (core + glow) * vA * uOp);
        }`;

    const nodePos = new Float32Array(COUNT * 3);
    const nodeSeed = new Float32Array(COUNT);
    nodes.forEach((n, i) => { nodePos.set([n.x, n.y, n.z], i * 3); nodeSeed[i] = Math.random(); });
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePos, 3));
    nodeGeo.setAttribute('aSeed', new THREE.BufferAttribute(nodeSeed, 1));
    const time = { value: 0 };
    const nodeMat = new THREE.ShaderMaterial({
        uniforms: { uSize: { value: 9 * renderer.getPixelRatio() }, uColor: { value: new THREE.Color(pal.node) }, uOp: { value: 1 }, uTime: time },
        vertexShader: glowVS, fragmentShader: glowFS, transparent: true, depthWrite: false, blending: pal.blend,
    });
    group.add(new THREE.Points(nodeGeo, nodeMat));

    /* ---------- Sinais percorrendo a rede ---------- */
    const P = mobile ? 40 : 80;
    const pulses = Array.from({ length: P }, () => {
        const a = (Math.random() * COUNT) | 0;
        return { a, b: adj[a][(Math.random() * adj[a].length) | 0] ?? a, t: Math.random(), speed: 0.8 + Math.random() * 1.4 };
    });
    const pulsePos = new Float32Array(P * 3);
    const pulseSeed = new Float32Array(P).map(() => Math.random());
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
    pulseGeo.setAttribute('aSeed', new THREE.BufferAttribute(pulseSeed, 1));
    const pulseMat = new THREE.ShaderMaterial({
        uniforms: { uSize: { value: 16 * renderer.getPixelRatio() }, uColor: { value: new THREE.Color(pal.pulse) }, uOp: { value: 1 }, uTime: time },
        vertexShader: glowVS, fragmentShader: glowFS, transparent: true, depthWrite: false, blending: pal.blend,
    });
    group.add(new THREE.Points(pulseGeo, pulseMat));

    /* ---------- Layout e ponteiro ---------- */
    function layout() {
        const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.updateProjectionMatrix();
        if (camera.aspect > 1.2) { group.position.set(5.2, 2.4, 0); group.scale.setScalar(1.05); }
        else { group.position.set(1.5, 4.2, -2); group.scale.setScalar(0.95); }
    }
    new ResizeObserver(layout).observe(canvas);

    const ptr = { x: 0, y: 0, tx: 0, ty: 0 };
    const section = canvas.closest('section') || canvas;
    section.addEventListener('pointermove', e => {
        const r = section.getBoundingClientRect();
        ptr.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
        ptr.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
    });

    const clock = new THREE.Clock();
    let active = false, raf = 0, rot = 0;
    const tmp = new THREE.Vector3();

    function frame() {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.05);
        time.value += dt;
        rot += reduced ? 0 : dt * 0.12;
        ptr.x += (ptr.tx - ptr.x) * 0.04;
        ptr.y += (ptr.ty - ptr.y) * 0.04;
        group.rotation.y = rot + ptr.x * 0.6;
        group.rotation.x = ptr.y * 0.35;

        {
            pulses.forEach((p, i) => {
                p.t += dt * p.speed * (reduced ? 0.15 : 1);
                if (p.t >= 1) {
                    p.t = 0;
                    p.a = p.b;
                    const n = adj[p.a];
                    p.b = n.length ? n[(Math.random() * n.length) | 0] : p.a;
                }
                tmp.copy(nodes[p.a]).lerp(nodes[p.b], p.t);
                pulsePos[i * 3] = tmp.x; pulsePos[i * 3 + 1] = tmp.y; pulsePos[i * 3 + 2] = tmp.z;
            });
            pulseGeo.attributes.position.needsUpdate = true;
        }
        renderer.render(scene, camera);
    }

    function setActive(on) {
        if (on === active) return;
        active = on;
        if (on) { clock.getDelta(); raf = requestAnimationFrame(frame); }
        else cancelAnimationFrame(raf);
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) cancelAnimationFrame(raf);
        else if (active) { clock.getDelta(); raf = requestAnimationFrame(frame); }
    });

    function setTheme(name) {
        pal = PALETTE[name] || PALETTE.dark;
        lineMat.color.set(pal.line); lineMat.opacity = pal.lineOp; lineMat.blending = pal.blend; lineMat.needsUpdate = true;
        nodeMat.uniforms.uColor.value.set(pal.node); nodeMat.blending = pal.blend; nodeMat.needsUpdate = true;
        pulseMat.uniforms.uColor.value.set(pal.pulse); pulseMat.blending = pal.blend; pulseMat.needsUpdate = true;
    }

    layout();
    return { setActive, setTheme };
}
