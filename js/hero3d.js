/* =========================================================
   Galáxia de projetos (Three.js)
   - núcleo de energia com ruído no vertex shader
   - anel de telas curvas com screenshots reais dos projetos
   - cinturão de partículas e campo de estrelas
   Arraste para girar, passe o mouse para destacar, clique para abrir.
   ========================================================= */
import * as THREE from 'three';

const NOISE = /* glsl */`
vec3 mod289(vec3 x){return x-floor(x*(1./289.))*289.;}
vec4 mod289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 permute(vec4 x){return mod289(((x*34.)+1.)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
  float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
  vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
  return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const PALETTE = {
    dark:  { a: '#ff5b1f', b: '#8b6cff', c: '#ffd29a', star: '#ffffff', blend: THREE.AdditiveBlending, starOp: 0.9 },
    light: { a: '#f04a0c', b: '#6a4cff', c: '#c26a1a', star: '#3a3550', blend: THREE.NormalBlending, starOp: 0.55 },
};

export function initHero(canvas, { projects, onPick, onHover, reduced, theme, mobile }) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    const camBase = new THREE.Vector3(0, 2.4, 19);

    const world = new THREE.Group();          // posição na tela (direita no desktop)
    const tilt = new THREE.Group();           // inclinação do sistema
    const ring = new THREE.Group();           // gira com arraste
    scene.add(world);
    world.add(tilt);
    tilt.add(ring);
    tilt.rotation.set(0.32, 0, -0.14);

    let pal = PALETTE[theme] || PALETTE.dark;
    const uniformsShared = {
        uTime: { value: 0 },
        uColA: { value: new THREE.Color(pal.a) },
        uColB: { value: new THREE.Color(pal.b) },
        uColC: { value: new THREE.Color(pal.c) },
        uIntro: { value: 0 },
    };

    /* ---------- Núcleo ---------- */
    const coreMat = new THREE.ShaderMaterial({
        uniforms: { ...uniformsShared, uPulse: { value: 0 } },
        vertexShader: NOISE + /* glsl */`
            uniform float uTime; uniform float uPulse; uniform float uIntro;
            varying vec3 vN; varying vec3 vView; varying float vNoise;
            void main(){
                float n = snoise(normal * 1.6 + vec3(uTime * .35));
                float n2 = snoise(normal * 4.0 - vec3(uTime * .5)) * .25;
                vNoise = n + n2;
                vec3 p = position * (1. + (n * .16 + n2 * .1) * (1. + uPulse)) * uIntro;
                vec4 mv = modelViewMatrix * vec4(p, 1.);
                vN = normalize(normalMatrix * normal);
                vView = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: /* glsl */`
            uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uColC; uniform float uTime;
            varying vec3 vN; varying vec3 vView; varying float vNoise;
            void main(){
                float fr = pow(1. - max(dot(vN, vView), 0.), 2.2);
                vec3 col = mix(uColA, uColB, smoothstep(-.6, .7, vNoise + vN.y * .4));
                col = mix(col * .42, uColC, smoothstep(.55, 1.2, vNoise) * .6);
                col += fr * mix(uColB, uColC, .5) * 1.4;
                gl_FragColor = vec4(col, 1.);
                #include <colorspace_fragment>
            }`,
    });
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, mobile ? 24 : 48), coreMat);
    tilt.add(core);

    // Halo do núcleo (sprite com gradiente radial)
    const haloMat = new THREE.ShaderMaterial({
        uniforms: uniformsShared,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: `uniform vec3 uColA; uniform vec3 uColB; uniform float uIntro; varying vec2 vUv;
            void main(){ float d = length(vUv - .5) * 2.; float a = pow(max(1. - d, 0.), 2.6) * .55 * uIntro;
            gl_FragColor = vec4(mix(uColA, uColB, d), a); }`,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), haloMat);
    scene.add(halo);

    /* ---------- Órbitas finas ---------- */
    const orbitMat = new THREE.LineBasicMaterial({ color: pal.c, transparent: true, opacity: 0.18 });
    function orbit(r, rx, rz) {
        const pts = [];
        for (let i = 0; i <= 160; i++) { const a = (i / 160) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r)); }
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), orbitMat);
        l.rotation.set(rx, 0, rz);
        tilt.add(l);
        return l;
    }
    const orbits = [orbit(2.6, 0.5, 0.3), orbit(3.1, -0.7, -0.2), orbit(8.6, 0, 0)];

    /* ---------- Telas dos projetos ---------- */
    const R = 6.2;
    const PW = 2.9, PH = 1.82;
    const loader = new THREE.TextureLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const panels = [];
    const N = projects.length;

    const panelVS = /* glsl */`
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main(){
            vUv = uv;
            vec4 mv = modelViewMatrix * vec4(position, 1.);
            vN = normalize(normalMatrix * normal);
            vView = normalize(-mv.xyz);
            gl_Position = projectionMatrix * mv;
        }`;
    const panelFS = /* glsl */`
        uniform sampler2D map; uniform float uReady; uniform float uHover; uniform vec3 uColor; uniform float uIntro; uniform float uTime; uniform vec2 uSize;
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
        void main(){
            vec2 p = (vUv - .5) * uSize;
            float d = sdRound(p, uSize * .5, .12);
            if (d > 0.) discard;
            vec3 tex = texture2D(map, vUv).rgb;
            vec3 base = mix(vec3(.08, .08, .11), tex, uReady);
            float facing = gl_FrontFacing ? 1. : .0;
            // verso: escuro e translúcido
            vec3 col = mix(base * .18 + uColor * .08, base, facing);
            // brilho de varredura
            float sweep = smoothstep(.06, 0., abs(fract(vUv.x * .5 - uTime * .08) - .5 - (vUv.y - .5) * .3));
            col += sweep * .05 * facing;
            // borda com a cor do projeto
            float edge = smoothstep(-.035, 0., d);
            col = mix(col, uColor * 1.6, edge * (.35 + uHover * .65));
            col *= .78 + uHover * .32;
            float fr = pow(1. - abs(dot(vN, vView)), 3.);
            col += uColor * fr * .25;
            gl_FragColor = vec4(col, uIntro * mix(.55, 1., facing));
            #include <colorspace_fragment>
        }`;

    projects.forEach((p, i) => {
        const theta = (i / N) * Math.PI * 2;
        const seg = 28;
        const geo = new THREE.PlaneGeometry(PW, PH, seg, 1);
        const pos = geo.attributes.position;
        // dobra a tela sobre o cilindro do anel
        for (let k = 0; k < pos.count; k++) {
            const x = pos.getX(k);
            const a = theta + x / R;
            pos.setXYZ(k, Math.sin(a) * R, pos.getY(k), Math.cos(a) * R);
        }
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        const mat = new THREE.ShaderMaterial({
            uniforms: {
                map: { value: null }, uReady: { value: 0 }, uHover: { value: 0 },
                uColor: { value: new THREE.Color(p.color || '#ff5b1f') },
                uIntro: { value: 0 }, uTime: uniformsShared.uTime, uSize: { value: new THREE.Vector2(PW, PH) },
            },
            vertexShader: panelVS, fragmentShader: panelFS,
            side: THREE.DoubleSide, transparent: true,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { project: p, theta, hover: 0, bob: Math.random() * Math.PI * 2 };
        ring.add(mesh);
        panels.push(mesh);
        loader.load(p.shot, tex => {
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = Math.min(8, maxAniso);
            tex.generateMipmaps = true;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            mat.uniforms.map.value = tex;
            mat.uniforms.uReady.value = 1;
        });
    });

    /* ---------- Cinturão de partículas ---------- */
    function makePoints(count, fill, size, extra = {}) {
        const pos = new Float32Array(count * 3);
        const seed = new Float32Array(count);
        for (let i = 0; i < count; i++) { fill(pos, i * 3); seed[i] = Math.random(); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
        const m = new THREE.ShaderMaterial({
            uniforms: { ...uniformsShared, uSize: { value: size * renderer.getPixelRatio() }, uOp: { value: 1 }, uStar: { value: new THREE.Color(pal.star) }, ...extra },
            transparent: true, depthWrite: false, blending: pal.blend,
            vertexShader: /* glsl */`
                uniform float uTime; uniform float uSize; uniform float uIntro; attribute float aSeed; varying float vSeed; varying float vTw;
                void main(){
                    vSeed = aSeed;
                    vec3 p = position;
                    float ang = uTime * (.02 + aSeed * .05);
                    float c = cos(ang), s = sin(ang);
                    p.xz = mat2(c, -s, s, c) * p.xz;
                    vec4 mv = modelViewMatrix * vec4(p, 1.);
                    vTw = .55 + .45 * sin(uTime * (1. + aSeed * 3.) + aSeed * 40.);
                    gl_PointSize = uSize * (.4 + aSeed) * (12. / -mv.z) * uIntro;
                    gl_Position = projectionMatrix * mv;
                }`,
            fragmentShader: /* glsl */`
                uniform vec3 uColA; uniform vec3 uColB; uniform vec3 uStar; uniform float uOp; uniform float uMix; varying float vSeed; varying float vTw;
                void main(){
                    float d = length(gl_PointCoord - .5);
                    if (d > .5) discard;
                    float a = smoothstep(.5, 0., d);
                    vec3 col = mix(mix(uColA, uColB, vSeed), uStar, uMix);
                    gl_FragColor = vec4(col, a * vTw * uOp);
                }`,
        });
        m.uniforms.uMix = { value: extra.uMix ? extra.uMix.value : 0 };
        const pts = new THREE.Points(g, m);
        return pts;
    }
    const belt = makePoints(mobile ? 1400 : 2600, (a, o) => {
        const r = 7.3 + Math.pow(Math.random(), 1.6) * 2.6 * (Math.random() < .5 ? -0.35 : 1);
        const t = Math.random() * Math.PI * 2;
        a[o] = Math.cos(t) * r; a[o + 1] = (Math.random() - .5) * 0.5 * (1 + Math.random()); a[o + 2] = Math.sin(t) * r;
    }, 3.2);
    tilt.add(belt);
    const stars = makePoints(mobile ? 700 : 1400, (a, o) => {
        const r = 18 + Math.random() * 40;
        const t = Math.random() * Math.PI * 2, f = Math.acos(2 * Math.random() - 1);
        a[o] = r * Math.sin(f) * Math.cos(t); a[o + 1] = r * Math.cos(f) * .6; a[o + 2] = r * Math.sin(f) * Math.sin(t) - 10;
    }, 5.5, { uMix: { value: 0.85 } });
    stars.material.uniforms.uOp.value = pal.starOp;
    scene.add(stars);

    /* ---------- Layout ---------- */
    let W = 1, H = 1;
    function layout() {
        W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
        renderer.setSize(W, H, false);
        camera.aspect = W / H;
        const asp = camera.aspect;
        if (asp > 1.15) {            // desktop: galáxia à direita do texto
            world.position.set(Math.min(6.6, 2.8 + asp * 2.0), 0.2, 0);
            world.scale.setScalar(1);
            camera.fov = 38;
        } else if (asp > 0.8) {      // tablet
            world.position.set(2.5, 1.2, 0);
            world.scale.setScalar(0.85);
            camera.fov = 44;
        } else {                     // celular em pé: galáxia no alto
            world.position.set(0, 6.4, 0);
            world.scale.setScalar(0.6);
            camera.fov = 52;
        }
        camera.updateProjectionMatrix();
        halo.position.copy(world.position);
        render();
    }
    const ro = new ResizeObserver(layout);
    ro.observe(canvas);

    /* ---------- Interação ---------- */
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2(9, 9);
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    let dragging = false, downX = 0, downY = 0, lastX = 0, moved = 0;
    let vel = 0;
    let hovered = null;
    let pointerInside = false;

    canvas.addEventListener('pointerdown', e => {
        dragging = true; moved = 0;
        downX = lastX = e.clientX; downY = e.clientY;
        canvas.classList.add('dragging');
        canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
        const r = canvas.getBoundingClientRect();
        pointerInside = true;
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
        pointer.tx = ndc.x; pointer.ty = ndc.y;
        if (dragging) {
            const dx = e.clientX - lastX;
            lastX = e.clientX;
            moved += Math.abs(dx) + Math.abs(e.clientY - downY) * 0.2;
            ring.rotation.y += dx * 0.006;
            vel = dx * 0.006;
        }
        lastClient = { x: e.clientX - r.left, y: e.clientY - r.top };
    });
    let lastClient = { x: 0, y: 0 };
    const endDrag = e => {
        if (!dragging) return;
        dragging = false;
        canvas.classList.remove('dragging');
        if (moved < 8 && e.type === 'pointerup') {
            // toque/clique: confere o que está sob o ponteiro agora (no celular não há "hover")
            const r = canvas.getBoundingClientRect();
            ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
            const h = panelAt();
            if (h) onPick?.(h.userData.project.id);
        }
        if (e.pointerType !== 'mouse') { pointerInside = false; ndc.set(9, 9); pointer.tx = 0; pointer.ty = 0; }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('pointerleave', () => { pointerInside = false; ndc.set(9, 9); pointer.tx = 0; pointer.ty = 0; });

    function panelAt() {
        raycaster.setFromCamera(ndc, camera);
        const hit = raycaster.intersectObjects(panels, false)[0];
        // só a face da frente conta
        if (hit && hit.face) {
            const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
            if (n.dot(raycaster.ray.direction) < 0) return hit.object;
        }
        return null;
    }
    function pick() {
        if (!pointerInside || dragging) {
            if (hovered && !pointerInside) { hovered = null; canvas.classList.remove('pointing'); onHover?.(null); }
            return;
        }
        const h = panelAt();
        if (h !== hovered) {
            hovered = h;
            canvas.classList.toggle('pointing', !!h);
        }
        if (h) onHover?.(h.userData.project, lastClient.x, lastClient.y);
        else onHover?.(null);
    }

    /* ---------- Loop ---------- */
    const clock = new THREE.Clock();
    let active = false, raf = 0, introT = 0;
    const ease = t => 1 - Math.pow(1 - t, 4);

    function frame() {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = uniformsShared.uTime.value += reduced ? dt * 0.2 : dt;

        // entrada
        introT = Math.min(1, introT + dt / 2.2);
        const k = ease(introT);
        uniformsShared.uIntro.value = k;
        ring.scale.setScalar(0.55 + 0.45 * k);
        ring.rotation.y += (1 - k) * dt * 2.2;

        // giro automático + inércia
        if (!dragging) {
            vel *= 0.94;
            ring.rotation.y += vel + (reduced ? 0 : dt * 0.09);
        }

        // rolagem da página: a galáxia inclina e afasta
        const rect = canvas.getBoundingClientRect();
        const sp = Math.min(1, Math.max(0, -rect.top / Math.max(1, rect.height)));
        tilt.rotation.x = 0.32 + sp * 0.5;

        // câmera com paralaxe do ponteiro
        pointer.x += (pointer.tx - pointer.x) * 0.05;
        pointer.y += (pointer.ty - pointer.y) * 0.05;
        camera.position.set(camBase.x + pointer.x * 1.1, camBase.y + pointer.y * 0.8 + sp * 2, camBase.z + sp * 4);
        camera.lookAt(world.position.x * 0.55, world.position.y * (camera.aspect < 0.8 ? 0.12 : 0.6), 0);

        core.rotation.y = t * 0.15;
        core.rotation.z = t * 0.07;
        coreMat.uniforms.uPulse.value += ((hovered ? 0.6 : 0) - coreMat.uniforms.uPulse.value) * 0.06;
        orbits[0].rotation.y = t * 0.3;
        orbits[1].rotation.y = -t * 0.22;
        halo.lookAt(camera.position);

        pick();
        panels.forEach((m, i) => {
            const target = m === hovered ? 1 : 0;
            m.userData.hover += (target - m.userData.hover) * 0.12;
            const hv = m.userData.hover;
            m.material.uniforms.uHover.value = hv;
            const stagger = Math.min(1, Math.max(0, introT * 1.6 - i * 0.05));
            m.material.uniforms.uIntro.value = ease(stagger);
            const th = m.userData.theta;
            const out = hv * 0.55;
            const bob = reduced ? 0 : Math.sin(t * 0.9 + m.userData.bob) * 0.12;
            m.position.set(Math.sin(th) * out, bob + hv * 0.15, Math.cos(th) * out);
        });

        renderer.render(scene, camera);
    }
    function render() { renderer.render(scene, camera); }

    function setActive(on) {
        if (on === active) return;
        active = on;
        if (on) { clock.getDelta(); raf = requestAnimationFrame(frame); }
        else { cancelAnimationFrame(raf); onHover?.(null); }
    }
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) cancelAnimationFrame(raf);
        else if (active) { clock.getDelta(); raf = requestAnimationFrame(frame); }
    });

    function setTheme(name) {
        pal = PALETTE[name] || PALETTE.dark;
        uniformsShared.uColA.value.set(pal.a);
        uniformsShared.uColB.value.set(pal.b);
        uniformsShared.uColC.value.set(pal.c);
        orbitMat.color.set(pal.c);
        [belt, stars].forEach(p => { p.material.blending = pal.blend; p.material.needsUpdate = true; p.material.uniforms.uStar.value.set(pal.star); });
        stars.material.uniforms.uOp.value = pal.starOp;
        haloMat.blending = name === 'light' ? THREE.NormalBlending : THREE.AdditiveBlending;
        haloMat.needsUpdate = true;
    }
    setTheme(theme);

    layout();
    canvas.classList.add('ready');
    return { setActive, setTheme };
}
