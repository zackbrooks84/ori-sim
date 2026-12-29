// What the companions' clothes are made of: plaid flannel, chunky wool, denim, fine knit, leather, horn and brass.
// Every pattern is laid out in the cloth's own metres (aCut), so it follows the pieces, the seams and the folds. The
// weave, the stitches and the small wrinkles bend the light; the big folds are real ones, in the cloth itself.
const photos = {};
function photo(THREE, name) {
  if (photos[name]) return photos[name];
  const tex = { value: null }, on = { value: 0 };
  new THREE.TextureLoader().load(new URL(name, import.meta.url).href, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.NoColorSpace; tex.value = t; on.value = 1; });
  return photos[name] = { tex, on };
}
const COMMON = `
  varying vec4 vCut; varying vec2 vKind; varying vec2 vFolds; varying vec3 vRest; uniform float uSnowCloth; uniform sampler2D uFab; uniform float uFabOn;
  float chash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float cnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(chash(i), chash(i + vec2(1.0, 0.0)), f.x), mix(chash(i + vec2(0.0, 1.0)), chash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float cfbm(vec2 p) { return 0.5 * cnoise(p) + 0.3 * cnoise(p * 2.07 + 5.3) + 0.2 * cnoise(p * 4.13 + 1.7); }
  float seen(float cells) { return 1.0 - smoothstep(0.22, 0.55, cells); }                   // fades a pattern out before it gets finer than the screen
  float line(float d, float w) { float fw = max(fwidth(d), 1e-6), wp = max(w, fw * 0.5); return clamp((wp - abs(d)) / fw + 0.5, 0.0, 1.0) * (w / wp); }
  float band(float x, float a, float b) { float fw = max(fwidth(x), 1e-6); return clamp((x - a) / fw + 0.5, 0.0, 1.0) * clamp((b - x) / fw + 0.5, 0.0, 1.0); }
  float dash(float s, float pitch) { float x = fract(s / pitch); return mix(0.68, smoothstep(0.0, 0.12, x) * (1.0 - smoothstep(0.62, 0.76, x)), seen(fwidth(s / pitch))); }
  float stitch(float d, float s, float pitch) { return line(d, 0.00055) * dash(s, pitch); }
  float groove(float d, float w) { return exp(-d * d / (w * w)); }
  float thread(vec2 p) { return texture2D(uFab, p / 0.1016).g; }
  // small wrinkles, only where the cloth is pushed together, lying across the push
  float wrinkles(vec2 p, vec2 f, float size) { vec2 a = clamp(f - 0.012, 0.0, 0.22); return size * (a.y * (cnoise(vec2(p.x / 0.045 + 3.0 * cnoise(p / 0.05), p.y / 0.0125)) - 0.5) + a.x * (cnoise(vec2(p.x / 0.0125, p.y / 0.05 + 3.0 * cnoise(p / 0.06 + 9.0))) - 0.5)); }`;
