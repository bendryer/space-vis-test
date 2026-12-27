import{i as et,j as At,k as fa,V as m,G as Ba,l as Ce,e as Et,m as xo,n as fo,M as st,W as cn,o as Yt,h as Qe,p as La,O as yo,q as wo,N as Ln,r as hn,s as po,t as Ye,u as un,U as Mo,v as Kt,w as Ia,H as In,x as On,y as nt,z as $n,D as Ft,F as Un,A as Go,I as Bn,J as Hn,K as Nn,T as Gn,Q as Ht,E as na,X as ra,Y as qn,g as Wn,Z as jn,_ as Vn,$ as qo,a0 as Yn,P as dn,b as qt,a1 as Wo,a2 as jo,d as Kn,a3 as Xn,a4 as Zn,a5 as Vo,a6 as Jn,a7 as Qn,a8 as Xa}from"./engine-DylN9hsO.js";const mt=3389500,Pe={tau:.6,scaleHeight:11100,top:9e4,albedo:[.975,.905,.74],extinction:[1,1,1.04],forward:[.62,.68,.8],back:-.25,backShare:.16,multiple:[5.6,4.4,2.3]};function er(){const i=Pe.tau/Pe.scaleHeight;return{uSunDir:{value:new m(0,1,0)},uSunE:{value:2.5},uCamPos:{value:new m},uBeta:{value:new m(...Pe.extinction).multiplyScalar(i)},uAlbedo:{value:new m(...Pe.albedo)},uForward:{value:new m(...Pe.forward)},uMultiple:{value:new m(...Pe.multiple)},uAirH:{value:Pe.scaleHeight},uAirTop:{value:mt+Pe.top},uAirOn:{value:1},uEngine:{value:null},uEngineOn:{value:0},uExposure:{value:.87},uViewport:{value:new et(0,0,1,1)},uInvOut:{value:new fa},uInvIn:{value:new fa},uSandA:{value:new At(.46,.325,.17)},uSandB:{value:new At(.2,.14,.085)},uFoot:{value:null},uFootBox:{value:new et(0,0,1,0)}}}function tr(i){const a=new fa().set(1.60475,-.53108,-.07367,-.10208,1.10813,-.00605,-.00327,-.07276,1.07602),e=new fa().set(.59719,.35458,.04823,.076,.90834,.01566,.0284,.13383,.83777);i.uInvOut.value.copy(a).invert(),i.uInvIn.value.copy(e).invert()}const Xt=`
uniform vec3 uSunDir;
uniform float uSunE;
uniform vec3 uCamPos;
uniform vec3 uBeta;
uniform vec3 uAlbedo;
uniform vec3 uForward;
uniform vec3 uMultiple;
uniform float uAirH;
uniform float uAirTop;
uniform float uAirOn;
uniform sampler2D uEngine;
uniform float uEngineOn;
uniform float uExposure;
uniform vec4 uViewport;
uniform mat3 uInvOut;
uniform mat3 uInvIn;

const float MARS_R = ${mt.toFixed(1)};
const vec3 MARS_C = vec3(0.0, -MARS_R, 0.0);

// The ray's entry and exit of a sphere about the planet's centre (t, along the unit direction);
// x > y when it misses.
vec2 sphereHits(vec3 o, vec3 d, float r) {
    vec3 oc = o - MARS_C;
    float b = dot(oc, d);
    float c = dot(oc, oc) - r * r;
    float h = b * b - c;
    if (h < 0.0) return vec2(1e30, -1e30);
    h = sqrt(h);
    return vec2(-b - h, -b + h);
}

// Schüler's approximation of the Chapman function: the optical depth from a point at height x (in
// scale heights from the planet's centre) along a ray at cos(zenith) = c, in units of the vertical
// column above it.
float chapman(float x, float c) {
    float c2 = sqrt(1.5707963 * x);
    if (c >= 0.0) return c2 / ((c2 - 1.0) * c + 1.0);
    float s = sqrt(max(0.0, 1.0 - c * c));
    return 2.0 * c2 * sqrt(s) * exp(min(x - x * s, 80.0)) - c2 / ((c2 - 1.0) * (-c) + 1.0);
}
// The sunlight's transmittance at point p (straight out to the Sun through all the air above).
vec3 sunTransmit(vec3 p) {
    vec3 n = p - MARS_C;
    float r = length(n);
    float h = r - MARS_R;
    float c = dot(n / r, uSunDir);
    float depth = uAirH * exp(-h / uAirH) * chapman(r / uAirH, c);
    // the planet in the way: the Sun set at this height
    float sinHorizon = MARS_R / r;
    float set = smoothstep(-0.004, 0.004, c + sqrt(max(0.0, 1.0 - sinHorizon * sinHorizon)));
    return exp(-uBeta * depth) * set;
}
float hg(float c, float g) {
    float g2 = g * g;
    return (1.0 - g2) / (12.566371 * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5));
}
vec3 dustPhase(float c) {
    return ${(1-Pe.backShare).toFixed(3)} * vec3(hg(c, uForward.r), hg(c, uForward.g), hg(c, uForward.b))
         + ${Pe.backShare.toFixed(3)} * hg(c, ${Pe.back.toFixed(3)});
}

// The light the air adds between o and o + d t (rgb) and what it lets through (transmit), by
// marching up to AIR_STEPS steps placed densest near the start (where the air is thickest, looking
// out from the ground) and through the air only: a step for each AIR_STRIDE metres of the way, at
// least two (a few metres of air hardly change, and most of the ground's vertices are close).
#ifndef AIR_STEPS
#define AIR_STEPS 14
#endif
#ifndef AIR_STRIDE
#define AIR_STRIDE 1500.0
#endif
// In two parts: the light scattered once (to be multiplied by the dust's phase function for the
// angle to the Sun, which is the same all along the ray) and the light scattered many times, each
// still to be multiplied by the Sun's brightness (sky.js keeps them apart in its look-up table).
void airMarch(vec3 o, vec3 d, float t, out vec3 single, out vec3 multi, out vec3 transmit) {
    transmit = vec3(1.0);
    single = vec3(0.0);
    multi = vec3(0.0);
    vec2 top = sphereHits(o, d, uAirTop);
    if (top.x > top.y || top.y < 0.0) return;
    float t0 = max(top.x, 0.0), t1 = min(t, top.y);
    if (t1 <= t0) return;
    // the light scattered many times over is brightest along the horizon, where it comes from the
    // long, lit paths through the dust either side; less straight up (the zenith is darker), and
    // much less looking down, where what comes up at you is fed only by the darker ground below
    float vs = dot(d, normalize(o - MARS_C));
    float horizonly = vs > 0.0 ? 0.42 + 0.58 * pow(1.0 - vs, 1.5) : 0.06 + 0.94 * pow(1.0 + vs, 3.0);
    vec3 sum = vec3(0.0), ms = vec3(0.0);
    vec3 depth = vec3(0.0);
    float prev = t0;
    // densest where the air is: at the start looking out from low down, at the end looking down
    float hStart = length(o + d * t0 - MARS_C), hEnd = length(o + d * t1 - MARS_C);
    bool down = hEnd < hStart;
    int n = int(clamp(ceil((t1 - t0) / AIR_STRIDE), 2.0, float(AIR_STEPS)));
    for (int i = 0; i < AIR_STEPS; i++) {
        if (i >= n) break;
        float f = (float(i) + 1.0) / float(n);
        float tt = t0 + (t1 - t0) * (down ? 1.0 - (1.0 - f) * (1.0 - f) : f * f);
        float dt = tt - prev;
        float tm = (tt + prev) * 0.5;
        prev = tt;
        vec3 p = o + d * tm;
        float h = length(p - MARS_C) - MARS_R;
        float rho = exp(-max(h, -2000.0) / uAirH);
        vec3 b = uBeta * rho * dt;
        vec3 seen = exp(-(depth + 0.5 * b));
        vec3 sun = sunTransmit(p);
        sum += seen * sun * b;
        // light already scattered once or more, from the sunlit dust all round: isotropic,
        // stronger in red (the dust gives back most red light it takes)
        float lit = smoothstep(-0.15, 0.25, dot(normalize(p - MARS_C), uSunDir));
        ms += seen * b * lit * (0.35 + 0.65 * sun);
        depth += b;
    }
    transmit = mix(vec3(1.0), exp(-depth), uAirOn);   // (all the air, or none of it, as it fades in)
    single = sum * uAlbedo;
    multi = ms * uAlbedo * uMultiple * (0.0796 * horizonly);
}
vec3 airLight(vec3 o, vec3 d, float t, out vec3 transmit) {
    vec3 single, multi;
    airMarch(o, d, t, single, multi, transmit);
    return uSunE * uAirOn * (single * dustPhase(dot(d, uSunDir)) + multi);
}

// The engine's picture at this pixel, back in light (ACES undone), black where there's none.
vec3 engineLight(vec2 frag) {
    if (uEngineOn < 0.5) return vec3(0.0);
    vec2 uv = (frag - uViewport.xy) / uViewport.zw;
    vec3 c = texture2D(uEngine, uv).rgb;
    // sRGB to linear
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
    vec3 y = clamp(uInvOut * c, 1e-5, 0.985);
    vec3 A = 1.0 - y * 0.983729;
    vec3 B = 0.0245786 - y * 0.4329510;
    vec3 C = -(0.000090537 + y * 0.238081);
    vec3 v = (-B + sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A);
    return max(uInvIn * v, 0.0) / (uExposure / 0.6);
}
`,Zt=[3.46,2],ar=120,Yo=ar*Math.PI/180,Ie=[Math.sin(Yo),-Math.cos(Yo)],rt=[Ie[1],-Ie[0]],Ct=(i,a)=>[Zt[0]+i*Ie[0]+a*rt[0],Zt[1]+i*Ie[1]+a*rt[1]],bo=(i,a)=>{const e=i-Zt[0],n=a-Zt[1];return[e*Ie[0]+n*Ie[1],e*rt[0]+n*rt[1]]},_e={nx:650,ny:250,dx:.04,x0:-18,y0:-6.5,shown:-15.6},dt=[{name:"FL",px:1.092,py:1.058},{name:"FR",px:1.095,py:-1.062},{name:"ML",px:-.089,py:1.189},{name:"MR",px:-.089,py:-1.19},{name:"RL",px:-1.163,py:1.058},{name:"RR",px:-1.163,py:-1.06}],or={until:-6},Oa=-50*Math.PI/180,Ko=9,Mt={x:2.1,y:.4,width:.5,height:.26},Aa={track:60,timeUnit:1/50},Nt=22,fn=[[125.8,-61.1],[129.9,-59.5],[129.7,-68.3],[141.1,-64.9],[152.2,-68.7],[160.6,-58],[188.1,-30.8],[200.1,-22.4],[214.7,-16.6],[241.3,-10.3],[245.5,-10.7],[299.6,-38.6],[315.2,-37.1],[327.3,-27.1],[342.6,-1.4],[343.9,-4.4],[383.3,-11.8],[421.9,-11.4],[482,-24.2],[495.4,-25.9],[508.3,-20.6],[515.3,-22.2],[518.7,-25.9]],mo=fn.at(-1),nr=fn.map(([i,a])=>[i-mo[0],a-mo[1]]),So={bradbury:{sol:0,at:[125.8,-61.1]},link:{sol:27,at:[175.5,-44.4]},hottah:{sol:39,at:[245.5,-10.7]},jake:{sol:43,at:[342.6,-1.4]},bathurst:{sol:54,at:[497.7,-25.7]}},pn=([i,a])=>[or.until+i,-a];function rr(){const i=nr.map(pn),a=[0];for(let c=i.length-2;c>=0;c--)a.unshift(a[0]+Math.hypot(i[c+1][0]-i[c][0],i[c+1][1]-i[c][1]));const e=c=>{const r=Math.min(1,Math.max(0,(c-30)/25));return r*r*(3-2*r)},n=i.map(([c,r],d)=>[c,r*e(a[d])]),o=[n[0]];for(let c=0;c<n.length-1;c++){const[r,d]=n[c],[p,h]=n[c+1];c>0&&o.push([r*.75+p*.25,d*.75+h*.25]),c<n.length-2&&o.push([r*.25+p*.75,d*.25+h*.75])}o.push(n.at(-1));const t=_e.shown+.6,l=[[t,0]];for(let c=o.length-1;c>=0;c--){const[r,d]=o[c];if(r>t-1.5)continue;const[p,h]=l.at(-1);Math.hypot(r-p,d-h)<1.5||l.push([r,d])}return l}const mn=i=>pn(So[i].at.map((a,e)=>a-mo[e]));function za(i,a,e){let n=Math.imul(i,374761393)^Math.imul(a,668265263)^Math.imul(e,2246822519);return n=Math.imul(n^n>>>13,1274126177),((n^n>>>16)>>>0)/4294967296}function St(i,a,e){const n=Math.floor(i),o=Math.floor(a),t=i-n,l=a-o,c=t*t*t*(t*(t*6-15)+10),r=l*l*l*(l*(l*6-15)+10),d=za(n,o,e),p=za(n+1,o,e),h=za(n,o+1,e),v=za(n+1,o+1,e);return(d+(p-d)*c)*(1-r)+(h+(v-h)*c)*r-.5}const sr=[[46,.42,1],[17,.15,2],[6.5,.055,3],[2.4,.02,4],[.9,.006,5]],ha=(i,a,e)=>{const n=Math.min(1,Math.max(0,(e-i)/(a-i)));return n*n*(3-2*n)},Xo=600,Pt={wavelength:1.5,height:.15,lee:.24},Za={wavelength:8,height:.5,lee:.3},$a=[32,55],ka={x:3.46+2.1*Math.sin(2.0944)+.4*-Math.cos(2.0944),z:2-2.1*Math.cos(2.0944)+.4*-Math.sin(2.0944),r:[1.2,2.8]};function ir(i,a){const e=St(i/26+5.1,a/21-2.7,11)+.5*St(i/9.5-1.3,a/8+4.4,12);return ha(.04,.3,e)}function vn(i,a){if(i<1-a){const n=i/(1-a);return n*n*(2-n)}const e=(i-(1-a))/a;return(1-e)*(1-e)}function lr(i,a){const e=ir(i,a);if(e<=0)return 0;const n=a/Pt.wavelength+.8*St(i/7.5+3.3,a/11-1.9,13)+.18*St(i/2.6,a/3.4+8.1,14),o=Pt.height*(.7+.6*(St(i/13-4,a/13+2,16)+.5));return e*o*(vn(n-Math.floor(n),Pt.lee)-.35)}function cr(i,a){const e=ha(.12,.34,St(i/38+9.7,a/31-6.1,15));if(e<=0)return 0;const n=a/Za.wavelength+.45*St(i/24-2.2,a/28+7.3,17);return e*Za.height*(vn(n-Math.floor(n),Za.lee)-.4)}function Ao(i,a){const e=Math.hypot(i,a);if(e>=Xo)return 0;let n=0;for(const[l,c,r]of sr)n+=c*St(i/l+17.3*r,a/l-4.1*r,r);const o=ha(ka.r[0],ka.r[1],Math.hypot(i-ka.x,a-ka.z));n+=o*(cr(i,a)*(1-ha(150,220,e))+lr(i,a)*(1-ha($a[0],$a[1],e)));const t=e<200?1:1-(e-200)/(Xo-200);return n*t*t*(3-2*t)}const Wt=.3,Ja=Object.fromEntries(Object.keys(So).map(i=>[i,Ct(...mn(i))])),Qa=([i,a])=>`vec2(${i.toFixed(2)}, ${a.toFixed(2)})`,zo=`
// (Dave Hoskins's hashes without sine: plain arithmetic, cheaper than a sine on most GPUs; good
// over the yard's range of cells)
float yHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}
vec2 yHash2(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}
float yNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(yHash(i), yHash(i + vec2(1, 0)), u.x), mix(yHash(i + vec2(0, 1)), yHash(i + vec2(1, 1)), u.x), u.y);
}
float yFbm(vec2 p) {
    float s = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { s += a * yNoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; }
    return s;
}
// the same, leaving out the octaves finer than about a pixel (px: a pixel, in p's units), each
// faded to its mean as it nears that
float yFbmPx(vec2 p, float px) {
    float s = 0.0, a = 0.5, f = 1.0;
    for (int i = 0; i < 4; i++) {
        float k = smoothstep(1.0, 0.5, px * f);
        s += a * mix(0.5, yNoise(p), k);
        if (k <= 0.0) { s += 0.5 * a * (1.0 - pow(0.5, float(3 - i))); break; }   // (the rest, at their means)
        p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; f *= 2.03;
    }
    return s;
}
// Pebbles: a jittered grid of stones (cell size m), each a low, uneven dome of its own shape, turn
// and shade, on in a share (cover) of the cells; returns its height (m) and in .yz the slope it bends the
// normal by; .w the stone's shade (0..1), -1 where there's none. A stone reaches at most 0.4 of a
// cell past its own, so only the four cells nearest the point need looking at.
vec4 pebbles(vec2 p, float size, float cover, float seed) {
    vec2 g = p / size, i = floor(g), f = fract(g);
    vec2 o = step(0.5, f) - 1.0;   // the 2 x 2 cells round the point: from -1 or 0
    vec4 best = vec4(0.0, 0.0, 0.0, -1.0);
    for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
        vec2 c = o + vec2(float(x), float(y));
        vec2 h = yHash2(i + c + seed);
        if (h.x > cover) continue;
        vec2 h2 = yHash2(i + c + seed + 37.1);
        vec2 centre = c + 0.15 + 0.7 * h2 - f;           // from here to the stone's middle, in cells
        float a = 6.2832 * h.y, ca = cos(a), sa = sin(a);
        vec2 q = vec2(ca * centre.x + sa * centre.y, -sa * centre.x + ca * centre.y);
        q.x *= 1.0 + 0.7 * fract(h.y * 7.13);               // longer one way
        float r = (0.14 + 0.3 * fract(h2.x * 5.31)) * (1.0 + 0.22 * dot(normalize(q + 1e-4), normalize(h2 - 0.5)));
        float d2 = dot(q, q) / (r * r);
        if (d2 < 1.0) {
            float hgt = pow(1.0 - d2, 0.6) * r * size * 0.6;
            if (hgt > best.x) best = vec4(hgt, -centre / r * 1.1 * (0.6 + 0.8 * d2), fract(h2.y * 13.1));
        }
    }
    return best;
}
// The relief's own noise (nearRelief's, the same numbers: integer hashes, as uints), for where the
// sand has gathered (sandField) and the ripples' crests beyond where the mesh carries them.
float rHash(int ix, int iy, int seed) {
    uint h = (uint(ix) * 374761393u) ^ (uint(iy) * 668265263u) ^ (uint(seed) * 2246822519u);
    h = (h ^ (h >> 13u)) * 1274126177u;
    return float(h ^ (h >> 16u)) / 4294967296.0;
}
float rNoise(vec2 p, int seed) {
    vec2 i = floor(p), f = p - i;
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    int ix = int(i.x), iy = int(i.y);
    float a = rHash(ix, iy, seed), b = rHash(ix + 1, iy, seed), c = rHash(ix, iy + 1, seed), d = rHash(ix + 1, iy + 1, seed);
    return (a + (b - a) * u.x) * (1.0 - u.y) + (c + (d - c) * u.x) * u.y - 0.5;
}
float sandField(vec2 p) {
    float n = rNoise(vec2(p.x / 26.0 + 5.1, p.y / 21.0 - 2.7), 11) + 0.5 * rNoise(vec2(p.x / 9.5 - 1.3, p.y / 8.0 + 4.4), 12);
    return smoothstep(0.04, 0.3, n);
}
// the ripples' slope north-south (dh/dz), from their crests' profile, for shading where the mesh
// doesn't carry them (its warp's own slope left out)
float rippleSlope(vec2 p, float sf) {
    float ph = p.y / ${Pt.wavelength.toFixed(4)} + 0.8 * rNoise(vec2(p.x / 7.5 + 3.3, p.y / 11.0 - 1.9), 13) + 0.18 * rNoise(vec2(p.x / 2.6, p.y / 3.4 + 8.1), 14);
    float t = fract(ph), lee = ${Pt.lee.toFixed(3)};
    float d = t < 1.0 - lee ? (4.0 * t / (1.0 - lee) - 3.0 * t * t / ((1.0 - lee) * (1.0 - lee))) / (1.0 - lee) : -2.0 * (1.0 - (t - 1.0 + lee) / lee) / lee;
    return sf * ${Pt.height.toFixed(4)} * d / ${Pt.wavelength.toFixed(4)};
}
const vec2 GEO_BRADBURY = ${Qa(Ja.bradbury)}, GEO_LINK = ${Qa(Ja.link)}, GEO_HOTTAH = ${Qa(Ja.hottah)};
// the cells of a Voronoi pattern (the outcrops' slabs): the distance to the nearest point, and
// half the gap to the next nearest (how far in from a crack)
vec2 slabCells(vec2 q) {
    vec2 i = floor(q), f = q - i;
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = vec2(float(x), float(y));
        int cx = int(i.x) + x, cy = int(i.y) + y;
        vec2 o = vec2(rHash(cx, cy, 31), rHash(cx, cy, 32));
        float d = length(g + o - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return vec2(d1, (d2 - d1) * 0.5);
}
uniform vec3 uSandA;   // the sand's colour (linear albedo)
uniform vec3 uSandB;   // darker grit and rock
vec3 stoneColour(float shade) {
    // dusty basalt: from dark grey-brown to the sand's own colour, a few lighter
    vec3 dark = mix(uSandB, uSandA, 0.3) * vec3(0.95, 1.0, 1.12);
    return mix(dark, uSandA * 1.02, smoothstep(0.05, 0.95, shade)) * (0.88 + 0.24 * fract(shade * 7.7));
}
// large patches: sand drifts lighter, gravel darker (0..1)
float yardPatchy(vec2 p, float px) { return smoothstep(0.35, 0.75, yFbmPx(p * 0.045 + 3.0, px * 0.045)); }
// (where the ground has them baked, the patches from its map, and how far to take them from it)
float yardPatchyMap = 0.0, yardPatchyW = 0.0;
// The distance (m) to the foot of the rock the APXS is put on (rocks.js), or far.
uniform sampler2D uFoot;
uniform vec4 uFootBox;
float rockFoot(vec2 p) {
    vec2 uv = (p - uFootBox.xy) * uFootBox.z;
    if (uFootBox.w <= 0.0 || any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 1e3;
    return texture2D(uFoot, uv).r * ${Wt.toFixed(3)};
}
vec3 yardSurface(vec3 pos, float px, inout vec3 n, out float ao) {
    vec2 p = pos.xz;
    // the patches, faded to their mean as a pixel grows past them (and then not worked out at all)
    float patchy = 0.35;
    if (px < 40.0) {
        float pp = yardPatchyW < 1.0 ? yardPatchy(p, px) : 0.0;
        patchy = mix(mix(pp, yardPatchyMap, yardPatchyW), 0.35, smoothstep(10.0, 40.0, px));
    }
    float grit = px < 2.0 ? mix(yFbmPx(p * 0.9, px * 0.9), 0.47, smoothstep(0.5, 2.0, px)) : 0.47;
    // where wind-blown sand has gathered (surface.js's sandField): smoother and paler, fewer stones
    float sf = px < 6.0 ? sandField(p) * (1.0 - smoothstep(2.0, 6.0, px)) : 0.0;
    patchy *= 1.0 - 0.8 * sf;
    vec3 albedo = mix(uSandA, uSandB, (0.16 * patchy + 0.2 * grit) * (1.0 - 0.6 * sf)) * (1.0 + 0.07 * sf);
    ao = 1.0;
    // the ripples on it, as shading where the ground's mesh no longer carries them (RIPPLE_MESH)
    float rr = length(p);
    // (and their lee faces a little darker, as the steep side away from the wind is in the photographs
    // even in a high Sun: the shade of the sky's light, which the yard's lighting leaves out)
    float ripNear = smoothstep(0.35, 0.12, px);
    if (ripNear > 0.0 && sf > 0.0) {
        float d = rippleSlope(p, sf);
        float ripFar = smoothstep(${($a[0]-6).toFixed(1)}, ${$a[1].toFixed(1)}, rr);
        n.z -= d * ripFar * ripNear;
        albedo *= 1.0 + clamp(d * 0.16, -0.11, 0.04) * ripNear;
    }
    // the ground along the way Curiosity came (route.js): stonier towards Bradbury Landing (the
    // pebbly plain); round the landing itself, the blast zone, where the descent stage's rockets
    // scoured the bright dust off (dark from orbit, in streaks out from where it set down); and round
    // "Link" and "Hottah", the pale, fractured conglomerate of an old streambed, in slabs
    if (px < 3.0) {
        float plain = smoothstep(90.0, 330.0, rr) * (1.0 - sf);
        patchy = mix(patchy, 0.8, 0.55 * plain);
        albedo *= 1.0 - 0.07 * plain;
        vec2 db = p - GEO_BRADBURY;
        float rb = length(db);
        if (rb < 34.0) {
            float streak = rNoise(vec2(atan(db.y, db.x) * 7.0, rb * 0.04), 21) + 0.5;
            float blast = (1.0 - smoothstep(4.0, 32.0, rb)) * mix(0.55, 1.0, streak);
            albedo *= 1.0 - 0.2 * blast;
        }
        float slabs = 0.0;
        for (int k = 0; k < 2; k++) {
            vec2 c = k == 0 ? GEO_LINK : GEO_HOTTAH;
            float rad = k == 0 ? 16.0 : 21.0;
            slabs = max(slabs, (1.0 - smoothstep(rad * 0.45, rad, distance(p, c))));
        }
        if (slabs > 0.0) {
            slabs *= smoothstep(-0.02, 0.2, rNoise(p / 4.5 + 7.7, 22) + 0.25 * (slabs - 0.5));
            // (blocks a metre or two across, irregular: the cells' grid bent by a noise)
            vec2 q = p / 1.5 + 0.35 * vec2(rNoise(p * 0.6, 23), rNoise(p * 0.6 + 5.0, 24));
            vec2 v = slabCells(q);
            float crack = (1.0 - smoothstep(0.02, 0.05 + px / 1.5, v.y)) * (1.0 - smoothstep(0.05, 0.25, px));
            albedo = mix(albedo, vec3(0.4, 0.33, 0.25) * (0.92 + 0.16 * rHash(int(floor(v.x * 97.0)), 3, 25)), slabs * 0.6);
            albedo *= 1.0 - 0.28 * crack * slabs;
            patchy *= 1.0 - 0.7 * slabs;
        }
    }
    // stones in two sizes, each only where a pixel is well smaller than they are: gravel and fine
    // grit, more of them where the ground is gravelly (anything bigger is a stone of its own:
    // rocks.js)
    // Where a size is too small to draw, its average tone stays (the stones cover about a third of
    // their cells' area), with a speckle at its own scale while that's still bigger than a pixel.
    float fade1 = smoothstep(0.02, 0.008, px), fade2 = smoothstep(0.006, 0.0025, px);
    vec3 stoneMean = stoneColour(0.45);
    float cover1 = (0.1 + 0.22 * patchy) * (1.0 - 0.85 * sf), cover2 = (0.3 + 0.2 * patchy) * (1.0 - 0.6 * sf);
    float speck1 = smoothstep(0.12, 0.03, px) * (1.0 - fade1);
    float speckled = speck1 > 0.0 ? 1.6 * speck1 * (yNoise(p * 16.7 + 3.1) - 0.5) : 0.0;
    albedo = mix(albedo, stoneMean, cover1 * 0.3 * 0.75 * (1.0 - fade1) * (1.0 + speckled));
    albedo = mix(albedo, stoneMean * 1.05, cover2 * 0.3 * 0.7 * (1.0 - fade2));
    if (fade1 > 0.0) {
        vec4 b = pebbles(p, 0.06, cover1, 11.0);
        if (b.w >= 0.0) {
            n.xz += b.yz * fade1 * 0.8;
            albedo = mix(albedo, stoneColour(b.w), fade1 * 0.75);
        }
    }
    if (fade2 > 0.0) {
        vec4 c = pebbles(p, 0.016, cover2, 23.0);
        if (c.w >= 0.0) {
            n.xz += c.yz * fade2 * 0.6;
            albedo = mix(albedo, stoneColour(c.w) * 1.05, fade2 * 0.7);
        }
    }
    // grain: speckle too fine to resolve becomes a gentle tone change, and a fine roughness
    if (px < 0.012) {
        float speck = yNoise(p * 160.0);
        albedo *= mix(1.0, 0.88 + 0.24 * speck, smoothstep(0.012, 0.003, px));
        float g = smoothstep(0.004, 0.0015, px);
        if (g > 0.0) n.xz += (vec2(yNoise(p * 420.0), yNoise(p * 420.0 + 7.7)) - 0.5) * 0.25 * g;
    }
    // round the rock's foot: less of the sky the closer (and of the light off the rock's own sides),
    // the grains in its lee a little darker, and in the crease where the sand meets it, hardly any
    // light at all
    float foot = rockFoot(p);
    if (foot < ${Wt.toFixed(3)}) {
        ao *= 1.0 - 0.6 * exp(-foot / 0.07);
        albedo *= (1.0 - 0.5 * exp(-foot / 0.016)) * (1.0 - 0.2 * exp(-foot / 0.05));
    }
    n = normalize(n);
    return albedo;
}
`,j={R:.25,width:.4,count:19,pitch:15*Math.PI/180,first:99*Math.PI/180,height:.0075,thick:.005,print:.011,zigzag:.034,segments:4,morse:{letters:[".---",".--.",".-.."],unit:.021,across:[.075,0,-.075],hole:.022,raise:.0035}},ko=j.pitch*j.R,hr=i=>[...i].reduce((a,e,n)=>a+(e==="."?1:3)+(n?1:0),0),ur=Math.max(...j.morse.letters.map(hr))*j.morse.unit,dr=(j.count-1)*ko+((2*Math.PI-(j.count-1)*j.pitch)*j.R-ur)/2,fr=j.morse.letters.map(i=>{const a=[];let e=0;for(const n of i){const o=n==="."?1:3;a.push([e,e+o]),e+=o+1}return a});function Ut(i){const a=j.width/j.segments,e=((i+j.width/2)/a%2+2)%2;return j.zigzag*(Math.abs(e-1)-.5)}const be=i=>i.toFixed(6),pr=fr.map(i=>`vec4(${be(i[0][0])}, ${be(i[0][1])}, ${be(i[1][0])}, ${be(i[1][1])}), vec4(${be(i[2][0])}, ${be(i[2][1])}, ${be(i[3]?.[0]??-9)}, ${be(i[3]?.[1]??-9)})`).join(", "),gn=`
const float TR_R = ${be(j.R)};
const float TR_C = ${be(2*Math.PI*j.R)};
const float TR_P = ${be(ko)};
const float TR_N = ${j.count}.0;
const float TR_SEG = ${be(j.width/j.segments)};
const float TR_ZZ = ${be(j.zigzag)};
const float TR_COS = ${be(Math.cos(Math.atan(j.zigzag/(j.width/j.segments))))};
const float TR_FIRST = ${be(j.first)};
const float TR_MORSE = ${be(dr)};
const float TR_UNIT = ${be(j.morse.unit)};
const vec4 TR_MARKS[6] = vec4[6](${pr});
const vec3 TR_ROWS = vec3(${j.morse.across.map(be).join(", ")});
float treadPrint(float s, float v, float aa) {
    if (abs(v) > ${be(j.width/2+.01)}) return 0.0;
    s = mod(s, TR_C);
    // the grousers: the nearest centreline (each zigzags across the wheel), and how far off it,
    // square to it
    float zz = TR_ZZ * (abs(mod((v + ${be(j.width/2)}) / TR_SEG, 2.0) - 1.0) - 0.5);
    float k = (s - zz) / TR_P;
    float kr = floor(k + 0.5);
    float on = (kr > -0.5 && kr < TR_N - 0.5) || kr > ${be(2*Math.PI/j.pitch-.5)} ? 1.0 : 0.0;
    float d = abs(k - kr) * TR_P * TR_COS;
    float depth = on * (1.0 - smoothstep(${be(j.print/2)} - aa, ${be(j.print/2)} + aa, d)) * ${be(j.height)};
    // the holes: rounded bars, a letter a row
    float m = (s - TR_MORSE) / TR_UNIT;
    if (m > -0.5 && m < 13.5) {
        float raise = 0.0;
        for (int r = 0; r < 3; r++) {
            float dv = abs(v - TR_ROWS[r]) - ${be(j.morse.hole/2)};
            if (dv > aa) continue;
            for (int q = 0; q < 2; q++) {
                vec4 ab = TR_MARKS[r * 2 + q];
                for (int h = 0; h < 2; h++) {
                    vec2 e = h == 0 ? ab.xy : ab.zw;
                    if (e.x < -1.0) continue;
                    // (the bar a little short of its units, so they stand apart)
                    float hl = (e.y - e.x) * 0.5 * TR_UNIT - ${be(.15*j.morse.unit)};
                    float du = abs(m * TR_UNIT - (e.x + e.y) * 0.5 * TR_UNIT) - hl;
                    vec2 q2 = max(vec2(du, dv) + 0.004, 0.0);
                    float sd = length(q2) + min(max(du, dv) + 0.004, 0.0) - 0.004;
                    raise = max(raise, 1.0 - smoothstep(-aa, aa, sd));
                }
            }
        }
        depth -= raise * ${be(j.morse.raise)};
    }
    return depth;
}
// The same, from a wheel's rim angle g (radians) at the point.
float treadPrintAt(float g, float v, float aa) { return treadPrint((g - TR_FIRST) * TR_R, v, aa); }
`,_a=30,Da=5,mr=128,vr=48,eo=.04;function gr(i){const a=[];let e=i.r_in;for(;e>.3&&(e=Math.max(e/i.ratio,0),!(e*(i.ratio-1)<eo));)a.push(e);for(let o=a.at(-1)-eo;o>.2;o-=eo)a.push(o);a.reverse();const n=Array.from({length:i.n_r},(o,t)=>i.r_in*i.ratio**t);return{radii:[...a,...n],innerCount:a.length}}function*xr({meta:i,relief:a,colourMap:e,pano:n,panoMeta:o,hidden:t,air:l,trail:c,under:r=0}){const{radii:d,innerCount:p}=gr(i),h=i.n_az,v=d.length,w=h+1,f=new Float32Array(v*w*3),z=new Float32Array(v*w*2),k=mt;for(let R=0;R<v;R++){const O=d[R],Y=O/k,W=Math.sin(Y),ce=Math.cos(Y),ve=R-p,xe=(Math.max(ve,0)+.5)/i.n_r;for(let he=0;he<w;he++){const De=he%h,E=De*2*Math.PI/h,H=Math.sin(E),Me=Math.cos(E);let K=ve>=0?a[ve*h+De]*i.height_unit:0;const Ae=O*H,g=O*Me;K+=Ao(Ae,-g);const ue=(R*w+he)*3;f[ue]=(k+K)*W*H,f[ue+1]=(k+K)*ce-k,f[ue+2]=-(k+K)*W*Me,z[(R*w+he)*2]=(he+.5)/h,z[(R*w+he)*2+1]=xe}R%24===23&&(yield)}const F=new Float32Array(f.length),M=(R,O,Y)=>{const W=(R*w+O)*3;return Y.set(f[W],f[W+1],f[W+2])},q=new m,Z=new m,b=new m,ae=new m,L=new m;for(let R=0;R<v;R++){for(let O=0;O<w;O++){M(Math.min(v-1,R+1),O,q),M(Math.max(0,R-1),O,Z),M(R,(O+1)%h,b),M(R,(O-1+h)%h,ae),q.sub(Z),b.sub(ae),L.crossVectors(b,q).normalize(),L.y<0&&L.negate();const Y=(R*w+O)*3;F[Y]=L.x,F[Y+1]=L.y,F[Y+2]=L.z}R%32===31&&(yield)}const N=yr({colourMap:e,pano:n,panoMeta:o,hidden:t,air:l,trail:c}),J=new Ba;J.name="yard-ground",J.matrixAutoUpdate=!1;const C=R=>d.findIndex(O=>O>R),le=[...new Set([0,C(6),C(25),p,...[300,1500,8e3,4e4].map(C),v-1])].sort((R,O)=>R-O),me=new fo,re=new xo,S=new m,T=[];for(let R=0;R<le.length-1;R++){const O=le[R],Y=le[R+1];if(Y<=O)continue;const W=O*w,ce=(Y+1)*w,ve=new Ce(f.subarray(W*3,ce*3),3),xe=new Ce(F.subarray(W*3,ce*3),3),he=new Ce(z.subarray(W*2,ce*2),2),De=[],E=d[O]>=5.5?[1,2,4]:[1];for(let H=0;H<h;H+=_a){const Me=E.map(g=>{const ue=[];for(let lt=O;lt<Y;lt+=g)d[Math.min(lt+g,Y)]>r&&ue.push([lt,Math.min(lt+g,Y)]);const de=new Uint32Array(ue.length*_a*6);let it=0;for(const[lt,Ha]of ue)for(let ct=H;ct<H+_a;ct++){const vt=(lt-O)*w+ct,pa=vt+1,Dt=(Ha-O)*w+ct,ma=Dt+1;de[it++]=vt,de[it++]=pa,de[it++]=Dt,de[it++]=pa,de[it++]=ma,de[it++]=Dt}return new Ce(de,1)}),K=new Et;K.setAttribute("position",ve),K.setAttribute("normal",xe),K.setAttribute("uv",he),K.setIndex(Me[0]),K.userData.lods=Me,re.makeEmpty();for(let g=O;g<=Y;g++)for(let ue=H;ue<=H+_a;ue++)re.expandByPoint(M(g,ue,S));re.getBoundingSphere(me),K.boundingSphere=me.clone(),K.boundingBox=re.clone();const Ae=new st(K,N);Ae.receiveShadow=d[O]<30,Ae.matrixAutoUpdate=!1,Ae.name=`ground ${O}-${Y} ${H}`,J.add(Ae),De.push(Ae)}T.push({from:d[O],to:d[Y],meshes:De,strides:E,stride:1}),yield}const V=4,ee=4,ie=[];for(let R=0;R<v;R+=V)ie.push(R);ie.at(-1)!==v-1&&ie.push(v-1);const ne=h/ee+1,Se=ie.length*ne,Q=new Float32Array(Se*3),y=new Float32Array(Se*3),$=new Float32Array(Se*2);ie.forEach((R,O)=>{for(let Y=0;Y<ne;Y++){const W=R*w+Y*ee,ce=O*ne+Y;Q.set(f.subarray(W*3,W*3+3),ce*3),y.set(F.subarray(W*3,W*3+3),ce*3),$.set(z.subarray(W*2,W*2+2),ce*2)}});const U=[],X=new Ce(Q,3),G=new Ce(y,3),oe=new Ce($,2),P=h/ee/6;for(let R=0;R<h/ee;R+=P){const O=new Uint32Array((ie.length-1)*P*6);let Y=0;for(let ve=0;ve<ie.length-1;ve++)for(let xe=R;xe<R+P;xe++){const he=ve*ne+xe,De=he+1,E=he+ne,H=E+1;O[Y++]=he,O[Y++]=De,O[Y++]=E,O[Y++]=De,O[Y++]=H,O[Y++]=E}const W=new Et;W.setAttribute("position",X),W.setAttribute("normal",G),W.setAttribute("uv",oe),W.setIndex(new Ce(O,1)),re.makeEmpty();for(let ve=0;ve<ie.length;ve++)for(let xe=R;xe<=R+P;xe++)re.expandByPoint(S.fromArray(Q,(ve*ne+xe)*3));W.boundingSphere=re.getBoundingSphere(new fo),W.boundingBox=re.clone(),W.userData.lods=[W.index];const ce=new st(W,N);ce.matrixAutoUpdate=!1,ce.visible=!1,ce.name=`ground coarse ${R}`,J.add(ce),U.push(ce)}return yield,{group:J,material:N,radii:d,bands:T,coarse:U,heightAt:(R,O)=>bt(R,O,i,a)}}function bt(i,a,e,n){const o=Math.hypot(i,a);let t=Ao(i,a);if(o>e.r_in){const l=Math.log(o/e.r_in)/Math.log(e.ratio),r=(Math.atan2(i,-a)+2*Math.PI)%(2*Math.PI)/(2*Math.PI)*e.n_az,d=Math.min(e.n_r-2,Math.floor(l)),p=Math.floor(r)%e.n_az,h=(p+1)%e.n_az,v=l-d,w=r-Math.floor(r),f=(z,k)=>n[z*e.n_az+k]*e.height_unit;t+=(f(d,p)*(1-w)+f(d,h)*w)*(1-v)+(f(d+1,p)*(1-w)+f(d+1,h)*w)*v}return t-o*o/(2*mt)}function yr({colourMap:i,pano:a,panoMeta:e,hidden:n,air:o,trail:t}){const l=new wo({color:16777215}),c={...o,uColourMap:{value:i},uPano:{value:a},uPanoLayers:{value:new et(a.userData.layers,a.userData.strip,a.image.width,a.userData.full)},uHidden:{value:n},uPanoAz:{value:new Qe(...e.az)},uPanoEl:{value:new Qe(...e.el)},uPanoScale:{value:e.scale},uPanoEye:{value:new m(0,e.camera_h,0)},uHidEl:{value:new Qe(...e.hidden.el)},uHidD:{value:new Qe(...e.hidden.log_d)},uPanoOn:{value:1},uFade:{value:1},uOnGlobe:{value:0},uRim:{value:new Qe(215e3,262e3)},uMapGain:{value:new m(1,1,1)},uMapLumSite:{value:Mr(i)},uDetailMap:{value:null},uPatchMap:{value:null},uGale:{value:null},uGaleBox:{value:Array.from({length:Da},()=>new et(0,0,1e-9,0))},uGaleOn:{value:0},uGaleK:{value:1},uGaleSite:{value:0},uGrade:{value:1},uSandA:o.uSandA,uSandB:o.uSandB,uTrail:t.uniform,uTrailN:t.count,uTrailRun:t.run,uTrailChunk:t.chunks,uRutMean:t.rutMean,uTrailBox:t.box,uRuts:t.ruts,uTrailPhase:t.phase};return l.userData.uniforms=c,l.stencilWrite=!0,l.stencilWriteMask=0,l.stencilRef=1,l.stencilFunc=Ln,l.onBeforeCompile=r=>{Object.assign(r.uniforms,c),r.vertexShader=r.vertexShader.replace("#include <common>",`#include <common>
${Xt}
varying vec3 vYard;
varying vec3 vAirIn;
varying vec3 vAirT;
varying vec3 vSunT;
varying vec2 vMapUv;
varying vec2 vAE;`).replace("#include <begin_vertex>",`#include <begin_vertex>
    vYard = position;
    vMapUv = uv;
    {
        // the place on the pictures' grid: along the ground from the site, east and south
        // (position's own x and z are off it by the height there over the radius: 50 m at Mount Sharp)
        vec3 q = position - MARS_C;
        float l = length(q.xz);
        vAE = l > 1e-3 ? q.xz * (atan(l, q.y) * MARS_R / l) : q.xz;
    }
    {
        vec3 dv = position - uCamPos;
        float dist = length(dv);
        vAirIn = airLight(uCamPos, dv / max(dist, 1e-3), dist, vAirT);
        // the sunlight here, relative to the site's (the light's colour is the site's)
        vSunT = sunTransmit(position) / max(sunTransmit(vec3(0.0)), vec3(1e-4));
    }`),r.fragmentShader=r.fragmentShader.replace("#include <common>",`#include <common>
${Xt}
${zo}
${gn}
${br}
${xn}
uniform sampler2D uColourMap;
uniform highp sampler2DArray uPano;
uniform sampler2D uHidden;
uniform vec4 uPanoLayers;   // strips, a strip's width and a layer's (px, with its apron), the whole width
uniform vec2 uPanoAz, uPanoEl, uHidEl, uHidD, uRim;
uniform float uPanoScale, uPanoOn, uFade, uMapLumSite, uOnGlobe;
uniform sampler2D uDetailMap, uPatchMap;   // the mid-scale detail and the close-up's patches (buildDetailMap)
uniform vec3 uPanoEye, uMapGain;
uniform highp sampler2DArray uGale;
uniform vec4 uGaleBox[${Da}];
uniform float uGaleOn, uGaleK, uGrade, uGaleSite;
varying vec3 vYard;
varying vec3 vAirIn;
varying vec3 vAirT;
varying vec3 vSunT;
varying vec2 vMapUv;
varying vec2 vAE;
float yardAo = 1.0;
// The pictures from orbit at this point (gale_maps.py): their light and shade, in octaves, from the
// finest square that reaches it, each faded out over the edge of its square into the next coarser
// (so at most two looked up); how much of the point they cover in cover. Faded out at the yard's
// rim, and round the site, where the yard's own ground is, to what they are at the site.
float galeDetail(vec2 ae, vec2 dx, vec2 dy, out float cover) {
    float d = 0.0, left = 1.0;
    for (int i = ${Da-1}; i >= 0; i--) {
        vec4 b = uGaleBox[i];
        vec2 uv = (ae - b.xy) * b.z + 0.5;
        vec2 e = abs(uv - 0.5) * 2.0;
        float w = 1.0 - smoothstep(0.8, 0.97, max(e.x, e.y));
        if (w <= 0.0) continue;
        float v = textureGrad(uGale, vec3(uv, float(i)), dx * b.z, dy * b.z).r;
        d += left * w * (v * 255.0 - ${mr.toFixed(1)});
        left *= 1.0 - w;
        if (left < 0.002) break;
    }
    float r = length(ae);
    float k = smoothstep(30.0, 150.0, r);
    cover = (1.0 - left) * k;
    return mix(uGaleSite, d * ${(1/vr).toFixed(6)}, k) * (1.0 - smoothstep(170000.0, 215000.0, r)) * uGaleK;
}
// The panorama's colour at this point and how far to trust it (0..1).
vec4 panoAt(vec3 p) {
    vec3 d = p - uPanoEye;
    float hd = length(d.xz);
    // (too close to where it was taken, or the camera too far from there: see near, below)
    float camOff = length(uCamPos.xz - uPanoEye.xz);
    if (hd < 40.0 || uPanoOn <= 0.0 || camOff > 170.0) return vec4(0.0);
    float az = degrees(atan(d.x, -d.z));
    if (az < 0.0) az += 360.0;
    float el = degrees(atan(d.y, hd));
    vec2 uv = vec2((az - uPanoAz.x) / (uPanoAz.y - uPanoAz.x), (el - uPanoEl.x) / (uPanoEl.y - uPanoEl.x));
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0.0);
    // the strip it's in (decode-worker.js), its first row the top
    float px = uv.x * uPanoLayers.w;
    float layer = min(floor(px / uPanoLayers.y), uPanoLayers.x - 1.0);
    vec4 c = texture(uPano, vec3((px - layer * uPanoLayers.y + 1.0) / uPanoLayers.z, 1.0 - uv.y, layer));
    // softly in at the ends of its sweep, and its top and bottom
    c.a *= smoothstep(0.0, 0.04, uv.x) * smoothstep(1.0, 0.96, uv.x) * smoothstep(0.0, 0.03, uv.y);
    // what the camera couldn't see from there: ground nearer that stood higher
    float ld = (log(max(hd, 20.0)) - uHidD.x) / (uHidD.y - uHidD.x);
    float hid = mix(uHidEl.x, uHidEl.y, texture2D(uHidden, vec2((clamp(ld, 0.0, 1.0) * 63.0 + 0.5) / 64.0, az / 360.0 + 0.5 / 720.0)).r);
    float seen = smoothstep(-0.25, 0.05, el - hid);
    // seen from near where it was taken: the angle between our ray and the panorama's, and the
    // camera's distance from there. Only beyond 40 to 90 m, where the yard's own ground (its ripples,
    // the trail) gives way to what the panorama shows; and faded in as the camera comes the last
    // 170 m along the trail, the same everywhere: gated by the angle alone, it spread in from the far
    // ground over the last second or two, and the ground ahead of the rover changed as it arrived.
    vec3 a = normalize(p - uCamPos), b = normalize(d);
    float off = degrees(acos(clamp(dot(a, b), -1.0, 1.0)));
    float near = smoothstep(40.0, 90.0, hd) * (1.0 - smoothstep(4.0, 12.0, off)) * (1.0 - smoothstep(30.0, 170.0, camOff));
    return vec4(c.rgb * uPanoScale, c.a * seen * near * uPanoOn);
}`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
    float yardPx = max(length(fwidth(vYard)), 1e-4);
    float yardDetail = 1.0;   // the pictures' light and shade, and the mottling (for uOnGlobe)
    // where the panorama covers it, or (from high up) the engine's globe still shows, the ground's
    // own colour isn't seen: none of its detail is worked out there
    // (the baked maps are looked up inside branches, so with the gradients from here)
    vec2 mapDx = dFdx(vMapUv), mapDy = dFdy(vMapUv);
    vec2 aeDx = dFdx(vAE), aeDy = dFdy(vAE);
    vec4 yardPc = panoAt(vYard);
    float yardRim = 1.0 - smoothstep(uRim.x, uRim.y, length(vYard.xz));
    if (yardPc.a < 0.999 && uFade * yardRim > 0.001) {
        vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);   // (view to world: the transpose)
        // the yard's own sand, worked out where a pixel is small enough to show its detail (beyond
        // that, its colour as it is where a pixel is too big for any of it: the same, at a glance)
        float nearGround = 1.0 - smoothstep(4.0, 12.0, yardPx);
        vec3 sandFar;
        { vec3 n0 = nw; float ao0; sandFar = yardSurface(vYard, 1e4, n0, ao0); }
        vec3 mapCol = texture2D(uColourMap, vMapUv).rgb;
        mapCol = mix(mapCol / 12.92, pow((mapCol + 0.055) / 1.055, vec3(2.4)), step(0.04045, mapCol)) * uMapGain;
        // the map's light and dark, in the ground's own colours (the engine's map is redder than the
        // ground looks from on it), keeping a little of its hue (the dark dunes stay grey): the
        // sand's own colour where the map is as bright as it is at the site. From high up, as the
        // yard's ground fades in over the engine's globe, the map's own colours (uGrade: index.js).
        // (The map's hue only from a few km off: closer, the sand's own.)
        // (the site's brightness with the pictures' light and shade there, when they're on)
        float mapK = clamp(dot(mapCol, vec3(0.2126, 0.7152, 0.0722)) / (uMapLumSite * exp2(uGaleOn * uGaleSite * uGaleK)), 0.25, 1.8);
        if (uGrade > 0.0) {
            vec3 graded = sandFar * mapK;
            float hueFar = smoothstep(1500.0, 20000.0, distance(vYard, uCamPos));
            graded = mix(graded, mapCol * (dot(graded, vec3(0.333)) / max(dot(mapCol, vec3(0.333)), 1e-4)), 0.25 * hueFar);
            mapCol = mix(mapCol, graded, uGrade);
        }
        // detail between the map's (kilometres) and the close-up's (centimetres): mottling of dark
        // sand and pale rock, and small craters, faded in as a pixel gets small enough to show them
        // (none right round the site, where the panorama and the yard's own ground are)
        // Where the pictures from orbit reach, theirs instead (the real ground's light and shade).
        float galeCover = 0.0;
        float gale = uGaleOn > 0.0 ? galeDetail(vAE, aeDx, aeDy, galeCover) : 0.0;
        float midOn = smoothstep(70.0, 200.0, length(vYard.xz)) * (1.0 - galeCover);
        float mid = midOn > 0.001 ? mix(1.0, midDetail(vYard, yardPx, textureGrad(uDetailMap, vMapUv, mapDx, mapDy)), midOn) : 1.0;
        mapCol *= mid;
        if (nearGround > 0.0) {
            vec3 nd = nw;
            // the patches from the baked map, but round the site (inside the map's first ring, and
            // where the sand's mesh meets the ground) worked out here, as the sand works them out
            yardPatchyW = smoothstep(80.0, 100.0, length(vYard.xz));
            if (yardPatchyW > 0.0) yardPatchyMap = textureGrad(uPatchMap, vMapUv, mapDx, mapDy).r;
            vec3 sand = trailMark(vYard, yardPx, yardSurface(vYard, yardPx, nd, yardAo), nd);
            nw = normalize(mix(nw, nd, nearGround));
            // near: the yard's own sand, lighter and darker as the map is round the site
            mapCol = mix(mapCol, sand * mapK * mid, nearGround);
        }
        diffuseColor.rgb = mapCol * exp2(gale);
        yardDetail = exp2(gale) * mid;
        normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
    }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
    reflectedLight.directDiffuse *= vSunT;
    reflectedLight.indirectDiffuse *= yardAo;`).replace("#include <opaque_fragment>",`
    {
        vec4 pc = yardPc;
        vec3 lit = outgoingLight * vAirT + vAirIn;
        lit = mix(lit, pc.rgb, pc.a);
        float rim = yardRim;
        // over the engine's globe (seen through the same air) as it fades in from above
        // High up, the engine's own picture of the globe with the ground's detail on it (its light
        // and shade from the pictures from orbit), so its colour and brightness are the globe's and
        // its rim meets it unseen; lower down, where its rim is far off, the ground as lit here.
        vec3 engineHere = engineLight(gl_FragCoord.xy);
        if (uOnGlobe > 0.0) lit = mix(lit, engineHere * yardDetail * vAirT + vAirIn, uOnGlobe);
        outgoingLight = mix(engineHere * vAirT + vAirIn, lit, uFade * rim);
    }
    #include <opaque_fragment>`)},l.customProgramCacheKey=()=>"yard-ground",l}const xn=`
// Gale's floor between a few metres and a few kilometres across, as a factor on the map's colour:
// patches (two scales of mottling) and craters (a dark floor, a pale rim), each faded out before
// it's finer than a texel and while the map itself still carries it.
// (A crater and its blanket reach at most 0.67 of a cell past its middle, which is in the middle
// 0.6 of its cell, so only the four cells nearest the point need looking at.)
float craterAt(vec2 p, float size, float cover, float seed) {
    vec2 g = p / size, i = floor(g), f = fract(g);
    vec2 o = step(0.5, f) - 1.0;
    float v = 0.0;
    for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
        vec2 c = o + vec2(float(x), float(y));
        vec2 h = yHash2(i + c + seed);
        if (h.x > cover) continue;
        vec2 h2 = yHash2(i + c + seed + 9.7);
        float r = 0.12 + 0.3 * h2.x * h2.x;
        float d = length(c + 0.2 + 0.6 * h2 - f) / r;
        // floor darker and the rim brighter, the rim's blanket fading outside
        v += d < 1.0 ? -0.18 * (1.0 - d * d) + 0.12 * smoothstep(0.75, 1.0, d) : 0.12 * exp(-(d - 1.0) * 5.0) * smoothstep(1.6, 1.3, d);
    }
    return v;
}
// From the baked map's four scales (detail: the 900 m and 140 m mottling, the 700 m and 160 m
// craters), and the smallest craters worked out here, each faded out by the pixel's size.
float midDetail(vec3 pos, float px, vec4 detail) {
    float a = smoothstep(120.0, 25.0, px), b = smoothstep(25.0, 5.0, px), c = smoothstep(6.0, 1.5, px);
    float k = mix(1.0, 0.72 + 0.56 * detail.r, a) * mix(1.0, 0.8 + 0.4 * detail.g, b);
    float cr = a * (detail.b - 0.5) + b * (detail.a - 0.5) * 0.85;
    if (c > 0.0) cr += c * craterAt(pos.xz, 40.0, 0.16, 9.0) * 0.6;
    return k * (1.0 + cr);
}
`;function wr(i){const a=i.n_az*2,e=i.n_r*2,n=v=>new cn(a,e,{type:Mo,format:v,depthBuffer:!1,generateMipmaps:!0,minFilter:un,magFilter:Ye,wrapS:po,wrapT:hn,anisotropy:4}),o=[n(Kt),n(Ia)],t=new Yt({uniforms:{uRIn:{value:i.r_in},uRatio:{value:i.ratio},uNR:{value:i.n_r},uNA:{value:i.n_az},uSize:{value:new Qe(a,e)},uPart:{value:0}},depthTest:!1,depthWrite:!1,vertexShader:`
            varying vec2 vUv;
            void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
            ${zo}
            ${xn}
            uniform float uRIn, uRatio, uNR, uNA;
            uniform vec2 uSize;
            uniform int uPart;
            varying vec2 vUv;
            void main() {
                // the texel's place (as the mesh's uv has it: column j at u = (j + 0.5) / n_az, ring k at v = (k + 0.5) / n_r)
                float az = (vUv.x - 0.5 / uNA) * 6.2831853;
                float r = uRIn * pow(uRatio, vUv.y * uNR - 0.5);
                vec3 p = vec3(r * sin(az), 0.0, -r * cos(az));
                // what a texel covers
                float px = max(r * (uRatio - 1.0) * uNR / uSize.y, 6.2831853 * r / uSize.x);
                // each scale on its own, so that the ground's shader fades each by its own pixel's
                // size (what's finer than a texel left out here, and the mipmaps doing the rest)
                if (uPart == 0) gl_FragColor = vec4(yFbmPx(p.xz / 900.0 + 31.0, px / 900.0), yFbmPx(p.xz / 140.0 + 7.0, px / 140.0),
                                                    0.5 + craterAt(p.xz, 700.0, 0.3, 1.0), 0.5 + craterAt(p.xz, 160.0, 0.2, 5.0));
                else gl_FragColor = vec4(yardPatchy(p.xz, px), 0.0, 0.0, 1.0);
            }`}),l=new Et;l.setAttribute("position",new Ce(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));const c=new st(l,t);c.frustumCulled=!1;const r=new La;r.add(c);const d=new yo(-1,1,1,-1,0,1),p=8;let h=0;return{texture:o[0].texture,patches:o[1].texture,targets:o,scene:r,camera:d,bake(v){if(h>=p)return!0;const w=Math.floor(e*h/p),f=Math.floor(e*(h+1)/p),z=v.getRenderTarget();return o.forEach((k,F)=>{k.scissorTest=!0,k.scissor.set(0,w,a,f-w),k.viewport.set(0,0,a,e),t.uniforms.uPart.value=F,v.setRenderTarget(k),v.render(r,d)}),v.setRenderTarget(z),h++,h>=p&&(l.dispose(),t.dispose()),h>=p}}}function Mr(i){const{data:a,width:e}=i.image,n=l=>(l/=255,l<=.04045?l/12.92:((l+.055)/1.055)**2.4);let o=0,t=0;for(let l=0;l<6;l++)for(let c=0;c<e;c++){const r=(l*e+c)*4;o+=.2126*n(a[r])+.7152*n(a[r+1])+.0722*n(a[r+2]),t++}return o/t}const jt=48,ua=8,br=`
#define TRAIL_MAX ${jt}
#define TRAIL_CHUNK ${ua}
uniform vec2 uTrail[TRAIL_MAX];
uniform float uTrailRun[TRAIL_MAX];   // each point's distance along the trail
uniform vec4 uTrailChunk[${jt/ua}];   // the box round each run of TRAIL_CHUNK legs (and a margin)
uniform float uRutMean;   // how disturbed the ruts' band is on average across it
uniform int uTrailN;
uniform vec4 uTrailBox;   // its bounds (x, z), with the ruts' half-width round them
uniform sampler2D uRuts;
uniform vec4 uTrailPhase; // the rim angle (radians) that pressed the trail at its first point: the rear and middle wheels, left then right
vec3 trailMark(vec3 pos, float px, vec3 albedo, inout vec3 n) {
    if (uTrailN < 2) return albedo;
    vec2 p = pos.xz;
    if (any(lessThan(p, uTrailBox.xy)) || any(greaterThan(p, uTrailBox.zw))) return albedo;
    float best = 1e9, along = 0.0;
    vec2 dir = vec2(1.0, 0.0), near = p;
    // (bounded by the count, not the array's size: with a constant bound Direct3D's compiler
    // unrolled it, and took minutes over the ground's shader)
    for (int i = 0; i < uTrailN - 1; i++) {
        // (only the runs of legs whose box it's in)
        vec4 bx = uTrailChunk[i / TRAIL_CHUNK];
        if (p.x < bx.x || p.y < bx.y || p.x > bx.z || p.y > bx.w) continue;
        vec2 a = uTrail[i], b = uTrail[i + 1], ab = b - a;
        float len = max(length(ab), 1e-4);
        float t = clamp(dot(p - a, ab) / (len * len), 0.0, 1.0);
        vec2 q = a + ab * t;
        float side = sign(ab.x * (p.y - a.y) - ab.y * (p.x - a.x));
        float dd = distance(p, q);
        if (dd < abs(best)) { best = dd * side; along = uTrailRun[i] + t * len; dir = ab / len; near = q; }
    }
    float across = -best;
    if (abs(across) > 1.6 + px) return albedo;
    vec2 uv = vec2(across / 3.2 + 0.5, 0.5);
    float eps = 0.05;
    vec4 rc = texture2D(uRuts, uv);
    float hL = texture2D(uRuts, uv - vec2(eps / 3.2, 0.0)).r, hR = texture2D(uRuts, uv + vec2(eps / 3.2, 0.0)).r;
    // height (m, up +) across the ruts, encoded 0.5 + h / 0.1
    float slope = (hR - hL) * 0.1 / (2.0 * eps);
    // seen from far off, the ruts finer than a pixel: the band's average across it, softly edged
    // (a pixel's middle in a rut or not, by turns, sparkled)
    float wide = smoothstep(0.12, 0.45, px);
    rc.g = mix(rc.g, uRutMean * (1.0 - smoothstep(1.6 - 0.5 * px, 1.6 + 0.5 * px, abs(across))), wide);
    slope *= 1.0 - wide;
    vec2 left = vec2(dir.y, -dir.x);
    n.xz -= left * slope;
    // the tread's prints (tread.js): the rear wheels' where they reach, else the middle ones', the
    // rim angle that pressed each point from how far along the trail it is (rolling, as the soil
    // model's wheels roll), as the sand under the rover has them
    float fine = smoothstep(0.035, 0.008, px) * smoothstep(0.2, 0.6, rc.g);
    float darker = 0.0;
    if (fine > 0.0) {
        vec2 roverLeft = vec2(-dir.y, dir.x);   // (the trail runs back the way the rover came)
        float y = dot(p - near, roverLeft);
        float sd = y >= 0.0 ? 1.0 : -1.0;
        float vR = y - sd * ${dt[4].py.toFixed(4)}, vM = y - sd * ${dt[2].py.toFixed(4)};
        bool rear = abs(vR) <= ${(j.width/2).toFixed(4)};
        float v = rear ? vR : vM;
        float c = y >= 0.0 ? (rear ? uTrailPhase.x : uTrailPhase.y) : (rear ? uTrailPhase.z : uTrailPhase.w);
        float g = c - along / TR_R;
        float aa = max(0.0012, px * 0.7);
        float h = treadPrintAt(g, v, aa);
        float dg = 0.0012 / TR_R, dv = 0.0012;
        float hg = (treadPrintAt(g + dg, v, aa) - h) / dg;   // (forward: three looks, not five)
        float hv = (treadPrintAt(g, v + dv, aa) - h) / dv;
        vec2 grad = hg * (-dir / TR_R) + hv * roverLeft;   // (depth's: down +)
        n.xz += clamp(grad, vec2(-1.5), vec2(1.5)) * fine;
        darker = fine * clamp(h / ${j.height.toFixed(4)}, -1.0, 1.0) * 0.16;
    }
    n = normalize(n);
    // pressed sand: darker and smoother (the pebbles pushed in), with a fresher, finer tone
    return mix(albedo, albedo * vec3(0.82, 0.8, 0.82), rc.g * 0.9) * (1.0 - darker);
}
`,yn=256,wn=128,Zo=`
const vec2 LUT_SIZE = vec2(${yn.toFixed(1)}, ${wn.toFixed(1)});
// up at the camera, the Sun's side across it, and the third way
void lutFrame(out vec3 U, out vec3 S, out vec3 W) {
    U = normalize(uCamPos - MARS_C);
    vec3 s = uSunDir - U * dot(uSunDir, U);
    S = dot(s, s) > 1e-8 ? normalize(s) : normalize(cross(U, abs(U.x) < 0.9 ? vec3(1, 0, 0) : vec3(0, 0, 1)));
    W = cross(U, S);
}
// the horizon's angle from the zenith, from the camera's height
float lutHorizon() { return 1.5707963 + acos(clamp(MARS_R / length(uCamPos - MARS_C), 0.0, 1.0)); }
vec2 lutUv(vec3 d, vec3 U, vec3 S, vec3 W, float th) {
    float z = acos(clamp(dot(d, U), -1.0, 1.0));
    float u = abs(atan(dot(d, W), dot(d, S))) / 3.1415927;
    float v = z < th ? 0.5 + 0.5 * sqrt(1.0 - z / th) : 0.5 - 0.5 * sqrt((z - th) / (3.1415927 - th));
    return vec2(u, v);
}
vec3 lutDir(vec2 uv, vec3 U, vec3 S, vec3 W, float th) {
    float x = uv.y >= 0.5 ? (uv.y - 0.5) * 2.0 : (0.5 - uv.y) * 2.0;
    float z = uv.y >= 0.5 ? (1.0 - x * x) * th : th + x * x * (3.1415927 - th);
    float a = uv.x * 3.1415927;
    return U * cos(z) + sin(z) * (S * cos(a) + W * sin(a));
}
`;function Sr(i){const a=new Et;a.setAttribute("position",new Ce(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));const e=new cn(yn,wn,{count:3,type:In,format:Kt,minFilter:Ye,magFilter:Ye,depthBuffer:!1,generateMipmaps:!1});e.textures.forEach(h=>{h.wrapS=h.wrapT=hn});const n=new Yt({glslVersion:On,uniforms:{...i},depthTest:!1,depthWrite:!1,vertexShader:`
            out vec2 vUv;
            void main() {
                vUv = position.xy * 0.5 + 0.5;
                gl_Position = vec4(position.xy, 0.0, 1.0);
            }`,fragmentShader:`
            #define AIR_STEPS 18
            ${Xt}
            ${Zo}
            in vec2 vUv;
            layout(location = 0) out vec4 oSingle;
            layout(location = 1) out vec4 oMulti;
            layout(location = 2) out vec4 oTransmit;
            void main() {
                vec3 U, S, W;
                lutFrame(U, S, W);
                vec3 d = lutDir(vUv, U, S, W, lutHorizon());
                vec2 ground = sphereHits(uCamPos, d, MARS_R);
                float t = ground.x < ground.y && ground.y > 0.0 ? max(ground.x, 0.0) : 1e9;
                vec3 single, multi, T;
                airMarch(uCamPos, d, t, single, multi, T);
                oSingle = vec4(single, 1.0);
                oMulti = vec4(multi, 1.0);
                oTransmit = vec4(T, 1.0);
            }`}),o=new st(a,n);o.frustumCulled=!1;const t=new La;t.add(o);const l=new yo(-1,1,1,-1,0,1),c={...i,uProjInv:{value:new nt},uCamRot:{value:new fa},uSunDisc:{value:1},uLutSingle:{value:e.textures[0]},uLutMulti:{value:e.textures[1]},uLutT:{value:e.textures[2]}},r=new Yt({uniforms:c,depthWrite:!1,depthTest:!0,depthFunc:$n,vertexShader:`
            varying vec2 vNdc;
            void main() {
                vNdc = position.xy;
                gl_Position = vec4(position.xy, 1.0, 1.0);
            }`,fragmentShader:`
            ${Xt}
            ${Zo}
            uniform mat4 uProjInv;
            uniform mat3 uCamRot;
            uniform float uSunDisc;
            uniform sampler2D uLutSingle, uLutMulti, uLutT;
            varying vec2 vNdc;
            void main() {
                vec4 v = uProjInv * vec4(vNdc, 1.0, 1.0);
                vec3 d = normalize(uCamRot * (v.xyz / v.w));
                vec2 ground = sphereHits(uCamPos, d, MARS_R);
                bool hit = ground.x < ground.y && ground.y > 0.0;
                vec3 U, S, W;
                lutFrame(U, S, W);
                vec2 uv = lutUv(d, U, S, W, lutHorizon());
                // (kept to its own side of the horizon: the light along a ray that just misses the
                // planet and one that just meets it are far apart)
                float half_ = 0.5 / LUT_SIZE.y;
                uv.y = hit ? min(uv.y, 0.5 - half_) : max(uv.y, 0.5 + half_);
                float mu = dot(d, uSunDir);
                vec3 airIn = uSunE * uAirOn * (texture2D(uLutSingle, uv).rgb * dustPhase(mu) + texture2D(uLutMulti, uv).rgb);
                vec3 T = texture2D(uLutT, uv).rgb;
                vec3 behind = engineLight(gl_FragCoord.xy);
                // the stars and the engine's own Sun go as the day's sky brightens round them
                float sky = dot(airIn, vec3(0.3, 0.55, 0.15));
                if (!hit) behind *= 1.0 - smoothstep(0.004, 0.05, sky);
                vec3 col = airIn + T * behind;
                // the Sun's disc (0.35 degrees across from Mars), limb-darkened, through the air;
                // and a soft glare round it, as a camera sees it
                if (!hit && uSunDisc > 0.0) {
                    float a = acos(clamp(mu, -1.0, 1.0));
                    float r = a / radians(0.175);
                    float disc = smoothstep(1.05, 0.95, r) * (0.6 + 0.4 * sqrt(max(0.0, 1.0 - r * r)));
                    col += uSunDisc * uSunE * uAirOn * T * (disc * 9000.0 + 0.6 / (1.0 + pow(a * 30.0, 2.0)));
                }
                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`});r.toneMapped=!0;const d=new st(a,r);d.frustumCulled=!1,d.renderOrder=10,d.name="yard-sky";function p(h){const v=h.getRenderTarget();h.setRenderTarget(e),h.render(t,l),h.setRenderTarget(v)}return{mesh:d,material:r,uniforms:c,updateLut:p,lutScene:t,lutCamera:l,lut:e}}const sa=1e9;async function Ar(i){const a=await fetch(i);if(!a.ok)throw new Error(`${i}: ${a.status}`);let e=await a.arrayBuffer();const n=new Uint8Array(e,0,2);n[0]===31&&n[1]===139&&(e=await new Response(new Blob([e]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());const o=new DataView(e).getUint32(0,!0),t=JSON.parse(new TextDecoder().decode(new Uint8Array(e,4,o))),l=Math.ceil((4+o)/8)*8,c={};for(const r of t.blocks)c[r.name]=new globalThis[r.type](e,l+r.offset,r.length);return{header:t,blocks:c}}function*zr({sand:i,air:a}){const{header:e,blocks:n}=i,{nx:o,ny:t,dx:l,x0:c,y0:r}=_e,d=o*t,p=Aa.timeUnit,h=new Float32Array(d);for(let S=0;S<t;S++){for(let T=0;T<o;T++){const[V,ee]=Ct(c+T*l,r+S*l);h[S*o+T]=Ao(V,ee)-(V*V+ee*ee)/(2*mt)}yield}const v={};for(const S of e.states){const T=new Float32Array(d*4),V=n[`${S}.dH`],ee=n[`${S}.D`],ie=n[`${S}.tA`],ne=n[`${S}.tB`];for(let Q=0;Q<d;Q++)T[Q*4]=V[Q]/1e4,T[Q*4+1]=ee[Q]/255,T[Q*4+2]=ie&&ie[Q]!==65535?ie[Q]*p:sa,T[Q*4+3]=ne&&ne[Q]!==65535?ne[Q]*p:sa;const Se=new Ft(T,o,t,Kt,Un);Se.minFilter=Se.magFilter=Go,Se.needsUpdate=!0,v[S]=Se,yield}const{ndx:w,ndy:f}=e,z={},k={};for(const S of e.states){const T=new Ft(n[`${S}.DET4`],w,f,Kt,Mo);T.minFilter=Ye,T.magFilter=Ye,T.unpackAlignment=1,T.generateMipmaps=!1,T.needsUpdate=!0,z[S]=T,yield}for(const S of["drive","onward"]){const T=new Ft(n[`${S}.detT`].slice(),w,f,Bn,Hn);T.internalFormat="R16UI",T.minFilter=T.magFilter=Go,T.unpackAlignment=2,T.needsUpdate=!0,k[S]=T,yield}const F=Math.round((_e.shown-c)/l),M=o-F,q=new Float32Array(M*t*3),Z=new Float32Array(M*t*2);for(let S=0;S<t;S++){for(let T=0;T<M;T++){const V=F+T,ee=S*M+T,[ie,ne]=Ct(c+V*l,r+S*l);q[ee*3]=ie,q[ee*3+1]=h[S*o+V],q[ee*3+2]=ne,Z[ee*2]=V,Z[ee*2+1]=S}S%8===7&&(yield)}const b=new Uint32Array((M-1)*(t-1)*6);let ae=0;for(let S=0;S<t-1;S++)for(let T=0;T<M-1;T++){const V=S*M+T;b[ae++]=V,b[ae++]=V+1,b[ae++]=V+M,b[ae++]=V+1,b[ae++]=V+M+1,b[ae++]=V+M}yield;const L=new Et;L.setAttribute("position",new Ce(q,3));const N=new Float32Array(M*t*3);for(let S=0;S<t;S++)for(let T=0;T<M;T++){T===0&&S%8===7&&(yield);const V=F+T,ee=S*M+T,ie=Math.max(0,V-1),ne=Math.min(o-1,V+1),Se=Math.max(0,S-1),Q=Math.min(t-1,S+1),y=(h[S*o+ne]-h[S*o+ie])/((ne-ie)*l),$=(h[Q*o+V]-h[Se*o+V])/((Q-Se)*l),U=y*Ie[0]+$*rt[0],X=y*Ie[1]+$*rt[1];N[ee*3]=-U,N[ee*3+1]=1,N[ee*3+2]=-X}L.setAttribute("normal",new Ce(N,3)),L.setAttribute("aCell",new Ce(Z,2)),L.setIndex(new Ce(b,1)),L.computeBoundingSphere(),L.boundingSphere.radius+=.5;const J={...a,uCellsBefore:{value:v.land},uCellsAfter:{value:v.land},uDetBefore:{value:z.land},uDetAfter:{value:z.drive},uDetTime:{value:k.drive},uTime:{value:-sa},uDetBlend:{value:0},uGrid:{value:new et(c,r,l,e.sub)},uDetSize:{value:new Qe(w,f)},uFrame:{value:new et(Zt[0],Zt[1],Ie[0],Ie[1])}},C=new wo({color:16777215});C.userData.uniforms=J,C.stencilWrite=!0,C.stencilRef=1,C.stencilFunc=Nn,C.stencilZPass=Gn,C.onBeforeCompile=S=>{Object.assign(S.uniforms,J),S.vertexShader=S.vertexShader.replace("#include <common>",`#include <common>
${Xt}
varying vec3 vAirIn;
varying vec3 vAirT;
varying vec3 vSunT;
uniform highp sampler2D uCellsBefore;
uniform highp sampler2D uCellsAfter;
uniform float uTime;
uniform vec4 uGrid;
attribute vec2 aCell;
varying vec3 vYard;
varying vec2 vSoil;
varying float vDisturbed;
// this cell's height change and disturbance at uTime
vec2 cellAt(ivec2 c) {
    c = clamp(c, ivec2(0), textureSize(uCellsAfter, 0) - 1);
    vec2 b = texelFetch(uCellsBefore, c, 0).rg;
    vec4 a = texelFetch(uCellsAfter, c, 0);
    float k = a.b >= 1e8 ? step(1e8, uTime) : smoothstep(a.b, max(a.a, a.b + 0.02), uTime);
    return mix(b, a.rg, k);
}`).replace("#include <beginnormal_vertex>",`
    ivec2 cc = ivec2(aCell + 0.5);
    vec2 here = cellAt(cc);
    float hx = cellAt(cc + ivec2(1, 0)).r - cellAt(cc - ivec2(1, 0)).r;
    float hy = cellAt(cc + ivec2(0, 1)).r - cellAt(cc - ivec2(0, 1)).r;
    vDisturbed = here.g;
    // the slope of the change, along the soil's x and y, turned into the yard's frame, added to the
    // ground's own as made (the normal attribute)
    vec3 objectNormal = vec3(0.0, 1.0, 0.0);
    {
        vec2 f = vec2(${Ie[0].toFixed(6)}, ${Ie[1].toFixed(6)});
        vec2 l = vec2(f.y, -f.x);
        vec2 g = (hx * f + hy * l) / (2.0 * uGrid.z);
        objectNormal = normalize(vec3(normal.x - g.x, 1.0, normal.z - g.y));
    }`).replace("#include <begin_vertex>",`#include <begin_vertex>
    transformed.y += here.r;
    vYard = transformed;
    vSoil = uGrid.xy + aCell * uGrid.z;
    {
        // the air between it and the camera, and the sunlight here (as the ground's)
        vec3 dv = transformed - uCamPos;
        float dist = length(dv);
        vAirIn = airLight(uCamPos, dv / max(dist, 1e-3), dist, vAirT);
        vSunT = sunTransmit(transformed) / max(sunTransmit(vec3(0.0)), vec3(1e-4));
    }`),S.fragmentShader=S.fragmentShader.replace("#include <common>",`#include <common>
${Xt}
${zo}
varying vec3 vAirIn;
varying vec3 vAirT;
varying vec3 vSunT;
${gn}
uniform sampler2D uDetBefore, uDetAfter;
uniform highp usampler2D uDetTime;
uniform float uTime, uDetBlend;
uniform vec4 uGrid;
uniform vec2 uDetSize;
varying vec3 vYard;
varying vec2 vSoil;
varying float vDisturbed;
float yardAo = 1.0;
// which point of which wheel's tread last pressed the sand here, now (sand.bin's prints): the rim
// angle's cos and sin (scaled by how much of it is pressed), the place across the wheel (likewise),
// and how much of it is pressed
vec4 tyreAt(vec2 s) {
    vec2 t = (s - uGrid.xy) / uGrid.z * uGrid.w - 0.5;
    vec2 uv = (t + 0.5) / uDetSize;
    float when = float(texelFetch(uDetTime, clamp(ivec2(t + 0.5), ivec2(0), ivec2(uDetSize) - 1), 0).r) * ${Aa.timeUnit.toFixed(4)};
    float now = mix(0.0, step(when, uTime), uDetBlend);
    vec4 c = now > 0.5 ? texture(uDetAfter, uv) : texture(uDetBefore, uv);
    return vec4((c.rgb * 255.0 - 128.0) / 127.0, c.a);
}
// a quantity's gradient across the ground (yard x and z), from how it and the place change from
// pixel to pixel
vec2 groundGrad(float dfx, float dfy, vec3 dpx, vec3 dpy) {
    float det = dpx.x * dpy.z - dpx.z * dpy.x;
    if (abs(det) < 1e-14) return vec2(0.0);
    return vec2(dpy.z * dfx - dpx.z * dfy, dpx.x * dfy - dpy.x * dfx) / det;
}`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
    {
        float px = max(length(fwidth(vYard)), 1e-4);
        vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);   // (view to world: the transpose)
        vec3 nd = nw;
        vec3 sand = yardSurface(vYard, px, nd, yardAo);
        // pressed sand: smoother (the pebbles and ripples pushed in) and darker
        float pressed = smoothstep(0.05, 0.5, vDisturbed);
        nw = normalize(mix(nd, nw, pressed * 0.85));
        sand = mix(sand, mix(uSandA, uSandB, 0.3) * 0.86, pressed * 0.8);
        // the tread's print, where a wheel pressed the sand: the grousers' zigzag grooves and the raised
        // marks of the Morse holes, worked out exactly from which point of the tread pressed here
        // (tread.js), its slope by the chain rule from how the rim angle and the place across the
        // wheel change over the ground; faded to its average as a pixel grows past it
        {
            vec4 ty = tyreAt(vSoil);
            vec3 dpx = dFdx(vYard), dpy = dFdy(vYard);
            float g = atan(ty.g, ty.r);
            float v = ty.b * 0.25 / max(ty.a, 0.02);
            // (the angle's change from its cos and sin: no jump where it wraps)
            float cc = dot(ty.rg, ty.rg) + 1e-6;
            float gx = (ty.r * dFdx(ty.g) - ty.g * dFdx(ty.r)) / cc, gy = (ty.r * dFdy(ty.g) - ty.g * dFdy(ty.r)) / cc;
            vec2 gradG = groundGrad(gx, gy, dpx, dpy), gradV = groundGrad(dFdx(v), dFdy(v), dpx, dpy);
            float fine = smoothstep(0.035, 0.008, px) * smoothstep(0.3, 0.8, ty.a);
            if (fine > 0.0) {
                float aa = max(0.0012, px * 0.7);
                float h = treadPrintAt(g, v, aa);
                float dg = 0.0012 / TR_R, dv = 0.0012;
                float hg = (treadPrintAt(g + dg, v, aa) - h) / dg;   // (forward: three looks, not five)
                float hv = (treadPrintAt(g, v + dv, aa) - h) / dv;
                vec2 slope = clamp(hg * gradG + hv * gradV, vec2(-1.5), vec2(1.5));   // (depth's: down +)
                nw = normalize(nw + vec3(slope.x, 0.0, slope.y) * fine);
                // grooves a little darker (shadowed, packed), the holes' marks fresher and paler
                sand *= 1.0 - fine * (clamp(h / ${.0075.toFixed(4)}, -1.0, 1.0) * 0.16);
            }
            // too fine to see: the herringbone's average shade
            sand *= 1.0 - (1.0 - fine) * smoothstep(0.3, 0.8, ty.a) * 0.03;
        }
        diffuseColor.rgb = sand;
        normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz);
    }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
    reflectedLight.directDiffuse *= vSunT;
    reflectedLight.indirectDiffuse *= yardAo;`).replace("#include <opaque_fragment>",`
    outgoingLight = outgoingLight * vAirT + vAirIn;
    #include <opaque_fragment>`)},C.customProgramCacheKey=()=>"yard-sand";const le=new st(L,C);le.name="yard-sand",le.receiveShadow=!0,le.matrixAutoUpdate=!1;const me={};for(const S of["drive","onward"])me[S]=n[`${S}.track`];const re=n["land.pose"];return{mesh:le,material:C,uniforms:J,cells:v,det:z,tracks:me,landPose:re,H0:h,ruts:n.ruts,textures:[...Object.values(v),...Object.values(z),...Object.values(k)],show(S,T){const V=S==="drive"?"land":S==="onward"?"drive":"land";J.uCellsBefore.value=v[V],J.uCellsAfter.value=S==="land"?v.land:v[S],J.uDetBefore.value=z[V],J.uDetAfter.value=S==="land"?z.land:z[S],J.uDetTime.value=k[S==="onward"?"onward":"drive"],J.uTime.value=Math.max(-sa,Math.min(sa,T)),J.uDetBlend.value=S==="land"?0:1},pose(S,T,V){if(S==="land")return V.set(re),V;const ee=me[S],ie=ee.length/Nt,ne=Math.max(0,Math.min(ie-1.0001,T*Aa.track)),Se=Math.floor(ne),Q=ne-Se;for(let y=0;y<Nt;y++)V[y]=ee[Se*Nt+y]*(1-Q)+ee[(Se+1)*Nt+y]*Q;return V},duration(S){return S==="land"?0:(me[S].length/Nt-1)/Aa.track}}}function Mn(i){let a=i>>>0;return()=>{a=a+1831565813>>>0;let e=a;return e=Math.imul(e^e>>>15,e|1),e^=e+Math.imul(e^e>>>7,e|61),((e^e>>>14)>>>0)/4294967296}}function Jo(i,a,e,n){const o=(z,k,F)=>{let M=Math.imul(z,73856093)^Math.imul(k,19349663)^Math.imul(F,83492791)^Math.imul(n,2654435761);return M=Math.imul(M^M>>>13,1274126177),((M^M>>>16)>>>0)/4294967296-.5},t=Math.floor(i),l=Math.floor(a),c=Math.floor(e),r=i-t,d=a-l,p=e-c,h=r*r*(3-2*r),v=d*d*(3-2*d),w=p*p*(3-2*p),f=(z,k,F)=>z+(k-z)*F;return f(f(f(o(t,l,c),o(t+1,l,c),h),f(o(t,l+1,c),o(t+1,l+1,c),h),v),f(f(o(t,l,c+1),o(t+1,l,c+1),h),f(o(t,l+1,c+1),o(t+1,l+1,c+1),h),v),w)}function*Bt(i,{detail:a=3,squash:e=.6,facets:n=4,rough:o=.18,cut:t=.92,bury:l=.12}={}){const c=Mn(i),r=new qn(.5,a),d=r.attributes.position,p=new m,h=Array.from({length:n},()=>({n:new m(c()-.5,(c()-.3)*.9,c()-.5).normalize(),d:.3+c()*.14})),v=new m(.85+c()*.35,e*(.8+c()*.4),.85+c()*.35);for(let z=0;z<d.count;z++){p.fromBufferAttribute(d,z);const k=p.clone().normalize();let F=.5*(1+o*Jo(k.x*2.2,k.y*2.2,k.z*2.2,i)*2+o*.4*Jo(k.x*6,k.y*6,k.z*6,i+7));p.copy(k).multiplyScalar(F);for(const{n:M,d:q}of h){const Z=p.dot(M)-q;Z>0&&p.addScaledVector(M,-Z*t)}p.multiply(v),d.setXYZ(z,p.x,p.y,p.z),z%4096===4095&&(yield)}r.computeBoundingBox();const{min:w,max:f}=r.boundingBox;return r.translate(0,-w.y-l*(f.y-w.y),0),r.computeVertexNormals(),r.computeBoundingSphere(),r.computeBoundingBox(),r}function kr(i,a){const e=new wo({color:16777215}),n={uSandA:i.uSandA,uCamPos:i.uCamPos,uRock:{value:new At(.115,.092,.072)},...a};return e.userData.uniforms=n,e.onBeforeCompile=o=>{Object.assign(o.uniforms,n),o.vertexShader=o.vertexShader.replace("#include <common>",`#include <common>
uniform vec3 uCamPos, uPanoEye;
uniform vec2 uPanoAz;
varying vec3 vRockN;
varying vec3 vRockP;
varying float vRockSeed;
varying float vGone;
varying float vRockY;`).replace("#include <begin_vertex>",`#include <begin_vertex>
    vRockY = position.y;   // (its own units, about a unit across: 0 where it goes into the ground)
    {
        vec3 centre = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vRockSeed = fract(sin(dot(centre.xz, vec2(12.9898, 78.233))) * 43758.5453);
        vRockN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
        vRockP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
        // the panorama's ground: beyond 16 to 26 m from where it was taken, seen from within a few
        // degrees of the line it was taken along (ground.js, panoAt)
        vec3 d = centre - uPanoEye;
        float hd = length(d.xz);
        float az = degrees(atan(d.x, -d.z));
        if (az < 0.0) az += 360.0;
        vec3 a = normalize(centre - uCamPos), b = normalize(d);
        float off = degrees(acos(clamp(dot(a, b), -1.0, 1.0)));
        float inside = step(uPanoAz.x + 1.0, az) * step(az, uPanoAz.y - 1.0);
        vGone = inside * smoothstep(16.0, 26.0, hd) * (1.0 - smoothstep(2.0, 7.0, off));
    }`),o.fragmentShader=o.fragmentShader.replace("#include <common>",`#include <common>
uniform vec3 uSandA, uRock;
varying vec3 vRockN;
varying vec3 vRockP;
varying float vRockSeed;
varying float vGone;
varying float vRockY;
float rHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
float rHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float rNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rHash3(i), rHash3(i + vec3(1, 0, 0)), u.x), mix(rHash3(i + vec3(0, 1, 0)), rHash3(i + vec3(1, 1, 0)), u.x), u.y),
               mix(mix(rHash3(i + vec3(0, 0, 1)), rHash3(i + vec3(1, 0, 1)), u.x), mix(rHash3(i + vec3(0, 1, 1)), rHash3(i + vec3(1, 1, 1)), u.x), u.y), u.z);
}
// a rough, pitted surface: the noise's slope at two scales, faded out before it's finer than a pixel
vec3 rockBump(vec3 p, float px) {
    vec3 g = vec3(0.0);
    for (int k = 0; k < 2; k++) {
        float f = k == 0 ? 60.0 : 260.0, a = k == 0 ? 0.5 : 0.35;
        float fade = smoothstep(2.5, 0.8, px * f);
        if (fade <= 0.0) continue;
        float e = 0.25, n0 = rNoise(p * f);
        g += fade * a * (vec3(rNoise(p * f + vec3(e, 0, 0)), rNoise(p * f + vec3(0, e, 0)), rNoise(p * f + vec3(0, 0, e))) - n0) / e;
    }
    return g;
}`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
    {
        float px = max(length(fwidth(vRockP)), 1e-5);
        vec3 g = rockBump(vRockP, px);
        vec3 nWorld = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        nWorld = normalize(nWorld - (g - nWorld * dot(g, nWorld)) * 0.35);
        normal = normalize((viewMatrix * vec4(nWorld, 0.0)).xyz);
    }`).replace("#include <clipping_planes_fragment>",`#include <clipping_planes_fragment>
    if (vGone > 0.0 && rHash(gl_FragCoord.xy) < vGone) discard;`).replace("#include <color_fragment>",`#include <color_fragment>
    {
        // (an instance's own colour, where it has one: the pale slabs of the outcrops)
        vec3 rock = uRock * diffuseColor.rgb * (0.75 + 0.6 * vRockSeed);
        rock = mix(rock, rock * vec3(1.25, 1.05, 0.9), fract(vRockSeed * 7.31));   // some browner
        // dust on the upper faces, and settled round the base
        float up = smoothstep(0.35, 0.95, vRockN.y);
        diffuseColor.rgb = mix(rock, uSandA * 0.85, up * (0.35 + 0.4 * fract(vRockSeed * 3.7)));
        // its foot, where it goes into the sand: in the crease, little light of any kind
        diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(-0.005, 0.035, vRockY));
    }`).replace("#include <lights_fragment_end>",`#include <lights_fragment_end>
    // and low down, less of the sky (the ground's in the way) and more of the sand's light
    reflectedLight.indirectDiffuse *= mix(0.4, 1.0, smoothstep(0.0, 0.16, vRockY));`)},e.customProgramCacheKey=()=>"yard-rock",e}function to(i,a,e){const[n,o]=bo(i,a);if(n>_e.x0-1&&n<_e.x0+_e.nx*_e.dx+1&&o>_e.y0-.5&&o<_e.y0+_e.ny*_e.dx+.5){if(Math.abs(o)<2.1&&n<1.6)return!1;const t=Math.cos(Oa),l=Math.sin(Oa),c=n*t+o*l,r=-n*l+o*t;return!(c>-1.8&&c<8&&Math.abs(r)<2.2||Math.hypot(n-Mt.x,o-Mt.y)<1.2)}for(let t=0;t<e.length-1;t++){const[l,c]=e[t],[r,d]=e[t+1],p=r-l,h=d-c,v=p*p+h*h,w=Math.max(0,Math.min(1,((i-l)*p+(a-c)*h)/v));if(Math.hypot(i-l-p*w,a-c-h*w)<1.9)return!1}return!0}function*_r({air:i,panoUniforms:a,meta:e,relief:n,trail:o}){const t=Mn(20121001),l=kr(i,a),c=6,r=[];for(let y=0;y<c;y++)r.push(yield*Bt(101+y*17,{detail:2,squash:.58+y%3*.13,facets:4+y%3*2,rough:.12+y%2*.08}));const d=r.map(()=>[]),p=r.map(()=>[]);let h=0;for(let y=0;h<1400&&y<2e4;y++){const $=2+Math.pow(t(),.8)*88,U=t()*Math.PI*2,X=Math.sin(U)*$,G=-Math.cos(U)*$;if(!to(X,G,o))continue;const oe=.5+.5*Math.sin(X*.21+Math.cos(G*.17)*2.1)*Math.cos(G*.13-X*.05);if(t()>.35+.65*oe)continue;const P=Math.min(.55,.045/Math.pow(1-t()*.985,.55)),R=t()*c|0,O=bt(X,G,e,n),Y=new nt().compose(new m(X,O-P*.03,G),new Ht().setFromEuler(new na((t()-.5)*.25,t()*Math.PI*2,(t()-.5)*.25)),new m(P*(.8+t()*.5),P*(.7+t()*.5),P*(.8+t()*.5)));(Math.hypot(X-2,G-1)<16?p:d)[R].push(Y),h++,y%500===499&&(yield)}const v=(y,$)=>{const[U,X]=bo(y,$);if(Math.hypot(U-Mt.x,X-Mt.y)<.45||U<1.6&&Math.abs(Math.abs(X)-1.12)<.42)return!1;const G=Math.cos(Oa),oe=Math.sin(Oa),P=U*G+X*oe,R=-U*oe+X*G;return!(P>0&&P<9&&Math.abs(Math.abs(R)-1.12)<.45||Math.hypot(U,X)<1.9)},w=[];for(let y=0;y<c;y++)w.push(yield*Bt(211+y*13,{detail:1,squash:.6+y%3*.12,facets:3+y%3,rough:.1}));const f=r.map(()=>[]);for(let y=0,$=0;$<1100&&y<12e3;y++){const U=Math.sqrt(t())*13,X=t()*Math.PI*2,G=3.2+Math.sin(X)*U,oe=2.4-Math.cos(X)*U;if(!v(G,oe))continue;const P=.014+Math.pow(t(),2.2)*.07,R=bt(G,oe,e,n);f[t()*c|0].push(new nt().compose(new m(G,R-P*.1,oe),new Ht().setFromEuler(new na((t()-.5)*.6,t()*Math.PI*2,(t()-.5)*.6)),new m(P*(.8+t()*.5),P*(.75+t()*.5),P*(.8+t()*.5)))),$++,y%500===499&&(yield)}const z=[],k=[];for(let y=0;y<4;y++)k.push(yield*Bt(331+y*29,{detail:1,squash:.55+y%2*.15,facets:4+y,rough:.14}));const F=[];for(let y=0;y<3;y++)F.push(yield*Bt(431+y*37,{detail:2,squash:.28,facets:7,rough:.07,cut:.97,bury:.35}));const M=k.map(()=>[]),q=F.map(()=>[]),Z=F.map(()=>[]),b=[0];for(let y=1;y<o.length;y++)b.push(b[y-1]+Math.hypot(o[y][0]-o[y-1][0],o[y][1]-o[y-1][1]));const ae=b.at(-1),L=y=>{let $=0;for(;$<o.length-2&&b[$+1]<y;)$++;const U=Math.min(1,Math.max(0,(y-b[$])/Math.max(1e-6,b[$+1]-b[$]))),[X,G]=o[$],[oe,P]=o[$+1],R=Math.hypot(oe-X,P-G)||1;return[X+(oe-X)*U,G+(P-G)*U,(oe-X)/R,(P-G)/R]},N=Object.fromEntries(Object.keys(So).map(y=>[y,Ct(...mn(y))]));for(let y=0,$=0;$<1300&&y<9e3;y++){const U=60+t()*(ae-60),[X,G,oe,P]=L(U),R=t()<.5?-1:1,O=2.6+Math.pow(t(),1.6)*45,Y=X-P*R*O,W=G+oe*R*O;if(Math.hypot(Y,W)<70||!to(Y,W,o))continue;const ce=Math.min(1,Math.max(0,(U-150)/200)),ve=Math.min(.9,(.06-.025*ce)/Math.pow(1-t()*.99,.6)),xe=bt(Y,W,e,n);M[t()*k.length|0].push(new nt().compose(new m(Y,xe-ve*.05,W),new Ht().setFromEuler(new na((t()-.5)*.3,t()*Math.PI*2,(t()-.5)*.3)),new m(ve*(.8+t()*.5),ve*(.7+t()*.5),ve*(.8+t()*.5)))),$++,y%400===399&&(yield)}const J=new Ht,C=new na;for(const[y,$,U,X]of[["link",70,14,.08],["hottah",110,18,.22]]){const[G,oe]=N[y],P=t()*Math.PI;for(let R=0,O=0;O<$&&R<$*20;R++){const Y=Math.sqrt(t())*U,W=t()*Math.PI*2,ce=G+Math.cos(P)*Y*Math.cos(W)*1.6-Math.sin(P)*Y*Math.sin(W)*.6,ve=oe+Math.sin(P)*Y*Math.cos(W)*1.6+Math.cos(P)*Y*Math.sin(W)*.6;if(!to(ce,ve,o))continue;const xe=.35+Math.pow(t(),1.8)*1.6,he=bt(ce,ve,e,n);J.setFromEuler(C.set(X+(t()-.5)*.12,P+(t()-.5)*.5,(t()-.5)*.12));const De=t()*F.length|0;q[De].push(new nt().compose(new m(ce,he-xe*.04,ve),J,new m(xe*(1.1+t()*.6),xe*(.45+t()*.3),xe*(.7+t()*.4))));const E=3.3+t()*.7;Z[De].push(new At(E,E*.98,E*.92)),O++}yield}const le=yield*Bt(57,{detail:3,squash:.95,facets:5,rough:.04,cut:.99,bury:.08});{const[y,$]=N.jake,U=y+2,X=$+1.5,G=new ra(le,l,1);G.setMatrixAt(0,new nt().compose(new m(U,bt(U,X,e,n)-.01,X),new Ht().setFromEuler(new na(0,.4,0)),new m(.42,.27,.38))),G.instanceMatrix.needsUpdate=!0,G.computeBoundingSphere(),G.matrixAutoUpdate=!1,G.name="yard-jake",z.push(G)}k.forEach((y,$)=>{if(!M[$].length)return;const U=new ra(y,l,M[$].length);M[$].forEach((X,G)=>U.setMatrixAt(G,X)),U.instanceMatrix.needsUpdate=!0,U.computeBoundingSphere(),U.matrixAutoUpdate=!1,z.push(U)}),F.forEach((y,$)=>{if(!q[$].length)return;const U=new ra(y,l,q[$].length);q[$].forEach((X,G)=>{U.setMatrixAt(G,X),U.setColorAt(G,Z[$][G])}),U.instanceMatrix.needsUpdate=!0,U.instanceColor.needsUpdate=!0,U.computeBoundingSphere(),U.matrixAutoUpdate=!1,z.push(U)});const me=new Ba;me.name="yard-rocks",me.matrixAutoUpdate=!1,r.forEach((y,$)=>{for(const[U,X,G]of[[p[$],!0,y],[d[$],!1,y],[f[$],!1,w[$]]]){if(!U.length)continue;const oe=new ra(G,l,U.length);U.forEach((P,R)=>oe.setMatrixAt(R,P)),oe.instanceMatrix.needsUpdate=!0,oe.computeBoundingSphere(),oe.castShadow=X,oe.receiveShadow=X,oe.matrixAutoUpdate=!1,me.add(oe)}}),z.forEach(y=>me.add(y));const re=.42;yield;const S=yield*Bt(46,{detail:5,squash:.72,facets:9,rough:.06,cut:.985,bury:re}),T=new st(S),[V,ee]=Ct(Mt.x,Mt.y);S.computeBoundingBox();const ie=S.boundingBox,ne=Mt.width/(ie.max.x-ie.min.x),Se=Mt.height/((1-re)*(ie.max.y-ie.min.y));T.scale.set(ne,Se,ne*.85),T.rotation.y=.7,T.position.set(V,bt(V,ee,e,n),ee);const Q=new ra(S,l,1);return Q.setMatrixAt(0,new nt().compose(T.position,T.quaternion,T.scale)),Q.instanceMatrix.needsUpdate=!0,Q.computeBoundingSphere(),Q.castShadow=Q.receiveShadow=!0,Q.name="yard-target-rock",me.add(Q),T.updateMatrixWorld(!0),{group:me,material:l,target:T,targetMesh:Q,shapes:r}}const ut=96;function*Tr(i,a,e){const n=new xo().setFromObject(i),o=n.getCenter(new m),t=Math.max(n.max.x-n.min.x,n.max.z-n.min.z)+2*Wt,l=o.x-t/2,c=o.z-t/2,r=.3,d=(L,N)=>bt(L,N,a,e),p=d(o.x,o.z),h=(d(o.x+r,o.z)-d(o.x-r,o.z))/(2*r),v=(d(o.x,o.z+r)-d(o.x,o.z-r))/(2*r),w=i.geometry,f=w.attributes.position,z=w.index,k=i.matrixWorld,F=[new m,new m,new m],M=[],q=z?z.count:f.count;for(let L=0;L<q;L+=3){for(let C=0;C<3;C++)F[C].fromBufferAttribute(f,z?z.getX(L+C):L+C).applyMatrix4(k);const N=F.map(C=>C.y-(p+h*(C.x-o.x)+v*(C.z-o.z))),J=[];for(let C=0;C<3;C++){const le=(C+1)%3;if(N[C]<0!=N[le]<0){const me=N[C]/(N[C]-N[le]);J.push(F[C].x+(F[le].x-F[C].x)*me,F[C].z+(F[le].z-F[C].z)*me)}}J.length===4&&M.push(J),L%6144===6141&&(yield)}const Z=new Uint8Array(ut*ut),b=t/ut;for(let L=0;L<ut;L++)for(let N=0;N<ut;N++){const J=l+(N+.5)*b,C=c+(L+.5)*b;let le=Wt*Wt;for(const[me,re,S,T]of M){const V=S-me,ee=T-re,ie=V*V+ee*ee||1e-12,ne=Math.max(0,Math.min(1,((J-me)*V+(C-re)*ee)/ie)),Se=J-me-V*ne,Q=C-re-ee*ne,y=Se*Se+Q*Q;y<le&&(le=y)}Z[L*ut+N]=Math.round(Math.sqrt(le)/Wt*255),N===ut-1&&(yield)}const ae=new Ft(Z,ut,ut,Ia,Mo);return ae.minFilter=ae.magFilter=Ye,ae.unpackAlignment=1,ae.needsUpdate=!0,{texture:ae,box:new et(l,c,1/t,1),segments:M.length}}function Rr(i,a){const e=new Wn,n=new xo().setFromObject(i),o=n.getCenter(new m),t=new m(a.x-o.x,0,a.z-o.z).normalize(),l=n.getSize(new m),c=o.clone().addScaledVector(t,l.x*.18);e.set(new m(c.x,n.max.y+1,c.z),new m(0,-1,0));const r=e.intersectObject(i,!1)[0];if(!r)return{point:new m(o.x,n.max.y,o.z),normal:new m(0,1,0)};const d=r.face.normal.clone().transformDirection(i.matrixWorld);return{point:r.point,normal:d}}const Pr=["arm_01","arm_02","arm_03","arm_04","arm_05_head"],Fr=[[0,1,0],[1,0,0],[1,0,0],[1,0,0],[0,1,0]],ft=[-Math.PI/2,-.262,-1.222,1.484,-.557],ao=[[-2.2,2.2],[-1.7,1.7],[-2.9,2.9],[-2.9,2.9],[-3.3,3.3]],Er=["wheel_01_L","wheel_01_R","wheel_02_L","wheel_02_R","wheel_03_L","wheel_03_R"],Cr=["steer_FL","steer_FR","suspension_steer_B_L","suspension_steer_B_R"],Dr=new Ht,Ta=new m,Ra=new m;class Lr{constructor(a){this.root=new Ba,this.root.name="Curiosity",this.model=a,this.root.add(a),this.nodes={},a.traverse(r=>{r.name&&(this.nodes[r.name]=r),r.isMesh&&(r.castShadow=!0,r.receiveShadow=!0)}),this.rest=new Map;for(const r of Object.values(this.nodes))this.rest.set(r,r.quaternion.clone());this.arm=Pr.map(r=>this.nodes[r]),this.armAxes=Fr.map(r=>new m(...r)),this.armAngles=[...ft],this.wheelNodes=Er.map(r=>this.nodes[r]),this.addGrousers(),this.steerNodes=Cr.map(r=>this.nodes[r]),this.mast=[this.nodes.mast_02,this.nodes.mast_03],a.updateMatrixWorld(!0),this.wheelHubs=this.wheelNodes.map(r=>r.getWorldPosition(new m)),this.radius=this.wheelHubs[0].y;const e=this.nodes.APXS,n=this.nodes.arm_05_head;e.geometry.computeBoundingBox();const o=e.geometry.boundingBox.getCenter(new m).applyMatrix4(e.matrix),t=new m(o.x,0,o.z).normalize();let l=-1/0;const c=e.geometry.attributes.position;for(let r=0;r<c.count;r++)Ta.fromBufferAttribute(c,r).applyMatrix4(e.matrix),l=Math.max(l,Ta.dot(t));this.apxsAxis=t,this.apxsTip=t.clone().multiplyScalar(l).add(new m(0,o.y,0)),this.head=n,this.setArm(this.armAngles)}addGrousers(){const a=p=>{const h=Math.abs(p);return h<.1?.2533-.038*h:.2495-.131*(h-.1)},e=Math.cos(Math.PI/24),n=[],o=[],t=(p,h,v)=>n.push(h,-v*Math.cos(p),v*Math.sin(p)),l=j.width/j.segments,c=j.thick/2/j.R;for(let p=0;p<j.count;p++)for(let h=0;h<j.segments;h++){const v=-.2+h*l,w=v+l,f=.0025,z=[[v-f,Ut(v)-(Ut(w)-Ut(v))*f/l],[w+f,Ut(w)+(Ut(w)-Ut(v))*f/l]],k=n.length/3;for(const[M,q]of z){const Z=Math.max(-.2,Math.min(j.width/2,M)),b=j.first+(p*ko+q)/j.R,ae=a(Z)*e-.001,L=a(Z)+j.height;t(b-c,Z,ae),t(b+c,Z,ae),t(b+c,Z,L),t(b-c,Z,L)}const F=(M,q,Z,b)=>o.push(k+M,k+q,k+Z,k+M,k+Z,k+b);F(0,4,7,3),F(1,2,6,5),F(3,7,6,2),F(0,3,2,1),F(4,5,6,7)}let r=new Et;r.setAttribute("position",new jn(n,3)),r.setIndex(o),r=r.toNonIndexed(),r.computeVertexNormals();const d=new Vn({color:new At(.2,.19,.175),roughness:.62,metalness:.35});d.name="grousers",this.grousers=this.wheelNodes.map(p=>{const h=new st(r,d);return h.name=`${p.name}_grousers`,h.castShadow=!0,h.receiveShadow=!0,p.add(h),h})}turn(a,e,n){a.quaternion.copy(this.rest.get(a)).multiply(Dr.setFromAxisAngle(e,n))}setArm(a){for(let e=0;e<5;e++)this.armAngles[e]=a[e],this.turn(this.arm[e],this.armAxes[e],a[e])}setMast(a,e){this.turn(this.mast[0],Ra.set(0,1,0),a),this.turn(this.mast[1],Ta.set(1,0,0),e)}setSteer(a,e,n,o){const t=[a,e,n,o];this.steerNodes.forEach((l,c)=>this.turn(l,Ra.set(0,1,0),t[c]))}setSpin(a){this.wheelNodes.forEach((e,n)=>this.turn(e,Ra.set(1,0,0),a[n]))}setSuspension(a,e,n,o){const t=Ra.set(1,0,0);this.turn(this.nodes.rocker_L,t,-a),this.turn(this.nodes.rocker_R,t,-e),this.turn(this.nodes.bogie_L,t,-n),this.turn(this.nodes.bogie_R,t,-o),this.turn(this.nodes.suspension_xmember,Ta.set(0,1,0),(a-e)*.5)}apxsWorld(a,e){this.head.updateWorldMatrix(!0,!1),a.copy(this.apxsTip).applyMatrix4(this.head.matrixWorld),e.copy(this.apxsAxis).transformDirection(this.head.matrixWorld)}solveArm(a,e,n=this.armAngles,o=60){const t=[...n],l=new m,c=new m,r=new m,d=new m,p=Array.from({length:6},()=>new Float64Array(5)),h=new Float64Array(6),v=.5;for(let w=0;w<o;w++){this.setArm(t),this.apxsWorld(l,c),h[0]=a.x-l.x,h[1]=a.y-l.y,h[2]=a.z-l.z,h[3]=(e.x-c.x)*v,h[4]=(e.y-c.y)*v,h[5]=(e.z-c.z)*v;const f=Math.hypot(...h);if(f<2e-4)break;const z=1e-4;for(let b=0;b<5;b++){const ae=t[b];t[b]=ae+z,this.setArm(t),this.apxsWorld(r,d),p[0][b]=(r.x-l.x)/z,p[1][b]=(r.y-l.y)/z,p[2][b]=(r.z-l.z)/z,p[3][b]=(d.x-c.x)/z*v,p[4][b]=(d.y-c.y)/z*v,p[5][b]=(d.z-c.z)/z*v,t[b]=ae}const k=.02+f*.1,F=Array.from({length:5},()=>new Float64Array(5)),M=new Float64Array(5);for(let b=0;b<5;b++){for(let L=0;L<5;L++){let N=0;for(let J=0;J<6;J++)N+=p[J][b]*p[J][L];F[b][L]=N}F[b][b]+=k*k;let ae=0;for(let L=0;L<6;L++)ae+=p[L][b]*h[L];M[b]=ae}const q=Ir(F,M),Z=.15;for(let b=0;b<5;b++)t[b]+=Math.max(-Z,Math.min(Z,q[b])),t[b]=Math.max(ao[b][0],Math.min(ao[b][1],t[b]))}return this.setArm(n),t}armError(a,e,n){const o=new m,t=new m,l=[...this.armAngles];return this.setArm(a),this.apxsWorld(o,t),this.setArm(l),{distance:o.distanceTo(e),angle:t.angleTo(n)}}*reach(a,e,n=ft,o=.15){let t=625341585;const l=()=>(t=t*1664525+1013904223>>>0,t/4294967296),c=[n,ft,[0,0,0,0,0]];for(let v=0;v<14;v++)c.push(ao.map(([w,f])=>w+(f-w)*(.2+.6*l())));const r=new nt().copy(this.root.matrixWorld).invert(),d=[...this.armAngles],p=new m;let h=null;for(const v of c){const w=this.solveArm(a,e,v,160),{distance:f,angle:z}=this.armError(w,a,e);this.setArm(w);let k=1/0;for(const q of[this.arm[2],this.arm[3],this.arm[4]])q.updateWorldMatrix(!0,!1),k=Math.min(k,p.setFromMatrixPosition(q.matrixWorld).applyMatrix4(r).y);const F=w.reduce((q,Z,b)=>q+Math.abs(Z-n[b]),0),M=f*20+z*2+Math.max(0,o-k)*10+F*.05;(!h||M<h.score)&&(h={q:w,score:M,distance:f,angle:z,low:k}),this.setArm(d),yield}return this.setArm(d),h}}function Ir(i,a){const n=i.map((o,t)=>[...o,a[t]]);for(let o=0;o<5;o++){let t=o;for(let c=o+1;c<5;c++)Math.abs(n[c][o])>Math.abs(n[t][o])&&(t=c);[n[o],n[t]]=[n[t],n[o]];const l=n[o][o]||1e-12;for(let c=0;c<5;c++)if(c!==o){const r=n[c][o]/l;for(let d=o;d<=5;d++)n[c][d]-=r*n[o][d]}}return n.map((o,t)=>o[5]/(o[t]||1e-12))}const Qo=700,Or=1400;function $r(){const i=Qo+Or,a=new Float32Array(i*4),e=new Float32Array(i);let n=9137;const o=()=>(n=n*16807%2147483647,n/2147483647);for(let v=0;v<i;v++)a[v*4]=o(),a[v*4+1]=o(),a[v*4+2]=o(),a[v*4+3]=o(),e[v]=v<Qo?0:1;const t=new Et;t.setAttribute("position",new Ce(new Float32Array(i*3),3)),t.setAttribute("aSeed",new Ce(a,4)),t.setAttribute("aKind",new Ce(e,1)),t.boundingSphere=new fo(new m,1);const l={uTime:{value:0},uOn:{value:0},uSpot:{value:new m},uNormal:{value:new m(0,1,0)},uSource:{value:new m},uRing:{value:.016},uPx:{value:1e3}},c=new Yt({uniforms:l,transparent:!0,depthWrite:!1,depthTest:!1,blending:qo,vertexShader:`
            attribute vec4 aSeed;
            attribute float aKind;
            uniform float uTime, uOn, uRing, uPx;
            uniform vec3 uSpot, uNormal, uSource;
            varying vec3 vColour;
            varying float vStreak;
            vec3 perp(vec3 n) { return normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))); }
            void main() {
                vec3 t1 = perp(uNormal), t2 = cross(uNormal, t1);
                vec3 p;
                float bright;
                if (aKind < 0.5) {
                    // an alpha particle: from a point of the sources' ring to a point of the spot,
                    // a quarter of a second, each on its own beat
                    float life = 0.22 + 0.1 * aSeed.w;
                    float ph = fract(uTime / life + aSeed.x);
                    float cycle = floor(uTime / life + aSeed.x);
                    float a = 6.2832 * fract(aSeed.y + cycle * 0.618);
                    vec3 from = uSource + (t1 * cos(a) + t2 * sin(a)) * uRing;
                    float b = 6.2832 * fract(aSeed.z + cycle * 0.382), rr = 0.009 * sqrt(fract(aSeed.w * 7.1 + cycle * 0.27));
                    vec3 to = uSpot + (t1 * cos(b) + t2 * sin(b)) * rr;
                    p = mix(from, to, ph);
                    bright = smoothstep(0.0, 0.15, ph) * (1.0 - smoothstep(0.85, 1.0, ph));
                    vColour = vec3(0.55, 0.6, 1.0) * 2.2;
                    vStreak = 1.0;
                } else {
                    // an X-ray: out of the spot any way above the surface, quickly, fading as it goes
                    float life = 0.12 + 0.12 * aSeed.w;
                    float ph = fract(uTime / life + aSeed.x);
                    float cycle = floor(uTime / life + aSeed.x);
                    float u = fract(aSeed.y + cycle * 0.754877), v = fract(aSeed.z + cycle * 0.569840);
                    float ct = sqrt(u), st = sqrt(1.0 - ct * ct), phi = 6.2832 * v;
                    vec3 dir = uNormal * ct + (t1 * cos(phi) + t2 * sin(phi)) * st;
                    float reach = 0.03 + 0.09 * fract(aSeed.w * 13.7 + cycle * 0.31);
                    float b = 6.2832 * fract(aSeed.z * 3.3 + cycle * 0.19), rr = 0.008 * sqrt(fract(aSeed.y * 5.7 + cycle * 0.41));
                    vec3 from = uSpot + (t1 * cos(b) + t2 * sin(b)) * rr + uNormal * 0.001;
                    p = from + dir * reach * ph;
                    bright = (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.05, ph);
                    // their colours: the elements' lines, from warm to white
                    float e = fract(aSeed.w * 3.17 + cycle * 0.13);
                    vColour = mix(vec3(1.0, 0.62, 0.18), vec3(1.0, 0.92, 0.6), e) * 2.6;
                    vStreak = 0.0;
                }
                vColour *= bright * uOn;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                gl_Position = projectionMatrix * mv;
                // a few millimetres across, never under 2 px
                gl_PointSize = max(2.0, (aKind < 0.5 ? 0.003 : 0.0022) * uPx / max(-mv.z, 0.05));
            }`,fragmentShader:`
            varying vec3 vColour;
            varying float vStreak;
            void main() {
                vec2 q = gl_PointCoord * 2.0 - 1.0;
                float d = dot(q, q);
                float core = exp(-d * 6.0);
                gl_FragColor = vec4(vColour * core, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`});c.toneMapped=!0;const r=new Yn(t,c);r.frustumCulled=!1,r.renderOrder=20,r.name="yard-apxs";const d=new Yt({uniforms:{uOn:l.uOn,uTime:l.uTime},transparent:!0,depthWrite:!1,depthTest:!1,blending:qo,vertexShader:`
            varying vec2 vUv;
            void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
            uniform float uOn, uTime;
            varying vec2 vUv;
            void main() {
                float d = length(vUv);
                float g = exp(-d * d * 9.0) * (0.85 + 0.15 * sin(uTime * 7.0)) + 0.25 * exp(-d * d * 2.5);
                gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * g * 1.6 * uOn, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`}),p=new st(new dn(.07,.07),d);p.renderOrder=19,p.frustumCulled=!1,p.name="yard-apxs-glow";const h=new Ba;return h.add(r,p),h.visible=!1,{group:h,uniforms:l,materials:[c,d],place(v,w,f){l.uSpot.value.copy(v),l.uNormal.value.copy(w).normalize(),l.uSource.value.copy(f),p.position.copy(v).addScaledVector(w,.002),p.lookAt(v.clone().add(w))},update(v,w,f){l.uTime.value=v,l.uOn.value=w,l.uPx.value=f,h.visible=w>.001}}}const vo=[["Na",1.04,.1],["Mg",1.25,.16],["Al",1.49,.34],["Si",1.74,1],["P",2.01,.05],["S",2.31,.16],["Cl",2.62,.09],["K",3.31,.12],["Ca",3.69,.34],["Ti",4.51,.1],["Cr",5.41,.04],["Mn",5.9,.07],["Fe",6.4,.92],["Fe",7.06,.14],["Ni",7.47,.03],["Zn",8.63,.035],["Br",11.92,.02]],Ur=new Set(["Na","Mg","Al","Si","S","Cl","K","Ca","Ti","Mn","Fe","Ni","Zn","Br"]),Gt=13,ot=260;function Br(){const i=new Float64Array(ot);for(let a=0;a<ot;a++){const e=(a+.5)*Gt/ot;let n=.012+.02*Math.exp(-(e-11)*(e-11)/18)+.004*e;for(const[,o,t]of vo){const l=.06+.012*o;n+=t*Math.exp(-.5*((e-o)/l)**2)}i[a]=n*(e<.7?Math.max(0,(e-.3)/.4):1)}return i}function Hr(i){const a=document.createElement("section");a.className="yard-spectrum",a.hidden=!0,a.setAttribute("aria-label","APXS spectrum (illustrative)");const e=400,n=170,o=8,t=26;a.innerHTML=`
        <h2 class="yard-spectrum-title">APXS: X-rays counted by energy</h2>
        <svg class="yard-spectrum-plot" viewBox="0 0 ${e} ${n}" role="img" aria-label="Counts against energy, peaks named by element">
            <path class="yard-spectrum-fill" d=""/>
            <path class="yard-spectrum-line" d=""/>
            <g class="yard-spectrum-names"></g>
            <line class="yard-spectrum-axis" x1="${o}" y1="${n-t}" x2="${e-4}" y2="${n-t}"/>
            <g class="yard-spectrum-ticks"></g>
        </svg>
        <p class="yard-spectrum-foot"><span class="yard-spectrum-time">0 min</span> of counting, speeded up · illustrative spectrum</p>`,i.append(a);const l=a.querySelector(".yard-spectrum-fill"),c=a.querySelector(".yard-spectrum-line"),r=a.querySelector(".yard-spectrum-names"),d=a.querySelector(".yard-spectrum-ticks"),p=a.querySelector(".yard-spectrum-time"),h=M=>o+M/Gt*(e-o-4);d.innerHTML=[2,4,6,8,10,12].map(M=>`<line x1="${h(M)}" y1="${n-t}" x2="${h(M)}" y2="${n-t+4}"/><text x="${h(M)}" y="${n-t+16}">${M}</text>`).join("")+`<text class="yard-spectrum-unit" x="${e-4}" y="${n-t+16}">keV</text>`;const v=Br(),w=Math.max(...v);let f=77;const z=Float64Array.from({length:ot},()=>(f=f*48271%2147483647,f/2147483647*2-1)),k=vo.filter(([M],q)=>Ur.has(M)&&vo.findIndex(Z=>Z[0]===M)===q).map(([M,q,Z])=>{const b=document.createElementNS("http://www.w3.org/2000/svg","text");return b.textContent=M,b.setAttribute("x",h(q).toFixed(1)),r.append(b),{t:b,e:q,h:Z,shown:!1}});let F=-1;return{el:a,set(M,q=180){const Z=Math.round(M*200);if(Z===F)return;F=Z;const b=Math.min(1,M)**.9,ae=C=>n-t-4-C*(n-t-18);let L=`M ${o} ${n-t}`;const N=[];for(let C=0;C<ot;C++){const le=v[C]/w,me=z[(C*7+Math.floor(M*40))%ot]*Math.sqrt(le*.02/Math.max(b,.02)),re=ae(Math.max(0,b*(le+me*.35)));N.push(re),L+=` L ${h((C+.5)*Gt/ot).toFixed(1)} ${re.toFixed(1)}`}c.setAttribute("d",L.replace(`M ${o} ${n-t} L`,"M")),l.setAttribute("d",`${L} L ${h(Gt)} ${n-t} Z`);for(const C of k){const le=b*C.h/(v[Math.round(C.e/Gt*ot-.5)]/w||1)>.02&&b*C.h>.03,me=Math.min(ot-1,Math.round(C.e/Gt*ot-.5));C.t.setAttribute("y",Math.max(10,N[me]-5).toFixed(1)),le!==C.shown&&(C.shown=le,C.t.classList.toggle("is-on",le))}const J=Math.round(M*q);p.textContent=J>=60?`${Math.floor(J/60)} h ${String(J%60).padStart(2,"0")} min`:`${J} min`},show(M){a.hidden=!M}}}const bn=new m(0,1,0),pe=i=>{const a=Math.min(1,Math.max(0,i));return a*a*a*(a*(a*6-15)+10)},Re=i=>Math.min(1,Math.max(0,i));function Pa(i,a,e=new m){const n=i*Math.PI/180,o=a*Math.PI/180;return e.set(Math.sin(n)*Math.cos(o),Math.sin(o),-Math.cos(n)*Math.cos(o))}function da(i){const a=Math.hypot(i.x,i.z);let e=Math.atan2(i.x,-i.z)*180/Math.PI;return e<0&&(e+=360),{az:e,el:Math.atan2(i.y,a)*180/Math.PI}}const en=i=>(i+540)%360-180;class Ne{constructor(){this.pos=new m,this.target=new m,this.roll=0}copy(a){return this.pos.copy(a.pos),this.target.copy(a.target),this.roll=a.roll,this}}const Vt=new m,pt=new m,Ua=new m;function oo(i,a){return Vt.subVectors(i.target,i.pos).normalize(),pt.crossVectors(Vt,bn),pt.lengthSq()<1e-10&&pt.set(1,0,0),pt.normalize(),Ua.crossVectors(pt,Vt).normalize(),a.copy(Ua).multiplyScalar(Math.cos(i.roll)).addScaledVector(pt,-Math.sin(i.roll))}function Nr(i,a){return Vt.subVectors(i.target,i.pos).normalize(),pt.crossVectors(Vt,bn).normalize(),Ua.crossVectors(pt,Vt).normalize(),Math.atan2(-a.dot(pt),a.dot(Ua))}const ca=3389500,tn=new m(0,-ca,0),no=new m,Fa=new m,an=new m,Gr=[[4e5,72],[15e4,58],[4e4,42],[12e3,28],[3e3,17],[600,13],[120,12],[30,11.5]],qr=[[4e5,.22],[15e4,.2],[4e4,.22],[12e3,.3],[3e3,.55],[600,1.1],[120,2],[30,3.2]];function go(i,a){if(a>=Math.log(i[0][0]))return i[0][1];for(let e=0;e<i.length-1;e++){const n=Math.log(i[e][0]),o=Math.log(i[e+1][0]);if(a>=o){const t=(n-a)/(n-o),l=t*t*(3-2*t);return i[e][1]+(i[e+1][1]-i[e][1])*l}}return i.at(-1)[1]}class Sn{constructor(a,e,{approachAz:n=300,off:o=qr}={}){this.off=o,this.start=new Ne().copy(a),this.end=new Ne().copy(e),this.approachAz=n;const t=this.start,l=no.subVectors(t.pos,tn);this.h0=l.length()-ca,l.normalize(),this.theta0=Math.acos(qt.clamp(l.y,-1,1)),Fa.set(l.x,0,l.z),this.az0=Fa.lengthSq()>1e-12?da(Fa).az:n,this.h1=Math.max(.5,this.end.pos.y);const c=new m().subVectors(this.end.pos,this.end.target);this.az1=da(c).az,this.q1=Math.hypot(c.x,c.z)/this.h1;const r=[this.h0,1e6,9e4,8e3,800,60,this.h1],d=[0,.15,.33,.55,.72,.87,1];this.keys=d.map((p,h)=>[p,Math.log(Math.max(r[h],this.h1))]),this.roll0=t.roll,this.d0=t.pos.distanceTo(t.target)}logH(a){const e=this.keys;let n=0;for(;n<e.length-2&&a>e[n+1][0];)n++;const[o,t]=e[n],[l,c]=e[n+1],r=(a-o)/(l-o),d=z=>{if(z===0||z===e.length-1)return 0;const k=(e[z][1]-e[z-1][1])/(e[z][0]-e[z-1][0]),F=(e[z+1][1]-e[z][1])/(e[z+1][0]-e[z][0]);return k*F<=0?0:2/(1/k+1/F)},p=l-o,h=d(n)*p,v=d(n+1)*p,w=r*r,f=w*r;return(2*f-3*w+1)*t+(f-2*w+r)*h+(-2*f+3*w)*c+(f-w)*v}at(a,{subject:e},n){a=Re(a);const o=this.logH(a),t=Math.exp(o),l=Math.log(this.h0),c=Math.log(this.h1),r=Re((l-o)/(l-c)),d=Math.max(1e-6,this.theta0*ca/this.h0),p=pe(Re(r/.34)),h=Math.log(this.off.at(-1)[1]),v=o>Math.log(30)?Math.log(go(this.off,o)):h+(Math.log(this.q1)-h)*pe(Re((Math.log(30)-o)/(Math.log(30)-c))),w=Math.exp(Math.log(d)+(v-Math.log(d))*p),f=Math.min(this.theta0+1e-9,w*t/ca);let z=this.az0+en(this.approachAz-this.az0)*p;const k=pe(Re((Math.log(3e3)-o)/(Math.log(3e3)-c)));z+=en(this.az1-z)*k;const F=z*Math.PI/180;no.set(Math.sin(F)*Math.sin(f),Math.cos(f),-Math.cos(F)*Math.sin(f)),n.pos.copy(tn).addScaledVector(no,ca+t);const M=pe(Re((Math.log(40)-o)/(Math.log(40)-c)));M>0&&n.pos.lerp(this.end.pos,M);const q=go(Gr,o)*Math.PI/180,Z=t/Math.tan(q);an.set(-Math.sin(F),0,Math.cos(F));const b=Fa.copy(n.pos).addScaledVector(an,Z);b.y=n.pos.y-t;const ae=pe(Re((l-o)/(l-Math.log(4e5)))),L=pe(Re((Math.log(2500)-o)/(Math.log(2500)-Math.log(Math.max(this.h1*4,12)))));return n.target.copy(this.start.target).lerp(b,ae).lerp(e,L),n.roll=this.roll0*(1-pe(Re(r/.3))),n}}const Wr=[[4e5,.22],[15e4,.2],[4e4,.22],[12e3,.3],[3e3,.36],[600,.5],[120,1.2],[30,2.4]],jr=[[450,13],[150,11],[50,7.5],[12,4.5]];class Vr{constructor(a,e,{approachAz:n,track:o,heightAt:t,horizon:l,seconds:c,pace:r,handoff:d=450,cruise:p=12}){this.high=new Sn(a,e,{approachAz:n,off:Wr}),this.end=new Ne().copy(e),this.heightAt=t,this.horizon=l.clone(),this.seconds=c;let h=0,v=1;for(let E=0;E<40;E++){const H=(h+v)/2;this.high.logH(H)>Math.log(d)?h=H:v=H}this.sigmaH=h,this.pace=r,this.tH=this.sigmaH/r,this.tLow=c-this.tH;const w={subject:this.horizon},f=this.high.at(this.sigmaH,w,new Ne),z=this.high.at(this.sigmaH-1e-4,w,new Ne),k=new m().subVectors(f.pos,z.pos).multiplyScalar(r/1e-4);this.p0=f;const F=this.smoothGround(f.pos.x,f.pos.z);this.h0=f.pos.y-F;const M=o.slice().reverse(),q=[];for(let E=0;E<M.length-1;E++){const[H,Me]=M[E],[K,Ae]=M[E+1],g=Math.max(1,Math.ceil(Math.hypot(K-H,Ae-Me)/2));for(let ue=0;ue<g;ue++)q.push([H+(K-H)*ue/g,Me+(Ae-Me)*ue/g])}q.push(M.at(-1));const Z=12,b=q.map((E,H)=>{let Me=0,K=0,Ae=0;for(let g=-Z;g<=Z;g++){const ue=q[Math.min(q.length-1,Math.max(0,H+g))];Me+=ue[0],K+=ue[1],Ae++}return[Me/Ae,K/Ae]}),ae=195;let L=b.findIndex(([E,H])=>Math.hypot(E,H)<ae);L<2&&(L=2);const N=b.slice(L),[J,C]=N.at(-1),le=this.end.pos.x,me=this.end.pos.z,re=Math.max(1,Math.round(Math.hypot(le-J,me-C)/2));for(let E=1;E<=re;E++)N.push([J+(le-J)*E/re,C+(me-C)*E/re]);const S=N.map((E,H)=>{if(H===0||H===N.length-1)return E;const Me=Math.min(5,H,N.length-1-H);let K=0,Ae=0;for(let g=-Me;g<=Me;g++)K+=N[H+g][0],Ae+=N[H+g][1];return[K/(2*Me+1),Ae/(2*Me+1)]});N.splice(0,N.length,...S);const T=N[0],V=N[Math.min(4,N.length-1)],ee=Math.hypot(V[0]-T[0],V[1]-T[1])||1,ie=Math.hypot(T[0]-f.pos.x,T[1]-f.pos.z),ne=Math.hypot(k.x,k.z)||1,Se=[k.x/ne*ie,k.z/ne*ie],Q=[(V[0]-T[0])/ee*ie,(V[1]-T[1])/ee*ie],y=[];for(let E=0;E<60;E++){const H=E/60,Me=H*H,K=Me*H,Ae=2*K-3*Me+1,g=K-2*Me+H,ue=-2*K+3*Me,de=K-Me;y.push([Ae*f.pos.x+g*Se[0]+ue*T[0]+de*Q[0],Ae*f.pos.z+g*Se[1]+ue*T[1]+de*Q[1]])}const $=y.concat(N),U=[0];for(let E=1;E<$.length;E++)U.push(U[E-1]+Math.hypot($[E][0]-$[E-1][0],$[E][1]-$[E-1][1]));this.curve=$,this.run=U;const X=U.at(-1),G=this.tLow,oe=Math.min(2.5,G*.25),P=Math.min(4.5,G*.4),R=E=>pe(E/oe),O=E=>1-pe((E-(G-P))/P);let Y=0,W=0;const ce=1200,ve=G/ce;for(let E=0;E<ce;E++){const H=(E+.5)*ve;Y+=(1-R(H))*O(H)*ve,W+=R(H)*O(H)*ve}const xe=Math.max(5,(X-ne*Y)/W);this.cruiseSpeed=xe,this.handoffSpeed=ne;const he=new Float64Array(ce+1);for(let E=0;E<ce;E++){const H=(E+.5)*ve;he[E+1]=he[E]+(ne*(1-R(H))+xe*R(H))*O(H)*ve}const De=X/he[ce];for(let E=0;E<=ce;E++)he[E]*=De;this.sAt=he,this.N=ce,this.tJoin=Math.min(G-P,4.5),this.lh0=Math.log(Math.max(1,this.h0)),this.lh1=Math.log(p),this.lslope0=k.y/Math.max(1,this.h0),this.lhEnd=Math.log(Math.max(.3,this.end.pos.y-this.smoothGround(this.end.pos.x,this.end.pos.z))),this.vel=k}smoothGround(a,e){let n=0;for(const[o,t]of on)n+=this.heightAt(a+o,e+t);return n/on.length}pointAt(a,e){const n=this.run,o=this.curve;a=Math.min(n.at(-1),Math.max(0,a));let t=0,l=n.length-1;for(;l-t>1;){const f=t+l>>1;n[f]<=a?t=f:l=f}const c=(a-n[t])/Math.max(1e-9,n[l]-n[t]),r=o[Math.max(0,t-1)],d=o[t],p=o[l],h=o[Math.min(o.length-1,l+1)],v=c*c,w=v*c;for(let f=0;f<2;f++)e[f]=.5*(2*d[f]+(p[f]-r[f])*c+(2*r[f]-5*d[f]+4*p[f]-h[f])*v+(3*d[f]-r[f]-3*p[f]+h[f])*w);return e}lowAt(a,e,n){const o=this.tLow,t=Math.min(this.N,Math.max(0,a/o*this.N)),l=Math.floor(t),c=Math.min(this.N,l+1),r=this.sAt[l]+(this.sAt[c]-this.sAt[l])*(t-l),d=this.pointAt(r,Yr),p=Re(a/this.tJoin),h=p*p,v=h*p,w=(2*v-3*h+1)*this.lh0+(v-2*h+p)*this.lslope0*this.tJoin+(-2*v+3*h)*this.lh1,f=pe((a-(o-3.2))/3.2),z=Math.exp(w+(this.lhEnd-w)*f);n.pos.set(d[0],this.smoothGround(d[0],d[1])+z,d[1]);const k=this.pointAt(r+Math.max(110,z*1.5),Kr),F=Math.atan2(k[0]-d[0],-(k[1]-d[1])),M=-go(jr,Math.log(Math.max(z,1)))*Math.PI/180;return Rt.set(Math.sin(F)*Math.cos(M),Math.sin(M),-Math.cos(F)*Math.cos(M)),f>0&&(Ea.subVectors(e,n.pos).normalize(),Rt.lerp(Ea,f).normalize()),n.target.copy(n.pos).addScaledVector(Rt,100*(1-f)+n.pos.distanceTo(e)*f),n.roll=0,n}at(a,{subject:e},n){const o=Re(a)*this.seconds,t={subject:this.horizon};if(o<=this.tH)return this.high.at(o*this.pace,t,n);const l=o-this.tH;this.lowAt(l,e,n);const c=pe(l/2.5);if(c<1){const r=this.high.at(o*this.pace,t,Xr);Rt.subVectors(n.target,n.pos).normalize(),Ea.subVectors(r.target,r.pos).normalize(),n.pos.lerpVectors(r.pos,n.pos,c),Rt.lerpVectors(Ea,Rt,c).normalize(),n.target.copy(n.pos).addScaledVector(Rt,100),n.roll=r.roll*(1-c)}return n}}const on=[[0,0],[15,0],[-15,0],[0,15],[0,-15],[10,10],[-10,10],[10,-10],[-10,-10]],Yr=[0,0],Kr=[0,0],Rt=new m,Ea=new m,Xr=new Ne,at=new URL("presentations/s818/mars-yard/",document.baseURI).href,ia=["land","drive","arm","apxs","onward","rise"],nn={land:34,arm:16,apxs:26,rise:18},ro={land:["land","drive","arm","apxs"]},la=7,rn=4500,An=3e3,Zr=An,Jr=9e5,so=[6e4,25e4],io=[5e4,24e4],lo=[25e3,800],sn=.35,co=[3e4,5e3],ho=[25,300],zn=.8,Ca=zn+.15,uo=2.5,Qr=new At(1,.76,.52),ln=.75,es=3,ts=i=>new Promise(a=>setTimeout(a,i));function as(i,a){const e=Pe.scaleHeight,n=mt/e,o=i,t=Math.sqrt(1.5707963*n);let l;if(o>=0)l=t/((t-1)*o+1);else{const d=Math.sqrt(Math.max(0,1-o*o));l=2*t*Math.sqrt(d)*Math.exp(Math.min(n-n*d,80))-t/((t-1)*-o+1)}const c=e*l*Pe.tau/Pe.scaleHeight,r=qt.smoothstep(o,-.02,.02);return a.setRGB(...Pe.extinction.map(d=>Math.exp(-c*d)*r))}function ns(i,{veil:a=null,onBusy:e=null}={}){const n={lat:-4.5905,lon:137.4395};let o="none",t=null,l=null,c=null,r=null,d=null,p=null,h=null;const v=(s,u)=>{const x=h.perKm/1e3;return u.copy(h.origin).addScaledVector(h.east,s.x*x).addScaledVector(h.up,s.y*x).addScaledVector(h.south,s.z*x)},w=(s,u)=>u.set(0,0,0).addScaledVector(h.east,s.x).addScaledVector(h.up,s.y).addScaledVector(h.south,s.z).normalize(),f=new m,z=(s,u)=>{const x=h.perKm/1e3;return f.subVectors(s,h.origin),u.set(f.dot(h.east)/x,f.dot(h.up)/x,f.dot(h.south)/x)},k=(s,u)=>u.set(s.dot(h.east),s.dot(h.up),s.dot(h.south)).normalize();function F(){return h=i.surfaceFrame("Mars",n.lat,n.lon,h??{}),h}const M=s=>Math.hypot(s.x,s.y+mt,s.z)-mt;let q=null,Z=0;const b=new Map;function ae(s,u=0,x=!1){return q||(q=new Worker(new URL("/space-vis-test/assets/decode-worker-BZ0sJkRO.js",import.meta.url),{type:"module"}),q.onmessage=({data:A})=>{const B=b.get(A.id);b.delete(A.id),A.error?B?.reject(new Error(A.error)):B?.resolve(A)}),new Promise((A,B)=>{const I=++Z;b.set(I,{resolve:A,reject:B}),q.postMessage({id:I,url:s,layers:u,grey:x})})}const L=(s,u)=>u.catch(x=>{throw new Error(`${s}: ${x?.message??x}`)}),N=s=>L(s,fetch(s).then(u=>{if(!u.ok)throw new Error(u.status);return u.json()})),J=s=>L(s,fetch(s).then(u=>{if(!u.ok)throw new Error(u.status);return u.arrayBuffer()}));function C(){const s=new Jn;s.setDecoderPath("draco/"),s.setWorkerLimit(1);const u=new Qn;return u.setDRACOLoader(s),u.loadAsync(`${at}curiosity.glb`).finally(()=>s.dispose())}function le(){return t||(o="loading",i.setOverlay(Lo,{covers:Do}),t=new Promise((s,u)=>{p={resolve:s,reject:u},c=me()}).then(()=>{o="ready"},s=>{throw o="failed",console.warn("Mars yard: not ready",s),s}),t)}function*me(){const s=Promise.all([N(`${at}relief.json`),J(`${at}relief.bin`),N(`${at}pano.json`),L("relief-colour",ae(`${at}relief-colour.webp`)),L("pano-hidden",ae(`${at}pano-hidden.png`)),L("pano",ae(`${at}pano.webp`,8)),L("sand",Ar(`${at}sand.bin.gz`)),L("curiosity.glb",C()),N(`${at}gale.json`),L("gale-detail",ae(`${at}gale-detail.webp`,0,!0))]);let u;yield s.then(_=>{u=_});const[x,A,B,I,te,ye,D,we,Ue,Fe]=u,Le=new Int16Array(A);n.lat=x.lat,n.lon=x.lon,yield;const ze=new Ft(new Uint8Array(I.data.buffer),I.width,I.height,Kt);ze.minFilter=Ye,ze.magFilter=Ye,ze.wrapS=po,ze.needsUpdate=!0;const kt=new Uint8Array(te.width*te.height);for(let _=0;_<kt.length;_++)kt[_]=te.data[_*4];const je=new Ft(kt,te.width,te.height,Ia);je.minFilter=je.magFilter=Ye,je.wrapT=po,je.unpackAlignment=1,je.needsUpdate=!0;const Ge=new jo(new Uint8Array(ye.data.buffer),ye.width,ye.height,ye.layers);Ge.colorSpace=Kn,Ge.minFilter=Ge.magFilter=Ye,Ge.generateMipmaps=!1,Ge.userData={layers:ye.layers,strip:ye.strip,full:ye.full};const Ot=Fe.height/Fe.width,Be=new jo(Fe.data,Fe.width,Fe.width,Ot);Be.format=Ia,Be.minFilter=un,Be.magFilter=Ye,Be.generateMipmaps=!0,Be.anisotropy=8,Be.unpackAlignment=1,yield;const Oe=er();tr(Oe);const Ee=new La;Ee.name="mars-yard",Ee.matrixWorldAutoUpdate=!0;const qe=new Xn(16777215,uo);qe.castShadow=!0,qe.shadow.mapSize.set(2048,2048),Object.assign(qe.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:1,far:80}),qe.shadow.bias=-4e-4,qe.shadow.normalBias=.015,Ee.add(qe,qe.target);const Xe=new Zn(Qr,new At(.35,.22,.11),ln);Ee.add(Xe);const Ze=rr(),ke=Ze.map(([_,He])=>Ct(_,He)),_t={value:Array.from({length:jt},(_,He)=>new Qe(...ke[He]??ke.at(-1)))},$e={value:new Array(jt).fill(0)};for(let _=1;_<ke.length;_++)$e.value[_]=$e.value[_-1]+Math.hypot(ke[_][0]-ke[_-1][0],ke[_][1]-ke[_-1][1]);const ta={value:Array.from({length:jt/ua},(_,He)=>{const Ve=new Vo;for(let $t=He*ua;$t<=Math.min(ke.length-1,(He+1)*ua);$t++)Ve.expandByPoint(new Qe(...ke[$t]));return Ve.isEmpty()?new et(1e9,1e9,-1e9,-1e9):(Ve.expandByScalar(3.5),new et(Ve.min.x,Ve.min.y,Ve.max.x,Ve.max.y))})};ke.length>jt&&console.warn("mars yard: the trail has more points than the shader takes");const tt=new Uint8Array(256);for(let _=0;_<64;_++)tt[_*4]=Math.round(Math.max(0,Math.min(1,.5+D.blocks.ruts[_*2]/.1))*255),tt[_*4+1]=Math.round(Math.max(0,Math.min(1,D.blocks.ruts[_*2+1]))*255),tt[_*4+3]=255;const ht=new Ft(tt,64,1,Kt);ht.minFilter=ht.magFilter=Ye,ht.needsUpdate=!0;const se=new Vo;ke.forEach(([_,He])=>se.expandByPoint(new Qe(_,He))),se.expandByScalar(1.7);const We=D.blocks["land.pose"],Je=_=>We[12+_]+(Ze[0][0]-(We[0]+dt[_].px))/j.R;let yt=0;for(let _=0;_<64;_++)yt+=tt[_*4+1]/255/64;const aa={uniform:_t,run:$e,chunks:ta,rutMean:{value:yt},count:{value:ke.length},ruts:{value:ht},box:{value:new et(se.min.x,se.min.y,se.max.x,se.max.y)},phase:{value:new et(Je(4),Je(2),Je(5),Je(3))}},[Tt,Uo]=bo(0,0),En=Math.min(Tt-_e.shown,_e.x0+(_e.nx-1)*_e.dx-Tt,Uo-_e.y0,_e.y0+(_e.ny-1)*_e.dx-Uo)-.15,Cn=xr({meta:x,relief:Le,colourMap:ze,pano:Ge,panoMeta:B,hidden:je,air:Oe,trail:aa,under:En});let Bo;for(;!(Bo=Cn.next()).done;)yield;const wt=Bo.value,Ma=wr(x);wt.material.userData.uniforms.uDetailMap.value=Ma.texture,wt.material.userData.uniforms.uPatchMap.value=Ma.patches;{const _=wt.material.userData.uniforms;_.uGale.value=Be,_.uGaleSite.value=Ue.site_octaves??0,Ue.levels.slice(0,Da).forEach((He,Ve)=>_.uGaleBox.value[Ve].set(He.centre_m[0],He.centre_m[1],1/He.size_m,1))}Ee.add(wt.group);const ba=yield*zr({sand:D,air:Oe});ba.mesh.renderOrder=-1,Ee.add(ba.mesh),yield;const Ho=wt.material.userData.uniforms,Sa=yield*_r({air:Oe,panoUniforms:{uPanoEye:Ho.uPanoEye,uPanoAz:Ho.uPanoAz},meta:x,relief:Le,trail:ke});Sa.group.traverse(_=>{_.renderOrder=-2}),Ee.add(Sa.group),yield;const Va=yield*Tr(Sa.target,x,Le);Oe.uFoot.value=Va.texture,Oe.uFootBox.value.copy(Va.box),yield;const Ya=Sr(Oe);Ya.mesh.layers.set(1),Ee.add(Ya.mesh);const oa=new Lr(we.scene);oa.root.matrixAutoUpdate=!1,oa.model.traverse(_=>{_.isMesh&&(_.material.envMapIntensity=0,_.frustumCulled=!0,_.renderOrder=-3)}),Ee.add(oa.root),yield;const No=$r();Ee.add(No.group);const Dn=Hr(document.body);l={scene:Ee,air:Oe,sun:qe,skyLight:Xe,ground:wt,sand:ba,rocks:Sa,sky:Ya,rover:oa,apxs:No,spectrum:Dn,pano:Ge,gale:Be,colourMap:ze,hidden:je,rutsTex:ht,panoMeta:B,meta:x,relief:Le,detailMap:Ma,trail:ke},G("drive",1/0),yield*R(),yield;for(const _ of[ze,je,ht,Va.texture,...ba.textures])re.push(_);for(let _=0;_<Ge.userData.layers;_++)re.push({pano:Ge,layer:_});for(let _=0;_<Ot;_++)re.push({pano:Be,layer:_});for(re.push({done:()=>{wt.material.userData.uniforms.uGaleOn.value=1}}),oa.model.traverse(_=>{_.isMesh&&_.material.map&&re.push(_.material.map),_.isMesh&&_.material.normalMap&&re.push(_.material.normalMap)});re.length;)yield"gpu";for(yield ie(),S.push(Ma,{bake:_=>(l.sky.updateLut(_),!0)});S.length;)yield"gpu";const Ka=[];Ee.traverse(_=>{(_.isMesh||_.isPoints)&&Ka.push(_)});for(const _ of[1,2])wt.bands.forEach(He=>He.meshes.forEach(Ve=>{const $t=Ve.geometry.userData.lods[_];$t&&Ka.push({mesh:Ve,index:$t})}));for(T=Ka;T.length;)yield"gpu";p.resolve()}const re=[],S=[];let T=[];function V(){if(re.length){const s=re.shift();s.done?s.done():s.pano?(s.pano.addLayerUpdate(s.layer),s.pano.needsUpdate=!0,r.initTexture(s.pano)):s.isTexture&&r.initTexture(s);return}if(S.length){S[0].bake(r)&&S.shift();return}if(T.length){const s=T.splice(0,6),{scene:u}=l,x=s.filter(D=>D.index).map(D=>[D.mesh,D.mesh.geometry.index,D.index]);x.forEach(([D,,we])=>D.geometry.setIndex(we));const A=s.map(D=>D.mesh??D),B=new Map;u.traverse(D=>{(D.isMesh||D.isPoints)&&!A.includes(D)&&(B.set(D,D.visible),D.visible=!1)}),A.forEach(D=>{for(let we=D;we;we=we.parent)B.has(we)||B.set(we,we.visible),we.visible=!0});const I=A.map(D=>D.frustumCulled);A.forEach(D=>{D.frustumCulled=!1});const te=r.getScissorTest(),ye=r.autoClear;r.setScissorTest(!0),r.setScissor(0,0,1,1),r.autoClear=!1,ee.layers.enableAll(),r.render(u,ee),r.setScissorTest(te),r.setScissor(0,0,r.domElement.width,r.domElement.height),r.autoClear=ye,A.forEach((D,we)=>{D.frustumCulled=I[we]}),B.forEach((D,we)=>{we.visible=D}),x.forEach(([D,we])=>D.geometry.setIndex(we))}}const ee=new Wo(50,1,.1,1e7);ee.position.set(0,2,10);async function ie(){const s=fe;s.layers.enableAll(),l.apxs.group.visible=!0,await r.compileAsync(l.scene,s),l.apxs.group.visible=!1;const{sky:u,detailMap:x}=l;r.setRenderTarget(u.lut);const A=r.compileAsync(u.lutScene,u.lutCamera);r.setRenderTarget(x.targets[0]);const B=r.compileAsync(x.scene,x.camera);r.setRenderTarget(null),await Promise.all([A,B]),r.getDrawingBufferSize(Te),Ke=new Xa(Te.x,Te.y),r.copyFramebufferToTexture(Ke),zt=new Xa(Te.x,Te.y),r.copyFramebufferToTexture(zt),xa.uniforms.uTex.value=zt,await r.compileAsync(Na,Ro)}const ne=new Float32Array(Nt),Se=new nt,Q=new m,y=new m,$=new m,U=new m;function X(s,u){if(s!=="land")return[s,u];const x=u-(ue("land")-la);return x>0?["drive",x]:[s,u]}function G(s,u){[s,u]=X(s,u);const{sand:x,rover:A}=l,B=s==="land"?"land":s==="drive"?"drive":s==="onward"||s==="rise"?"onward":"drive",I=s==="arm"||s==="apxs"||s==="rise"?1/0:u;x.pose(B,Math.min(I,1e6),ne),x.show(B,s==="land"?0:I);const[te,ye,D,we,Ue,Fe]=ne,Le=Math.cos(D),ze=Math.sin(D),kt=Le*Ie[0]+ze*rt[0],je=Le*Ie[1]+ze*rt[1],Ge=-ze*Ie[0]+Le*rt[0],Ot=-ze*Ie[1]+Le*rt[1];Q.set(kt,Ue,je).normalize(),y.set(Ge,Fe,Ot).normalize(),$.crossVectors(Q,y).normalize(),y.crossVectors($,Q).normalize();const[Be,Oe]=Ct(te,ye);Se.makeBasis(y,$,Q).setPosition(Be,we,Oe),A.root.matrix.copy(Se),A.root.matrixWorldNeedsUpdate=!0;const Ee=ne.subarray(6,12),qe=ne.subarray(12,18),Xe=ne.subarray(18,22);A.setSpin([...qe]),A.setSteer(Xe[0],Xe[1],Xe[2],Xe[3]);const Ze=dt.map(($e,ta)=>Ee[ta]-(we+Ue*$e.px+Fe*$e.py)),ke=$e=>Math.atan((Ze[2+$e]-Ze[4+$e])/(dt[2].px-dt[4].px)),_t=$e=>Math.atan((Ze[$e]-(Ze[2+$e]+Ze[4+$e])/2)/(dt[0].px-(dt[2].px+dt[4].px)/2));A.setSuspension(_t(0),_t(1),ke(0),ke(1)),A.root.updateMatrixWorld(!0)}const oe=(s=new m)=>s.set(0,.95,.1).applyMatrix4(l.rover.root.matrixWorld),P={ready:null,over:null,touch:null,spot:new m,normal:new m,source:new m};function*R(){const{rocks:s,rover:u}=l,x=new m(.45,1,1.1).applyMatrix4(u.root.matrixWorld),{point:A,normal:B}=Rr(s.target,x);P.spot.copy(A),P.normal.copy(B);const I=B.clone().negate(),te=.012,ye=new m().subVectors(x,A).setY(0).normalize(),D=.12,we=yield*u.reach(A.clone().addScaledVector(B,te),I,ft,D),Ue=yield*u.reach(A.clone().addScaledVector(B,.08),I,we.q,D),Fe=yield*u.reach(A.clone().addScaledVector(B,.4).addScaledVector(ye,.25),I.clone().lerp(ye.clone().negate(),.3).normalize(),Ue.q,D);P.touch=we.q,P.over=Ue.q,P.ready=Fe.q,P.fit={touch:we,over:Ue,ready:Fe},u.setArm(P.touch),u.root.updateMatrixWorld(!0);const Le=new m,ze=new m;u.apxsWorld(Le,ze),P.source.copy(Le).addScaledVector(ze,-.012),P.error=Le.distanceTo(A.clone().addScaledVector(B,te)),u.setArm(ft)}const O=(s,u,x)=>s.map((A,B)=>A+(u[B]-A)*x);function Y(s,u){if(s==="arm")return u<1?ft:u<7.5?O(ft,P.ready,pe((u-1)/6.5)):u<12?O(P.ready,P.over,pe((u-7.5)/4.5)):u<14.5?O(P.over,P.touch,pe((u-12)/2.5)):P.touch;if(s==="apxs")return P.touch;if(s==="onward"){if(u<2)return O(P.touch,P.over,pe(u/2));if(u<5)return O(P.over,P.ready,pe((u-2)/3));if(u<Ko)return O(P.ready,ft,pe((u-5)/(Ko-5)))}return ft}const W=new m,ce=new nt;function ve(s,u,x){s==="land"&&X(s,u)[0]==="drive"&&(u=X(s,u)[1],s="drive",x=ue("drive"));let A=0;s==="drive"?A=pe((u-(x-6))/4):s==="arm"||s==="apxs"?A=1:s==="onward"&&(A=1-pe((u-6)/4)),ce.copy(l.rover.root.matrixWorld).invert(),W.copy(P.spot).applyMatrix4(ce).sub(new m(-.56,1.95,.71));const B=Math.atan2(W.x,W.z),I=-Math.atan2(W.y,Math.hypot(W.x,W.z));l.rover.setMast(B*A,-.12*(1-A)+I*A)}const xe=(s,{dist:u,az:x,el:A,drift:B=0,from:I=null})=>({subject:s,dist:u,az:x,el:A,drift:B,from:I});function he(s,u,x){return s.subject(x.target),s.from?x.pos.copy(s.from):x.pos.copy(x.target).addScaledVector(Pa(s.az+s.drift*u,s.el,U),s.dist),x.roll=0,x}const De=new m,E=new m;function H(s,u,x,A){A.target.lerpVectors(s.target,u.target,x);const B=De.subVectors(s.pos,s.target),I=E.subVectors(u.pos,u.target),te=da(B),ye=da(I),D=Math.max(B.length(),.001),we=Math.max(I.length(),.001),Ue=(ye.az-te.az+540)%360-180,Fe=Math.exp(Math.log(D)+(Math.log(we)-Math.log(D))*x);return A.pos.copy(A.target).addScaledVector(Pa(te.az+Ue*x,te.el+(ye.el-te.el)*x,U),Fe),A.roll=s.roll+(u.roll-s.roll)*x,A}const Me=s=>oe(s),K={};function Ae(){const s=P.spot.clone(),u=I=>(oe(I),I.lerp(s,.25));K.land=xe(Me,{dist:7.8,az:296,el:11}),K.drive=xe(u,{dist:8.2,az:18,el:10});const x=s.clone().lerp(new m(.45,1,1.1).applyMatrix4(l.rover.root.matrixWorld),.4).add(new m(0,.15,0));K.arm=xe(I=>I.copy(x),{dist:3.6,az:38,el:15,drift:.6});const A=P.spot.clone().addScaledVector(P.normal,.06);K.apxs=xe(I=>I.copy(A),{dist:1.15,az:18,el:16,drift:.8}),K.onward1=xe(Me,{dist:7,az:62,el:12});const B=oe(new m);K.onward2=xe(Me,{from:B.clone().addScaledVector(Pa(352,0,new m),6.5).setY(B.y+1.1)})}const g={beat:null,t:0,T:0,done:!0,hurry:1,ct:0,fx:0,from:new Ne,orbit:new Ne,descent:null,chain:null,landCentre:null},ue=s=>nn[s]??l.sand.duration(s),de=new Ne,it=new m,lt=new m,Ha=new Ne,ct=new Ne,vt=new Ne;function pa(s,u,x,A){const B=ue(s);if(s==="land"){g.descent.at((u-Ca)/(B-Ca),{subject:g.landCentre},A);const D=oe(it).sub(g.landCentre);return A.pos.add(D),A.target.add(D),A}if(s==="rise")return g.descent.at(1-u/B,{site:oe(it),subject:oe(lt)},A);const I=Ha,te=g.chain?.includes(s);if(s==="drive"&&te)return he(K.land,0,ct),he(K.arm,0,vt),H(ct,vt,pe((u-la)/(B-la)),A);s==="drive"?he(K.drive,x,I):s==="arm"?(he(K.arm,x,I),te&&(H(I,he(K.apxs,0,ct),pe((u-10.5)/4),vt),I.copy(vt))):s==="apxs"?he(K.apxs,x,I):s==="onward"&&H(he(K.onward1,x,ct),he(K.onward2,x,vt),pe((x-11)/9),I);const ye=te?3:s==="drive"?9:s==="onward"?6:5;return H(g.from,I,pe(x/ye),A)}function Dt(s,u){return s==="land"?he(K.land,0,u):(Jt(s,ue(s),ue(s)),u.copy(de))}let ma=0,_o=!1;function Jt(s,u,x=u){const A=ue(s);G(s,u),l.rover.setArm(Y(s,u)),ve(s,u,A),l.rover.root.updateMatrixWorld(!0);let B=0,I=0;s==="apxs"?(B=pe((u-.5)/1.5),I=Re((u-1.5)/(A-4.5))):s==="onward"&&(B=1-pe(u/.8)),ma=B,l.spectrum.set(I);const te=s==="apxs"||s==="onward"&&u<1.5;te!==_o&&(_o=te,l.spectrum.show(te)),pa(s,u,x,de)}let ge="off",gt=null,va="diagram",ga=!1;const Qt=new m,To=new m;function kn(s,u,x){if(!(!l||ge!=="on"&&ge!=="fading")){if(F(),ga&&(ga=!1,s=0),xt=Math.max(0,xt-s/zn),ge==="fading"){v(de.pos,u.position),v(de.target,x),w(oo(de,Qt),u.up);return}if(g.ct+=s*g.hurry,g.fx+=s,!g.done&&(g.t=Math.min(g.T,g.t+s*g.hurry),g.t>=g.T)){const A=g.chain?.[g.chain.indexOf(g.beat)+1];A?Lt(A,!1,!0):(g.done=!0,g.hurry=1,e?.(!1),g.beat==="rise"&&(ge="handing"))}Jt(g.beat,g.t,g.ct),v(de.pos,u.position),v(de.target,x),w(oo(de,Qt),u.up)}}function _n(s){F();const u=z(s.position,new m),x=new m(0,-mt,0),A=k(s.getWorldDirection(To),new m);g.orbit.pos.copy(u),g.orbit.target.copy(u).addScaledVector(A,u.distanceTo(x)),g.orbit.roll=0,g.orbit.roll=Nr(g.orbit,k(s.up,new m))}const fe=new Wo(45,1,.05,1e7);let Ke=null,zt=null,xt=0;const xa=new Yt({uniforms:{uTex:{value:null},uAlpha:{value:1}},vertexShader:`
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,fragmentShader:`
            uniform sampler2D uTex;
            uniform float uAlpha;
            varying vec2 vUv;
            void main() { gl_FragColor = vec4(texture2D(uTex, vUv).rgb, uAlpha); }`,transparent:!0,depthTest:!1,depthWrite:!1,toneMapped:!1}),Na=new La,Ro=new yo(-1,1,1,-1,0,1);{const s=new st(new dn(2,2),xa);s.frustumCulled=!1,Na.add(s)}function Po(){r.getDrawingBufferSize(Te),zt=Ga(zt),xa.uniforms.uTex.value=zt,r.copyFramebufferToTexture(zt),xt=1}function Ga(s){return s&&s.image.width===Te.x&&s.image.height===Te.y?s:(s?.dispose(),new Xa(Te.x,Te.y))}function Fo(){if(xt<=0)return;xa.uniforms.uAlpha.value=pe(xt);const s=r.autoClear;r.autoClear=!1,r.setRenderTarget(null),r.render(Na,Ro),r.autoClear=s}const Te=new Qe,Eo=new m,Tn=new m,ea=new m,Co=new At;function Do(){return ge==="on"&&M(de.pos)<rn}function Lo(s,u){if(r=s,!!l){if(ge==="taking"){_n(u),va=i.getScaleMode(),i.setMotionPaused(!0),i.setCameraRig(kn),va!=="true"&&(gt.cut||Po(),i.setScaleMode("true",{animate:!1})),r.getDrawingBufferSize(Te),(Ke?.image.width!==Te.x||Ke?.image.height!==Te.y)&&(Ke=Ga(Ke),r.copyFramebufferToTexture(Ke)),ge="on",ga=!0,Lt(gt.beat,gt.cut),gt=null;return}if(ge==="handing"){Pn();return}if(ge==="fading"){if(xt>0){Fo();return}wa();return}ge==="on"&&(Rn(u),Fo())}}function Rn(s){const{scene:u,air:x,sun:A,skyLight:B,ground:I,sky:te,apxs:ye}=l,D=M(de.pos),we=1,Ue=1-pe(Re((D-io[0])/(io[1]-io[0])));$o(D<Jr);const Fe=D<rn;i.getWorldPosition("Sun",Eo),v(Tn.set(0,0,0),Qt),k(ea.subVectors(Eo,Qt),x.uSunDir.value),ea.copy(x.uSunDir.value),as(ea.y,Co),A.color.copy(Co),A.intensity=uo;const Le=oe(To);A.target.position.copy(Le),A.position.copy(Le).addScaledVector(ea,40),A.target.updateMatrixWorld(),B.intensity=ln*pe(Re((ea.y+.05)/.4)),x.uCamPos.value.copy(de.pos),x.uSunE.value=uo,x.uAirOn.value=Ue;const ze=Math.log(Math.max(D,1)),kt=sn+(1-sn)*pe(Re((Math.log(lo[0])-ze)/(Math.log(lo[0])-Math.log(lo[1]))));if(x.uBeta.value.set(...Pe.extinction).multiplyScalar(Pe.tau/Pe.scaleHeight*kt),x.uExposure.value=r.toneMappingExposure,I.material.userData.uniforms.uFade.value=we,I.material.userData.uniforms.uOnGlobe.value=Fe?0:pe(Re((D-so[0])/(so[1]-so[0]))),I.material.userData.uniforms.uPanoOn.value=1-pe(Re((ze-Math.log(ho[0]))/(Math.log(ho[1])-Math.log(ho[0])))),I.material.userData.uniforms.uGrade.value=pe(Re((Math.log(co[0])-ze)/(Math.log(co[0])-Math.log(co[1])))),fe.position.copy(de.pos),fe.up.copy(oo(de,Qt)),fe.lookAt(de.target),fe.fov=s.fov,fe.aspect=s.aspect,fe.zoom=s.zoom,s.view?.enabled){const se=s.view;fe.setViewOffset(se.fullWidth,se.fullHeight,se.offsetX,se.offsetY,se.width,se.height)}else fe.view?.enabled&&fe.clearViewOffset();fe.updateMatrixWorld(),r.getDrawingBufferSize(Te),Fe?x.uEngineOn.value=0:(Ke=Ga(Ke),r.copyFramebufferToTexture(Ke),x.uEngine.value=Ke,x.uEngineOn.value=1),x.uViewport.value.set(0,0,Te.x,Te.y);const je=Te.y/(2*Math.tan(qt.degToRad(fe.fov/2)));ye.place(P.spot,P.normal,P.source),ye.update(g.fx,ma,je),te.mesh.visible=Ue>0;const Ge=r.autoClear,Ot=r.shadowMap.autoUpdate;r.autoClear=!1,r.setRenderTarget(null),Fe?r.clear(!0,!0,!0):r.clear(!1,!0,!0),r.shadowMap.autoUpdate=!1,r.shadowMap.needsUpdate=!1;const Be=Math.max(0,D),Oe=Math.max(250,Be*1.5),Ee=qt.clamp(Be*.4,.02,1e5),qe=Math.hypot(de.pos.x,de.pos.z),Xe=Math.tan(qt.degToRad(fe.fov/2)),Ze=Xe*fe.aspect,ke=1/Math.sqrt(1+(Ze*Ze+Xe*Xe)*2.25),_t=(se,We)=>I.bands.forEach(Je=>{const yt=Math.max(0,Je.from-qe,Math.abs(D)),aa=Je.to+qe+Math.abs(D)+50;Je.meshes.forEach(Tt=>{Tt.visible=aa>se&&yt*ke<We})}),$e=D>=Zr;I.coarse.forEach(se=>{se.visible=$e});const ta=Te.y/(2*Math.tan(qt.degToRad(fe.fov/2)));I.bands.forEach(se=>{if(se.strides.length<2)return;const We=Math.max(se.from-Math.hypot(de.pos.x,de.pos.z),Math.abs(D),1),Je=(l.meta.ratio-1)*se.from/We*(Math.abs(D)/We+.05)*ta,yt=Je*4<1.2?4:Je*2<1.2?2:1;if(yt===se.stride)return;se.stride=yt;const aa=se.strides.indexOf(yt);se.meshes.forEach(Tt=>Tt.geometry.setIndex(Tt.geometry.userData.lods[aa]))});const tt=[l.rover.root,l.sand.mesh,l.rocks.group,ye.group],ht=ye.group.visible;if(D<An){fe.near=Oe,fe.far=3e6,fe.updateProjectionMatrix(),fe.layers.enable(1),_t(Oe,3e6),tt.forEach(We=>{We.visible=!1}),Io(te),te.mesh.visible&&te.updateLut(r),r.render(u,fe),r.clearDepth(),fe.near=Math.min(Ee,.03+D*.002),fe.far=Oe*1.0001,fe.updateProjectionMatrix(),fe.layers.disable(1),_t(0,Oe),tt.forEach(We=>{We.visible=!0}),ye.group.visible=ht,l.rocks.group.visible=D<400;const se=g.done||g.beat==="land"&&g.t<ue("land")-la||g.beat==="apxs"||g.beat==="rise";r.shadowMap.needsUpdate=!(se&&qa),qa=se,r.render(u,fe),r.shadowMap.needsUpdate=!1}else fe.near=Math.max(Ee,10),fe.far=4e6,fe.updateProjectionMatrix(),fe.layers.enable(1),I.bands.forEach(se=>se.meshes.forEach(We=>{We.visible=!1})),tt.forEach(se=>{se.visible=!1}),Io(te),te.mesh.visible&&te.updateLut(r),r.render(u,fe),tt.forEach(se=>{se.visible=!0}),ye.group.visible=ht;r.autoClear=Ge,r.shadowMap.autoUpdate=Ot}function Io(s){s.uniforms.uProjInv.value.copy(fe.projectionMatrixInverse),s.uniforms.uCamRot.value.setFromMatrix4(fe.matrixWorld)}let qa=!1;function Lt(s,u,x=!1){qa=!1;const A=g.beat,B=ia[ia.indexOf(s)-1];if(x||(g.chain=!u&&ro[s]||null),x){g.from.copy(de),g.beat=s,g.T=ue(s),g.t=s==="drive"?la:0,g.ct=0,Jt(s,g.t,g.ct);return}if(s==="land"){G("land",0),g.landCentre=oe(new m);const I=Pa(K.land.az+180,0,new m).multiplyScalar(3e3);g.descent=new Vr(g.orbit,he(K.land,0,new Ne),{approachAz:K.land.az,track:l.trail,heightAt:(te,ye)=>l.ground.heightAt(te,ye),horizon:I,seconds:nn.land-Ca,pace:1/(28-Ca)})}else if(s==="rise"){const I=Dt("onward",new Ne);g.descent=new Sn(g.orbit,I,{approachAz:da(De.subVectors(I.pos,I.target)).az})}else!u&&A===B?g.from.copy(de):(B!=="land"&&g.from.copy(de),Dt(B,g.from));g.beat=s,g.T=ue(s),g.hurry=1,u?(g.t=g.ct=g.T,g.done=!0):(g.t=g.ct=0,g.done=!1,e?.(!0)),Jt(s,g.t,g.ct)}let ya=!1;function Pn(){if(va!=="true"&&(ya||Po(),i.setScaleMode(va,{animate:!1})),ya=!1,g.beat=null,l.spectrum.show(!1),xt>0){ge="fading",ga=!0,e?.(!1);return}wa()}function wa(){xt=0,$o(!1),i.setCameraRig(null),i.setMotionPaused(!1),i.setOverlay(null),i.setGroundDetail?.(!0),ge="off",e?.(!1)}let It=null,Oo=!1;function $o(s){s!==Oo&&(Oo=s,It||(It=document.createElement("p"),It.className="yard-credit",It.textContent="Panorama: NASA/JPL-Caltech/MSSS (PIA16919, Rocknest)  ·  Curiosity model: NASA/JPL-Caltech  ·  Relief: MGS MOLA, NASA/GSFC  ·  Orbital images: NASA/JPL-Caltech/MSSS (MRO CTX), NASA/JPL-Caltech/UArizona (MRO HiRISE), NASA/JPL-Caltech/ASU (Mars Odyssey THEMIS), via NASA Mars Trek  ·  Ripples and wheel tracks after NASA/JPL-Caltech/MSSS (PIA16174, PIA16111)  ·  Soil model: the OU Mars Yard viewer",document.body.append(It)),It.classList.toggle("is-on",s))}const Fn={get state(){return o},get beat(){return g.beat},get onGround(){return ge==="on"||ge==="taking"||ge==="fading"},get busy(){return ge==="taking"||ge==="on"&&!g.done||ge==="handing"},prepare:le,async show(s,{cut:u=!1}={}){if(!ia.includes(s))return;if(ge==="fading"&&wa(),o!=="ready"){gt={beat:s,cut:u};try{await le()}catch{return}if(gt?.beat!==s)return}const x=ia.indexOf(g.beat),A=ia.indexOf(s),B=ge==="off"&&s==="land"||ge==="on"&&A===x+1,I=!u&&B;if(!I&&ro[s]&&(s=ro[s].at(-1)),ge==="off"){if(s==="rise")return;const te=()=>{gt={beat:s,cut:!I},ge="taking",i.setGroundDetail?.(!1),i.setOverlay(Lo,{covers:Do}),Ae()};I?te():await Wa(async()=>{te(),await ja(3)});return}if(I){Lt(s,!1);return}if(s===g.beat&&u){Lt(s,!0);return}await Wa(async()=>{Lt(s,!0),s==="rise"&&(ge="handing",ya=!0),await ja(2)})},hurry(){ge==="on"&&!g.done&&(g.hurry=4)},async leave(){if(ge!=="off"){if(ge==="fading"){wa();return}await Wa(async()=>{ge="handing",ya=!0,await ja(3)})}},seek(s,u){ge==="on"&&(Lt(s,!0),g.t=g.ct=Math.min(u,g.T),Jt(s,g.t,g.ct))}};async function Wa(s){if(!a){await s();return}a.classList.add("is-down"),await ts(430),await s(),a.classList.remove("is-down")}const ja=s=>new Promise(u=>{const x=()=>--s>0?requestAnimationFrame(x):u();requestAnimationFrame(x)});return i.onFrame(()=>{if(!c||d||!gt&&i.inFlight())return;const s=performance.now();try{for(;performance.now()-s<es;){const{value:u,done:x}=c.next();if(x){c=null;return}if(u==="gpu"){r&&V();return}if(u&&typeof u.then=="function"){d=u.then(()=>{d=null},A=>{c=null,d=null,p.reject(A)});return}}}catch(u){c=null,p.reject(u)}}),Fn}export{ia as BEATS,ns as createYard};
