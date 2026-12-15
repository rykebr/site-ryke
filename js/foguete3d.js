/* =========================================================
   Lançamento (Three.js), guiado pela rolagem
   T-3 Conversa  : o projeto começa como um esboço holográfico
   T-2 Desenho   : a planta fica completa
   T-1 Construção: o casco é "impresso" de baixo para cima
   T-0 No ar     : ignição, fumaça, decolagem e órbita sobre a Terra
   Tudo procedural: nenhum modelo baixado, só a textura da Terra.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeBloom, makeGovernor, makeNoise, canvas2d, tex, glowTexture } from './fx3d.js?v=20261219';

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
    // sombras do sol (torre no foguete e no chão); no celular ficam desligadas
    renderer.shadowMap.enabled = !lowEnd;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.3, 30000);
    const noise = makeNoise(7);

    /* =================== CÉU (crepúsculo → espaço) =================== */
    const sunDir = new THREE.Vector3(-0.75, 0.16, -0.64).normalize();
    const skyU = { uAlt: { value: 0 }, uSun: { value: sunDir } };
    const skyMat = (u) => new THREE.ShaderMaterial({
            side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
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
        });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(12000, 48, 24), skyMat(skyU));
    sky.renderOrder = -2;
    scene.add(sky);

    // reflexos do casco: o próprio céu do crepúsculo (não um estúdio), refeito só em poucas altitudes
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envU = { uAlt: { value: 0 }, uSun: { value: sunDir } };
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMat(envU)));
    // chão escuro e luzes da base no reflexo
    const envGround = new THREE.Mesh(new THREE.CircleGeometry(95, 32), new THREE.MeshBasicMaterial({ color: 0x1a1512 }));
    envGround.rotation.x = -Math.PI / 2; envGround.position.y = -6;
    envScene.add(envGround);
    let envRT = null, envAlt = -1;
    function buildEnv(alt) {
        envAlt = alt;
        envU.uAlt.value = alt;
        envGround.visible = alt < 0.5;
        const rt = pmrem.fromScene(envScene, 0.02, 0.1, 1000);
        scene.environment = rt.texture;
        envRT?.dispose();
        envRT = rt;
    }
    buildEnv(0);
    scene.environmentIntensity = 0.9;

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
    const hemi = new THREE.HemisphereLight(0x8fa0d8, 0x2a1d18, 0.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffb27a, 2.8);
    sun.castShadow = !lowEnd;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 320 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    const flameLight = new THREE.PointLight(0xff8a3a, 0, 90, 1.4);
    scene.add(flameLight);

    const fog = new THREE.Fog(0x5a4050, 70, 900);
    scene.fog = fog;

    const shadowy = (o, cast = true, receive = true) => { o.castShadow = cast; o.receiveShadow = receive; return o; };

    /* =================== SOLO, BASE E TORRE =================== */
    // terreno: vegetação rasteira e terra, desenhado em canvas e repetido
    const groundTex = (() => {
        const S = lowEnd ? 256 : 512, [c, g] = canvas2d(S, S);
        const img = g.createImageData(S, S), d = img.data;
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
            const n = noise.fbm(x / S * 8, y / S * 8, 5, 8), m = noise.fbm(x / S * 3 + 9, y / S * 3, 3, 3);
            const k = (y * S + x) * 4, grass = m > 0.5 ? 1 : 0.4;
            d[k] = (34 + n * 40) * (1.2 - grass * 0.3); d[k + 1] = (32 + n * 38) * (0.9 + grass * 0.15); d[k + 2] = (22 + n * 22); d[k + 3] = 255;
        }
        g.putImageData(img, 0, 0);
        return tex(c, { srgb: true, repeat: [260, 260] });
    })();
    const ground = new THREE.Mesh(
        new THREE.CircleGeometry(2600, 64),
        new THREE.MeshStandardMaterial({ map: groundTex, color: 0x8a8278, roughness: 1, transparent: true })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = !lowEnd;
    scene.add(ground);

    // pátio de concreto: placas com juntas, manchas, queimado no centro e a vala de chamas
    const APRON = 46;
    const padTex = (() => {
        const S = lowEnd ? 1024 : 2048, [c, g] = canvas2d(S, S), k = S / APRON;   // px por metro
        const img = g.createImageData(S / 4, S / 4), d = img.data;
        for (let y = 0; y < S / 4; y++) for (let x = 0; x < S / 4; x++) {
            const n = noise.fbm(x / 40, y / 40, 5) * 0.7 + noise.value(x * 0.9, y * 0.9) * 0.3;
            const v = 118 + n * 60, i = (y * S / 4 + x) * 4;
            d[i] = v; d[i + 1] = v - 3; d[i + 2] = v - 8; d[i + 3] = 255;
        }
        const [sc, sg] = canvas2d(S / 4, S / 4); sg.putImageData(img, 0, 0);
        g.imageSmoothingEnabled = true; g.drawImage(sc, 0, 0, S, S);
        // manchas de óleo e água
        for (let i = 0; i < 60; i++) {
            const x = noise.rnd() * S, y = noise.rnd() * S, r = (0.5 + noise.rnd() * 2.5) * k;
            const gr = g.createRadialGradient(x, y, 0, x, y, r);
            gr.addColorStop(0, `rgba(30,26,22,${0.12 + noise.rnd() * 0.2})`); gr.addColorStop(1, 'rgba(30,26,22,0)');
            g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        // juntas de dilatação a cada 6 m
        g.strokeStyle = 'rgba(28,26,24,.7)'; g.lineWidth = Math.max(2, k * 0.05);
        for (let m = 0; m <= APRON; m += 6) { const p = m * k; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, S); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(S, p); g.stroke(); }
        // queimado/fuligem em volta da mesa, mais forte para o lado da vala
        const cx = S / 2, cy = S / 2;
        let r = g.createRadialGradient(cx, cy, 2 * k, cx, cy, 15 * k);
        r.addColorStop(0, 'rgba(14,12,10,.92)'); r.addColorStop(0.45, 'rgba(22,19,16,.5)'); r.addColorStop(1, 'rgba(22,19,16,0)');
        g.fillStyle = r; g.fillRect(0, 0, S, S);
        r = g.createLinearGradient(0, cy, 0, cy - 20 * k);
        r.addColorStop(0, 'rgba(12,10,9,.8)'); r.addColorStop(1, 'rgba(12,10,9,0)');
        g.fillStyle = r; g.fillRect(cx - 3.5 * k, cy - 20 * k, 7 * k, 20 * k);
        // vala de chamas (para o fundo da cena, longe da câmera) com bordas de aço
        g.fillStyle = '#060505'; g.fillRect(cx - 2.2 * k, cy - 21 * k, 4.4 * k, 18.5 * k);
        g.fillStyle = '#3d3a37'; g.fillRect(cx - 2.45 * k, cy - 21 * k, 0.25 * k, 18.5 * k); g.fillRect(cx + 2.2 * k, cy - 21 * k, 0.25 * k, 18.5 * k);
        // faixas de segurança amarelas, gastas
        g.globalAlpha = 0.55; g.fillStyle = '#d8a02a';
        for (let m = -20; m < 20; m += 1.2) { g.fillRect(cx - 2.9 * k, cy + m * k - 21 * k + 20 * k, 0.12 * k, 0.6 * k); }
        g.globalAlpha = 1;
        // marcas de pneu
        g.strokeStyle = 'rgba(20,18,16,.18)'; g.lineWidth = 0.25 * k;
        for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(cx + (9 + i * 0.5) * k, S); g.bezierCurveTo(cx + 9 * k, cy + 8 * k, cx + 14 * k, cy, S, cy - 2 * k); g.stroke(); }
        return tex(c, { srgb: true, aniso: 8 });
    })();
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(APRON, APRON), new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.9 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.02;
    pad.receiveShadow = !lowEnd;
    scene.add(pad);

    const steel = new THREE.MeshStandardMaterial({ color: 0x70747b, roughness: 0.55, metalness: 0.6 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x2b2d32, roughness: 0.5, metalness: 0.7 });
    const paintWhite = new THREE.MeshStandardMaterial({ color: 0xdcdad4, roughness: 0.6 });
    const metal = steelDark;

    // mesa de lançamento: anel, pilares, garras de fixação e defletor
    const mount = new THREE.Group();
    const ring = shadowy(new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.2, 12, 48), steelDark));
    ring.rotation.x = Math.PI / 2; ring.position.y = 1.35;
    mount.add(ring);
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const leg = shadowy(new THREE.Mesh(new RoundedBoxGeometry(0.5, 1.4, 0.5, 2, 0.06), steelDark));
        leg.position.set(Math.cos(a) * 1.6, 0.7, Math.sin(a) * 1.6);
        mount.add(leg);
        const clamp = shadowy(new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.5, 0.3, 2, 0.04), steel));
        const b = a + Math.PI / 4;
        clamp.position.set(Math.cos(b) * 1.05, 1.6, Math.sin(b) * 1.05); clamp.rotation.y = -b;
        mount.add(clamp);
    }
    const deflector = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 0.5, 32), steelDark), false, true);
    deflector.position.y = 0.25;
    mount.add(deflector);
    scene.add(mount);

    // torre treliçada: pilares, travessas e diagonais em X, plataformas, tubulações
    const TOWER_X = -3.9, TOWER_H = 19, TW = 1.1;
    const tower = (() => {
        const bars = [];
        const v = (x, y, z) => new THREE.Vector3(TOWER_X + x, y, z);
        const corners = [[-TW, -TW], [TW, -TW], [TW, TW], [-TW, TW]];
        for (const [x, z] of corners) bars.push([v(x, 0, z), v(x, TOWER_H, z), 0.14]);
        const STEP = 1.6;
        for (let y = 0; y < TOWER_H - 0.1; y += STEP) {
            for (let k = 0; k < 4; k++) {
                const [x1, z1] = corners[k], [x2, z2] = corners[(k + 1) % 4];
                bars.push([v(x1, y + STEP, z1), v(x2, y + STEP, z2), 0.07]);
                bars.push([v(x1, y, z1), v(x2, y + STEP, z2), 0.045]);
                bars.push([v(x2, y, z2), v(x1, y + STEP, z1), 0.045]);
            }
        }
        const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), steel, bars.length);
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), mid = new THREE.Vector3(), dir = new THREE.Vector3(), col = new THREE.Color();
        bars.forEach(([a, b, w], i) => {
            mid.addVectors(a, b).multiplyScalar(0.5);
            dir.subVectors(b, a);
            q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
            s.set(w, dir.length(), w);
            m.compose(mid, q, s);
            mesh.setMatrixAt(i, m);
            // tinta com variação: peças trocadas, sujeira, ferrugem
            const r = noise.rnd();
            mesh.setColorAt(i, col.setRGB(0.9 + r * 0.25, 0.9 + r * 0.22, 0.9 + r * 0.18).multiplyScalar(w > 0.1 ? 0.75 : 1));
        });
        return shadowy(mesh);
    })();
    scene.add(tower);
    // plataformas de trabalho e tubulações
    for (let y = 3.2; y < TOWER_H; y += 3.2) {
        const plat = shadowy(new THREE.Mesh(new THREE.BoxGeometry(TW * 2 + 0.5, 0.08, TW * 2 + 0.5), steelDark));
        plat.position.set(TOWER_X, y, 0);
        scene.add(plat);
        const rail = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, TW * 2 + 0.5), new THREE.MeshStandardMaterial({ color: 0xd8a02a, roughness: 0.6 })));
        rail.position.set(TOWER_X + TW + 0.25, y + 0.55, 0);
        scene.add(rail);
    }
    [[0.06, 0xd9d6cf, 0.25], [0.05, 0xc9a23a, 0.42], [0.07, 0x8a8f96, 0.58]].forEach(([r, c, z]) => {
        const pipe = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(r, r, TOWER_H, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.4 })));
        pipe.position.set(TOWER_X + TW + 0.12, TOWER_H / 2, -TW + z);
        scene.add(pipe);
    });
    const mast = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 5, 6), steel));
    mast.position.set(TOWER_X, TOWER_H + 2.5, 0);
    scene.add(mast);
    const beaconMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.5, 0.3) });
    const beacons = [TOWER_H + 5.05, TOWER_H + 0.1, TOWER_H * 0.55].map(y => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), beaconMat);
        b.position.set(TOWER_X + (y > TOWER_H + 1 ? 0 : TW), y, y > TOWER_H + 1 ? 0 : TW);
        scene.add(b);
        return b;
    });
    const beacon = { set visible(v) { beacons.forEach(b => { b.visible = v; }); } };

    // braços de acesso em treliça; o de cima termina na "sala branca" da tripulação. Giram na ignição.
    function trussArm(len, h, w, withRoom) {
        const g = new THREE.Group();
        const add = (geo, mat, x, y, z, rz = 0) => { const m = shadowy(new THREE.Mesh(geo, mat)); m.position.set(x, y, z); m.rotation.z = rz; g.add(m); };
        for (const y of [-h / 2, h / 2]) for (const z of [-w / 2, w / 2]) add(new THREE.BoxGeometry(len, 0.06, 0.06), steel, len / 2, y, z);
        const n = Math.round(len / 0.45);
        for (let i = 0; i <= n; i++) {
            const x = (i / n) * len;
            for (const z of [-w / 2, w / 2]) add(new THREE.BoxGeometry(0.04, h, 0.04), steel, x, 0, z);
            if (i < n) for (const z of [-w / 2, w / 2]) add(new THREE.BoxGeometry(Math.hypot(len / n, h), 0.03, 0.03), steel, x + len / n / 2, 0, z, (i % 2 ? 1 : -1) * Math.atan2(h, len / n));
        }
        add(new THREE.BoxGeometry(len, 0.05, w), steelDark, len / 2, -h / 2, 0);   // piso
        if (withRoom) {
            add(new RoundedBoxGeometry(0.85, h * 1.15, w * 1.25, 2, 0.05), paintWhite, len - 0.3, 0.04, 0);
            add(new THREE.BoxGeometry(0.02, h * 0.5, w * 0.55), new THREE.MeshStandardMaterial({ color: 0x0c1016, roughness: 0.15, metalness: 0.6 }), len - 0.72, 0.1, 0);
        } else {
            // mangueiras do umbilical
            for (const z of [-0.12, 0.12]) {
                const hose = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.8 })));
                hose.rotation.z = Math.PI / 2; hose.position.set(len / 2, -h / 2 - 0.08, z); g.add(hose);
            }
        }
        return g;
    }
    const arms = [12.6, 7.2].map((y, i) => {
        const pivot = new THREE.Group();
        pivot.position.set(TOWER_X + TW, y, 0);
        pivot.add(trussArm(i ? 1.85 : 2.0, 0.55, 0.65, i === 0));
        scene.add(pivot);
        return pivot;
    });

    // postes de luz: cruzeta com refletores; fachos até o foguete
    const glowTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
    const beamMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { uA: { value: 1 } },
        vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `uniform float uA; varying float vY; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(abs(dot(vN, vV)), 2.); gl_FragColor = vec4(vec3(1.,.86,.62) * f * vY * vY * .12 * uA, 1.); }`,
    });
    const lampLit = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.3, 3.2) });
    const lamps = [[14, 9], [-12, 13], [10, -14]].map(([x, z]) => {
        const g = new THREE.Group();
        const pole = shadowy(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 9, 8), steel));
        pole.position.y = 4.5; g.add(pole);
        const bar = shadowy(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.08), steel));
        bar.position.y = 9; g.add(bar);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
            const h = shadowy(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.2), steelDark));
            h.position.set(-0.5 + i * 0.5, 9.25 + j * 0.34, 0.05); h.rotation.x = -0.35; g.add(h);
            const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), lampLit);
            lens.position.set(-0.5 + i * 0.5, 9.25 + j * 0.34 - 0.035, 0.155); lens.rotation.x = -0.35; g.add(lens);
        }
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
        glow.scale.setScalar(3.2); glow.position.set(0, 9.4, 0.3); g.add(glow);
        // facho: cone do poste até o foguete
        const to = new THREE.Vector3(-x, 6 - 9, -z), len = to.length();
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 0.45, len, 24, 1, true), beamMat);
        beam.geometry.translate(0, -len / 2, 0);
        beam.position.y = 9.4;
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.normalize());
        g.add(beam);
        g.position.set(x, 0, z);
        g.lookAt(0, 0, 0);
        scene.add(g);
        return g;
    });
    // os refletores iluminam o foguete de verdade (luz direcional suave vinda dos postes)
    const floodKey = new THREE.SpotLight(0xffe2b8, lowEnd ? 0 : 260, 60, 0.5, 0.6, 1.6);
    floodKey.position.set(14, 9.4, 9); floodKey.target.position.set(0, 7, 0);
    scene.add(floodKey, floodKey.target);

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

    // Casco pintado: cor, relevo (juntas de anéis, rebites, reforços internos) e rugosidade, tudo em canvas.
    // Coordenadas de desenho sempre em 1024 × 2048; a resolução real cai no celular.
    function hullMaps({ text, frost, soot, rings = 260 }) {
        const Wt = lowEnd ? 512 : 1024, k = Wt / 1024;
        const mk = () => { const [c, g] = canvas2d(Wt, Wt * 2); g.scale(k, k); return [c, g]; };
        const [c, g] = mk(), [hc, hg] = mk(), [rc, rg] = mk();
        g.fillStyle = '#ebeae6'; g.fillRect(0, 0, 1024, 2048);
        hg.fillStyle = '#808080'; hg.fillRect(0, 0, 1024, 2048);
        rg.fillStyle = 'rgb(0,100,0)'; rg.fillRect(0, 0, 1024, 2048);
        // variação de tom em grande escala (pintura nunca é uniforme)
        {
            const [nc, ng] = canvas2d(64, 128), im = ng.createImageData(64, 128);
            for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
                const v = 225 + noise.fbm(x / 9, y / 9, 4, 64 / 9) * 30, i = (y * 64 + x) * 4;
                im.data[i] = v; im.data[i + 1] = v; im.data[i + 2] = v - 4; im.data[i + 3] = 255;
            }
            ng.putImageData(im, 0, 0);
            g.globalCompositeOperation = 'multiply'; g.drawImage(nc, 0, 0, 1024, 2048); g.globalCompositeOperation = 'source-over';
        }
        // reforços verticais internos (aparecem só no relevo, de leve)
        hg.fillStyle = '#868686';
        for (let x = 0; x < 1024; x += 32) hg.fillRect(x, 0, 2, 2048);
        // juntas dos anéis + fileiras de rebites
        for (let y = rings * 0.45; y < 2048; y += rings) {
            g.fillStyle = 'rgba(105,103,99,.55)'; g.fillRect(0, y - 1.5, 1024, 3);
            g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, y + 1.5, 1024, 1);
            hg.fillStyle = '#4a4a4a'; hg.fillRect(0, y - 2, 1024, 4);
            for (const dy of [-9, 9]) for (let x = 3; x < 1024; x += 14) {
                hg.fillStyle = '#b8b8b8'; hg.beginPath(); hg.arc(x, y + dy, 1.8, 0, 6.3); hg.fill();
                g.fillStyle = 'rgba(160,158,152,.5)'; g.beginPath(); g.arc(x, y + dy, 1.4, 0, 6.3); g.fill();
            }
        }
        // soldas verticais
        for (const x of [300, 812]) { g.fillStyle = 'rgba(120,118,112,.28)'; g.fillRect(x, 0, 2, 2048); hg.fillStyle = '#6a6a6a'; hg.fillRect(x - 1, 0, 4, 2048); }
        // gelo do oxigênio líquido: faixa áspera e mais branca
        if (frost) {
            const [y0, y1] = frost;
            const [fc, fg] = canvas2d(128, 96), im = fg.createImageData(128, 96);
            for (let y = 0; y < 96; y++) for (let x = 0; x < 128; x++) {
                const n = noise.fbm(x / 7, y / 7 + 30, 5, 128 / 7);
                const edge = Math.min(1, y / 12, (95 - y) / 12);
                const a = Math.max(0, (n - 0.42) * 2.4) * edge, i = (y * 128 + x) * 4;
                im.data[i] = 255; im.data[i + 1] = 255; im.data[i + 2] = 255; im.data[i + 3] = a * 255;
            }
            fg.putImageData(im, 0, 0);
            g.globalAlpha = 0.55; g.drawImage(fc, 0, y0, 1024, y1 - y0); g.globalAlpha = 1;
            hg.globalAlpha = 0.7; hg.drawImage(fc, 0, y0, 1024, y1 - y0); hg.globalAlpha = 1;
            rg.globalAlpha = 0.9; rg.fillStyle = 'rgb(0,215,0)';
            rg.globalCompositeOperation = 'source-over';
            const [rc2, rg2] = canvas2d(128, 96); rg2.drawImage(fc, 0, 0); rg2.globalCompositeOperation = 'source-in'; rg2.fillStyle = 'rgb(0,215,0)'; rg2.fillRect(0, 0, 128, 96);
            rg.drawImage(rc2, 0, y0, 1024, y1 - y0); rg.globalAlpha = 1;
            for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + noise.rnd() * 0.4})`; g.fillRect(noise.rnd() * 1024, y0 + noise.rnd() * (y1 - y0), 1.5, 1.5); }
        }
        // fuligem: escurece de baixo para cima, em escorridos verticais
        if (soot) {
            const gr = g.createLinearGradient(0, 2048, 0, 1450);
            gr.addColorStop(0, 'rgba(38,32,28,.82)'); gr.addColorStop(0.5, 'rgba(48,40,34,.3)'); gr.addColorStop(1, 'rgba(48,40,34,0)');
            g.fillStyle = gr; g.fillRect(0, 1450, 1024, 600);
            for (let i = 0; i < 420; i++) {
                const x = noise.rnd() * 1024, len = 80 + Math.pow(noise.rnd(), 1.5) * 700, w = 2 + noise.rnd() * 12;
                const s = g.createLinearGradient(0, 2048, 0, 2048 - len);
                s.addColorStop(0, `rgba(30,25,22,${0.12 + noise.rnd() * 0.25})`); s.addColorStop(1, 'rgba(30,25,22,0)');
                g.fillStyle = s; g.fillRect(x, 2048 - len, w, len);
            }
            const rr = rg.createLinearGradient(0, 2048, 0, 1500);
            rr.addColorStop(0, 'rgb(0,190,0)'); rr.addColorStop(1, 'rgba(0,100,0,0)');
            rg.fillStyle = rr; rg.fillRect(0, 1500, 1024, 548);
        }
        if (text) text(g, hg);
        return {
            map: tex(c, { srgb: true, aniso: 8 }),
            bumpMap: tex(hc, { aniso: 8 }),
            roughnessMap: tex(rc, { aniso: 4 }),
        };
    }
    const family = document.fonts?.check?.('800 10px Unbounded') ? 'Unbounded' : 'Arial Black, sans-serif';
    const stencil = (g, s, x, y, size, color = '#1c1c20', rot = 0) => {
        g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color; g.font = `700 ${size}px 'JetBrains Mono', monospace`; g.fillText(s, 0, 0); g.restore();
    };
    const stage1Maps = hullMaps({
        frost: [250, 880], soot: true,
        text(g) {
            g.fillStyle = '#ff5b1f'; g.fillRect(0, 140, 1024, 70);
            g.fillStyle = '#16161a'; g.fillRect(0, 230, 1024, 22);
            // letreiro na vertical, de frente para a câmera
            g.save();
            g.translate(70, 1300); g.rotate(-Math.PI / 2);
            g.fillStyle = '#121216'; g.font = `800 190px ${family}`; g.textBaseline = 'middle';
            g.fillText('RYKE', 0, 0);
            g.fillStyle = '#ff5b1f'; g.font = `700 58px ${family}`;
            g.fillText('SISTEMAS', 8, 128);
            g.restore();
            // bandeirinha de missão e marcações técnicas
            g.fillStyle = '#ff5b1f'; g.fillRect(330, 520, 90, 56); g.fillStyle = '#16161a'; g.fillRect(330, 576, 90, 12);
            stencil(g, 'LOX', 450, 330, 26); stencil(g, 'RP-1', 450, 1240, 26);
            stencil(g, 'RYKE-1  S/N 0042', 600, 300, 20, '#55555c');
            stencil(g, 'NO STEP', 180, 1920, 22, '#2b2b30');
            stencil(g, 'DANGER  PRESSURIZED', 640, 1700, 18, '#b0301a');
        },
    });
    const upperMaps = hullMaps({
        rings: 300,
        text(g) {
            // costura vertical da coifa (as duas metades)
            g.fillStyle = 'rgba(90,88,84,.55)'; g.fillRect(250, 0, 3, 2048); g.fillRect(762, 0, 3, 2048);
            stencil(g, 'RYKE', 120, 1500, 40, '#232327');
        },
    });

    const paint = (opts) => new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05, clippingPlanes: [buildPlane], ...opts });
    const hullMat = paint({ ...stage1Maps, roughness: 1, bumpScale: 1.4 });
    const upperMat = paint({ ...upperMaps, roughness: 1, bumpScale: 1.2 });
    const whiteMat = paint({ color: 0xeceae5, roughness: 0.42 });
    const orangeMat = paint({ color: 0xff5b1f, roughness: 0.45 });

    // fibra de carbono (interestágio, pernas) e escudo térmico da base
    const carbon = (() => {
        const [c, g] = canvas2d(128, 128), [hc, hg] = canvas2d(128, 128);
        for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) {
            const odd = ((x + y) / 8) % 2;
            const gr = g.createLinearGradient(x, y, x + (odd ? 8 : 0), y + (odd ? 0 : 8));
            gr.addColorStop(0, '#141518'); gr.addColorStop(0.5, '#2a2c31'); gr.addColorStop(1, '#141518');
            g.fillStyle = gr; g.fillRect(x, y, 8, 8);
            hg.fillStyle = odd ? '#8a8a8a' : '#767676'; hg.fillRect(x, y, 8, 8);
        }
        return { map: tex(c, { srgb: true, repeat: [10, 2] }), bumpMap: tex(hc, { repeat: [10, 2] }) };
    })();
    const carbonMat = paint({ ...carbon, roughness: 0.42, metalness: 0.2, bumpScale: 0.6 });
    const legMat = paint({ map: carbon.map.clone(), roughness: 0.45, metalness: 0.2 });
    legMat.map.repeat.set(1, 6); legMat.map.needsUpdate = true;
    const darkMat = paint({ color: 0x1b1b1f, roughness: 0.7 });
    const shieldMat = (() => {
        const [c, g] = canvas2d(256, 256);
        g.fillStyle = '#1d1c1b'; g.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 900; i++) { const v = 20 + noise.rnd() * 40 | 0; g.fillStyle = `rgba(${v},${v - 2},${v - 4},.6)`; g.fillRect(noise.rnd() * 256, noise.rnd() * 256, 3, 3); }
        g.strokeStyle = 'rgba(70,66,60,.6)'; g.lineWidth = 2;
        for (let i = 0; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
        return paint({ map: tex(c, { srgb: true }), roughness: 0.9, side: THREE.DoubleSide });
    })();
    // bocais: aço escurecido na garganta, azulado no meio, bronze na saída (marcas de calor)
    const nozzleTex = (() => {
        const [c, g] = canvas2d(32, 256);
        const gr = g.createLinearGradient(0, 256, 0, 0);
        gr.addColorStop(0, '#3e3b3a'); gr.addColorStop(0.35, '#4f4a5c'); gr.addColorStop(0.6, '#6a5a52'); gr.addColorStop(1, '#9a7448');
        g.fillStyle = gr; g.fillRect(0, 0, 32, 256);
        for (let y = 0; y < 256; y += 6) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, y, 32, 1); }   // tubos de refrigeração
        return tex(c, { srgb: true });
    })();
    const nozzleMat = new THREE.MeshStandardMaterial({ map: nozzleTex, roughness: 0.32, metalness: 0.9, emissive: 0xff5a10, emissiveIntensity: 0, clippingPlanes: [buildPlane], side: THREE.DoubleSide });

    const R = 0.9;
    const parts = [];   // [geometria detalhada, material, geometria simples para a planta]
    const S = lowEnd ? 48 : 96;
    // saia do motor
    const skirtPts = [[0.62, 0.25], [1.0, 0.32], [0.97, 0.62], [R, 0.86]].map(([r, y]) => new THREE.Vector2(r, y));
    parts.push([new THREE.LatheGeometry(skirtPts, S), shieldMat, new THREE.LatheGeometry(skirtPts, 16)]);
    // 1º estágio
    const st1 = new THREE.CylinderGeometry(R, R, 7.6, S, 1, true); st1.translate(0, 0.86 + 3.8, 0);
    parts.push([st1, hullMat, (() => { const g = new THREE.CylinderGeometry(R, R, 7.6, 16, 6, true); g.translate(0, 4.66, 0); return g; })()]);
    // interestágio
    const inter = new THREE.CylinderGeometry(R + 0.01, R + 0.01, 0.75, S, 1, true); inter.translate(0, 8.46 + 0.375, 0);
    parts.push([inter, carbonMat, null]);
    // 2º estágio
    const st2 = new THREE.CylinderGeometry(R, R, 2.3, S, 1, true); st2.translate(0, 9.21 + 1.15, 0);
    parts.push([st2, upperMat, (() => { const g = new THREE.CylinderGeometry(R, R, 2.3, 16, 2, true); g.translate(0, 10.36, 0); return g; })()]);
    const band = new THREE.CylinderGeometry(R + 0.012, R + 0.012, 0.16, S, 1, true); band.translate(0, 11.42, 0);
    parts.push([band, orangeMat, null]);
    // coifa ogival
    const ogive = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24; ogive.push(new THREE.Vector2(R * Math.pow(Math.max(0, 1 - t * t), 0.55), 11.5 + t * 3.1)); }
    parts.push([new THREE.LatheGeometry(ogive, S), upperMat, new THREE.LatheGeometry(ogive.filter((_, i) => i % 3 === 0), 16)]);

    const rmesh = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = !lowEnd; rocket.add(o); return o; };
    for (const [g, m] of parts) rmesh(g, m);

    // calha de cabos ao longo dos estágios
    for (const [h, y] of [[7.3, 4.75], [2.1, 10.3]]) {
        const a = 1.25;
        const rw = rmesh(new RoundedBoxGeometry(0.13, h, 0.09, 2, 0.03), whiteMat);
        rw.position.set(Math.sin(a) * (R + 0.03), y, Math.cos(a) * (R + 0.03)); rw.rotation.y = a;
    }
    // escudo térmico na base e octaweb
    const shield = rmesh(new THREE.CircleGeometry(0.64, S), shieldMat);
    shield.rotation.x = Math.PI / 2; shield.position.y = 0.26;

    // aletas de grade recolhidas (grade de verdade, com furos) e pernas de pouso dobradas
    const gridTex = (() => {
        const [c, g] = canvas2d(128, 128);
        g.fillStyle = '#fff';
        for (let i = 0; i <= 128; i += 14) { g.save(); g.translate(64, 64); g.rotate(Math.PI / 4); g.fillRect(i - 128, -128, 3, 256); g.fillRect(-128, i - 128, 256, 3); g.restore(); }
        g.fillRect(0, 0, 128, 6); g.fillRect(0, 122, 128, 6); g.fillRect(0, 0, 6, 128); g.fillRect(122, 0, 6, 128);
        const t = tex(c); return t;
    })();
    const finMat = paint({ color: 0x3b3d42, metalness: 0.85, roughness: 0.4, alphaMap: gridTex, alphaTest: 0.5, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.3;
        const fin = rmesh(new THREE.PlaneGeometry(0.62, 0.55), finMat);
        fin.position.set(Math.sin(a) * (R + 0.07), 8.05, Math.cos(a) * (R + 0.07));
        fin.rotation.y = a;
        const act = rmesh(new RoundedBoxGeometry(0.24, 0.14, 0.12, 2, 0.03), darkMat);
        act.position.set(Math.sin(a) * (R + 0.04), 7.72, Math.cos(a) * (R + 0.04)); act.rotation.y = a;
        // perna: mais larga embaixo, com pé e dobradiça
        const b = a + Math.PI / 4;
        const legGeo = new THREE.CylinderGeometry(0.1, 0.17, 3.0, 4, 1); legGeo.rotateY(Math.PI / 4); legGeo.scale(1.1, 1, 0.55);
        const leg = rmesh(legGeo, legMat);
        leg.position.set(Math.sin(b) * (R + 0.07), 2.1, Math.cos(b) * (R + 0.07)); leg.rotation.y = b;
        const foot = rmesh(new RoundedBoxGeometry(0.32, 0.12, 0.16, 2, 0.03), new THREE.MeshStandardMaterial({ color: 0x8b8e94, metalness: 0.9, roughness: 0.35, clippingPlanes: [buildPlane] }));
        foot.position.set(Math.sin(b) * (R + 0.1), 0.62, Math.cos(b) * (R + 0.1)); foot.rotation.y = b;
        const hinge = rmesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 12), darkMat);
        hinge.rotation.z = Math.PI / 2; hinge.position.set(Math.sin(b) * (R + 0.05), 3.6, Math.cos(b) * (R + 0.05)); hinge.rotation.y = b;
    }

    // 9 motores: um central e oito em volta
    const bellPts = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14; bellPts.push(new THREE.Vector2(0.09 + 0.17 * Math.pow(t, 1.6), 0.25 - t * 0.62)); }
    const bellGeo = new THREE.LatheGeometry(bellPts, lowEnd ? 20 : 32);
    const nozzles = [[0, 0, 1]];
    for (let i = 0; i < 8; i++) nozzles.push([Math.cos(i * Math.PI / 4) * 0.58, Math.sin(i * Math.PI / 4) * 0.58, 0.82]);
    for (const [x, z, sc] of nozzles) { const n = rmesh(bellGeo, nozzleMat); n.position.set(x, 0.02, z); n.scale.setScalar(sc); }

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
        fx?.setSize(W, H);
    }
    let fx = null;
    new ResizeObserver(layout).observe(canvas);
    layout();
    renderer.compile(scene, camera);
    // brilho real na chama, nos refletores e no sol (só desktop)
    if (!lowEnd) makeBloom(renderer, scene, camera, { strength: 0.55, radius: 0.6, threshold: 1.2 })
        .then(b => { if (gov.level < 1) { fx = b; layout(); } })
        .catch(err => console.warn('[3D] foguete sem bloom:', err));
    let shadowsOK = !lowEnd;
    const gov = makeGovernor(level => {
        if (level === 1) { fx = null; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); layout(); }
        if (level === 2) {
            shadowsOK = false; renderer.shadowMap.enabled = false; sun.castShadow = false;
            scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
        }
    });

    if (location.search.includes('dbg3d')) window.__rk = { scene, sun, floodKey, hemi, renderer, THREE, hullMat, upperMat };

    /* =================== ESTADO PELO PROGRESSO =================== */
    let target = 0, prog = 0;
    const IGN = 0.72, LIFT = 0.76;
    const state = { alt: 0, vel: 0 };

    const clock = new THREE.Clock();
    let raf = 0, active = false, t = 0;
    const rnd = () => Math.random() - 0.5;

    function frame() {
        raf = requestAnimationFrame(frame);
        const rawDt = clock.getDelta();
        gov.tick(rawDt);
        const dt = Math.min(rawDt, 0.05);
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
        sun.position.copy(sunDir).multiplyScalar(100).add(tmp).setY(tmp.y + lerp(24, 60, alt));
        sun.target.position.copy(tmp);
        sun.color.setRGB(lerp(1, 1, alt), lerp(0.7, 0.96, alt), lerp(0.48, 0.9, alt));
        sun.intensity = lerp(2.8, 3.4, alt);
        sun.castShadow = shadowsOK && y < 160;
        hemi.intensity = lerp(0.55, 0.1, alt);
        // reflexos: troca o mapa de ambiente para o "espaço" lá em cima (só duas vezes, não a cada quadro)
        if (alt > 0.6 && envAlt < 0.5) buildEnv(1);
        else if (alt < 0.3 && envAlt > 0.5) buildEnv(0);
        scene.environmentIntensity = lerp(0.9, 0.55, alt);
        lamps.forEach(l => { l.visible = y < 400; });
        floodKey.intensity = lowEnd || y > 400 ? 0 : 260 * (1 - smooth(0.66, 0.76, p) * 0.7);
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

        if (fx) fx.render(); else renderer.render(scene, camera);
    }

    function setActive(on) {
        if (on === active) return;
        active = on;
        cancelAnimationFrame(raf);
        if (on && !document.hidden) { clock.getDelta(); gov.reset(); raf = requestAnimationFrame(frame); }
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