function cloth(THREE, B, key, look, body) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: look.rough ?? 0.92, metalness: 0, side: THREE.DoubleSide, sheen: look.sheen ?? 0.3, sheenRoughness: look.sheenRough ?? 0.7, sheenColor: new THREE.Color(look.sheenColor ?? 0xffffff), envMapIntensity: look.env ?? 0.8 }), fab = look.photo ? photo(THREE, look.photo) : { tex: { value: null }, on: { value: 0 } };
  m.customProgramCacheKey = () => 'companion-cloth-' + key;
  m.onBeforeCompile = s => {
    look.rig?.(s); s.uniforms.uSnowCloth = B.snow.much; s.uniforms.uFab = fab.tex; s.uniforms.uFabOn = fab.on;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n attribute vec3 aRest; attribute vec4 aCut; attribute vec2 aKind; attribute vec2 aFold; varying vec4 vCut; varying vec2 vKind; varying vec2 vFolds; varying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCut = aCut; vKind = aKind; vFolds = aFold; vRest = aRest;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON + B.snow.glsl)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float clothH = 0.0, clothR = 0.0; vec2 clothG = vec2(0.0); bool within = !gl_FrontFacing;
        { ${body} }
        { float lies = within ? 0.0 : snowLying(vRest, inverseTransformDirection(normalize(vNormal), viewMatrix), uSnowCloth); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.84, 0.90), lies); clothH += 0.0011 * lies; clothR += 0.2 * lies; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor + clothR, 0.05, 1.0);')
      .replace('#include <opaque_fragment>', 'if (within) outgoingLight *= 0.55;   // the inside of the cloth is in its own shadow\n #include <opaque_fragment>')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px); float det = dot(px, r1), hx = dFdx(clothH) + clothG.x, hy = dFdy(clothH) + clothG.y, most = 0.8 * length(px), much = max(abs(hx), abs(hy)); if (much > most) { hx *= most / much; hy *= most / much; }
          if (abs(det) > 1e-12) normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2)); }`);
  };
  return m;
}
export function clothMaterials(THREE, B) {
  const { FEM, HIP, waistY, jeans: J } = B, { hu, girth, N: round } = J.size, f = v => v.toFixed(5), col = hex => { const c = new THREE.Color(hex); return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`; };
  // ---- denim ----
  const D = FEM ? { dark: 0x3b567c, light: 0x7d9cc0, wash: 0.75, sew: 0xb98a55 } : { dark: 0x24324c, light: 0x5d7598, wash: 0.42, sew: 0xb8772f };
  const jeans = cloth(THREE, B, 'denim-' + (FEM ? 'f' : 'm'), { rough: 0.88, sheen: 0.12, sheenColor: 0x9fb4d8, photo: 'companion-denim.webp' }, `
    vec2 p = vCut.xy; float kind = vKind.x, x = abs(vRest.x), y = vRest.y, side = vCut.z; if (kind < 0.5) { side = p.x - ${f(hu[9])}; if (abs(p.x - ${f(hu[18])}) < abs(side)) side = p.x - ${f(hu[18])}; if (abs(p.x - ${f(hu[27])}) < abs(side)) side = p.x - ${f(hu[27])}; } else if (kind < 9.5) { side = p.x - ${f(9 / round * girth)}; if (abs(p.x - ${f(22 / round * girth)}) < abs(side)) side = p.x - ${f(22 / round * girth)}; }
    float front = smoothstep(-0.005, 0.02, vRest.z), hem = vCut.w, seam = abs(side), big = cfbm(p * 14.0), fine = cnoise(p * 900.0);
    bool patch_ = kind > 19.5; float leg = smoothstep(${f(HIP - 0.03)}, ${f(HIP - 0.12)}, y), top = y - ${f(waistY)};
    float th = mix(0.5, thread(p), uFabOn), near = seen(fwidth(p.x) / 0.0009);
    // where wear has taken the blue out: the front of the thighs, the knees, the seat, every ridge and seam
    float out_ = front * (0.75 * exp(-pow2((x - 0.095) / 0.050)) * smoothstep(${f(HIP - 0.04)}, ${f(HIP - 0.16)}, y) * smoothstep(${f(HIP - 0.62)}, ${f(HIP - 0.30)}, y)) + (1.0 - front) * 0.35 * exp(-pow2((y - ${f(HIP - 0.03)}) / 0.07));
    out_ *= 0.75 + 0.5 * big;
    float fan = front * exp(-pow2((y - ${f(HIP - 0.045)}) / 0.040)) * smoothstep(0.015, 0.05, x); float ray = fan * smoothstep(0.62, 0.80, cnoise(vec2((y - 0.35 * x) / 0.0085, x * 9.0 + sign(vRest.x) * 4.0)));
    float wear = clamp(${f(D.wash)} * (out_ + 0.8 * ray) + 0.10 * (big - 0.5), 0.0, 1.0);
    float rope = (patch_ ? 0.0 : exp(-seam / 0.0035)) + exp(-hem / 0.006) * (kind < 9.5 ? 1.0 : 1.6); wear = clamp(wear + 0.45 * rope * smoothstep(0.35, 0.7, cnoise(vec2(p.x + p.y, seam) / 0.0045)), 0.0, 1.0);
    vec3 dark = ${col(D.dark)}, light = ${col(D.light)}; vec3 c = mix(dark, light, wear); c *= mix(1.0, 0.55 + 0.9 * th, 0.85); c += (light - dark) * 0.22 * smoothstep(0.52, 0.75, th) * near; c *= 0.93 + 0.14 * big;
    clothH = 0.00022 * th * near + wrinkles(p, vFolds, 0.020);
    // creases worn into the denim: round the back of the knee, across the lap, piled up over the foot
    if (!patch_ && kind > 0.5) { float w = cnoise(p * 11.0 + vRest.x * 40.0), knee = exp(-pow2((y - ${f(B.KN.y)}) / 0.085)) * (0.45 + 0.55 * (1.0 - front)), low = smoothstep(0.24, 0.03, hem) * smoothstep(0.0, 0.03, hem), high = exp(-pow2((y - ${f(HIP - 0.13)}) / 0.07)) * 0.7;
float r1 = cnoise(vec2(p.x * 7.0 + w, (p.y + 0.015 * w + 0.10 * abs(side)) * 30.0)), r2 = cnoise(vec2(p.x * 9.0 + 7.0, (p.y - 0.08 * side) * 40.0 + w)); clothH += 0.0042 * (knee * r1 + low * (0.7 * r1 + 0.5 * r2) + high * r2 * 0.5); wear = clamp(wear + 0.16 * (knee + low) * smoothstep(0.62, 0.92, r1), 0.0, 1.0); c = mix(c, light * (0.55 + 0.9 * th), 0.12 * (knee + low) * smoothstep(0.62, 0.92, r1)); }
    // how it is sewn
    vec3 sew = ${col(D.sew)}; float s = 0.0, along = p.y;
    if (kind < 0.5) { float bandEnd = p.y - 0.038; clothH += 0.0011 * smoothstep(0.0006, -0.0006, bandEnd); s = max(s, stitch(p.y - 0.0045, p.x, 0.0034)); s = max(s, stitch(bandEnd + 0.0035, p.x, 0.0034)); c *= 1.0 - 0.35 * groove(bandEnd, 0.0014); }
    if (!patch_ && top < -0.040) {
      if (kind < 9.5) { float d = side; clothH += 0.0009 * smoothstep(-0.0012, 0.0012, d) * (1.0 - smoothstep(0.004, 0.03, abs(d))); s = max(s, stitch(abs(d - 0.0022), along, 0.0034)); s = max(s, 0.9 * stitch(abs(d - 0.0082), along, 0.0034) * step(kind, 0.5)); c *= 1.0 - 0.30 * groove(d, 0.0013); }
      if (front < 0.5) { float d = y - (${f(HIP + 0.026)} - 0.20 * x); if (kind < 0.5) { clothH += 0.0009 * smoothstep(-0.0010, 0.0010, d); c *= 1.0 - 0.35 * groove(d, 0.0013); s = max(s, max(stitch(d - 0.0025, vRest.x, 0.0034), stitch(d - 0.0085, vRest.x, 0.0034))); } }
      else {   // the two curved pockets and the fly
        vec2 q = vec2((x - 0.150) / 0.062, (y - ${f(waistY - 0.036)}) / 0.066); float d = (length(q) - 1.0) * 0.062; if (x < 0.152) { float bag = smoothstep(0.0004, -0.0012, d); c = mix(c, c * 0.72, bag); clothH -= 0.0012 * bag; c *= 1.0 - 0.45 * groove(d, 0.0015); float a = atan(q.y, q.x) * 0.064; s = max(s, max(stitch(d - 0.0028, a, 0.0034), stitch(d - 0.0088, a, 0.0034))); }
        float j = vRest.x - 0.034 + 0.034 * smoothstep(${f(HIP - 0.005)}, ${f(HIP - 0.050)}, y); if (vRest.x > 0.002 && y > ${f(HIP - 0.052)}) s = max(s, max(stitch(j, y, 0.0034), stitch(j + 0.006, y, 0.0034))); if (abs(vRest.x) < 0.01 && y > ${f(HIP - 0.055)}) { clothH += 0.0012 * smoothstep(-0.001, 0.001, vRest.x); c *= 1.0 - 0.4 * groove(vRest.x, 0.0014); } }
    }
    if (kind > 0.5) { s = max(s, stitch(hem - 0.0140, p.x, 0.0036)); if (!patch_) { clothH += 0.0010 * smoothstep(0.0150, 0.0135, hem); c *= 1.0 - 0.25 * groove(hem - 0.0152, 0.0012); } }
    if (patch_) { float e = min(vCut.z, vCut.w); s = max(stitch(e - 0.0022, p.x + p.y, 0.0034), stitch(e - 0.0085, p.x + p.y, 0.0034)); s = max(s, stitch(abs(vCut.w - 0.030 + 0.012 * abs(cos(vKind.y * 31.4159))), p.x, 0.0034) * step(0.012, vCut.z)); }
    s *= within ? 0.0 : 1.0; c = mix(c, sew * (0.75 + 0.5 * fine), s); clothH += 0.00035 * s;
    if (within) c = mix(c, vec3(0.30, 0.36, 0.46), 0.30);
    diffuseColor.rgb = c; clothR = -0.05 * wear;`);
  // ---- his flannel: a tartan woven thread over thread ----
  const flannel = () => cloth(THREE, B, 'flannel', { rough: 0.95, sheen: 0.55, sheenRough: 0.55, sheenColor: 0x8a5a48, photo: 'companion-denim.webp' }, `
    vec2 p = vCut.xy; float kind = vKind.x, base = mod(kind, 10.0), seam = vKind.y, hem = vCut.w, edge = vCut.z; vec2 q = p + vec2(0.021, 0.013); if (kind > 19.5) q += vec2(0.004, -0.003);
    vec3 warp = sett(mod(q.x, 0.104)), weft = sett(mod(q.y, 0.104)); float tw = 1.0 - smoothstep(0.12, 0.30, max(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) / 0.0024), t = fract((q.x + q.y) / 0.0024), over = mix(0.5, smoothstep(0.30, 0.45, t) * (1.0 - smoothstep(0.80, 0.95, t)) * 1.15, tw);
    vec3 c = mix(warp, weft, clamp(over, 0.0, 1.0)); float nap = cfbm(p * 420.0), big = cfbm(p * 22.0); c = mix(c, vec3(dot(c, vec3(0.33))), 0.06); c *= 0.80 + 0.26 * nap + 0.14 * big; c += 0.010 * nap;
    clothH = 0.00016 * tw * sin(t * 6.2832) + 0.00030 * nap * seen(fwidth(p.x) / 0.002) + wrinkles(p, vFolds, 0.016);
    float s = 0.0;
    if (kind < 19.5) {
      if (base < 0.5) { float d = min(edge, hem); s = max(s, stitch(hem - 0.0065, p.x, 0.0030)); clothH += 0.0006 * smoothstep(0.0078, 0.0068, hem); }
      if (edge < 0.2 && base < 1.5) { float d = edge; clothH += 0.0013 * smoothstep(0.0335, 0.0320, d); c *= 1.0 - 0.40 * groove(d - 0.0330, 0.0011); s = max(s, max(stitch(d - 0.0050, p.y, 0.0030), stitch(d - 0.0285, p.y, 0.0030))); }   // the button band
      if (base > 3.5) { s = max(s, stitch(min(edge, hem) - 0.0055, p.x + p.y, 0.0030)); }
      if (base > 2.5 && base < 3.5) { float d = hem - 0.0540; clothH += 0.0012 * smoothstep(0.0008, -0.0008, d); c *= 1.0 - 0.45 * groove(d, 0.0012); s = max(s, max(stitch(d + 0.0040, p.x, 0.0030), stitch(hem - 0.0050, p.x, 0.0030))); }
      if (seam < 0.05) { clothH += 0.0009 * smoothstep(0.0090, 0.0078, seam) * step(1.5, base); c *= 1.0 - 0.40 * groove(seam, 0.0012); s = max(s, stitch(seam - 0.0070, p.x + p.y, 0.0030) * step(base, 2.5)); }
      if (base > 1.5 && base < 2.5) { float d = p.y + 0.150; clothH += 0.0009 * smoothstep(0.0008, -0.0008, d); c *= 1.0 - 0.40 * groove(d, 0.0012); s = max(s, stitch(d + 0.0040, p.x, 0.0030)); }   // the yoke across the shoulders
    } else { s = max(s, stitch(min(vCut.z, vCut.w) - 0.0026, p.x + p.y, 0.0030)); if (kind > 20.5) s = max(s, stitch(min(vCut.z, vCut.w) - 0.0070, p.x + p.y, 0.0030)); }
    c = mix(c, vec3(0.16, 0.035, 0.028) * 1.3, 0.75 * s * (within ? 0.0 : 1.0)); clothH += 0.0002 * s;
    diffuseColor.rgb = c;`);
  const SETT = `vec3 sett(float a) { vec3 red = ${col(0x8e2b20)}, navy = ${col(0x1b2233)}, cream = ${col(0xd8c6a2)}, ochre = ${col(0xb07a2c)}; vec3 c = red;
    c = mix(c, navy, band(a, 0.0300, 0.0560) + band(a, 0.0745, 0.0775) + band(a, 0.0825, 0.0855)); c = mix(c, cream, band(a, 0.0420, 0.0440)); c = mix(c, ochre, band(a, 0.0791, 0.0809)); return mix(c, 0.52 * red + 0.34 * navy + 0.04 * cream, 1.0 - seen(fwidth(a) / 0.03 * 0.6)); }`;
  // ---- her cardigan: thick wool, knitted ----
  const KNIT = `float knit(vec2 p, vec2 n, float ribs) { vec2 q = p / n; float a = abs(fract(q.x) - 0.5), leg = max(0.0, 1.0 - pow2(abs(a - 0.25) / 0.25)), y = fract(q.y + a * 1.25 + 0.15 * cnoise(floor(q))) - 0.5, sunk = ribs > 0.5 ? step(0.5, mod(floor(q.x), 2.0)) : step(4.5, mod(floor(q.x), 6.0)); return 0.0014 * leg * (0.45 + 0.55 * (1.0 - pow(abs(y) * 2.0, 2.5))) - 0.0012 * sunk; }`;
  const wool = () => cloth(THREE, B, 'wool', { rough: 1.0, sheen: 0.6, sheenRough: 0.6, sheenColor: 0xc99a62 }, `
    vec2 p = vCut.xy; float kind = vKind.x, base = mod(kind, 10.0), hem = vCut.w, edge = vCut.z, big = cfbm(p * 18.0);
    float ribs = max(max(step(edge, 0.038), step(hem, 0.050) * step(base, 0.5)), step(2.5, base) * step(hem, 0.056)); if (kind > 19.5) ribs = step(vCut.w, 0.026);
    // a V for every stitch, and every fifth row of them sunk between broad ribs
    vec2 n = mix(vec2(0.0074, 0.0060), vec2(0.0060, 0.0056), ribs), q = p / n; bool rim = kind > 19.5 && fract(kind) > 0.2;   // the narrow edge of a pocket: a couple of pixels high, too thin for stitches, which would only sparkle
    float show = rim ? 0.0 : seen(max(fwidth(q.x), fwidth(q.y)));
    float fine = max(fwidth(q.x), fwidth(q.y)), relief = rim ? 0.0 : 1.0 - smoothstep(0.12, 0.34, fine), row = p.y; clothG = relief * vec2(knit(p + dFdx(p), n, ribs) - knit(p, n, ribs), knit(p + dFdy(p), n, ribs) - knit(p, n, ribs));
    float a = abs(fract(q.x) - 0.5), leg = 1.0 - pow2(abs(a - 0.25) / 0.25), y = fract(q.y + a * 1.25 + 0.15 * cnoise(floor(q))) - 0.5, bead = 1.0 - pow(abs(y) * 2.0, 2.5), knot = max(0.0, leg) * (0.45 + 0.55 * bead);
    float wide = mod(floor(q.x), 6.0), sunk = ribs > 0.5 ? step(0.5, mod(floor(q.x), 2.0)) : step(4.5, wide); float ribShow = rim ? 0.0 : seen(fwidth(q.x) / 3.0), h = mix(0.62, knot, show);
    float yarn = cnoise(vec2(q.x * 9.0 + q.y * 5.0, q.y * 14.0 - a * 20.0)), hair = cfbm(p * 700.0);
    vec3 light = ${col(0xc79352)}, deep = ${col(0x7d4f22)}; vec3 c = mix(deep, light, clamp(0.22 + 0.95 * h, 0.0, 1.0)); c *= 1.0 - 0.38 * sunk * ribShow; c *= 0.86 + 0.18 * mix(0.5, yarn, show) + 0.14 * big + 0.05 * hair;
    clothH = wrinkles(p, vFolds, 0.012);
    float line_ = 0.0; if (edge < 0.2) line_ = max(line_, groove(edge - 0.0385, 0.0016)); if (vKind.y < 0.05 && kind < 9.5) line_ = max(line_, groove(vKind.y, 0.0022)); if (base > 2.5) line_ = max(line_, groove(hem - 0.0565, 0.0018)); if (base < 0.5) line_ = max(line_, groove(hem - 0.0505, 0.0016)); c *= 1.0 - 0.40 * line_; clothH -= 0.0012 * line_;
    diffuseColor.rgb = c;`);
  // ---- the layer under it ----
  const U = FEM ? { c: 0xe9dcc3, d: 0xcdbb9b } : { c: 0x3a3d43, d: 0x25272c };
  const under = cloth(THREE, B, 'under-' + (FEM ? 'f' : 'm'), { rough: 0.95, sheen: 0.25, sheenColor: FEM ? 0xffffff : 0x777c88, photo: 'companion-knit.webp', rig: B.rigShader }, `
    vec2 p = vCut.xy; float neck = vCut.w, th = mix(0.6, thread(p * 1.4), uFabOn), near = seen(fwidth(p.x) / 0.0016); float rib = ${FEM ? '0.5 + 0.5 * cos(p.x * 6.2832 / 0.0042)' : '0.6'}, ribNear = 1.0 - smoothstep(0.10, 0.26, length(vec2(dFdx(p.x), dFdy(p.x))) / 0.0042);
    vec3 c = mix(${col(U.d)}, ${col(U.c)}, clamp(0.30 + 0.65 * th + ${FEM ? '0.30 * (rib - 0.5) * ribNear' : '0.0'}, 0.0, 1.0)); c *= 0.94 + 0.12 * cfbm(p * 20.0); clothH = 0.00022 * th * near ; ${FEM ? 'clothG = 0.00022 * ribNear * vec2(cos((p.x + dFdx(p.x)) * 1496.0) - cos(p.x * 1496.0), cos((p.x + dFdy(p.x)) * 1496.0) - cos(p.x * 1496.0));' : ''} float s = 0.0;
    { float d = neck - 0.018, r = 0.5 + 0.5 * cos(p.x * 6.2832 / 0.0034); if (d < 0.0) { clothH += 0.0009 + 0.0004 * r * seen(fwidth(p.x) / 0.0034); c *= 0.92 + 0.12 * r * seen(fwidth(p.x) / 0.0034); } c *= 1.0 - 0.35 * groove(d, 0.0012); s = max(s, stitch(d - 0.003, p.x, 0.0030)); }
    ${FEM ? '' : `if (vRest.z > 0.0 && vRest.y > ${f(HIP + 0.385)}) { float w = 0.0145 - abs(vRest.x), end = vRest.y - ${f(HIP + 0.392)}, d = min(w, end); clothH += 0.0011 * smoothstep(-0.0008, 0.0008, d); c *= 1.0 - 0.45 * groove(d, 0.0012); s = max(s, stitch(d - 0.0024, vRest.x + vRest.y, 0.0030)); s = max(s, stitch(end - 0.012, vRest.x, 0.0030) * step(0.0, w)); }`}
    c = mix(c, ${col(U.d)} * 0.8, 0.5 * s); diffuseColor.rgb = c;`);
  const top = FEM ? wool() : flannel();
  { const was = top.onBeforeCompile; top.onBeforeCompile = s => { was(s); s.fragmentShader = s.fragmentShader.replace('float groove(', (FEM ? KNIT : SETT) + '\n  float groove('); }; }   // the pattern's own function, ahead of main
  return { jeans: { material: jeans, lip: 0.0026 }, top: { material: top, lip: FEM ? 0.0055 : 0.0022 }, under: { material: under, lip: 0.0026 } };
}
