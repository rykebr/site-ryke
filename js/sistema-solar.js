/* =========================================================
   Sistema solar dos projetos (Three.js)
   - Sol em shader: textura real + granulação, manchas, escurecimento
     de borda, coroa, raios e proeminências animadas
   - 8 planetas, a Lua e Ceres, cada um é um projeto
   - Terra com luzes noturnas só no lado escuro, nuvens e atmosfera
   - Saturno e Urano com anéis, cinturão de asteroides instanciado
   - clique/toque num planeta: a câmera voa até ele
   - bloom real no desktop; qualidade se ajusta sozinha ao aparelho
   Texturas: Solar System Scope (CC BY 4.0).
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
}
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*snoise(p); p*=2.03; a*=.5; } return s; }
`;

/* Corpos: distâncias e tamanhos artísticos (não em escala) */
export const BODIES = [
    { key: 'mercurio', nome: 'Mercúrio', r: 0.5, a: 9.5, speed: 1.6, rot: 0.25, tilt: 0.03 },
    { key: 'venus', nome: 'Vênus', r: 0.9, a: 13, speed: 1.17, rot: -0.12, tilt: 0.05, atmo: '#ffd39a', atmoK: 0.75 },
    { key: 'terra', nome: 'Terra', r: 1, a: 17, speed: 1, rot: 0.9, tilt: 0.41, earth: true, atmo: '#5aa6ff', atmoK: 1 },
    { key: 'lua', nome: 'Lua', r: 0.27, a: 2.3, speed: 5, rot: 0.2, tilt: 0.1, parent: 'terra' },
    { key: 'marte', nome: 'Marte', r: 0.68, a: 21.5, speed: 0.8, rot: 0.85, tilt: 0.44, atmo: '#ff9b6b', atmoK: 0.4 },
    { key: 'ceres', nome: 'Ceres', r: 0.34, a: 26, speed: 0.62, rot: 0.6, tilt: 0.07 },
    { key: 'jupiter', nome: 'Júpiter', r: 2.6, a: 34, speed: 0.43, rot: 1.9, tilt: 0.05, atmo: '#f2c9a0', atmoK: 0.35 },
    { key: 'saturno', nome: 'Saturno', r: 2.15, a: 43, speed: 0.32, rot: 1.7, tilt: 0.47, rings: true, atmo: '#f5deb0', atmoK: 0.3 },
    { key: 'urano', nome: 'Urano', r: 1.45, a: 51, speed: 0.23, rot: -1.2, tilt: 1.71, thinRing: true, atmo: '#a6f0ff', atmoK: 0.6 },
    { key: 'netuno', nome: 'Netuno', r: 1.4, a: 58, speed: 0.18, rot: 1.3, tilt: 0.49, atmo: '#5f80ff', atmoK: 0.7 },
];
const SUN_R = 4.2;

