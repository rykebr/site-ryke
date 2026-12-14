/* =========================================================
   Prévia do Snake 3D (Three.js)
   A cobra segue o ponteiro (ou o dedo). Sem ninguém guiando,
   ela vai sozinha atrás das maçãs.
   ========================================================= */
import * as THREE from 'three';

export function initSnake(canvas, { reduced, mobile, onScore }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !mobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const BG = new THREE.Color('#0b1e12');
    const scene = new THREE.Scene();
    scene.background = BG;
    scene.fog = new THREE.Fog(BG, 17, 30);

    const camera = new THREE.PerspectiveCamera(42, 4 / 3, 0.1, 80);
    camera.position.set(0, 13.5, 10.5);
    camera.lookAt(0, 0, 0.6);

    /* ---------- Luz ---------- */
    scene.add(new THREE.HemisphereLight(0xe8ffe0, 0x10301a, 1.5));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
    sun.position.set(6, 12, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 10, bottom: -10, near: 1, far: 40 });
    sun.shadow.radius = 4;
    scene.add(sun);

    /* ---------- Chão (grama quadriculada, só shader) ---------- */
    const groundMat = new THREE.ShaderMaterial({
        uniforms: { uBg: { value: BG }, uTime: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: /* glsl */`
            uniform vec3 uBg; varying vec2 vP;
            float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            void main(){
                vec2 c = floor(vP / 1.2);
                float chk = mod(c.x + c.y, 2.);
                vec3 a = vec3(.30, .62, .22), b = vec3(.25, .55, .19);
                vec3 col = mix(a, b, chk);
                col *= .92 + h(c) * .12;
                float d = length(vP * vec2(.09, .12));
                col = mix(col, uBg, smoothstep(.55, 1.05, d));
                gl_FragColor = vec4(col, 1.);
                #include <colorspace_fragment>
            }`,
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), groundMat);
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.28 }));
    shadowCatcher.rotation.x = -Math.PI / 2;
    shadowCatcher.position.y = 0.01;
    shadowCatcher.receiveShadow = true;
    scene.add(shadowCatcher);

    /* ---------- Árvores e pedras na borda ---------- */
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 0.9 });
    const leafMats = [0x2f8f3a, 0x3fa44a, 0x267a31].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true }));
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a8f86, roughness: 1, flatShading: true });
    const deco = new THREE.Group();
    scene.add(deco);
    function tree(x, z, s) {
        const g = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.8, 6), trunkMat);
        trunk.position.y = 0.4;
        const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 0), leafMats[(Math.random() * 3) | 0]);
        crown.position.y = 1.35;
        crown.scale.y = 1.15;
        const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), leafMats[(Math.random() * 3) | 0]);
        crown2.position.set(0.3, 1.95, 0.1);
        [trunk, crown, crown2].forEach(m => { m.castShadow = true; g.add(m); });
        g.position.set(x, 0, z);
        g.scale.setScalar(s);
        g.rotation.y = Math.random() * 6;
        deco.add(g);
    }
    function rock(x, z, s) {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), rockMat);
        m.position.set(x, 0.15 * s, z);
        m.scale.set(s, s * 0.6, s);
        m.rotation.set(Math.random(), Math.random() * 6, 0);
        m.castShadow = true;
        deco.add(m);
    }

    /* ---------- Cobra ---------- */
    const MAX = 140;
    const SEG_R = 0.42;
    const SPACING = 0.36;
    const bodyGeo = new THREE.SphereGeometry(SEG_R, 22, 16);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.05 });
    const body = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX);
    body.castShadow = true;
    body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(body);
    const cA = new THREE.Color('#7be04a'), cB = new THREE.Color('#2e9e3a'), cC = new THREE.Color('#c8f56a');
    const tmpC = new THREE.Color();
    for (let i = 0; i < MAX; i++) {
        const stripe = (i % 6) < 2;
        tmpC.copy(cA).lerp(cB, Math.min(1, i / 40));
        if (stripe) tmpC.lerp(cC, 0.45);
        body.setColorAt(i, tmpC);
    }

    // Cabeça com olhos e língua
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.52, 26, 18), new THREE.MeshStandardMaterial({ color: '#86e852', roughness: 0.35 }));
    skull.scale.set(1, 0.82, 1.18);
    skull.castShadow = true;
    head.add(skull);
    const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
    const eyeB = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1 });
    [-1, 1].forEach(s => {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), eyeW);
        e.position.set(0.24 * s, 0.25, 0.26);
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), eyeB);
        p.position.set(0.26 * s, 0.29, 0.36);
        head.add(e, p);
    });
    const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.4), new THREE.MeshStandardMaterial({ color: 0xe0304a }));
    tongue.position.set(0, -0.05, 0.6);
    head.add(tongue);
    scene.add(head);

    /* ---------- Maçã ---------- */
    const apple = new THREE.Group();
    const appleBody = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 18), new THREE.MeshStandardMaterial({ color: '#e5322d', roughness: 0.3, emissive: '#400', emissiveIntensity: 0.4 }));
    appleBody.scale.y = 0.92;
    appleBody.castShadow = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 6), trunkMat);
    stem.position.y = 0.42;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 6), leafMats[1]);
    leaf.scale.set(1.3, 0.3, 0.6);
    leaf.position.set(0.14, 0.46, 0);
    leaf.rotation.z = -0.5;
    apple.add(appleBody, stem, leaf);
    scene.add(apple);
    const ringGlow = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 40), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.5, depthWrite: false }));
    ringGlow.rotation.x = -Math.PI / 2;
    ringGlow.position.y = 0.03;
    scene.add(ringGlow);

    /* ---------- Faíscas ao comer ---------- */
    const SPARK = 40;
    const sparkPos = new Float32Array(SPARK * 3);
    const sparkVel = Array.from({ length: SPARK }, () => new THREE.Vector3());
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    const sparkMat = new THREE.PointsMaterial({ color: 0xffd86b, size: 0.16, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparks);
    let sparkLife = 0;
    function burst(at) {
        for (let i = 0; i < SPARK; i++) {
            sparkPos[i * 3] = at.x; sparkPos[i * 3 + 1] = 0.4; sparkPos[i * 3 + 2] = at.z;
            sparkVel[i].set((Math.random() - 0.5) * 6, Math.random() * 5 + 1.5, (Math.random() - 0.5) * 6);
        }
        sparkGeo.attributes.position.needsUpdate = true;
        sparkLife = 1;
    }

    /* ---------- Estado ---------- */
    let bounds = { x: 7, z: 5 };
    const headPos = new THREE.Vector3(0, 0, 0);
    let heading = 0;                     // ângulo no plano XZ
    let length = 10;
    let score = 0;
    const trail = [];                    // posições passadas da cabeça
    for (let i = 0; i < 200; i++) trail.push(new THREE.Vector3(0, 0, i * 0.05));
    const target = new THREE.Vector3();
    let userUntil = 0;
    let appleSpawn = 1;

    function placeApple() {
        let x, z, tries = 0;
        do {
            x = (Math.random() * 2 - 1) * (bounds.x - 0.8);
            z = (Math.random() * 2 - 1) * (bounds.z - 0.8);
            tries++;
        } while (tries < 20 && Math.hypot(x - headPos.x, z - headPos.z) < 3.5);
        apple.position.set(x, 0.4, z);
        ringGlow.position.x = x; ringGlow.position.z = z;
        appleSpawn = 0;
    }

    function layoutDeco() {
        deco.clear();
        const bx = bounds.x + 1.6, bz = bounds.z + 1.4;
        for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + Math.random() * 0.2;
            const r = 1 + Math.random() * 0.25;
            const x = Math.cos(a) * bx * r, z = Math.sin(a) * bz * r;
            if (Math.random() < 0.7) tree(x, z, 0.8 + Math.random() * 0.6); else rock(x, z, 0.8 + Math.random() * 0.8);
        }
    }

    /* ---------- Ponteiro → ponto no chão ---------- */
    const ray = new THREE.Raycaster();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2();
    function aim(e) {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        ray.setFromCamera(ndc, camera);
        const p = new THREE.Vector3();
        if (ray.ray.intersectPlane(plane, p)) {
            target.set(THREE.MathUtils.clamp(p.x, -bounds.x, bounds.x), 0, THREE.MathUtils.clamp(p.z, -bounds.z, bounds.z));
            userUntil = performance.now() + 2500;
        }
    }
    canvas.addEventListener('pointermove', aim);
    canvas.addEventListener('pointerdown', aim);

    /* ---------- Layout ---------- */
    function layout() {
        const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        if (camera.aspect < 1.1) { camera.position.set(0, 16, 9); camera.fov = 46; }
        else { camera.position.set(0, 13.5, 10.5); camera.fov = 42; }
        camera.lookAt(0, 0, 0.6);
        camera.updateProjectionMatrix();
        // área jogável = o que cabe na tela
        const hz = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.length() * 0.62;
        bounds = { x: Math.max(3.5, hz * camera.aspect * 0.95), z: Math.max(3.5, hz * 0.78) };
        layoutDeco();
        placeApple();
    }
    const ro = new ResizeObserver(layout);
    ro.observe(canvas);

    /* ---------- Loop ---------- */
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const segP = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const clock = new THREE.Clock();
    let active = false, raf = 0, t = 0;

    function step(dt) {
        t += dt;
        // alvo: ponteiro (se recente) ou a maçã
        if (performance.now() > userUntil) target.copy(apple.position).setY(0);

        const speed = 4.6 + Math.min(score, 20) * 0.08;
        const want = Math.atan2(target.x - headPos.x, target.z - headPos.z);
        let diff = want - heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        const dist = Math.hypot(target.x - headPos.x, target.z - headPos.z);
        const turn = 4.2 * dt;
        if (dist > 0.3) heading += THREE.MathUtils.clamp(diff, -turn, turn);
        else heading += turn * 0.6; // circula em volta do ponteiro parado
        // um leve serpentear
        const wig = reduced ? 0 : Math.sin(t * 7) * 0.35 * dt * 6;
        headPos.x += Math.sin(heading + wig * 0.15) * speed * dt;
        headPos.z += Math.cos(heading + wig * 0.15) * speed * dt;
        headPos.x = THREE.MathUtils.clamp(headPos.x, -bounds.x - 0.5, bounds.x + 0.5);
        headPos.z = THREE.MathUtils.clamp(headPos.z, -bounds.z - 0.5, bounds.z + 0.5);

        if (trail[0].distanceToSquared(headPos) > 0.0025) {
            trail.unshift(headPos.clone());
            if (trail.length > 1200) trail.length = 1200;
        }

        // segmentos ao longo do rastro, com espaçamento fixo
        let acc = 0, ti = 0;
        const segs = Math.min(MAX, Math.floor(length));
        for (let s = 0; s < segs; s++) {
            const want = (s + 1) * SPACING;
            while (ti < trail.length - 1 && acc + trail[ti].distanceTo(trail[ti + 1]) < want) {
                acc += trail[ti].distanceTo(trail[ti + 1]);
                ti++;
            }
            const a = trail[ti], b = trail[Math.min(ti + 1, trail.length - 1)];
            const seg = a.distanceTo(b) || 1;
            const f = Math.min(1, (want - acc) / seg);
            const px = a.x + (b.x - a.x) * f, pz = a.z + (b.z - a.z) * f;
            const taper = 1 - Math.pow(s / Math.max(segs, 1), 2.2) * 0.62;
            const breathe = 1 + Math.sin(t * 6 - s * 0.5) * 0.04;
            sc.setScalar(taper * breathe);
            segP.set(px, SEG_R * taper * 0.95, pz);
            m4.compose(segP, q.identity(), sc);
            body.setMatrixAt(s, m4);
        }
        body.count = segs;
        body.instanceMatrix.needsUpdate = true;

        head.position.set(headPos.x, 0.45, headPos.z);
        head.quaternion.setFromAxisAngle(up, heading);
        head.rotateZ(Math.sin(t * 7) * 0.08);
        tongue.scale.z = (Math.sin(t * 14) > 0.6) ? 1 : 0.2;

        // maçã
        appleSpawn = Math.min(1, appleSpawn + dt * 2.5);
        const pop = 1 - Math.pow(1 - appleSpawn, 3) + Math.sin(appleSpawn * Math.PI) * 0.25;
        apple.scale.setScalar(pop);
        apple.position.y = 0.42 + Math.sin(t * 3) * 0.08;
        apple.rotation.y += dt * 1.2;
        ringGlow.scale.setScalar(1 + Math.sin(t * 4) * 0.12);
        ringGlow.material.opacity = 0.35 + Math.sin(t * 4) * 0.15;

        if (Math.hypot(apple.position.x - headPos.x, apple.position.z - headPos.z) < 0.78) {
            score++;
            length = Math.min(MAX - 1, length + 3);
            onScore?.(score);
            burst(apple.position);
            placeApple();
        }

        // faíscas
        if (sparkLife > 0) {
            sparkLife = Math.max(0, sparkLife - dt * 1.4);
            for (let i = 0; i < SPARK; i++) {
                sparkVel[i].y -= 9 * dt;
                sparkPos[i * 3] += sparkVel[i].x * dt;
                sparkPos[i * 3 + 1] = Math.max(0.05, sparkPos[i * 3 + 1] + sparkVel[i].y * dt);
                sparkPos[i * 3 + 2] += sparkVel[i].z * dt;
            }
            sparkGeo.attributes.position.needsUpdate = true;
            sparkMat.opacity = sparkLife;
        }
    }

    function frame() {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.05);
        step(dt);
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

    layout();
    // aquece o rastro para a cobra já começar esticada
    for (let i = 0; i < 90; i++) step(1 / 60);
    score = 0; length = 10; onScore?.(0); sparkLife = 0; sparkMat.opacity = 0;
    renderer.render(scene, camera);
    return { setActive };
}
