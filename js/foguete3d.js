/* =========================================================
   Lançamento (Three.js), guiado pela rolagem
   T-3 Conversa  : o projeto começa como um esboço holográfico
   T-2 Desenho   : a planta fica completa
   T-1 Construção: o casco é "impresso" de baixo para cima
   T-0 No ar     : ignição, fumaça, decolagem e órbita sobre a Terra
   Tudo procedural: nenhum modelo baixado, só a textura da Terra.
   ========================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export function initLaunch(canvas, { reduced, mobile }) {
    const lowEnd = mobile || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowEnd, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 30000);

    // reflexos do casco: um ambiente de estúdio gerado uma vez só
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = envTex;
    scene.environmentIntensity = 0.35;

    /* =================== CÉU (crepúsculo → espaço) =================== */
    const sunDir = new THREE.Vector3(-0.75, 0.16, -0.64).normalize();
    const skyU = { uAlt: { value: 0 }, uSun: { value: sunDir } };
    const sky = new THREE.Mesh(
        new THREE.SphereGeometry(12000, 48, 24),
        new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
            vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
            fragmentShader: /* glsl */`
                uniform float uAlt; uniform vec3 uSun; varying vec3 vD;
                void main(){
                    vec3 d = normalize(vD); float h = d.y;
                    vec3 zen = mix(vec3(.035,.05,.13), vec3(0.), uAlt);
                    vec3 mid = mix(vec3(.16,.17,.34), vec3(.004,.006,.02), uAlt);
                    vec3 hor = mix(vec3(1.05,.5,.24), vec3(.012,.018,.04), uAlt);
                    float t = clamp(h, 0., 1.);
                    vec3 c = mix(hor, mid, smoothstep(0., .2, t));
                    c = mix(c, zen, smoothstep(.16, .65, t));
                    c = h < 0. ? mix(hor * .45, vec3(.02,.02,.03) * (1. - uAlt), smoothstep(0., -.25, h)) : c;
                    float s = max(dot(d, uSun), 0.);
                    c += vec3(1., .62, .32) * (pow(s, 600.) * 6. + (pow(s, 24.) * .5 + pow(s, 4.) * .18) * (1. - uAlt) * (1. - uAlt));
                    gl_FragColor = vec4(c, 1.);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }`,
        })
    );
    sky.renderOrder = -2;
    scene.add(sky);

    // estrelas: aparecem conforme o céu escurece
    const starMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, uniforms: { uA: { value: 0 } },
        vertexShader: `attribute float aS; varying float vS; void main(){ vS = aS; gl_PointSize = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `uniform float uA; varying float vS; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, 0., d); gl_FragColor = vec4(vec3(.9,.93,1.) * (.55 + vS * .12), a * uA); }`,
    });
    const stars = (() => {
        const n = lowEnd ? 1500 : 3200, pos = new Float32Array(n * 3), sz = new Float32Array(n);
        const v = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
            v.randomDirection(); if (v.y < -0.1) v.y = -v.y;
            v.multiplyScalar(11000).toArray(pos, i * 3);
            sz[i] = 1 + Math.pow(Math.random(), 6) * 3.2;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aS', new THREE.BufferAttribute(sz, 1));
        return new THREE.Points(g, starMat);
    })();
    stars.renderOrder = -1;
    scene.add(stars);

    /* =================== LUZ =================== */
    const hemi = new THREE.HemisphereLight(0x8fa0d8, 0x2a1d18, 0.75);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffb27a, 2.6);
    scene.add(sun, sun.target);
    const flameLight = new THREE.PointLight(0xff8a3a, 0, 90, 1.4);
    scene.add(flameLight);

    const fog = new THREE.Fog(0x5a4050, 70, 900);
    scene.fog = fog;

    /* =================== SOLO, BASE E TORRE =================== */
    const ground = new THREE.Mesh(
        new THREE.CircleGeometry(2600, 64),
        new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 1, transparent: true })
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);

    // concreto da plataforma, com marcações e a vala de chamas (textura desenhada em canvas)
    const padTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 512;
        const g = c.getContext('2d');
        g.fillStyle = '#6d6a66'; g.fillRect(0, 0, 512, 512);
        for (let i = 0; i < 2600; i++) {
            const v = 90 + Math.random() * 40 | 0;
            g.fillStyle = `rgba(${v},${v - 3},${v - 6},${Math.random() * 0.25})`;
            g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 3);
        }
        g.strokeStyle = 'rgba(40,38,36,.55)'; g.lineWidth = 2;
        for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
        // fuligem em volta da vala
        const r = g.createRadialGradient(256, 256, 20, 256, 256, 230);
        r.addColorStop(0, 'rgba(20,18,16,.85)'); r.addColorStop(0.5, 'rgba(25,22,20,.35)'); r.addColorStop(1, 'rgba(25,22,20,0)');
        g.fillStyle = r; g.fillRect(0, 0, 512, 512);
        g.fillStyle = '#0b0a09'; g.fillRect(80, 226, 352, 60);              // vala
        g.strokeStyle = '#e8a33a'; g.lineWidth = 6; g.setLineDash([22, 16]);
        g.beginPath(); g.arc(256, 256, 236, 0, Math.PI * 2); g.stroke();
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        return t;
    })();
    const pad = new THREE.Mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.92 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02;
    scene.add(pad);

    const metal = new THREE.MeshStandardMaterial({ color: 0x2b2d33, roughness: 0.55, metalness: 0.65 });
    const metalHi = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.5, metalness: 0.5 });

    // mesa de lançamento
    const mount = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.22, 10, 40), metal);
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.35;
    mount.add(ring);
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 0.4), metal);
        leg.position.set(Math.cos(a) * 1.55, 0.7, Math.sin(a) * 1.55);
        mount.add(leg);
    }
    scene.add(mount);

    // torre treliçada (uma malha instanciada com todas as barras)
    const TOWER_X = -3.9, TOWER_H = 19, TW = 1.1;
    const tower = (() => {
        const bars = [];
        const v = (x, y, z) => new THREE.Vector3(TOWER_X + x, y, z);
        const corners = [[-TW, -TW], [TW, -TW], [TW, TW], [-TW, TW]];
        for (const [x, z] of corners) bars.push([v(x, 0, z), v(x, TOWER_H, z), 0.16]);
        for (let y = 0; y < TOWER_H - 0.1; y += 1.6) {
            for (let k = 0; k < 4; k++) {
                const [x1, z1] = corners[k], [x2, z2] = corners[(k + 1) % 4];
                bars.push([v(x1, y + 1.6, z1), v(x2, y + 1.6, z2), 0.09]);
                bars.push([v(x1, y, z1), v(x2, y + 1.6, z2), 0.06]);
            }
        }
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, bars.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3();
        bars.forEach(([a, b, w], i) => {
            mid.addVectors(a, b).multiplyScalar(0.5);
            dir.subVectors(b, a);
            q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
            s.set(w, dir.length(), w);
            m.compose(mid, q, s);
            mesh.setMatrixAt(i, m);
        });
        return mesh;
    })();
    scene.add(tower);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 5, 6), metal);
    mast.position.set(TOWER_X, TOWER_H + 2.5, 0);
    scene.add(mast);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    beacon.position.set(TOWER_X, TOWER_H + 5.05, 0);
    scene.add(beacon);

    // braços de acesso: giram para longe na ignição
    const arms = [12.6, 7.2].map((y, i) => {
        const pivot = new THREE.Group();
        pivot.position.set(TOWER_X + TW, y, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.7), i ? metal : metalHi);
        arm.position.x = 1.0;
        pivot.add(arm);
        scene.add(pivot);
        return pivot;
    });

    // postes de luz com fachos
    const glowTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const beamMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uA: { value: 1 } },
        vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uA; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 2.); gl_FragColor = vec4(vec3(1.,.86,.62) * f * vY * vY * .16 * uA, 1.); }`,
    });
    const lamps = [[14, 9], [-12, 13], [10, -14]].map(([x, z]) => {
        const g = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 9, 6), metal);
        pole.position.y = 4.5; g.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff1d8 }));
        head.position.y = 9; g.add(head);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
        glow.scale.setScalar(4); glow.position.y = 9; g.add(glow);
        // facho: cone do poste até o foguete
        const to = new THREE.Vector3(-x, 6 - 9, -z), len = to.length();
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.25, len, 24, 1, true), beamMat);
        beam.geometry.translate(0, -len / 2, 0);
        beam.position.y = 9;
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.normalize());
        g.add(beam);
        g.position.set(x, 0, z);
        g.lookAt(0, 0, 0);
        scene.add(g);
        return g;
    });

    // luzinhas da cidade ao longe
    {
        const n = lowEnd ? 260 : 600, pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
            const a = Math.random() * Math.PI * 2, r = 140 + Math.pow(Math.random(), 0.6) * 900;
            pos.set([Math.cos(a) * r, 0.3, Math.sin(a) * r], i * 3);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb466, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.8, fog: false })));
    }

    /* =================== FOGUETE =================== */
    const BASE = 1.6;                       // altura dos bocais sobre a mesa
    const rocket = new THREE.Group();
    rocket.position.y = BASE;
    scene.add(rocket);

    // plano de "impressão": o casco existe abaixo dele, a planta acima
    const buildPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const blueprintPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // pintura do 1º estágio: branco com faixa laranja, letreiro e fuligem embaixo
    const hullTex = (() => {
        const c = document.createElement('canvas'); c.width = 1024; c.height = 2048;
        const g = c.getContext('2d');
        g.fillStyle = '#eeece8'; g.fillRect(0, 0, 1024, 2048);
        g.strokeStyle = 'rgba(120,118,115,.35)'; g.lineWidth = 3;
        for (let y = 120; y < 2048; y += 260) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
        for (let x = 0; x < 1024; x += 256) { g.beginPath(); g.moveTo(x + 40, 0); g.lineTo(x + 40, 2048); g.stroke(); }
        // fuligem que sobe da base
        const soot = g.createLinearGradient(0, 2048, 0, 1500);
        soot.addColorStop(0, 'rgba(40,34,30,.75)'); soot.addColorStop(1, 'rgba(40,34,30,0)');
        g.fillStyle = soot; g.fillRect(0, 1500, 1024, 548);
        g.fillStyle = '#ff5b1f'; g.fillRect(0, 140, 1024, 70);
        g.fillStyle = '#16161a'; g.fillRect(0, 230, 1024, 22);
        // letreiro na vertical
        const family = document.fonts?.check?.('800 10px Unbounded') ? 'Unbounded' : 'Arial Black, sans-serif';
        g.save();
        g.translate(70, 1300); g.rotate(-Math.PI / 2);   // de frente para a câmera
        g.fillStyle = '#121216'; g.font = `800 190px ${family}`; g.textBaseline = 'middle';
        g.fillText('RYKE', 0, 0);
        g.fillStyle = '#ff5b1f'; g.font = `700 58px ${family}`;
        g.fillText('SISTEMAS', 8, 128);
        g.restore();
        // bandeirinha de missão
        g.fillStyle = '#ff5b1f'; g.fillRect(330, 520, 90, 56); g.fillStyle = '#16161a'; g.fillRect(330, 576, 90, 12);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        return t;
    })();

    const paint = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05, clippingPlanes: [buildPlane], ...opts });
    const hullMat = paint({ map: hullTex });
    const whiteMat = paint({ color: 0xeeece8 });
    const darkMat = paint({ color: 0x18181c, roughness: 0.6 });
    const orangeMat = paint({ color: 0xff5b1f, roughness: 0.45 });
    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x3a3533, roughness: 0.35, metalness: 0.85, emissive: 0xff5a10, emissiveIntensity: 0, clippingPlanes: [buildPlane], side: THREE.DoubleSide });

    const R = 0.9;
    const parts = [];   // [geometria detalhada, material, geometria simples para a planta]
    const S = lowEnd ? 40 : 64;
    // saia do motor
    const skirtPts = [[0.62, 0.25], [1.0, 0.32], [0.97, 0.62], [R, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
    parts.push([new THREE.LatheGeometry(skirtPts, S), darkMat, new THREE.LatheGeometry(skirtPts, 16)]);
    // 1º estágio
    const st1 = new THREE.CylinderGeometry(R, R, 7.6, S, 1, true); st1.translate(0, 0.86 + 3.8, 0);
    parts.push([st1, hullMat, (() => { const g = new THREE.CylinderGeometry(R, R, 7.6, 16, 6, true); g.translate(0, 4.66, 0); return g; })()]);
    // interestágio
    const inter = new THREE.CylinderGeometry(R + 0.01, R + 0.01, 0.75, S, 1, true); inter.translate(0, 8.46 + 0.375, 0);
    parts.push([inter, darkMat, null]);
    // 2º estágio
    const st2 = new THREE.CylinderGeometry(R, R, 2.3, S, 1, true); st2.translate(0, 9.21 + 1.15, 0);
    parts.push([st2, whiteMat, (() => { const g = new THREE.CylinderGeometry(R, R, 2.3, 16, 2, true); g.translate(0, 10.36, 0); return g; })()]);
    const band = new THREE.CylinderGeometry(R + 0.012, R + 0.012, 0.16, S, 1, true); band.translate(0, 11.42, 0);
    parts.push([band, orangeMat, null]);
    // coifa ogival
    const ogive = [];
    for (let i = 0; i <= 16; i++) { const t = i / 16; ogive.push(new THREE.Vector2(R * Math.pow(Math.max(0, 1 - t * t), 0.55), 11.5 + t * 3.1)); }
    parts.push([new THREE.LatheGeometry(ogive, S), whiteMat, new THREE.LatheGeometry(ogive.filter((_, i) => i % 2 === 0), 16)]);

    for (const [g, m] of parts) rocket.add(new THREE.Mesh(g, m));

    // aletas de grade no topo do 1º estágio e pernas de pouso recolhidas
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.62), darkMat);
        fin.position.set(Math.cos(a) * (R + 0.04), 8.05, Math.sin(a) * (R + 0.04));
        fin.rotation.y = -a;
        rocket.add(fin);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 0.34), darkMat);
        const b = a + Math.PI / 4;
        leg.position.set(Math.cos(b) * (R + 0.06), 2.1, Math.sin(b) * (R + 0.06));
        leg.rotation.y = -b;
        rocket.add(leg);
    }

    // 7 bocais
    const bellPts = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; bellPts.push(new THREE.Vector2(0.09 + 0.17 * Math.pow(t, 1.6), 0.25 - t * 0.62)); }
    const bellGeo = new THREE.LatheGeometry(bellPts, 20);
    const nozzles = [[0, 0]];
    for (let i = 0; i < 6; i++) nozzles.push([Math.cos(i * Math.PI / 3) * 0.56, Math.sin(i * Math.PI / 3) * 0.56]);
    for (const [x, z] of nozzles) { const n = new THREE.Mesh(bellGeo, nozzleMat); n.position.set(x, 0, z); rocket.add(n); }

    // planta holográfica: arestas das versões simples, ordenadas de baixo para cima
    const bpGeo = (() => {
        const segs = [];
        const v = new THREE.Vector3();
        for (const [, , simple] of parts) {
            if (!simple) continue;
            const e = new THREE.EdgesGeometry(simple, 1).attributes.position;
            for (let i = 0; i < e.count; i += 2) {
                const a = v.fromBufferAttribute(e, i).toArray(), b = v.fromBufferAttribute(e, i + 1).toArray();
                segs.push([a, b, Math.min(a[1], b[1]) + Math.random() * 0.6]);
            }
        }
        // anéis de cota e eixo central
        for (let k = 0; k < 2; k++) segs.push([[0, -0.4 + k * 7.3, 0], [0, 6.9 + k * 7.3, 0], k * 7]);
        segs.sort((a, b) => a[2] - b[2]);
        const pos = new Float32Array(segs.length * 6);
        segs.forEach(([a, b], i) => { pos.set(a, i * 6); pos.set(b, i * 6 + 3); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        return g;
    })();
    const bpMat = new THREE.LineBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, clippingPlanes: [blueprintPlane], fog: false });
    const blueprint = new THREE.LineSegments(bpGeo, bpMat);
    rocket.add(blueprint);
    const bpCount = bpGeo.attributes.position.count;

    // grade azul no chão durante o desenho
    const grid = new THREE.GridHelper(30, 30, 0x7fd8ff, 0x7fd8ff);
    grid.material.transparent = true; grid.material.opacity = 0; grid.material.depthWrite = false; grid.material.fog = false;
    grid.position.y = 0.05;
    scene.add(grid);

    // anel de solda que sobe enquanto o casco é impresso
    const weld = new THREE.Mesh(
        new THREE.TorusGeometry(R + 0.06, 0.05, 8, 64),
        new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    );
    weld.rotation.x = Math.PI / 2;
    scene.add(weld);
    const weldGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff8a3a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    weldGlow.scale.set(5, 1.6, 1);
    scene.add(weldGlow);

    // sombra de contato (some quando o foguete sobe)
    const contact = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2; contact.position.y = 0.04;
    scene.add(contact);

    /* =================== CHAMA =================== */
    const flameU = { uTime: { value: 0 }, uPow: { value: 0 }, uVac: { value: 0 } };
    const flameMat = (outer) => new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { ...flameU, uOuter: { value: outer } },
        vertexShader: /* glsl */`
            uniform float uTime, uVac, uOuter; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main(){
                vUv = uv;
                vec3 p = position;
                // a pluma abre no vácuo
                float t = 1. - uv.y;
                p.xz *= 1. + t * uVac * (uOuter > .5 ? 3.5 : 1.6);
                p.xz *= 1. + sin(uTime * 40. + t * 18.) * .025 * t;
                vN = normalize(normalMatrix * normal);
                vec4 mv = modelViewMatrix * vec4(p, 1.);
                vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform float uTime, uPow, uOuter; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
            void main(){
                float t = 1. - vUv.y;                    // 0 no bocal, 1 na ponta
                float edge = pow(abs(dot(vN, vV)), uOuter > .5 ? 1.2 : 2.);
                float fl = n(vec2(vUv.x * 8., t * 6. - uTime * 14.)) * .5 + n(vec2(vUv.x * 19., t * 13. - uTime * 26.)) * .5;
                float body = pow(1. - t, uOuter > .5 ? 1.6 : 1.1) * (.65 + fl * .7);
                // diamantes de choque no núcleo
                float dia = uOuter > .5 ? 0. : pow(max(0., sin(t * 34.)), 8.) * (1. - t) * .9;
                vec3 core = vec3(1., .95, .82), mid = vec3(1., .55, .16), tip = vec3(.9, .22, .05);
                vec3 c = uOuter > .5 ? mix(mid, vec3(.35, .3, .9), t) * .55 : mix(core, mix(mid, tip, t), smoothstep(.05, .5, t));
                float a = (body + dia) * edge * uPow;
                gl_FragColor = vec4(c * a * (uOuter > .5 ? .8 : 2.2), 1.);
            }`,
    });
    const flame = new THREE.Group();
    const coreGeo = new THREE.CylinderGeometry(0.62, 0.12, 1, 32, 16, true); coreGeo.translate(0, -0.5, 0);
    const outerGeo = new THREE.CylinderGeometry(1.0, 0.35, 1, 32, 16, true); outerGeo.translate(0, -0.5, 0);
    const flameCore = new THREE.Mesh(coreGeo, flameMat(0));
    const flameOuter = new THREE.Mesh(outerGeo, flameMat(1));
    flame.add(flameOuter, flameCore);
    const flameGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffa050, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
    flame.add(flameGlow);
    flame.position.y = -0.36;
    rocket.add(flame);
    flame.renderOrder = 3;

    /* =================== FUMAÇA E VAPOR =================== */
    const smokeTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const g = c.getContext('2d');
        for (let i = 0; i < 26; i++) {
            const x = 64 + (Math.random() - 0.5) * 50, y = 64 + (Math.random() - 0.5) * 50, r = 14 + Math.random() * 26;
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
        }
        // borda sempre transparente
        g.globalCompositeOperation = 'destination-in';
        const m = g.createRadialGradient(64, 64, 30, 64, 64, 64);
        m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = m; g.fillRect(0, 0, 128, 128);
        return new THREE.CanvasTexture(c);
    })();
    const N = lowEnd ? 420 : 1100;
    const sPos = new Float32Array(N * 3), sVel = new Float32Array(N * 3), sAge = new Float32Array(N), sLife = new Float32Array(N), sSize = new Float32Array(N), sRot = new Float32Array(N), sKind = new Float32Array(N);
    sAge.fill(1e9); sLife.fill(1);
    const sAttrAge = new Float32Array(N);
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3).setUsage(THREE.DynamicDrawUsage));
    smokeGeo.setAttribute('aAge', new THREE.BufferAttribute(sAttrAge, 1).setUsage(THREE.DynamicDrawUsage));
    smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1).setUsage(THREE.DynamicDrawUsage));
    smokeGeo.setAttribute('aRot', new THREE.BufferAttribute(sRot, 1));
    smokeGeo.setAttribute('aKind', new THREE.BufferAttribute(sKind, 1));
    const smokeU = { uTex: { value: smokeTex }, uScale: { value: 400 }, uMax: { value: lowEnd ? 280 : 900 }, uFlame: { value: new THREE.Vector3() }, uPow: { value: 0 }, uSun: { value: sunDir }, uAmb: { value: new THREE.Color(0.5, 0.45, 0.5) } };
    const smokeMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: smokeU, fog: false,
        vertexShader: /* glsl */`
            uniform float uScale, uMax; uniform vec3 uFlame; uniform float uPow;
            attribute float aAge, aSize, aRot, aKind;
            varying float vAge, vRot, vHeat, vKind;
            void main(){
                vAge = aAge; vRot = aRot; vKind = aKind;
                vec4 mv = modelViewMatrix * vec4(position, 1.);
                float d = distance(position, uFlame);
                vHeat = uPow * exp(-d / 7.) * (1. - aKind);
                gl_PointSize = min(aSize * uScale / -mv.z, uMax);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform sampler2D uTex; uniform vec3 uAmb;
            varying float vAge, vRot, vHeat, vKind;
            void main(){
                if (vAge >= 1.) discard;
                vec2 p = gl_PointCoord - .5;
                float c = cos(vRot), s = sin(vRot);
                p = mat2(c, -s, s, c) * p + .5;
                float a = texture2D(uTex, p).a;
                float fade = smoothstep(0., .06, vAge) * (1. - smoothstep(.45, 1., vAge));
                // fumaça: cinza claro, iluminada pela chama embaixo; vapor: branco translúcido
                vec3 col = mix(uAmb * 1.25 + vec3(.06), vec3(.92), vKind * .4);
                col += vec3(1., .5, .18) * vHeat * 1.6;
                gl_FragColor = vec4(col, a * fade * (vKind > .5 ? .45 : .9));
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    });
    const smoke = new THREE.Points(smokeGeo, smokeMat);
    smoke.frustumCulled = false;
    smoke.renderOrder = 2;
    scene.add(smoke);
    let sNext = 0;
    function emit(x, y, z, vx, vy, vz, life, size, kind) {
        const i = sNext; sNext = (sNext + 1) % N;
        sPos[i * 3] = x; sPos[i * 3 + 1] = y; sPos[i * 3 + 2] = z;
        sVel[i * 3] = vx; sVel[i * 3 + 1] = vy; sVel[i * 3 + 2] = vz;
        sAge[i] = 0; sLife[i] = life; sSize[i] = size; sRot[i] = Math.random() * 6.28; sKind[i] = kind;
    }

    /* =================== TERRA (vista da órbita) =================== */
    const EARTH_R = 6000;
    const earth = new THREE.Group();
    earth.position.y = -EARTH_R - 3;   // um pouco abaixo do chão, para não brigar com ele
    earth.visible = false;
    scene.add(earth);
    const earthU = { uFade: { value: 0 } };
    const earthMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, fog: false, transparent: true });
    earthMat.onBeforeCompile = sh => {
        sh.uniforms.uFade = earthU.uFade;
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uFade;')
            .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a *= uFade;');
    };
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 128, 96), earthMat);
    earth.add(earthMesh);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, fog: false });
    // as texturas só descem quando a contagem chega perto da decolagem
    let earthLoaded = false;
    function loadEarth() {
        earthLoaded = true;
        const q = lowEnd ? '1k' : '2k', L = new THREE.TextureLoader();
        L.load(`img/espaco/terra-${q}.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; earthMat.map = t; earthMat.needsUpdate = true; });
        L.load(`img/espaco/terra-nuvens-${q}.webp`, t => { cloudMat.alphaMap = t; cloudMat.needsUpdate = true; });
    }
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.004, 96, 72), cloudMat);
    earth.add(clouds);
    const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(EARTH_R * 1.035, 96, 64),
        new THREE.ShaderMaterial({
            side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: earthU,
            vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
            fragmentShader: `uniform float uFade; varying vec3 vN; varying vec3 vV; void main(){ float x = -dot(vN, vV); float rim = pow(clamp(x / .32, 0., 1.), 3.); gl_FragColor = vec4(vec3(.35,.62,1.) * rim * 1.4 * uFade, 1.); }`,
        })
    );
    earth.add(atmo);
    // Sorocaba (23,5° S, 47,4° O) fica logo abaixo do foguete
    {
        const lon = THREE.MathUtils.degToRad(-47.4), lat = THREE.MathUtils.degToRad(-23.5);
        const phi = lon + Math.PI, th = Math.PI / 2 - lat;
        const d = new THREE.Vector3(-Math.cos(phi) * Math.sin(th), Math.cos(th), Math.sin(phi) * Math.sin(th));
        earth.quaternion.setFromUnitVectors(d, new THREE.Vector3(0, 1, 0));
    }

    /* =================== CÂMERA =================== */
    // quadros-chave antes da decolagem: [progresso, posição, alvo]
    const KEYS = [
        [0.00, [24, 10, 30], [0, 7.5, 0]],
        [0.22, [15, 12, 19], [0, 8.2, 0]],
        [0.46, [-13, 6.5, 15], [0, 7.5, 0]],
        [0.70, [8, 2.2, 15.5], [0, 8.5, 0]],
    ];
    const kp = KEYS.map(k => [k[0], new THREE.Vector3(...k[1]), new THREE.Vector3(...k[2])]);
    const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    function keyed(p, out, idx) {
        if (p <= kp[0][0]) return out.copy(kp[0][idx]);
        for (let i = 0; i < kp.length - 1; i++) {
            const [a, A] = [kp[i][0], kp[i][idx]], [b, B] = [kp[i + 1][0], kp[i + 1][idx]];
            if (p <= b) return out.lerpVectors(A, B, smooth(a, b, p));
        }
        return out.copy(kp[kp.length - 1][idx]);
    }

    let W = 1, H = 1, portrait = false;
    function layout() {
        W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
        portrait = W / H < 0.85;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.fov = portrait ? 62 : 45;
        camera.updateProjectionMatrix();
        smokeU.uScale.value = H * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    }
    new ResizeObserver(layout).observe(canvas);
    layout();
    renderer.compile(scene, camera);

    /* =================== ESTADO PELO PROGRESSO =================== */
    let target = 0, prog = 0;
    const IGN = 0.72, LIFT = 0.76;
    const state = { alt: 0, vel: 0 };

    const clock = new THREE.Clock();
    let raf = 0, active = false, t = 0;
    const rnd = () => Math.random() - 0.5;

    function frame() {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.05);
        t += dt;
        prog += (target - prog) * (reduced ? 1 : Math.min(1, dt * 5));
        const p = prog;
        if (!earthLoaded && p > 0.55) loadEarth();

        // ---- planta e construção
        const draw = smooth(0.02, 0.4, p);
        bpGeo.setDrawRange(0, Math.floor(bpCount * draw / 2) * 2);
        const build = smooth(0.46, 0.68, p);
        const topY = BASE + 14.7;
        const buildY = build >= 1 ? 1e5 : lerp(BASE - 0.5, topY, build);
        buildPlane.constant = buildY;               // casco onde y < buildY
        blueprintPlane.constant = -buildY;          // planta onde y > buildY
        bpMat.opacity = (0.35 + 0.5 * smooth(0.2, 0.42, p)) * (0.9 + Math.sin(t * 9) * 0.06 + (Math.random() < 0.02 ? -0.4 : 0)) * (1 - smooth(0.66, 0.7, p));
        grid.material.opacity = 0.22 * smooth(0.12, 0.3, p) * (1 - smooth(0.6, 0.7, p));
        const welding = build > 0 && build < 1;
        weld.visible = weldGlow.visible = welding;
        if (welding) {
            weld.position.y = weldGlow.position.y = buildY;
            const tt = (buildY - BASE - 11.5) / 3.1;
            weld.scale.setScalar(tt > 0 ? Math.max(0.05, Math.pow(Math.max(0, 1 - tt * tt), 0.55)) : 1);
            weld.material.opacity = 0.8 + Math.random() * 0.2;
        }

        // ---- ignição e subida
        const ign = smooth(IGN, LIFT, p);
        const lt = Math.max(0, (p - LIFT) / (1 - LIFT));          // 0..1 na subida
        const y = 1500 * Math.pow(lt, 3) + 22 * lt;
        rocket.position.y = BASE + y;
        rocket.rotation.z = -0.12 * smooth(0.35, 1, lt);           // começa a inclinar para a órbita
        const thrust = ign;
        flameU.uTime.value = t;
        flameU.uPow.value = thrust * (0.9 + Math.random() * 0.15);
        flameU.uVac.value = smooth(0.3, 0.9, lt);
        const fl = lerp(2.5, 7.5, ign) * (1 + lt * 1.5) * (0.95 + Math.random() * 0.08);
        flameCore.scale.set(1, fl, 1);
        flameOuter.scale.set(1.05, fl * 1.25, 1.05);
        flameGlow.scale.setScalar(6 + thrust * 6);
        flameGlow.material.opacity = thrust;
        flame.visible = thrust > 0.01;
        nozzleMat.emissiveIntensity = thrust * 1.4;
        rocket.getWorldPosition(tmp);
        flameLight.position.set(tmp.x, tmp.y - 1.5, tmp.z);
        flameLight.intensity = thrust * (y < 60 ? 260 : 60) * (0.85 + Math.random() * 0.3);

        arms.forEach((a, i) => { a.rotation.y = lerp(0, i ? 1.35 : -1.35, smooth(IGN - 0.04 + i * 0.01, IGN + 0.02, p)); });
        contact.material.opacity = 0.6 * (1 - smooth(0, 12, y));
        beacon.visible = Math.sin(t * 4) > 0;

        // ---- fumaça
        const nozzleY = rocket.position.y - 0.4;
        if (thrust > 0.02 && !reduced && y < 380) {
            const nearGround = nozzleY < 30;
            const count = Math.round((nearGround ? (lowEnd ? 7 : 16) : (lowEnd ? 3 : 6)) * thrust * Math.min(3, dt * 60));
            for (let k = 0; k < count; k++) {
                if (nearGround) emit(rnd() * 1.2, Math.max(0.6, nozzleY - 1 - Math.random() * 3), rnd() * 1.2, rnd() * 4, -14 - Math.random() * 8, rnd() * 4, 3.2 + Math.random() * 3, 3 + Math.random() * 2, 0);
                else emit(tmp.x + rnd() * 0.6, nozzleY - fl * 0.8 - Math.random() * 4, tmp.z + rnd() * 0.6, rnd() * 1.5, -6, rnd() * 1.5, 4 + Math.random() * 3, 4 + lt * 10, 0);
            }
        }
        // vapor de oxigênio líquido saindo do tanque enquanto espera
        if (build >= 1 && thrust < 0.5 && !reduced && Math.random() < (lowEnd ? 0.25 : 0.5)) {
            const a = Math.random() * 6.28;
            emit(Math.cos(a) * (R + 0.05), BASE + 8.2 + y, Math.sin(a) * (R + 0.05), Math.cos(a) * 0.6, -0.9, Math.sin(a) * 0.6, 2.5 + Math.random(), 0.9, 1);
        }
        for (let i = 0; i < N; i++) {
            if (sAge[i] >= sLife[i]) { sAttrAge[i] = 1; continue; }
            sAge[i] += dt;
            const k = i * 3;
            let vx = sVel[k], vy = sVel[k + 1], vz = sVel[k + 2];
            // bateu no chão: espalha pela vala, para os lados, e sobe devagar
            if (sKind[i] < 0.5 && sPos[k + 1] < 1.2 && vy < 0) {
                const a = Math.atan2(sPos[k + 2] + rnd() * 0.5, sPos[k] + rnd() * 0.5) + rnd() * 0.6;
                const sp = 10 + Math.random() * 16;
                vx = Math.cos(a) * sp * 1.4; vz = Math.sin(a) * sp * 0.7; vy = 1.2 + Math.random() * 2;
            }
            const drag = Math.exp(-dt * (sKind[i] > 0.5 ? 0.6 : 0.9));
            vx *= drag; vz *= drag; vy = vy * drag + (sKind[i] > 0.5 ? -0.1 : 0.5) * dt;
            sVel[k] = vx; sVel[k + 1] = vy; sVel[k + 2] = vz;
            sPos[k] += vx * dt; sPos[k + 1] += vy * dt; sPos[k + 2] += vz * dt;
            sSize[i] += dt * (sKind[i] > 0.5 ? 0.9 : 2.6 + lt * 6);
            sAttrAge[i] = sAge[i] / sLife[i];
        }
        smokeGeo.attributes.position.needsUpdate = true;
        smokeGeo.attributes.aAge.needsUpdate = true;
        smokeGeo.attributes.aSize.needsUpdate = true;
        smokeU.uFlame.value.set(tmp.x, nozzleY - 2, tmp.z);
        smokeU.uPow.value = thrust;

        // ---- altitude: céu escurece, chão some, Terra aparece
        const alt = smooth(40, 900, y);
        skyU.uAlt.value = alt;
        starMat.uniforms.uA.value = 0.15 + 1.1 * alt;
        ground.material.opacity = 1 - smooth(120, 400, y);
        ground.visible = ground.material.opacity > 0.01;
        pad.visible = y < 600;
        earth.visible = y > 150;
        earthU.uFade.value = smooth(150, 700, y);
        cloudMat.opacity = 0.85 * earthU.uFade.value;
        clouds.rotation.y = t * 0.002;
        fog.far = lerp(900, 30000, smooth(30, 300, y));
        fog.near = lerp(70, 20000, smooth(30, 300, y));
        // a luz do sol fica mais branca e mais alta lá em cima
        sun.position.copy(sunDir).multiplyScalar(100).add(tmp).setY(tmp.y + lerp(16, 60, alt));
        sun.target.position.copy(tmp);
        sun.color.setRGB(lerp(1, 1, alt), lerp(0.7, 0.96, alt), lerp(0.48, 0.9, alt));
        sun.intensity = lerp(2.6, 3.4, alt);
        hemi.intensity = lerp(0.75, 0.12, alt);
        scene.environmentIntensity = lerp(0.35, 0.2, alt);
        lamps.forEach(l => { l.visible = y < 400; });
        beamMat.uniforms.uA.value = 1 - smooth(0.6, 0.75, p);

        // ---- câmera
        keyed(Math.min(p, KEYS[3][0]), camPos, 1);
        keyed(Math.min(p, KEYS[3][0]), camTgt, 2);
        if (portrait) { camPos.multiplyScalar(1.12); camPos.y *= 1.05; }
        if (lt > 0) {
            // do chão, olhando para cima; depois perseguindo o foguete; no fim, de cima, com a Terra embaixo
            const follow = smooth(0.12, 0.55, lt);
            const above = smooth(0.5, 1, lt);
            const nose = tmp2.set(0, 7, 0).applyQuaternion(rocket.quaternion).add(rocket.position);
            camTgt.lerp(nose, smooth(0, 0.2, lt));
            const chase = new THREE.Vector3(lerp(14, 20, above), lerp(-5, 30, above), lerp(22, 34, above)).add(rocket.position);
            camPos.lerp(chase, follow);
        }
        // tremor perto da ignição
        const shake = thrust * (1 - smooth(0.05, 0.4, lt)) * 0.12 * (reduced ? 0 : 1);
        camera.position.copy(camPos).add(tmp2.set(rnd() * shake, rnd() * shake, rnd() * shake));
        camera.lookAt(camTgt);
        sky.position.copy(camera.position);
        stars.position.copy(camera.position);

        state.alt = y * 0.075;
        state.vel = lt > 0 ? 28000 * Math.pow(lt, 1.7) + 160 * lt : 0;

        renderer.render(scene, camera);
    }

    function setActive(on) {
        if (on === active) return;
        active = on;
        cancelAnimationFrame(raf);
        if (on && !document.hidden) { clock.getDelta(); raf = requestAnimationFrame(frame); }
    }
    document.addEventListener('visibilitychange', () => {
        cancelAnimationFrame(raf);
        if (!document.hidden && active) { clock.getDelta(); raf = requestAnimationFrame(frame); }
    });

    return {
        setActive,
        setProgress(v) { target = Math.min(1, Math.max(0, v)); },
        get alt() { return state.alt; },
        get vel() { return state.vel; },
    };
}