export async function initSolar(canvas, { projects, onFocus, onReady, reduced, mobile, labels, avoid }) {
    const lowEnd = mobile || (navigator.hardwareConcurrency || 8) <= 4;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance', stencil: false });
    let dprMax = Math.min(devicePixelRatio, mobile ? 1.6 : 1.75);
    renderer.setPixelRatio(dprMax);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020206');
    const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 3000);

    const loader = new THREE.TextureLoader();
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    // todas as texturas começam a baixar juntas; a versão 2k entra só no close-up (desktop)
    const texCache = {};
    function texP(name, opts = {}) {
        if (!texCache[name]) {
            texCache[name] = new Promise(res => {
                const t = loader.load(`img/espaco/${name}.webp`, () => res(t), undefined, () => res(t));
                if (opts.color !== false) t.colorSpace = THREE.SRGBColorSpace;
                t.anisotropy = aniso;
            });
        }
        return texCache[name];
    }
    ['sol-1k', 'terra-noite-1k', 'saturno-anel', ...BODIES.map(b => `${b.key}-1k`)].forEach(n => texP(n));
    texP('terra-nuvens-1k', { color: false });

    const time = { value: 0 };

    /* =================== FUNDO: estrelas + Via Láctea + nebulosa =================== */
    const starCount = lowEnd ? 4500 : 9000;
    {
        const pos = new Float32Array(starCount * 3);
        const col = new Float32Array(starCount * 3);
        const size = new Float32Array(starCount);
        const c = new THREE.Color();
        const band = new THREE.Vector3(0.25, 1, 0.35).normalize(); // normal do plano galáctico
        const tmp = new THREE.Vector3();
        for (let i = 0; i < starCount; i++) {
            tmp.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize();
            if (i < starCount * 0.45) {           // concentra parte na faixa da galáxia
                const d = tmp.dot(band);
                tmp.addScaledVector(band, -d * 0.92).normalize();
            }
            const r = 900 + Math.random() * 300;
            pos.set([tmp.x * r, tmp.y * r, tmp.z * r], i * 3);
            const tK = Math.random();
            if (tK < 0.12) c.setHSL(0.6, 0.6, 0.78);       // azuladas
            else if (tK < 0.75) c.setHSL(0.12, 0.15, 0.92); // brancas
            else if (tK < 0.92) c.setHSL(0.11, 0.6, 0.78);  // amarelas
            else c.setHSL(0.05, 0.75, 0.68);                // alaranjadas
            col.set([c.r, c.g, c.b], i * 3);
            size[i] = Math.pow(Math.random(), 6) * 3.2 + 0.6;
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
        const m = new THREE.ShaderMaterial({
            uniforms: { uTime: time, uPR: { value: renderer.getPixelRatio() } },
            vertexShader: /* glsl */`
                attribute float aSize; varying vec3 vC; varying float vTw; uniform float uTime; uniform float uPR;
                void main(){
                    vC = color;
                    float s = fract(sin(dot(position.xy, vec2(12.9898,78.233))) * 43758.5453);
                    vTw = .7 + .3 * sin(uTime * (1.5 + s * 3.) + s * 50.);
                    gl_PointSize = aSize * uPR * 1.5;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
                }`,
            fragmentShader: /* glsl */`
                varying vec3 vC; varying float vTw;
                void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard;
                  float a = smoothstep(.5, 0., d); gl_FragColor = vec4(vC * (.5 + .3 * a), a * vTw); }`,
            vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const stars = new THREE.Points(g, m);
        stars.frustumCulled = false;
        scene.add(stars);
    }
    // Nebulosa e brilho difuso da Via Láctea (esfera interna, shader barato)
    const nebMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time, uOct: { value: lowEnd ? 2 : 4 } },
        side: THREE.BackSide, depthWrite: false,
        vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: NOISE + /* glsl */`
            varying vec3 vD; uniform float uTime;
            void main(){
                vec3 band = normalize(vec3(.25, 1., .35));
                float b = 1. - abs(dot(vD, band));
                float milky = pow(b, 7.);
                float n = fbm(vD * 3.2 + vec3(0., 0., uTime * .003));
                float n2 = snoise(vD * 9.) * .5 + .5;
                vec3 col = vec3(.09, .07, .13) * milky * (.6 + n * .9) * (.7 + n2 * .5);
                col += vec3(.16, .05, .12) * smoothstep(.25, .9, n) * pow(b, 3.) * .35;   // nebulosa magenta
                col += vec3(.03, .07, .16) * smoothstep(.1, .8, -n) * pow(b, 2.) * .4;    // nebulosa azul
                // poeira escura cortando a faixa
                col *= 1. - smoothstep(.2, .7, snoise(vD * 5.5 + 3.)) * milky * .7;
                gl_FragColor = vec4(col, 1.);
            }`,
    });
    const nebula = new THREE.Mesh(new THREE.SphereGeometry(1400, 48, 24), nebMat);
    scene.add(nebula);

    /* =================== SOL =================== */
    const sun = new THREE.Group();
    scene.add(sun);
    const sunTex = await texP('sol-1k');
    const sunMat = new THREE.ShaderMaterial({
        // no desktop a imagem passa pelo tone mapping (ACES) do pós-processamento; no celular, não: ganhos diferentes dão o mesmo laranja
        uniforms: { map: { value: sunTex }, uTime: time, uGain: { value: lowEnd ? 1.5 : 0.62 } },
        vertexShader: /* glsl */`
            varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
            void main(){
                vUv = uv; vP = normalize(position);
                vec4 mv = modelViewMatrix * vec4(position,1.);
                vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: NOISE + /* glsl */`
            uniform sampler2D map; uniform float uTime; uniform float uGain;
            varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
            void main(){
                float flow = fbm(vP * 2.2 + vec3(uTime * .02, -uTime * .015, uTime * .01));
                vec2 uv = vUv + vec2(flow * .006, flow * .004);
                vec3 tex = texture2D(map, uv).rgb;
                float gran = snoise(vP * 38. + vec3(uTime * .25)) * .5 + .5;      // granulação fina
                float cells = snoise(vP * 11. - vec3(uTime * .06)) * .5 + .5;      // supergranulação
                float mu = clamp(dot(vN, vV), 0., 1.);
                vec3 col = mix(vec3(1., .62, .22), tex, .55) * (0.92 + gran * .2 + cells * .14);
                // manchas solares
                float sp = snoise(vP * 3.1 + vec3(7.3, 1.1, uTime * .004));
                float spot = smoothstep(.8, .86, sp);
                float pen = smoothstep(.75, .8, sp) - spot;
                col *= 1. - spot * .55 - pen * .2;
                // fáculas claras perto da borda
                col += vec3(1., .75, .4) * smoothstep(.6, .85, cells) * (1. - mu) * .08;
                // escurecimento de borda (limb darkening)
                vec3 limb = mix(vec3(.95, .42, .12), vec3(1.2, 1.06, .9), pow(mu, .4));
                col *= limb * uGain;
                gl_FragColor = vec4(col, 1.);
            }`,
    });
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, mobile ? 64 : 96, mobile ? 48 : 64), sunMat);
    sun.add(sunMesh);

    // Coroa (casca traseira com brilho de fresnel e ruído)
    const coronaMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec3 vP; varying vec3 vV; varying vec3 vC; void main(){ vP = normalize(position); vec4 mv = modelViewMatrix * vec4(position,1.); vV = mv.xyz; vC = (modelViewMatrix * vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: NOISE + /* glsl */`
            uniform float uTime; varying vec3 vP; varying vec3 vV; varying vec3 vC;
            void main(){
                // distância (em raios do Sol) entre o centro e a linha de visão deste pixel
                float d = length(cross(vC, normalize(vV))) / ${SUN_R.toFixed(2)};
                float a = atan(vP.y, vP.x);
                float streamers = fbm(vec3(cos(a) * 1.6, sin(a) * 1.6, uTime * .03) + vP * 1.5) * .5 + .5;
                float i = exp(-(d - 1.) * 9.) * .55 + exp(-(d - 1.) * 3.2) * .16 * (.5 + streamers);
                i *= smoothstep(1.75, 1.35, d) * step(.995, d);
                gl_FragColor = vec4(vec3(1., .58, .22) * i, i);
            }`,
    });
    sun.add(new THREE.Mesh(new THREE.SphereGeometry(SUN_R * 1.75, 64, 48), coronaMat));

    // Raios e halo (billboard)
    const raysMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
        fragmentShader: NOISE + /* glsl */`
            uniform float uTime; varying vec2 vUv;
            void main(){
                float d = length(vUv);
                float a = atan(vUv.y, vUv.x);
                float rays = snoise(vec3(cos(a) * 2.5, sin(a) * 2.5, uTime * .08)) * .5 + .5;
                rays = pow(rays, 2.5) + .15 * (snoise(vec3(cos(a) * 9., sin(a) * 9., uTime * .15)) * .5 + .5);
                float core = .27;
                float glow = exp(-(d - core) * 7.) * step(core * .9, d);
                float streak = rays * exp(-(d - core) * 2.2) * step(core * .9, d);
                float halo = exp(-d * 3.2) * .1;
                float v = glow * .5 + streak * .42 + halo;
                v *= smoothstep(1., .6, d);
                gl_FragColor = vec4(vec3(1., .62, .25) * v, v);
            }`,
    });
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(SUN_R * 7.5, SUN_R * 7.5), raysMat);
    sun.add(rays);

    // Proeminências: arcos de plasma saindo da borda
    const promMat = new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `varying vec2 vUv; varying vec3 vV; varying vec3 vC; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.); vV = mv.xyz; vC = (modelViewMatrix * vec4(0.,0.,0.,1.)).xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: NOISE + /* glsl */`
            uniform float uTime; varying vec2 vUv; varying vec3 vV; varying vec3 vC;
            void main(){
                float dd = length(cross(vC, normalize(vV))) / ${SUN_R.toFixed(2)};
                if (dd < 1.0) discard;
                float flow = snoise(vec3(vUv.x * 14. - uTime * 1.2, vUv.y * 3., uTime * .3)) * .5 + .5;
                float ends = smoothstep(0., .12, vUv.x) * smoothstep(1., .88, vUv.x);
                float edge = 1. - abs(vUv.y - .5) * 2.;
                float v = flow * ends * pow(edge, .6) * smoothstep(1., 1.05, dd);
                gl_FragColor = vec4(vec3(1., .35, .08) * v * 2.2, v * .75);
            }`,
    });
    const proms = [];
    const promCount = 0;   // arcos de plasma pareciam riscos/espinhos de longe: removidos
    for (let i = 0; i < promCount; i++) {
        const dir = new THREE.Vector3().randomDirection();
        const side = new THREE.Vector3().randomDirection().cross(dir).normalize();
        const span = 0.18 + Math.random() * 0.22;
        const p0 = dir.clone().applyAxisAngle(side, -span).multiplyScalar(SUN_R * 0.98);
        const p2 = dir.clone().applyAxisAngle(side, span).multiplyScalar(SUN_R * 0.98);
        const p1 = dir.clone().multiplyScalar(SUN_R * (1.25 + Math.random() * 0.35));
        const curve = new THREE.CatmullRomCurve3([p0, p0.clone().lerp(p1, 0.6).setLength(SUN_R * 1.15), p1, p2.clone().lerp(p1, 0.6).setLength(SUN_R * 1.15), p2]);
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.07 + Math.random() * 0.08, 8, false), promMat);
        m.userData.phase = Math.random() * 6;
        sun.add(m);
        proms.push(m);
    }

    const sunLight = new THREE.PointLight(0xfff1dc, 3.2, 0, 0);
    scene.add(sunLight);
    scene.add(new THREE.AmbientLight(0x8090b0, 0.035));

    /* =================== PLANETAS =================== */
    const bodies = [];
    const byKey = {};
    const projByPlanet = Object.fromEntries(projects.map(p => [p.planet, p]));
    const sunViewPos = new THREE.Vector3();
    const atmoVS = `varying vec3 vN; varying vec3 vWP; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position,1.); vWP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;

    function atmosphere(r, color, k) {
        const mat = new THREE.ShaderMaterial({
            uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: k }, uCam: { value: camera.position } },
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
            vertexShader: atmoVS,
            fragmentShader: /* glsl */`
                uniform vec3 uColor; uniform float uK; uniform vec3 uCam; varying vec3 vN; varying vec3 vWP;
                void main(){
                    vec3 V = normalize(uCam - vWP);
                    float x = -dot(vN, V);                     // 0 na borda da casca, ~.42 rente ao planeta
                    float rim = pow(clamp(x / .42, 0., 1.), 2.6);
                    vec3 L = normalize(-vWP);                  // Sol na origem
                    float day = smoothstep(-.35, .55, dot(vN, L));
                    float i = rim * (.12 + day * 1.3) * uK;
                    gl_FragColor = vec4(uColor * i, i);
                }`,
        });
        return new THREE.Mesh(new THREE.SphereGeometry(r * 1.1, 48, 32), mat);
    }
    function rimLight(r, color, k) {
        const mat = new THREE.ShaderMaterial({
            uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: k }, uCam: { value: camera.position } },
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: atmoVS,
            fragmentShader: /* glsl */`
                uniform vec3 uColor; uniform float uK; uniform vec3 uCam; varying vec3 vN; varying vec3 vWP;
                void main(){
                    vec3 V = normalize(uCam - vWP);
                    vec3 L = normalize(-vWP);
                    float fr = pow(1. - max(dot(vN, V), 0.), 3.);
                    float day = smoothstep(-.2, .5, dot(vN, L));
                    float i = fr * day * uK;
                    gl_FragColor = vec4(uColor * i, i);
                }`,
        });
        return new THREE.Mesh(new THREE.SphereGeometry(r * 1.012, 48, 32), mat);
    }

    const seg = mobile ? 40 : 64;
    const sphereGeo = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66));

    for (const def of BODIES) {
        const b = { ...def, project: projByPlanet[def.key] || null };
        b.group = new THREE.Group();                 // posição na órbita
        b.tiltGroup = new THREE.Group();
        b.tiltGroup.rotation.z = def.tilt || 0;
        b.group.add(b.tiltGroup);
        b.angle = (BODIES.indexOf(def) * 2.39996) % (Math.PI * 2); // ângulo dourado: espalha os planetas

        let mat;
        const map = await texP(`${def.key}-1k`);
        if (def.earth) {
            const night = await texP('terra-noite-1k');
            mat = new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0, emissiveMap: night, emissive: new THREE.Color('#ffc27a'), emissiveIntensity: 1.6 });
            mat.onBeforeCompile = sh => {
                sh.uniforms.uSunView = { value: sunViewPos };
                sh.fragmentShader = 'uniform vec3 uSunView;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
                    #ifdef USE_EMISSIVEMAP
                        vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
                        vec3 Ldir = normalize( uSunView + vViewPosition );
                        float ndl = dot( normal, Ldir );
                        totalEmissiveRadiance *= emissiveColor.rgb * smoothstep( 0.12, -0.28, ndl );
                    #endif`);
            };
        } else {
            mat = new THREE.MeshStandardMaterial({ map, roughness: def.key === 'jupiter' || def.key === 'saturno' || def.key === 'urano' || def.key === 'netuno' ? 0.95 : 0.88, metalness: 0 });
        }
        b.mesh = new THREE.Mesh(sphereGeo, mat);
        b.mesh.scale.setScalar(def.r);
        b.tiltGroup.add(b.mesh);
        b.mat = mat;

        if (def.earth) {
            const clouds = await texP('terra-nuvens-1k', { color: false });
            b.clouds = new THREE.Mesh(sphereGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: clouds, transparent: true, depthWrite: false, roughness: 1 }));
            b.clouds.scale.setScalar(def.r * 1.014);
            b.tiltGroup.add(b.clouds);
        }
        if (def.atmo) {
            b.tiltGroup.add(atmosphere(def.r, def.atmo, def.atmoK));
            b.tiltGroup.add(rimLight(def.r, def.atmo, def.atmoK * 0.9));
        }
        if (def.rings || def.thinRing) {
            const inner = def.r * (def.rings ? 1.22 : 1.6), outer = def.r * (def.rings ? 2.35 : 2.0);
            const rg = new THREE.RingGeometry(inner, outer, 160, 1);
            const p = rg.attributes.position, uv = rg.attributes.uv, v = new THREE.Vector3();
            for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5); }
            let rm;
            if (def.rings) {
                const rt = await texP('saturno-anel');
                // anéis brilham pela luz espalhada: material sem sombreamento, cor reforçada
                rm = new THREE.MeshBasicMaterial({ map: rt, color: new THREE.Color(2.4, 2.2, 1.95), transparent: true, side: THREE.DoubleSide, depthWrite: false });
            } else {
                rm = new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
            }
            const ring = new THREE.Mesh(rg, rm);
            ring.rotation.x = -Math.PI / 2;
            b.tiltGroup.add(ring);
        }

        // esfera invisível para clique/toque (raio ajustado a cada quadro)
        b.hit = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
        b.hit.userData.body = b;
        b.group.add(b.hit);

        // órbita
        if (!def.parent) {
            const pts = [];
            for (let i = 0; i <= 256; i++) { const t = (i / 256) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(t) * def.a, 0, Math.sin(t) * def.a)); }
            b.orbit = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xd8c8b0, transparent: true, opacity: 0.07, depthWrite: false }));
            scene.add(b.orbit);
        }
        scene.add(b.group);
        bodies.push(b);
        byKey[def.key] = b;
    }

    /* =================== CINTURÃO DE ASTEROIDES =================== */
    const beltCount = lowEnd ? 700 : 2200;
    const rockGeo = new THREE.IcosahedronGeometry(1, 1);
    {
        const p = rockGeo.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(0.7 + Math.random() * 0.5); p.setXYZ(i, v.x, v.y * 0.8, v.z); }
        rockGeo.computeVertexNormals();
    }
    const belt = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x8c8276, roughness: 1, flatShading: true, transparent: true }), beltCount);
    {
        const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pp = new THREE.Vector3(), e = new THREE.Euler();
        const tint = new THREE.Color();
        for (let i = 0; i < beltCount; i++) {
            const r = 24 + (Math.random() + Math.random() + Math.random()) / 3 * 4.5 - 0.5;
            const t = Math.random() * Math.PI * 2;
            pp.set(Math.cos(t) * r, (Math.random() - 0.5) * 0.9, Math.sin(t) * r);
            e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            q.setFromEuler(e);
            const k = Math.pow(Math.random(), 3) * 0.16 + 0.025;
            s.set(k, k * (0.6 + Math.random() * 0.6), k);
            m4.compose(pp, q, s);
            belt.setMatrixAt(i, m4);
            tint.setHSL(0.08, 0.12 + Math.random() * 0.1, 0.35 + Math.random() * 0.25);
            belt.setColorAt(i, tint);
        }
    }
    scene.add(belt);

    /* =================== PÓS-PROCESSAMENTO (desktop) =================== */
    let composer = null, bloom = null;
    if (!lowEnd) {
        try {
            const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
                import('three/addons/postprocessing/EffectComposer.js'),
                import('three/addons/postprocessing/RenderPass.js'),
                import('three/addons/postprocessing/UnrealBloomPass.js'),
                import('three/addons/postprocessing/OutputPass.js'),
            ]);
            composer = new EffectComposer(renderer);
            composer.addPass(new RenderPass(scene, camera));
            bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.4, 1.6);
            composer.addPass(bloom);
            composer.addPass(new OutputPass());
        } catch (err) {
            console.warn('[3D] sem bloom:', err);
            composer = null;
        }
    }

    /* =================== CÂMERA: visão geral, voo e foco =================== */
    let W = 1, H = 1, portrait = false;
    // órbitas externas encolhidas (escala artística) para o sistema inteiro caber na tela, inclusive em 9:16
    let squeeze = 1, squeezeT = 1;
    const squeezeA = a => 3.16 * Math.pow(a, 0.6);
    let avoidRect = null;
    const view = { theta: -0.55, phi: 1.02, dist: 92, target: new THREE.Vector3() };
    const offs = { x: 0, y: 0, tx: 0, ty: 0 };
    let mode = 'overview';         // overview | flying | focus
    let focused = null;
    let fly = null;
    const focusView = { theta: 0, phi: 1.2, distK: 4.2 };
    let introT = reduced ? 1 : 0;
    let introStart = null;

    function overviewPose(out, target) {
        const d = view.dist;
        out.set(Math.sin(view.phi) * Math.cos(view.theta) * d, Math.cos(view.phi) * d, Math.sin(view.phi) * Math.sin(view.theta) * d);
        target.set(0, 0, 0);
    }
    function bodyWorld(b, out) { return b.group.getWorldPosition(out); }
    function focusPose(b, out, target) {
        bodyWorld(b, target);
        const ext = b.rings ? b.r * 1.6 : b.r;
        const d = ext * (portrait ? focusView.distK * 1.45 : focusView.distK);
        const th = focusView.theta, ph = focusView.phi;
        out.set(target.x + Math.sin(ph) * Math.cos(th) * d, target.y + Math.cos(ph) * d, target.z + Math.sin(ph) * Math.sin(th) * d);
    }

    function layout() {
        W = canvas.clientWidth || 1; H = canvas.clientHeight || 1;
        portrait = W / H < 0.85;
        renderer.setSize(W, H, false);
        composer?.setSize(W, H);
        bloom?.resolution.set(W / 2, H / 2);
        camera.aspect = W / H;
        camera.fov = portrait ? 62 : 42;
        squeezeT = 1;
        // distância para a órbita de Netuno (encolhida) caber: em pé, na largura toda; deitado, na parte à direita do texto
        const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (W / H);
        view.dist = portrait ? Math.max(110, 42 / tanH) : Math.max(100, 40 / (tanH * 0.56));
        if (avoid) {
            // une os retângulos dos filhos (o bloco em si tem padding grande no celular)
            const c = canvas.getBoundingClientRect();
            avoidRect = null;
            const range = document.createRange();
            for (const k of avoid.children) {
                range.selectNodeContents(k);           // só onde há texto, não a largura toda do bloco
                const a = range.getBoundingClientRect();
                if (!a.width) continue;
                const r = { l: a.left - c.left - 12, r: a.right - c.left + 12, t: a.top - c.top - 12, b: a.bottom - c.top + 12 };
                avoidRect = avoidRect ? { l: Math.min(avoidRect.l, r.l), r: Math.max(avoidRect.r, r.r), t: Math.min(avoidRect.t, r.t), b: Math.max(avoidRect.b, r.b) } : r;
            }
        }
        if (mode === 'overview') view.phi = portrait ? 0.42 : 1.0;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(layout).observe(canvas);

    function setOffsetTargets() {
        if (mode === 'overview') { offs.tx = portrait ? 0 : -0.22; offs.ty = portrait ? 0.2 : 0; }
        else { offs.tx = portrait ? 0 : -0.2; offs.ty = portrait ? 0.24 : 0; }
    }

    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const camPos = new THREE.Vector3(), camTarget = new THREE.Vector3();
    const startPos = new THREE.Vector3(), startTarget = new THREE.Vector3();
    const endPos = new THREE.Vector3(), endTarget = new THREE.Vector3();

    function focusBody(b, { instant = false } = {}) {
        if (!b || !b.project) return;
        if (b !== focused) {
            // começa vendo o lado iluminado, com um pouco do terminador
            const wp = bodyWorld(b, new THREE.Vector3());
            focusView.theta = Math.atan2(-wp.z, -wp.x) + 0.85;
            focusView.phi = 1.25;
        }
        focused = b;
        upgradeTextures(b);
        startPos.copy(camera.position); startTarget.copy(camTarget);
        fly = { t: instant || reduced ? 1 : 0, dur: 2.1, to: 'focus' };
        mode = 'flying';
        setOffsetTargets();
        offs.tx = portrait ? 0 : -0.2; offs.ty = portrait ? 0.24 : 0;
        onFocus?.(b.project.id, b);
    }
    function backToOverview() {
        if (mode === 'overview') return;
        startPos.copy(camera.position); startTarget.copy(camTarget);
        fly = { t: reduced ? 1 : 0, dur: 1.9, to: 'overview' };
        mode = 'flying';
        focused = null;
        offs.tx = portrait ? 0 : -0.22; offs.ty = portrait ? 0.2 : 0;
        onFocus?.(null);
    }

    // texturas 2k sob demanda (desktop), para o close-up ficar nítido
    const upgraded = new Set();
    function upgradeTextures(b) {
        if (mobile || upgraded.has(b.key)) return;
        upgraded.add(b.key);
        loader.load(`img/espaco/${b.key}-2k.webp`, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; b.mat.map = t; b.mat.needsUpdate = true; });
        if (b.earth) {
            loader.load('img/espaco/terra-noite-2k.webp', t => { t.colorSpace = THREE.SRGBColorSpace; b.mat.emissiveMap = t; b.mat.needsUpdate = true; });
            loader.load('img/espaco/terra-nuvens-2k.webp', t => { b.clouds.material.alphaMap = t; b.clouds.material.needsUpdate = true; });
        }
    }

    /* =================== INTERAÇÃO =================== */
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let dragging = false, moved = 0, lastX = 0, lastY = 0, velT = 0, velP = 0;
    let hovered = null, pointerIn = false;
    const hits = bodies.filter(b => b.project).map(b => b.hit);

    function setNdc(e) {
        const r = canvas.getBoundingClientRect();
        ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    }
    function bodyAt() {
        raycaster.setFromCamera(ndc, camera);
        const h = raycaster.intersectObjects(hits, false);
        if (!h.length) return null;
        // prefere o mais próximo do centro do raio entre os acertos (planetas pequenos atrás de grandes)
        return h[0].object.userData.body;
    }
    canvas.addEventListener('pointerdown', e => {
        dragging = true; moved = 0; lastX = e.clientX; lastY = e.clientY;
        canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
        setNdc(e); pointerIn = e.pointerType === 'mouse';
        if (!dragging) return;
        const dx = e.clientX - lastX, dy = e.clientY - lastY;
        lastX = e.clientX; lastY = e.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved < 4) return;
        canvas.classList.add('dragging');
        const target = mode === 'overview' ? view : focusView;
        velT = dx * 0.005; velP = -dy * 0.004;
        target.theta += velT;
        if (e.pointerType === 'mouse') target.phi = THREE.MathUtils.clamp(target.phi + velP, 0.18, 1.45);
    });
    const end = e => {
        if (!dragging) return;
        dragging = false;
        canvas.classList.remove('dragging');
        if (moved < 8 && e.type === 'pointerup') {
            setNdc(e);
            const b = bodyAt();
            if (b) focusBody(b);
        }
        if (e.pointerType !== 'mouse') pointerIn = false;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { pointerIn = false; });

    /* Rótulos HTML (as "abas"): seguem cada planeta */
    const labelEls = new Map();
    if (labels) {
        bodies.filter(b => b.project).forEach(b => {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'pl-label';
            el.style.setProperty('--c', b.project.color);
            el.innerHTML = `<i></i><b></b><span></span>`;
            el.querySelector('b').textContent = b.project.short || b.project.title;
            el.querySelector('span').textContent = b.nome;
            el.setAttribute('aria-label', `${b.project.title}, planeta ${b.nome}. Voar até lá`);
            el.addEventListener('click', () => focusBody(b));
            el.addEventListener('pointerenter', () => { hovered = b; });
            el.addEventListener('pointerleave', () => { if (hovered === b) hovered = null; });
            labels.appendChild(el);
            labelEls.set(b, el);
        });
    }

    /* =================== QUALIDADE ADAPTATIVA =================== */
    let level = lowEnd ? 1 : 0;
    const frameTimes = [];
    function adapt(ms) {
        frameTimes.push(ms);
        if (frameTimes.length < 90) return;
        const avg = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
        frameTimes.length = 0;
        if (avg > 22 && level < 3) {
            level++;
            if (level === 1 && composer) { composer = null; }
            if (level === 2) { dprMax = Math.max(1, dprMax - 0.5); renderer.setPixelRatio(dprMax); layout(); }
            if (level === 3) { belt.count = Math.floor(belt.count / 2); nebMat.uniforms.uOct.value = 1; renderer.setPixelRatio(1); layout(); }
        }
    }

    /* =================== LOOP =================== */
    const clock = new THREE.Clock();
    let active = false, raf = 0;
    const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
    let simT = 0;
    let timeScale = 1;

    function frame() {
        raf = requestAnimationFrame(frame);
        const dtRaw = clock.getDelta();
        const dt = Math.min(dtRaw, 0.05);
        if (introT >= 1) adapt(dtRaw * 1000);
        time.value += dt;

        // tempo da simulação: desacelera ao focar
        timeScale += ((mode === 'overview' ? 1 : 0.12) - timeScale) * 0.05;
        simT += dt * timeScale * (reduced ? 0.25 : 1);

        // órbitas
        squeeze += (squeezeT - squeeze) * Math.min(1, dt * 4);
        for (const b of bodies) {
            const ang = b.angle + simT * b.speed * 0.045;
            if (!b.parent) {
                b.A = b.a + (squeezeA(b.a) - b.a) * squeeze;
                b.orbit.scale.setScalar(b.A / b.a);
            }
            if (b.parent) {
                const p = byKey[b.parent].group.position;
                b.group.position.set(p.x + Math.cos(ang * 3) * b.a, p.y, p.z + Math.sin(ang * 3) * b.a);
            } else {
                b.group.position.set(Math.cos(ang) * b.A, 0, Math.sin(ang) * b.A);
            }
            b.mesh.rotation.y += dt * b.rot * 0.25;
            if (b.clouds) b.clouds.rotation.y += dt * b.rot * 0.32;
        }
        belt.rotation.y = simT * 0.012;
        belt.scale.setScalar(1 - 0.1 * squeeze);
        // no close-up as pedras viram borrões na frente da câmera: somem (menos em Ceres, que mora no cinturão)
        const beltOp = mode === 'overview' || focused?.key === 'ceres' ? 1 : 0;
        belt.material.opacity += (beltOp - belt.material.opacity) * Math.min(1, dt * 3);
        belt.visible = belt.material.opacity > 0.01;
        sunMesh.rotation.y = time.value * 0.02;
        proms.forEach((m, i) => { const s = 1 + Math.sin(time.value * 0.6 + m.userData.phase) * 0.06; m.scale.setScalar(s); });

        // inércia do arraste
        if (!dragging) {
            const target = mode === 'overview' ? view : focusView;
            velT *= 0.93; velP *= 0.9;
            target.theta += velT;
            if (mode === 'overview' && !reduced) view.theta += dt * 0.012;
            if (mode === 'focus' && !reduced) focusView.theta += dt * 0.03;
        }

        // câmera
        if (mode === 'overview') {
            overviewPose(endPos, endTarget);
            if (introT < 1) {
                introStart ??= performance.now();
                introT = reduced ? 1 : Math.min(1, (performance.now() - introStart) / 3200);
                const k = ease(introT);
                tmpV.copy(endPos).multiplyScalar(3.2).setY(endPos.y * 2.2 + 60);
                camera.position.lerpVectors(tmpV, endPos, k);
            } else {
                camera.position.lerp(endPos, 0.08);
            }
            camTarget.lerp(endTarget, 0.08);
        } else if (mode === 'focus') {
            focusPose(focused, endPos, endTarget);
            camera.position.lerp(endPos, 0.1);
            camTarget.copy(endTarget);
        } else if (mode === 'flying') {
            fly.start ??= performance.now() - fly.t * fly.dur * 1000;
            fly.t = Math.min(1, (performance.now() - fly.start) / (fly.dur * 1000));
            const k = ease(fly.t);
            if (fly.to === 'focus') focusPose(focused, endPos, endTarget); else overviewPose(endPos, endTarget);
            camera.position.lerpVectors(startPos, endPos, k);
            // arco cinematográfico: sobe no meio do voo
            const lift = Math.sin(Math.PI * k) * Math.min(18, startPos.distanceTo(endPos) * 0.22);
            camera.position.y += lift;
            camTarget.lerpVectors(startTarget, endTarget, Math.min(1, k * 1.25));
            if (fly.t >= 1) { mode = fly.to === 'focus' ? 'focus' : 'overview'; fly = null; }
        }
        camera.lookAt(camTarget);

        // deslocamento do quadro (sistema à direita do texto / planeta acima do painel)
        offs.x += (offs.tx - offs.x) * 0.06;
        offs.y += (offs.ty - offs.y) * 0.06;
        camera.setViewOffset(W, H, offs.x * W, offs.y * H, W, H);

        // raios do Sol sempre de frente para a câmera
        rays.quaternion.copy(camera.quaternion);
        sunViewPos.set(0, 0, 0).applyMatrix4(camera.matrixWorldInverse);

        // área de toque mínima (~26 px) e rótulos
        const pxWorld = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / H;
        for (const b of bodies) {
            if (!b.project) continue;
            const wp = bodyWorld(b, tmpV);
            const dist = camera.position.distanceTo(wp);
            b.hit.scale.setScalar(Math.max(b.r * (b.rings ? 2.2 : 1.35), dist * pxWorld * (mobile ? 30 : 22)));
            const isHover = b === hovered || b === focused;
            if (b.orbit) b.orbit.material.opacity += ((isHover ? 0.5 : 0.07) - b.orbit.material.opacity) * 0.1;
            const el = labelEls.get(b);
            if (el) {
                const below = !!b.parent;   // a Lua fica com o rótulo embaixo, para não cobrir o da Terra
                tmpV2.copy(wp); tmpV2.y += (below ? -1 : 1) * b.r * (b.rings ? 1.3 : 1.15);
                tmpV2.project(camera);
                const sx = (tmpV2.x * 0.5 + 0.5) * W, sy = (-tmpV2.y * 0.5 + 0.5) * H;
                // some quando o planeta está fora da tela ou atrás do texto do topo
                const inText = avoidRect && sx > avoidRect.l && sx < avoidRect.r && sy > avoidRect.t && sy < avoidRect.b;
                const vis = tmpV2.z < 1 && mode === 'overview' && introT > 0.75 && !inText && sx > -20 && sx < W + 20 && sy > 0 && sy < H;
                if (vis) {
                    const hw = ((el._w ||= el.offsetWidth) || 90) / 2 + 8;   // mantém o rótulo inteiro dentro da tela
                    const x = Math.min(W - hw, Math.max(hw, sx)), y = sy;
                    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${below ? '14px' : '-100%'})`;
                    el.classList.toggle('below', below);
                }
                el.classList.toggle('on', vis);
                el.classList.toggle('hover', isHover);
            }
        }

        // hover no desktop
        if (pointerIn && !dragging && mode === 'overview') {
            const b = bodyAt();
            if (b !== hovered && !(hovered && labelEls.get(hovered)?.matches(':hover'))) hovered = b;
            canvas.classList.toggle('pointing', !!b);
        } else if (!pointerIn && hovered && !labelEls.get(hovered)?.matches(':hover')) {
            hovered = null; canvas.classList.remove('pointing');
        }

        if (composer) composer.render(); else renderer.render(scene, camera);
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
    setOffsetTargets();
    offs.x = offs.tx; offs.y = offs.ty;
    overviewPose(camera.position, camTarget);
    if (!reduced) camera.position.multiplyScalar(3.2).setY(camera.position.y * 2.2 + 60);
    canvas.classList.add('ready');
    onReady?.();

    const list = () => bodies.filter(b => b.project);
    return {
        setActive,
        focus: id => { const b = bodies.find(x => x.project?.id === id); if (b) focusBody(b); },
        back: backToOverview,
        next: dir => {
            const l = list();
            const i = focused ? l.indexOf(focused) : -1;
            focusBody(l[(i + dir + l.length) % l.length]);
        },
        get focusedId() { return focused?.project?.id || null; },
    };
}
