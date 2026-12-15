/* =========================================================
   Astronauta flutuando sobre a Terra (Three.js), na seção de contato
   - traje no estilo EVA: tronco rígido, juntas sanfonadas, rolamentos,
     tecido com trama e rugas (mapa de normais gerado em canvas)
   - capacete com bolha transparente, viseira dourada e lanternas
   - mochila de suporte de vida com unidade de propulsão (SAFER)
   - sombras do Sol, luz azul refletida pela Terra, brilho real no desktop
   - olha para o ponteiro; toque/clique faz ele acenar
   Tudo procedural: nenhum modelo baixado.
   ========================================================= */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeBloom, makeGovernor, makeNoise, canvas2d, heightToNormal, tex, glowTexture } from './fx3d.js?v=20261219';

export function initAstronaut(canvas, { reduced, mobile, stage }) {
    const lowEnd = mobile || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowEnd, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowEnd ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !lowEnd;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020207);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 5000);
    const noise = makeNoise(11);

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
    const glowTex = glowTexture([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,250,240,.8)'], [0.35, 'rgba(255,220,170,.18)'], [1, 'rgba(255,200,150,0)']]);
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    sunSprite.position.copy(sunDir).multiplyScalar(1200);
    sunSprite.scale.setScalar(520);
    scene.add(sunSprite);

    const loader = new THREE.TextureLoader();
    const EARTH_R = 60;
    const earth = new THREE.Group();
    earth.position.set(6, -EARTH_R - 5.5, -38);
    scene.add(earth);
    // Terra: brilho do sol nos oceanos (rugosidade tirada da própria cor) e luzes das cidades só no lado da noite
    const sunView = { value: new THREE.Vector3() };
    const earthMat = new THREE.MeshStandardMaterial({ roughness: 0.85, color: 0x9aa8c0, emissive: 0xffc98a, emissiveIntensity: 0 });
    earthMat.onBeforeCompile = sh => {
        sh.uniforms.uSunView = sunView;
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform vec3 uSunView;')
            .replace('#include <emissivemap_fragment>', `#ifdef USE_EMISSIVEMAP
                vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
                totalEmissiveRadiance *= emissiveColor.rgb * smoothstep(.12, -.22, dot(normal, uSunView));
            #endif`);
    };
    const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 64), earthMat);
    earthMesh.rotation.set(0.35, 2.2, 0.15);
    earth.add(earthMesh);
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    const clouds = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R * 1.006, 96, 64), cloudMat);
    clouds.rotation.copy(earthMesh.rotation);
    clouds.visible = false;
    earth.add(clouds);
    const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(EARTH_R * 1.045, 96, 64),
        new THREE.ShaderMaterial({
            side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { uSun: { value: sunDir } },
            vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vW = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
            fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float x = -dot(vN, vV); float rim = pow(clamp(x / .36, 0., 1.), 2.4); float lit = smoothstep(-.35, .45, dot(vW, uSun)); vec3 c = mix(vec3(.32,.6,1.), vec3(1.,.55,.3), smoothstep(.2, -.2, dot(vW, uSun)) * lit); gl_FragColor = vec4(c * rim * (.2 + 1.5 * lit), 1.); }`,
        })
    );
    earth.add(atmo);
    // brilho de atmosfera por cima do disco, na borda (dá volume ao planeta)
    const haze = new THREE.Mesh(
        new THREE.SphereGeometry(EARTH_R * 1.008, 96, 64),
        new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            uniforms: { uSun: { value: sunDir } },
            vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vW = normalize(mat3(modelMatrix) * normal); vec4 mv = modelViewMatrix * vec4(position,1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
            fragmentShader: `uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ float f = pow(1. - max(dot(vN, vV), 0.), 3.); float lit = smoothstep(-.2, .5, dot(vW, uSun)); gl_FragColor = vec4(vec3(.35,.62,1.) * f * lit * .4, 1.); }`,
        })
    );
    earth.add(haze);

    /* =================== LUZ =================== */
    const sun = new THREE.DirectionalLight(0xfff4e6, 3.8);
    sun.position.copy(sunDir).multiplyScalar(20);
    sun.castShadow = !lowEnd;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 5, far: 40 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.015;
    sun.shadow.radius = 4;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0x0d1020, 0x3a6ab8, 0.5));   // luz azul refletida pela Terra, por baixo
    const earthShine = new THREE.DirectionalLight(0x5a8fe8, 0.9);
    earthShine.position.set(0.6, -1, 0.4);
    scene.add(earthShine);
    const rim = new THREE.DirectionalLight(0x8fb8ff, 1.3);
    rim.position.set(4, 1, -6);
    scene.add(rim);

    // reflexos: primeiro um ambiente simples; quando a textura da Terra chega, um mapa com Terra e Sol
    const pmrem = new THREE.PMREMGenerator(renderer);
    function buildEnv(earthTex) {
        const env = new THREE.Scene();
        env.background = new THREE.Color(0x060a16);
        const e = new THREE.Mesh(new THREE.SphereGeometry(30, 48, 32), new THREE.MeshBasicMaterial({ map: earthTex || null, color: earthTex ? 0xcfd8e8 : 0x2a4f8f }));
        e.position.set(0, -33, 4);
        env.add(e);
        const halo = new THREE.Mesh(new THREE.SphereGeometry(31.5, 48, 32), new THREE.MeshBasicMaterial({ color: 0x3f7fe0, side: THREE.BackSide }));
        halo.position.copy(e.position);
        env.add(halo);
        // brilho difuso do lado do Sol (sem retângulos: viravam "olhos" no reflexo da viseira)
        const fill = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.46, 0.42) }));
        fill.position.copy(sunDir).multiplyScalar(22);
        env.add(fill);
        const s = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(30, 28, 24) }));
        s.position.copy(sunDir).multiplyScalar(16);
        env.add(s);
        const rt = pmrem.fromScene(env, 0.02);
        scene.environment?.dispose?.();
        scene.environment = rt.texture;
    }
    buildEnv(null);
    const q = lowEnd ? '1k' : '2k';
    loader.load(`img/espaco/terra-${q}.webp`, t => {
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
        earthMat.map = t; earthMat.color.set(0xffffff);
        // oceanos escuros no canal verde → pouca rugosidade → reflexo do Sol na água
        const r = t.clone(); r.colorSpace = THREE.NoColorSpace; r.needsUpdate = true;
        earthMat.roughnessMap = r; earthMat.roughness = 2.6;
        earthMat.needsUpdate = true;
        buildEnv(t);
    });
    loader.load(`img/espaco/terra-nuvens-${q}.webp`, t => { cloudMat.alphaMap = t; cloudMat.needsUpdate = true; clouds.visible = true; });
    loader.load(`img/espaco/terra-noite-${q}.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; earthMat.emissiveMap = t; earthMat.emissiveIntensity = 1.4; earthMat.needsUpdate = true; });

    /* =================== MATERIAIS DO TRAJE =================== */
    // tecido: trama ripstop + rugas + costuras → mapa de normais
    const fabricN = (() => {
        const S = lowEnd ? 256 : 512, [c, g] = canvas2d(S, S);
        g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
        const k = S / 512;
        // rugas: curvas suaves claras/escuras
        for (let i = 0; i < 70; i++) {
            const x = noise.rnd() * S, y = noise.rnd() * S, len = (40 + noise.rnd() * 120) * k, a = (noise.rnd() - 0.5) * 0.9;
            g.strokeStyle = noise.rnd() < 0.5 ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.14)';
            g.lineWidth = (5 + noise.rnd() * 10) * k; g.lineCap = 'round';
            g.filter = `blur(${4 * k}px)`;
            g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + 14 * k, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
        }
        g.filter = 'none';
        // trama ripstop: grade fina
        g.fillStyle = 'rgba(255,255,255,.10)';
        for (let p = 0; p < S; p += 6 * k) { g.fillRect(p, 0, 1, S); g.fillRect(0, p, S, 1); }
        g.fillStyle = 'rgba(255,255,255,.2)';
        for (let p = 0; p < S; p += 30 * k) { g.fillRect(p, 0, 1.5, S); g.fillRect(0, p, S, 1.5); }
        // ruído do fio
        const im = g.getImageData(0, 0, S, S), d = im.data;
        for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 22; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
        g.putImageData(im, 0, 0);
        return tex(heightToNormal(c, 2.2), { repeat: [2, 2] });
    })();
    // painéis da mochila e do tronco rígido: juntas e parafusos
    const panelBump = (() => {
        const [c, g] = canvas2d(256, 256);
        g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
        g.strokeStyle = '#3a3a3a'; g.lineWidth = 2.5;
        [[20, 20, 216, 100], [20, 132, 100, 104], [136, 132, 100, 104]].forEach(([x, y, w, h]) => { g.strokeRect(x, y, w, h); });
        g.fillStyle = '#c8c8c8';
        for (const [x, y] of [[28, 28], [228, 28], [28, 112], [228, 112], [28, 140], [112, 140], [144, 140], [228, 140], [28, 228], [112, 228], [144, 228], [228, 228]]) { g.beginPath(); g.arc(x, y, 3, 0, 6.3); g.fill(); }
        return tex(c);
    })();
    const fabric = new THREE.MeshPhysicalMaterial({ color: 0xefede6, roughness: 0.9, sheen: lowEnd ? 0 : 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff), normalMap: fabricN, normalScale: new THREE.Vector2(0.8, 0.8) });
    const fabricDirty = fabric.clone(); fabricDirty.color.set(0xe2ded4);
    const glove = new THREE.MeshPhysicalMaterial({ color: 0xd9d6ce, roughness: 0.78, sheen: lowEnd ? 0 : 0.6, sheenColor: new THREE.Color(0xffffff), normalMap: fabricN, normalScale: new THREE.Vector2(0.4, 0.4) });
    const grip = new THREE.MeshStandardMaterial({ color: 0x4a4b50, roughness: 0.9, normalMap: fabricN, normalScale: new THREE.Vector2(1.2, 1.2) });
    const shell = new THREE.MeshPhysicalMaterial({ color: 0xf2f1ec, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15, bumpMap: panelBump, bumpScale: 0.8 });
    const shellPlain = new THREE.MeshPhysicalMaterial({ color: 0xf2f1ec, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.12 });
    const metal = new THREE.MeshStandardMaterial({ color: 0xb9bdc5, roughness: 0.22, metalness: 1 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x34373e, roughness: 0.38, metalness: 0.85 });
    const anodRed = new THREE.MeshStandardMaterial({ color: 0xc0281e, roughness: 0.3, metalness: 0.8 });
    const anodBlue = new THREE.MeshStandardMaterial({ color: 0x1f5fbf, roughness: 0.3, metalness: 0.8 });
    const orange = new THREE.MeshPhysicalMaterial({ color: 0xff5b1f, roughness: 0.6, sheen: 0.5, normalMap: fabricN, normalScale: new THREE.Vector2(0.5, 0.5) });
    const visorMat = new THREE.MeshPhysicalMaterial({
        color: 0xffb547, metalness: 1, roughness: 0.06, iridescence: lowEnd ? 0 : 0.35, iridescenceIOR: 1.6, envMapIntensity: 2.6,
    });
    const bubbleMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.08, envMapIntensity: 1.8, clearcoat: 1, depthWrite: false });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x26262a, roughness: 0.9 });

    const shadowAll = o => o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = !lowEnd; } });
    const ringAt = (r, tube, m, seg = 40) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 12, seg), m); t.rotation.x = Math.PI / 2; return t; };
    const SEG = lowEnd ? 20 : 32;

    /* Membro de tecido em torno do eixo Y, de y=0 até y=-len, afinando, com sanfona (juntas) e pequenas dobras */
    function limb(rTop, rBot, len, bellows = [], wobble = 0.006) {
        const pts = [], N = 48;
        for (let i = N; i >= 0; i--) {
            const t = i / N;
            let r = rTop + (rBot - rTop) * t;
            for (const [c, w, n, amp] of bellows) {
                const u = (t - c) / w;
                if (Math.abs(u) < 1) r += amp * (0.5 + 0.5 * Math.cos(u * Math.PI * n * 2)) * Math.cos(u * Math.PI / 2);
            }
            r += Math.sin(t * 23 + rTop * 40) * wobble;
            // fecha as pontas
            const capT = Math.min(1, t / 0.04, (1 - t) / 0.04);
            pts.push(new THREE.Vector2(Math.max(0.001, r * (0.82 + 0.18 * capT)), -len * t));
        }
        return new THREE.LatheGeometry(pts, SEG);
    }

    /* =================== CORPO =================== */
    const astro = new THREE.Group();
    const body = new THREE.Group();
    astro.add(body);
    scene.add(astro);

    // parte de baixo do tronco (tecido) e tronco rígido (HUT) em casca
    const lower = new THREE.Mesh(limb(0.47, 0.43, 0.36, [[0.5, 0.45, 2, 0.018]]), fabric);
    lower.position.y = -0.3; lower.scale.set(1, 1, 0.8);
    body.add(lower);
    const hutPts = [[0.47, -0.32], [0.5, -0.15], [0.53, 0.05], [0.54, 0.22], [0.5, 0.42], [0.42, 0.58], [0.31, 0.68]].map(([r, y]) => new THREE.Vector2(r, y));
    const hut = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(hutPts).getPoints(40), SEG + 8), shell);
    hut.scale.set(1, 1, 0.8);
    body.add(hut);
    const waist = ringAt(0.47, 0.045, darkMetal); waist.position.y = -0.31; waist.scale.set(1, 0.8, 1); body.add(waist);
    const waist2 = ringAt(0.465, 0.03, metal); waist2.position.y = -0.36; waist2.scale.set(1, 0.8, 1); body.add(waist2);
    const neck = ringAt(0.3, 0.055, metal); neck.position.set(0, 0.7, 0.02); body.add(neck);
    const neck2 = ringAt(0.31, 0.03, anodRed); neck2.position.set(0, 0.66, 0.02); body.add(neck2);

    // módulo de controle no peito (DCM): caixa, botões, botões giratórios, telinha e conectores
    const dcm = new THREE.Group();
    dcm.position.set(0, 0.16, 0.46); dcm.rotation.x = -0.18;
    body.add(dcm);
    dcm.add(new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.26, 0.16, 3, 0.04), shellPlain));
    const btnCols = [0xff3b2f, 0x2fd06b, 0xffb020, 0x3aa0ff];
    btnCols.forEach((c, i) => {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.03, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.2 }));
        b.rotation.x = Math.PI / 2; b.position.set(-0.2 + i * 0.07, 0.05, 0.085); dcm.add(b);
    });
    for (const x of [-0.17, -0.05]) {
        const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.05, 20), darkMetal);
        knob.rotation.x = Math.PI / 2; knob.position.set(x, -0.06, 0.09); dcm.add(knob);
    }
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x66e0ff });
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.08), screenMat);
    scr.position.set(0.16, 0.02, 0.082); dcm.add(scr);
    const scrFrame = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.11, 0.02, 2, 0.01), darkMetal);
    scrFrame.position.set(0.16, 0.02, 0.074); dcm.add(scrFrame);
    for (const x of [-0.24, 0.24]) {   // conectores de água/oxigênio
        const conn = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.07, 16), x < 0 ? anodBlue : anodRed);
        conn.position.set(x, -0.16, 0.02); dcm.add(conn);
    }
    // mangueiras do peito até a mochila
    for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.24, 0.0, 0.5), new THREE.Vector3(s * 0.45, 0.05, 0.38), new THREE.Vector3(s * 0.56, 0.2, 0.05), new THREE.Vector3(s * 0.48, 0.45, -0.3)]);
        body.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.022, 8), rubber));
    }

    // mochila de suporte de vida (PLSS) + unidade de propulsão (SAFER) embaixo
    const pack = new THREE.Mesh(new RoundedBoxGeometry(1.0, 1.15, 0.46, 4, 0.09), shell);
    pack.position.set(0, 0.16, -0.58);
    body.add(pack);
    const packTop = new THREE.Mesh(new RoundedBoxGeometry(0.84, 0.2, 0.36, 3, 0.05), darkMetal);
    packTop.position.set(0, 0.78, -0.58);
    body.add(packTop);
    const safer = new THREE.Mesh(new RoundedBoxGeometry(0.98, 0.3, 0.5, 3, 0.06), shellPlain);
    safer.position.set(0, -0.53, -0.6);
    body.add(safer);
    for (const x of [-0.42, 0.42]) for (const y of [-0.47, -0.6]) {     // bocais de nitrogênio
        const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.06, 10), darkMetal);
        jet.rotation.z = Math.PI / 2; jet.position.set(x * 1.18, y, -0.6); body.add(jet);
    }
    for (let i = 0; i < 3; i++) {
        const vent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.02), darkMetal);
        vent.position.set(0, -0.15 + i * 0.07, -0.815);
        body.add(vent);
    }
    for (const s of [-1, 1]) {   // alças laterais
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 20, Math.PI), metal);
        handle.position.set(s * 0.51, 0.3, -0.58); handle.rotation.set(0, s * Math.PI / 2, Math.PI / 2);
        body.add(handle);
    }
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.55, 6), metal);
    antenna.position.set(0.34, 1.05, -0.62); antenna.rotation.z = -0.22;
    body.add(antenna);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.6, 0.4) }));
    tip.position.set(0.4, 1.31, -0.62);
    body.add(tip);

    // emblema no ombro (canvas)
    const patchTex = (() => {
        const [c, g] = canvas2d(256, 256);
        g.fillStyle = '#0b0b10'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ff5b1f'; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ff5b1f'; g.lineWidth = 26; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(84, 196); g.lineTo(84, 60); g.lineTo(140, 60); g.arc(140, 100, 40, -Math.PI / 2, Math.PI / 2); g.lineTo(108, 140); g.lineTo(168, 196); g.stroke();
        return tex(c, { srgb: true });
    })();

    // capacete: bolha transparente, viseira dourada, casca protetora, lanternas e câmera
    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.04);
    body.add(head);
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), bubbleMat);
    bubble.renderOrder = 2;
    head.add(bubble);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.39, 32, 24), new THREE.MeshStandardMaterial({ color: 0x101114, roughness: 0.6 }));
    head.add(inner);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.405, 48, 32, Math.PI / 2 - Math.PI * 0.41, Math.PI * 0.82, Math.PI * 0.1, Math.PI * 0.6), visorMat);
    head.add(visor);
    // casca (EVVA): cobre topo, laterais e nuca, aberta na frente
    const evva = new THREE.Mesh(new THREE.SphereGeometry(0.445, 48, 32, Math.PI / 2 + Math.PI * 0.4, Math.PI * 1.2, 0, Math.PI * 0.72), shellPlain);
    head.add(evva);
    const brow = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.025, 10, 48, Math.PI * 0.82), shellPlain);
    brow.rotation.set(-0.6, 0, Math.PI * 0.09); brow.position.y = 0.02;
    head.add(brow);
    const lensMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.0, 2.6) });
    for (const s of [-1, 1]) {
        const housing = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.16, 0.2, 2, 0.025), shellPlain);
        housing.position.set(s * 0.43, 0.13, 0.08); head.add(housing);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 20), darkMetal);
        lamp.rotation.x = Math.PI / 2; lamp.position.set(s * 0.43, 0.15, 0.2); head.add(lamp);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.038, 20), lensMat);
        lens.position.set(s * 0.43, 0.15, 0.241); head.add(lens);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff1d0, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: lowEnd ? 0.8 : 0.45 }));
        glow.scale.setScalar(0.45); glow.position.set(s * 0.43, 0.15, 0.27); head.add(glow);
        if (s > 0) {   // câmera de capacete
            const cam = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.09, 16), darkMetal);
            cam.rotation.x = Math.PI / 2; cam.position.set(s * 0.43, 0.04, 0.19); head.add(cam);
            const lensC = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshStandardMaterial({ color: 0x0a1a2a, roughness: 0.05, metalness: 1 }));
            lensC.position.set(s * 0.43, 0.04, 0.236); head.add(lensC);
        }
    }

    // braços: rolamento do ombro, braço com sanfona no cotovelo, antebraço, anel do pulso colorido e luva
    function makeArm(side) {
        const shoulder = new THREE.Group();
        shoulder.position.set(side * 0.6, 0.36, 0);
        shoulder.add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 16), fabric));
        const bearing = ringAt(0.19, 0.032, metal); bearing.rotation.z = Math.PI / 2; bearing.position.x = side * 0.02; shoulder.add(bearing);
        const upper = new THREE.Mesh(limb(0.175, 0.15, 0.6, [[0.12, 0.14, 2, 0.016], [0.86, 0.16, 3, 0.02]]), fabric);
        upper.position.y = -0.04; shoulder.add(upper);
        const band = ringAt(0.17, 0.03, orange); band.position.y = -0.24; shoulder.add(band);
        if (side < 0) {
            const patch = new THREE.Mesh(new THREE.CircleGeometry(0.1, 32), new THREE.MeshStandardMaterial({ map: patchTex, roughness: 0.8 }));
            patch.position.set(side * 0.172, -0.14, 0.02); patch.rotation.y = side * Math.PI / 2;
            shoulder.add(patch);
        }
        const elbow = new THREE.Group(); elbow.position.y = -0.62; shoulder.add(elbow);
        elbow.add(new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), fabric));
        const fore = new THREE.Mesh(limb(0.15, 0.125, 0.48, [[0.1, 0.14, 2, 0.014]]), fabric); fore.position.y = -0.02; elbow.add(fore);
        const wrist = ringAt(0.13, 0.034, side < 0 ? anodRed : anodBlue); wrist.position.y = -0.5; elbow.add(wrist);
        const wrist2 = ringAt(0.128, 0.022, metal); wrist2.position.y = -0.545; elbow.add(wrist2);
        if (side < 0) {   // livreto de checklist no punho esquerdo
            const book = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.12, 0.05, 2, 0.01), shellPlain);
            book.position.set(0, -0.36, 0.14); book.rotation.x = 0.1; elbow.add(book);
        }
        const hand = new THREE.Group(); hand.position.y = -0.6; elbow.add(hand);
        const cuff = new THREE.Mesh(limb(0.13, 0.115, 0.1), glove); cuff.position.y = 0.04; hand.add(cuff);
        const palm = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.2, 0.11, 3, 0.045), glove);
        palm.position.y = -0.1; hand.add(palm);
        const palmGrip = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.16, 0.02, 2, 0.008), grip);
        palmGrip.position.set(0, -0.11, -0.05); hand.add(palmGrip);
        const fingerGeo1 = new THREE.CapsuleGeometry(0.024, 0.06, 4, 10), fingerGeo2 = new THREE.CapsuleGeometry(0.022, 0.05, 4, 10);
        for (let i = 0; i < 4; i++) {
            const f = new THREE.Group();
            f.position.set(-0.066 + i * 0.044, -0.2, 0); f.rotation.x = -0.35 - i * 0.05;
            const a = new THREE.Mesh(fingerGeo1, glove); a.position.y = -0.04; f.add(a);
            const j = new THREE.Group(); j.position.y = -0.085; j.rotation.x = -0.6; f.add(j);
            const b = new THREE.Mesh(fingerGeo2, glove); b.position.y = -0.035; j.add(b);
            hand.add(f);
        }
        const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.08, 4, 10), glove); thumb.position.set(side * -0.11, -0.1, -0.03); thumb.rotation.set(-0.3, 0, side * -0.75); hand.add(thumb);
        body.add(shoulder);
        return { shoulder, elbow, hand };
    }
    const armL = makeArm(-1), armR = makeArm(1);

    // pernas: coxa com rolamento do quadril, sanfona no joelho, faixa de comandante numa perna só, bota
    function makeLeg(side) {
        const hip = new THREE.Group(); hip.position.set(side * 0.24, -0.62, 0);
        hip.add(ringAt(0.205, 0.03, metal));
        const thigh = new THREE.Mesh(limb(0.22, 0.185, 0.66, [[0.85, 0.2, 3, 0.022]]), fabric); thigh.position.y = -0.02; hip.add(thigh);
        if (side > 0) for (const y of [-0.2, -0.3]) { const st = ringAt(0.214 - (-y) * 0.04, 0.012, orange); st.position.y = y; hip.add(st); }
        const knee = new THREE.Group(); knee.position.y = -0.68; hip.add(knee);
        knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 14), fabric));
        const pad = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), shellPlain);
        pad.rotation.x = Math.PI / 2; pad.position.z = 0.12; knee.add(pad);
        const shin = new THREE.Mesh(limb(0.18, 0.15, 0.56, [[0.1, 0.16, 2, 0.016]]), fabricDirty); shin.position.y = -0.02; knee.add(shin);
        const ankle = ringAt(0.155, 0.026, metal); ankle.position.y = -0.58; knee.add(ankle);
        const boot = new THREE.Group(); boot.position.y = -0.7; knee.add(boot);
        const upperBoot = new THREE.Mesh(limb(0.16, 0.17, 0.16), glove); upperBoot.position.y = 0.1; boot.add(upperBoot);
        const foot = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.2, 0.46, 3, 0.08), glove);
        foot.position.set(0, -0.04, 0.07); boot.add(foot);
        const sole = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.06, 0.48, 2, 0.025), rubber);
        sole.position.set(0, -0.16, 0.07); boot.add(sole);
        const strap = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.04, 0.2, 2, 0.015), darkMetal);
        strap.position.set(0, 0.02, 0.06); boot.add(strap);
        body.add(hip);
        return { hip, knee };
    }
    const legL = makeLeg(-1), legR = makeLeg(1);
    shadowAll(astro);
    bubble.castShadow = false;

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
    const tStart = new THREE.Vector3();
    function updateTether(t) {
        tStart.set(-0.45, -0.3, -0.2);
        body.localToWorld(tStart);
        tetherPts.forEach((p, i) => {
            const k = i / (tetherPts.length - 1);
            p.set(lerp(tStart.x, -5, k) + Math.sin(t * 0.6 + k * 4) * 0.35 * k, lerp(tStart.y, 7, k * k) + Math.sin(t * 0.8 + k * 5) * 0.4 * k, lerp(tStart.z, -16, k));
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

    let W = 1, H = 1, portrait = false, fx = null;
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
        fx?.setSize(W, H);
    }
    new ResizeObserver(layout).observe(canvas);
    layout();
    updateTether(0);
    renderer.compile(scene, camera);
    renderer.render(scene, camera);
    if (!lowEnd) makeBloom(renderer, scene, camera, { strength: 0.4, radius: 0.5, threshold: 1.6 })
        .then(b => { if (gov.level < 1) { fx = b; layout(); } })
        .catch(err => console.warn('[3D] astronauta sem bloom:', err));
    let shadowsOK = !lowEnd;
    const gov = makeGovernor(level => {
        if (level === 1) { fx = null; renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); layout(); }
        if (level === 2) {
            shadowsOK = false; renderer.shadowMap.enabled = false; sun.castShadow = false;
            scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.needsUpdate = true; }); });
        }
    });

    const clock = new THREE.Clock();
    let raf = 0, active = false, t = 0, waveAuto = 4;
    function frame() {
        raf = requestAnimationFrame(frame);
        const rawDt = clock.getDelta();
        gov.tick(rawDt);
        const dt = Math.min(rawDt, 0.05);
        t += reduced ? dt * 0.3 : dt;

        // flutuação
        look.lerp(pointer, Math.min(1, dt * 3));
        astro.position.set(Math.sin(t * 0.31) * 0.12, Math.sin(t * 0.47) * 0.16, 0);
        astro.rotation.set(0.12 + Math.sin(t * 0.23) * 0.06 - look.y * 0.12, -0.4 + look.x * 0.5 + Math.sin(t * 0.17) * 0.1, 0.16 + Math.sin(t * 0.29) * 0.06);
        head.rotation.set(-look.y * 0.3, look.x * 0.4, 0);

        // aceno automático de tempos em tempos, ou quando clicam
        waveAuto -= dt;
        if (waveAuto <= 0 && !reduced) { if (wave <= 0) wave = 1; waveAuto = 9 + Math.random() * 5; }
        if (wave > 0) wave = Math.max(0, wave - dt / 2.8);
        const wv = wave > 0 ? Math.sin(Math.min(1, (1 - wave) * 4) * Math.PI / 2) * Math.min(1, wave * 5) : 0;

        // braço esquerdo relaxado; direito acena
        armL.shoulder.rotation.set(-0.25 + Math.sin(t * 0.5) * 0.06, 0, -0.62 - Math.sin(t * 0.4) * 0.06);
        armL.elbow.rotation.set(-0.95, 0, 0.15);
        armL.hand.rotation.set(0.2, 0, 0);
        armR.shoulder.rotation.set(lerp(-0.1, -0.35, wv), 0, lerp(0.6 + Math.sin(t * 0.45) * 0.06, 2.75, wv));
        armR.elbow.rotation.set(lerp(-0.8, -0.25, wv), 0, lerp(-0.1, 0.45 + Math.sin(t * 9) * 0.45, wv));
        armR.hand.rotation.set(0, lerp(0, -0.4, wv), 0);
        legL.hip.rotation.set(-0.55 + Math.sin(t * 0.37) * 0.07, 0, -0.12);
        legL.knee.rotation.set(1.0 + Math.sin(t * 0.37) * 0.1, 0, 0);
        legR.hip.rotation.set(0.08 + Math.sin(t * 0.41 + 1) * 0.07, 0, 0.1);
        legR.knee.rotation.set(0.5, 0, 0);

        earthMesh.rotation.y += dt * 0.006;
        clouds.rotation.y += dt * 0.0075;
        sunView.value.copy(sunDir).transformDirection(camera.matrixWorldInverse);
        screenMat.color.setHSL(0.53, 0.9, 0.55 + Math.sin(t * 3) * 0.1);
        tip.visible = Math.sin(t * 3.4) > 0.2;
        astro.updateMatrixWorld(true);
        updateTether(t);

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

    return { setActive, wave() { if (wave <= 0) wave = 1; } };
}
