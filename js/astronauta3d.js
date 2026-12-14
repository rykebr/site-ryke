/* =========================================================
   Astronauta flutuando sobre a Terra (Three.js), na seção de contato
   - traje de tecido com brilho de fibra, capacete com viseira dourada
     que reflete a Terra e o Sol de verdade (mapa de ambiente gerado)
   - olha para o ponteiro; toque/clique faz ele acenar
   Tudo procedural: nenhum modelo baixado.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function initAstronaut(canvas, { reduced, mobile, stage }) {
    const lowEnd = mobile || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowEnd, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020207);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);

    const sunDir = new THREE.Vector3(-0.85, 0.42, 0.35).normalize();

    /* =================== FUNDO: estrelas, Sol e Terra =================== */
    {
        const n = lowEnd ? 1400 : 3000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
        const v = new THREE.Vector3(), c = new THREE.Color();
        for (let i = 0; i < n; i++) {
            v.randomDirection().multiplyScalar(1500);
            v.toArray(pos, i * 3);
            c.setHSL(0.58 + Math.random() * 0.1, 0.3, 0.55 + Math.pow(Math.random(), 4) * 0.45).toArray(col, i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.9 })));
    }
    const glowTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,250,240,.8)'); r.addColorStop(0.35, 'rgba(255,220,170,.18)'); r.addColorStop(1, 'rgba(255,200,150,0)');
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sunSprite.position.copy(sunDir).multiplyScalar(1200);
    sunSprite.scale.setScalar(520);
    scene.add(sunSprite);

    const loader = new THREE.TextureLoader();
    const EARTH_R = 60;
    const earth = new THREE.Group();
    earth.position.set(6, -EARTH_R - 5.5, -38);
    scene.add(earth);
    const earthMat = new THREE.MeshStandardMaterial({ roughness: 0.85, color: 0x9aa8c0 });
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), earthMat);
    earthMesh.rotation.set(0.35, 2.2, 0.15);
    earth.add(earthMesh);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.006, 96, 64), cloudMat);
    clouds.rotation.copy(earthMesh.rotation);
    clouds.visible = false;
    earth.add(clouds);
    const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(EARTH_R * 1.04, 96, 64),
        new THREE.ShaderMaterial({
            side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { uSun: { value: sunDir } },
            vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vW = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
            fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float x = -dot(vN, vV); float rim = pow(clamp(x / .36, 0., 1.), 2.6); float lit = smoothstep(-.35, .45, dot(vW, uSun)); gl_FragColor = vec4(vec3(.32,.6,1.) * rim * (.25 + 1.4 * lit), 1.); }`,
        })
    );
    earth.add(atmo);

    /* =================== LUZ =================== */
    const sun = new THREE.DirectionalLight(0xfff4e6, 3.6);
    sun.position.copy(sunDir).multiplyScalar(20);
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x0d1020, 0x3a6ab8, 0.55));   // luz azul refletida pela Terra, por baixo
    const rim = new THREE.DirectionalLight(0x8fb8ff, 1.2);
    rim.position.set(4, 1, -6);
    scene.add(rim);

    // reflexos: primeiro um ambiente simples; quando a textura da Terra chega, um mapa com Terra e Sol
    const pmrem = new THREE.PMREMGenerator(renderer);
    function buildEnv(earthTex) {
        const env = new THREE.Scene();
        env.background = new THREE.Color(0x0b1224);
        // a Terra ocupa quase toda a metade de baixo do reflexo; um brilho azul de atmosfera em volta
        const e = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.MeshBasicMaterial({ map: earthTex || null, color: earthTex ? 0xcfd8e8 : 0x2a4f8f }));
        e.position.set(0, -33, 4);
        env.add(e);
        const halo = new THREE.Mesh(new THREE.SphereGeometry(31.5, 48, 32), new THREE.MeshBasicMaterial({ color: 0x3f7fe0, side: THREE.BackSide }));
        halo.position.copy(e.position);
        env.add(halo);
        // painel claro atrás da câmera: o reflexo de quem está olhando
        const panel = new THREE.Mesh(new THREE.PlaneGeometry(10, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.5, 1.4), side: THREE.DoubleSide }));
        panel.position.set(-3, 4, 14); panel.lookAt(0, 0, 0);
        env.add(panel);
        const s = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(30, 28, 24) }));
        s.position.copy(sunDir).multiplyScalar(16);
        env.add(s);
        const rt = pmrem.fromScene(env, 0.02);
        scene.environment?.dispose?.();
        scene.environment = rt.texture;
    }
    buildEnv(null);
    loader.load(`img/espaco/terra-${lowEnd ? '1k' : '2k'}.webp`, t => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        earthMat.map = t; earthMat.color.set(0xffffff); earthMat.needsUpdate = true;
        buildEnv(t);
    });
    loader.load(`img/espaco/terra-nuvens-${lowEnd ? '1k' : '2k'}.webp`, t => { cloudMat.alphaMap = t; cloudMat.needsUpdate = true; clouds.visible = true; });

    /* =================== MATERIAIS DO TRAJE =================== */
    // trama do tecido, em relevo (canvas → bumpMap)
    const weave = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const g = c.getContext('2d');
        g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
        for (let y = 0; y < 256; y += 4) for (let x = 0; x < 256; x += 4) {
            const v = 110 + ((x + y) / 4 % 2) * 40 + Math.random() * 20 | 0;
            g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 4, 2);
        }
        // dobras suaves
        for (let i = 0; i < 40; i++) {
            const y = Math.random() * 256, gr = g.createLinearGradient(0, y - 8, 0, y + 8);
            gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = gr; g.fillRect(0, y - 8, 256, 16);
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
        return t;
    })();
    const fabric = new THREE.MeshPhysicalMaterial({ color: 0xefede6, roughness: 0.88, sheen: lowEnd ? 0 : 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xffffff), bumpMap: weave, bumpScale: 1.2 });
    const glove = new THREE.MeshPhysicalMaterial({ color: 0xd8d4cb, roughness: 0.75, sheen: lowEnd ? 0 : 0.6, sheenColor: new THREE.Color(0xffffff), bumpMap: weave, bumpScale: 0.6 });
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xf4f3f0, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bcc4, roughness: 0.25, metalness: 1 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x3b3e46, roughness: 0.4, metalness: 0.8 });
    const orange = new THREE.MeshPhysicalMaterial({ color: 0xff5b1f, roughness: 0.55, sheen: 0.5 });
    const visorMat = new THREE.MeshPhysicalMaterial({
        color: 0xffbe55, metalness: 1, roughness: 0.07, iridescence: lowEnd ? 0 : 0.3, iridescenceIOR: 1.6, envMapIntensity: 2.4,
    });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.9 });

    const cap = (r, len, m, seg = lowEnd ? 14 : 22) => new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, seg), m);
    const ringAt = (r, tube, m) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 36), m); t.rotation.x = Math.PI / 2; return t; };

    /* =================== CORPO =================== */
    const astro = new THREE.Group();
    const body = new THREE.Group();
    astro.add(body);
    scene.add(astro);

    // tronco
    const torso = cap(0.5, 0.55, fabric);
    torso.scale.set(1, 1, 0.78);
    body.add(torso);
    const hut = new THREE.Mesh(new THREE.SphereGeometry(0.52, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.42), shell);  // parte rígida do peito
    hut.scale.set(1.02, 0.75, 0.82);
    hut.position.y = 0.32;
    body.add(hut);
    const waist = ringAt(0.46, 0.05, darkMetal); waist.position.y = -0.34; waist.scale.set(1, 0.8, 1); body.add(waist);
    const neck = ringAt(0.3, 0.06, metal); neck.position.set(0, 0.72, 0.02); body.add(neck);

    // painel do peito com botões e telinha
    const dcm = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.24, 0.16, 3, 0.04), shell);
    dcm.position.set(0, 0.22, 0.42);
    dcm.rotation.x = -0.15;
    body.add(dcm);
    const btnCols = [0xff3b2f, 0x2fd06b, 0xffb020, 0x3aa0ff];
    btnCols.forEach((c, i) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.03, 12), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }));
        b.rotation.x = Math.PI / 2 - 0.15;
        b.position.set(-0.18 + i * 0.075, 0.25, 0.505);
        body.add(b);
    });
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x66e0ff });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.07), screenMat);
    scr.position.set(0.17, 0.23, 0.503); scr.rotation.x = -0.15;
    body.add(scr);

    // mochila de suporte de vida
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.12, 0.42, 4, 0.08), shell);
    pack.position.set(0, 0.12, -0.55);
    body.add(pack);
    const packTop = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.22, 0.34, 3, 0.05), darkMetal);
    packTop.position.set(0, 0.72, -0.56);
    body.add(packTop);
    for (let i = 0; i < 3; i++) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.02), darkMetal);
        vent.position.set(0, -0.2 + i * 0.08, -0.77);
        body.add(vent);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), metal);
    antenna.position.set(0.32, 0.98, -0.6); antenna.rotation.z = -0.25;
    body.add(antenna);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b2f }));
    tip.position.set(0.38, 1.22, -0.6);
    body.add(tip);

    // emblema no ombro (canvas)
    const patchTex = (() => {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const g = c.getContext('2d');
        g.fillStyle = '#0b0b10'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ff5b1f'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ff5b1f'; g.lineWidth = 26; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(84, 196); g.lineTo(84, 60); g.lineTo(140, 60); g.arc(140, 100, 40, -Math.PI / 2, Math.PI / 2); g.lineTo(108, 140); g.lineTo(168, 196); g.stroke();
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();

    // capacete
    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.04);
    body.add(head);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), shell);
    head.add(helmet);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.428, 48, 32, -Math.PI * 0.36 + Math.PI / 2, Math.PI * 0.72, Math.PI * 0.2, Math.PI * 0.5), visorMat);
    head.add(visor);
    // lanternas laterais
    for (const s of [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 16), darkMetal);
        lamp.rotation.x = Math.PI / 2;
        lamp.position.set(s * 0.38, 0.14, 0.1);
        head.add(lamp);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: 0xfff3d6 }));
        lens.position.set(s * 0.38, 0.14, 0.181);
        head.add(lens);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1d0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
        glow.scale.setScalar(0.5); glow.position.set(s * 0.38, 0.14, 0.21);
        head.add(glow);
    }

    // braços
    function makeArm(side) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.6, 0.38, 0);
        const joint = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 14), fabric);
        shoulder.add(joint);
        const bearing = ringAt(0.18, 0.03, metal); bearing.rotation.z = Math.PI / 2; bearing.position.x = side * 0.04; shoulder.add(bearing);
        const upper = cap(0.16, 0.42, fabric); upper.position.y = -0.33; shoulder.add(upper);
        const band = ringAt(0.17, 0.035, orange); band.position.y = -0.22; shoulder.add(band);
        if (side < 0) {
            const patch = new THREE.Mesh(new THREE.CircleGeometry(0.11, 32), new THREE.MeshStandardMaterial({ map: patchTex, roughness: 0.8 }));
            patch.position.set(side * 0.165, -0.2, 0.02); patch.rotation.y = side * Math.PI / 2;
            shoulder.add(patch);
        }
        const elbow = new THREE.Group(); elbow.position.y = -0.62; shoulder.add(elbow);
        elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), fabric));
        const fore = cap(0.14, 0.36, fabric); fore.position.y = -0.27; elbow.add(fore);
        const wrist = ringAt(0.13, 0.035, metal); wrist.position.y = -0.5; elbow.add(wrist);
        const hand = new THREE.Group(); hand.position.y = -0.58; elbow.add(hand);
        const palm = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.22, 0.12, 3, 0.05), glove);
        palm.position.y = -0.06; hand.add(palm);
        for (let i = 0; i < 4; i++) {
            const f = cap(0.025, 0.09, glove, 8); f.position.set(-0.07 + i * 0.047, -0.21, 0); f.rotation.x = 0.25; hand.add(f);
        }
        const thumb = cap(0.03, 0.08, glove, 8); thumb.position.set(side * -0.11, -0.08, 0.04); thumb.rotation.z = side * -0.7; hand.add(thumb);
        body.add(shoulder);
        return { shoulder, elbow, hand };
    }
    const armL = makeArm(-1), armR = makeArm(1);

    // pernas
    function makeLeg(side) {
        const hip = new THREE.Group(); hip.position.set(side * 0.24, -0.62, 0);
        const thigh = cap(0.2, 0.45, fabric); thigh.position.y = -0.33; hip.add(thigh);
        const knee = new THREE.Group(); knee.position.y = -0.68; hip.add(knee);
        knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 16, 12), fabric));
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), shell);
        pad.rotation.x = Math.PI / 2; pad.position.z = 0.13; knee.add(pad);
        const shin = cap(0.17, 0.42, fabric); shin.position.y = -0.32; knee.add(shin);
        const boot = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.26, 0.46, 3, 0.07), glove);
        boot.position.set(0, -0.72, 0.07); knee.add(boot);
        const sole = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.07, 0.48, 2, 0.03), rubber);
        sole.position.set(0, -0.86, 0.07); knee.add(sole);
        body.add(hip);
        return { hip, knee };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);

    // cabo de segurança que sai da cintura e some na distância
    const tetherPts = Array.from({ length: 7 }, () => new THREE.Vector3());
    const tetherCurve = new THREE.CatmullRomCurve3(tetherPts);
    const tetherMat = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.7 });
    // tubo com vértices fixos: a cada quadro só reescreve as posições (sem criar geometria nova)
    const TS = 48, TR = 6, TRAD = 0.022;
    const tGeo = new THREE.BufferGeometry();
    const tPos = new Float32Array((TS + 1) * (TR + 1) * 3), tNor = new Float32Array((TS + 1) * (TR + 1) * 3);
    tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3).setUsage(THREE.DynamicDrawUsage));
    tGeo.setAttribute('normal', new THREE.BufferAttribute(tNor, 3).setUsage(THREE.DynamicDrawUsage));
    {
        const idx = [];
        for (let i = 0; i < TS; i++) for (let j = 0; j < TR; j++) {
            const a = i * (TR + 1) + j, b = (i + 1) * (TR + 1) + j;
            idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
        tGeo.setIndex(idx);
    }
    const tether = new THREE.Mesh(tGeo, tetherMat);
    tether.frustumCulled = false;
    scene.add(tether);
    const tP = new THREE.Vector3(), tT = new THREE.Vector3(), tN = new THREE.Vector3(), tB = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tmpS = new THREE.Vector3();
    function updateTether(t) {
        const start = new THREE.Vector3(-0.45, -0.3, -0.2);
        body.localToWorld(start);
        tetherPts.forEach((p, i) => {
            const k = i / (tetherPts.length - 1);
            p.set(lerp(start.x, -5, k) + Math.sin(t * 0.6 + k * 4) * 0.35 * k, lerp(start.y, 7, k * k) + Math.sin(t * 0.8 + k * 5) * 0.4 * k, lerp(start.z, -16, k));
        });
        for (let i = 0; i <= TS; i++) {
            const u = i / TS;
            tetherCurve.getPoint(u, tP);
            tetherCurve.getTangent(u, tT);
            tN.crossVectors(tT, UP).normalize();
            tB.crossVectors(tT, tN).normalize();
            for (let j = 0; j <= TR; j++) {
                const a = (j / TR) * Math.PI * 2, k = (i * (TR + 1) + j) * 3;
                tmpS.copy(tN).multiplyScalar(Math.cos(a)).addScaledVector(tB, Math.sin(a));
                tNor[k] = tmpS.x; tNor[k + 1] = tmpS.y; tNor[k + 2] = tmpS.z;
                tPos[k] = tP.x + tmpS.x * TRAD; tPos[k + 1] = tP.y + tmpS.y * TRAD; tPos[k + 2] = tP.z + tmpS.z * TRAD;
            }
        }
        tGeo.attributes.position.needsUpdate = true;
        tGeo.attributes.normal.needsUpdate = true;
    }
    const lerp = (a, b, t) => a + (b - a) * t;

    /* =================== POSE E ANIMAÇÃO =================== */
    const pointer = new THREE.Vector2(0, 0), look = new THREE.Vector2(0, 0);
    let wave = 0;           // 0..1 enquanto acena
    const onMove = e => {
        const r = canvas.getBoundingClientRect();
        pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
    };
    (stage || canvas).addEventListener('pointermove', onMove, { passive: true });
    (stage || canvas).addEventListener('pointerleave', () => pointer.set(0, 0));
    (stage || canvas).addEventListener('click', () => { if (wave <= 0) wave = 1; });

    let W = 1, H = 1, portrait = false;
    function layout() {
        W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
        portrait = W / H < 0.95;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        camera.fov = portrait ? 40 : 30;
        camera.position.set(0, 0.4, portrait ? 9.2 : 9.5);
        camera.lookAt(0, 0.1, 0);
        // no desktop o astronauta fica à direita, o título à esquerda
        camera.setViewOffset(W, H, portrait ? 0 : -W * 0.2, portrait ? H * 0.06 : 0, W, H);
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(layout).observe(canvas);
    layout();
    updateTether(0);
    renderer.compile(scene, camera);
    renderer.render(scene, camera);

    const clock = new THREE.Clock();
    let raf = 0, active = false, t = 0, waveAuto = 4;
    function frame() {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.05);
        t += reduced ? dt * 0.3 : dt;

        // flutuação
        look.lerp(pointer, Math.min(1, dt * 3));
        astro.position.set(Math.sin(t * 0.31) * 0.12, Math.sin(t * 0.47) * 0.16, 0);
        astro.rotation.set(0.12 + Math.sin(t * 0.23) * 0.06 - look.y * 0.12, -0.4 + look.x * 0.5 + Math.sin(t * 0.17) * 0.1, 0.16 + Math.sin(t * 0.29) * 0.06);
        head.rotation.set(-look.y * 0.35, look.x * 0.45, 0);

        // aceno automático de tempos em tempos, ou quando clicam
        waveAuto -= dt;
        if (waveAuto <= 0 && !reduced) { if (wave <= 0) wave = 1; waveAuto = 9 + Math.random() * 5; }
        if (wave > 0) wave = Math.max(0, wave - dt / 2.8);
        const wv = wave > 0 ? Math.sin(Math.min(1, (1 - wave) * 4) * Math.PI / 2) * Math.min(1, wave * 5) : 0;

        // braço esquerdo relaxado; direito acena
        armL.shoulder.rotation.set(-0.25 + Math.sin(t * 0.5) * 0.06, 0, -0.75 - Math.sin(t * 0.4) * 0.06);
        armL.elbow.rotation.set(-0.95, 0, 0.15);
        armL.hand.rotation.set(0.2, 0, 0);
        armR.shoulder.rotation.set(lerp(-0.1, -0.35, wv), 0, lerp(0.7 + Math.sin(t * 0.45) * 0.06, 2.75, wv));
        armR.elbow.rotation.set(lerp(-0.8, -0.25, wv), 0, lerp(-0.1, 0.45 + Math.sin(t * 9) * 0.45, wv));
        armR.hand.rotation.set(0, 0, 0);
        legL.hip.rotation.set(-0.55 + Math.sin(t * 0.37) * 0.07, 0, -0.14);
        legL.knee.rotation.set(1.0 + Math.sin(t * 0.37) * 0.1, 0, 0);
        legR.hip.rotation.set(0.08 + Math.sin(t * 0.41 + 1) * 0.07, 0, 0.12);
        legR.knee.rotation.set(0.5, 0, 0);

        earthMesh.rotation.y += dt * 0.006;
        clouds.rotation.y += dt * 0.0075;
        screenMat.color.setHSL(0.53, 0.9, 0.55 + Math.sin(t * 3) * 0.1);
        tip.visible = Math.sin(t * 3.4) > 0.2;
        astro.updateMatrixWorld(true);
        updateTether(t);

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

    return { setActive, wave() { if (wave <= 0) wave = 1; } };
}
