/** Iluminación común: sol o luna con sombras, cielo hemisférico, brillo de quitina y corrección gamma 2. */
const LIT = `
uniform vec3 u_sunDir, u_sunCol, u_sky, u_gnd, u_viewDir;
uniform float u_time, u_rain, u_shK, u_night;
/** Visión nocturna: los colores se apagan hacia el azul de la luna. */
vec3 moon(vec3 c){ return mix(c, dot(c, vec3(0.35, 0.5, 0.15)) * vec3(0.66, 0.92, 1.2), u_night * 0.55); }
uniform mat4 u_shMat;
uniform sampler2DShadow u_shadow;
float shadowAt(vec3 wp, float nl){
  vec4 q = u_shMat * vec4(wp, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  if (s.x < 0.0 || s.y < 0.0 || s.x > 1.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  s.z -= 0.0012 + 0.0025 * (1.0 - clamp(nl, 0.0, 1.0));
  float t = 1.3 / float(textureSize(u_shadow, 0).x), a = 0.0;
  a += texture(u_shadow, s + vec3(-t, -t * 0.4, 0.0)); a += texture(u_shadow, s + vec3(t * 0.4, -t, 0.0));
  a += texture(u_shadow, s + vec3(t, t * 0.4, 0.0)); a += texture(u_shadow, s + vec3(-t * 0.4, t, 0.0));
  return mix(1.0, a * 0.25, u_shK);
}
vec3 lit(vec3 alb, vec3 n, vec3 wp, float gloss, float trans){
  alb *= alb;
  float nl = dot(n, u_sunDir), sh = shadowAt(wp, nl);
  float d = max(nl, 0.0) + trans * max(-nl, 0.0) * 0.7;
  vec3 amb = mix(u_gnd, u_sky, n.z * 0.5 + 0.5);
  vec3 c = alb * (u_sunCol * d * sh + amb);
  vec3 h = normalize(u_sunDir + u_viewDir);
  float s = pow(max(dot(n, h), 0.0), mix(10.0, 110.0, gloss)) * gloss * (0.3 + 0.7 * sh);
  c += u_sunCol * s * 0.75;
  float fr = pow(1.0 - max(dot(n, u_viewDir), 0.0), 3.0);
  c += (u_sky * 0.9 + u_sunCol * 0.12) * fr * gloss * 0.8;
  return c;
}
vec3 tone(vec3 c){ c = c / (1.0 + dot(c, vec3(0.25, 0.5, 0.25)) * 0.55); return sqrt(clamp(c * 1.18, 0.0, 1.0)); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;
export const ATTRS = ['a_pos', 'a_nor', 'a_col', 'a_bw', 'i0', 'i1', 'i2'];
const HEAD = `in vec3 a_pos, a_nor; in vec4 a_col; in vec2 a_bw; in vec4 i0, i1, i2;\nuniform mat4 u_vp; uniform float u_time;\n`;

export const ANT_VS = `${HEAD}
uniform vec3 u_piv[16]; uniform float u_wave, u_sting;
out vec3 v_n, v_wp, v_lp; out vec4 v_c;
void ry(inout vec3 p, inout vec3 n, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; p = vec3(p.x * k - p.z * s, p.y, p.x * s + p.z * k) + c; n = vec3(n.x * k - n.z * s, n.y, n.x * s + n.z * k); }
void rz(inout vec3 p, inout vec3 n, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; p = vec3(p.x * k - p.y * s, p.x * s + p.y * k, p.z) + c; n = vec3(n.x * k - n.y * s, n.x * s + n.y * k, n.z); }
void rx(inout vec3 p, inout vec3 n, vec3 c, float a){ float s = sin(a), k = cos(a); p -= c; p = vec3(p.x, p.y * k - p.z * s, p.y * s + p.z * k) + c; n = vec3(n.x, n.y * k - n.z * s, n.y * s + n.z * k); }
void main(){
  vec3 p = a_pos, n = a_nor;
  int b = int(a_bw.x + 0.5); float w = a_bw.y;
  float act = floor(i1.z + 0.001), prog = fract(i1.z), mv = i1.y, ph = i1.x, T = u_time + fract(i1.w) * 17.0;
  bool carry = act == 1.0, fight = act == 2.0, feed = act == 3.0, dead = act == 4.0, raft = act == 5.0;
  v_lp = a_pos;
  vec3 pv = u_piv[b];
  float idle = 1.0 - mv;
  if (dead) { mv = 0.0; idle = 0.0; }
  if (b >= 8) {
    int k = b - 8, row = k / 2; float sd = pv.y > 0.0 ? -1.0 : 1.0;
    float s = ph + (((row + k) & 1) == 0 ? 0.0 : 3.14159265);
    float yaw = 0.36 * mv * sin(s) * sd, lift = 0.11 * mv * max(0.0, cos(s)) * w;
    if (fight) { float r = row == 0 ? 1.0 : 0.25; lift += r * w * (0.13 + 0.07 * sin(T * 13.0 + float(k) * 2.1)); yaw += sd * r * 0.35 * sin(T * 9.0 + float(k)); }
    if (feed && row == 0) { lift += w * 0.05 * (0.5 + 0.5 * sin(T * 8.0 + float(k) * 3.14)); yaw += sd * 0.2; }
    if (idle > 0.5 && row == 0 && k == 0) lift += w * 0.12 * smoothstep(0.75, 1.0, sin(T * 0.9)) * (0.6 + 0.4 * sin(T * 11.0));
    if (raft) { yaw += sd * 0.12 * sin(T * 1.3 + float(k)); lift -= w * 0.03; }
    if (dead) { float c = smoothstep(0.15, 0.75, prog); p.xy = mix(p.xy, pv.xy + (p.xy - pv.xy) * 0.42, c * w); lift -= c * w * 0.1; yaw += sd * (float(row) - 1.0) * 0.5 * c; }
    rz(p, n, pv, yaw); p.z += lift;
  } else if (b >= 1 && b <= 5) {
    float sd = pv.y > 0.0 ? 1.0 : -1.0;
    if (b == 2 || b == 3) {
      float o = 0.06 + 0.05 * sin(T * 1.7);
      if (fight) o = 0.08 + 0.55 * pow(abs(sin(T * 7.0)), 0.6);
      if (feed) o = 0.05 + 0.3 * abs(sin(T * 6.0));
      if (carry) o = 0.16;
      rz(p, n, pv, sd * o);
    }
    if (b >= 4) {
      float f = feed ? 9.0 : fight ? 5.0 : 2.6 + 2.0 * mv;
      float a = sd * (0.1 + (feed ? 0.12 : 0.22) * sin(T * f + sd * 1.3)) + sd * w * 0.18 * sin(T * f * 0.7 + 1.0);
      if (fight) a += sd * 0.5;
      if (carry) a += sd * 0.35;
      if (dead) a = sd * 0.6;
      rz(p, n, pv, a);
      p.z += w * (feed ? -0.05 : 0.03) + w * 0.035 * sin(T * f * 1.3 + sd);
    }
    vec3 hp = u_piv[1];
    float pitch = carry ? 0.3 : fight ? 0.22 + 0.14 * sin(T * 7.0) : feed ? -0.34 + 0.1 * sin(T * 5.0) : 0.03 * sin(T * 1.1);
    if (dead) pitch = -0.35 * prog;
    ry(p, n, hp, pitch);
    rz(p, n, hp, (dead || carry ? 0.0 : 0.13 * sin(T * (fight ? 6.0 : 1.4))) + 0.05 * mv * sin(ph));
  } else if (b == 6) {
    float a = 0.03 * sin(T * 1.6);
    if (fight) a += u_sting > 0.5 ? 0.9 + 0.35 * sin(T * 7.0) : 0.18 * sin(T * 6.0);
    if (dead) a += 0.4 * prog;
    ry(p, n, pv, a);
    rz(p, n, pv, 0.06 * mv * sin(ph));
  }
  if (u_wave > 0.5 && b == 0) { float k = p.x * 8.0 - ph * 1.4; p.z += 0.055 * max(0.0, sin(k)) * mv; p.y += 0.02 * sin(p.x * 5.0 + T); }
  if (fight) { ry(p, n, vec3(-0.25, 0.0, 0.05), 0.16 + 0.05 * sin(T * 7.0)); p.x += 0.05 * sin(T * 7.0); }
  p.z += 0.012 * mv * abs(sin(ph));
  if (dead) { float r = smoothstep(0.0, 0.5, prog); rx(p, n, vec3(0.0, 0.0, 0.15), r * 2.75); p.z = p.z * (1.0 - 0.25 * r) + 0.02 - smoothstep(0.85, 1.0, prog) * 0.22; }
  float sc = i2.w, c = cos(i0.w), s = sin(i0.w);
  p *= sc;
  vec3 q = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z) + i0.xyz;
  if (raft) q.z += 0.05 * sin(u_time * 2.1 + q.x * 1.7 + q.y * 1.3);
  v_n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  v_wp = q; v_c = a_col;
  // Las rivales llevan el cuerpo teñido con el color de su colonia.
  float tk = floor(i1.w) * 0.1;
  v_c.rgb = mix(v_c.rgb, i2.rgb * (0.25 + dot(v_c.rgb, vec3(0.5))), tk);
  if (b == 7) v_c.rgb = i2.rgb;
  gl_Position = u_vp * vec4(q, 1.0);
}`;
export const ANT_FS = `${LIT}
in vec3 v_n, v_wp, v_lp; in vec4 v_c; out vec4 o; uniform float u_near;
void main(){
  vec3 n = normalize(v_n), c = v_c.rgb;
  if (u_near > 0.0) {
    // Punteado fino de la cutícula.
    float g = vnoise(v_lp.xy * 95.0 + v_lp.z * 60.0), g2 = vnoise(v_lp.yx * 230.0 - v_lp.z * 140.0);
    c *= 1.0 + u_near * (0.3 * (g - 0.5) + 0.24 * (g2 - 0.5));
    n = normalize(n + u_near * 0.22 * (vec3(g, g2, 0.5) - 0.5));
  }
  o = vec4(tone(lit(c, n, v_wp, v_c.a, 0.0) + c * c * (0.05 + 0.3 * u_night)), 1.0);
}`;

export const PROP_VS = `${HEAD}
uniform float u_wind;
out vec3 v_n, v_wp, v_t; out vec4 v_c; out vec2 v_x;
void main(){
  vec3 p = a_pos; float w = a_bw.y;
  p.xy *= i1.x; p.z *= i1.y;
  float c = cos(i0.w), s = sin(i0.w);
  vec3 q = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  // Follaje consumido: las hojas se encogen hacia su base.
  if (a_bw.x > 0.5) { float keep = step(fract(a_bw.x * 0.61803), i1.w); q *= mix(0.0, 1.0, keep); }
  float t = u_time * 1.4 + i0.x * 0.35 + i0.y * 0.22;
  float a = w * i1.z * u_wind;
  q.x += a * (0.13 * sin(t) + 0.05 * sin(t * 2.7 + a_pos.z * 3.0)); q.y += a * 0.09 * cos(t * 0.8 + 1.0); q.z += a * 0.03 * sin(t * 1.9 + a_pos.y * 4.0);
  q += i0.xyz;
  v_n = normalize(vec3(a_nor.x * c - a_nor.y * s, a_nor.x * s + a_nor.y * c, a_nor.z * i1.x / max(i1.y, 0.001)));
  v_wp = q; v_c = a_col; v_t = i2.rgb; v_x = vec2(w, i2.w);
  gl_Position = u_vp * vec4(q, 1.0);
}`;
export const PROP_FS = `${LIT}
in vec3 v_n, v_wp, v_t; in vec4 v_c; in vec2 v_x; out vec4 o;
void main(){
  vec3 n = normalize(v_n); if (n.z < 0.0 && v_x.x > 0.0) n = -n;
  float g = vnoise(v_wp.xy * 9.0 + v_wp.z * 7.0), g2 = vnoise(v_wp.xy * 31.0 - v_wp.z * 23.0);
  vec3 c = v_c.rgb * v_t * (0.84 + 0.2 * g + 0.14 * g2);
  n = normalize(n + 0.16 * (vec3(g, g2, 0.5) - 0.5));
  float gl = clamp(v_c.a + u_rain * 0.2, 0.0, 1.0);
  vec3 r = lit(moon(c), n, v_wp, gl, v_x.x > 0.0 ? 0.65 : 0.0);
  r += c * c * v_x.y;
  o = vec4(tone(r), 1.0);
}`;

export const DEPTH_FS = `out vec4 o; void main(){ o = vec4(1.0); }`;

export const GROUND_VS = `in vec3 a_pos, a_nor; in vec4 a_col; in vec2 a_bw; uniform mat4 u_vp; out vec3 v_n, v_wp; out vec4 v_c;
void main(){ v_n = a_nor; v_wp = a_pos; v_c = a_col; gl_Position = u_vp * vec4(a_pos, 1.0); }`;
export const GROUND_FS = `${LIT}
in vec3 v_n, v_wp; in vec4 v_c; out vec4 o;
uniform sampler2DArray u_tile, u_slope; uniform sampler2D u_ph; uniform float u_n, u_water, u_phOn, u_px; uniform vec4 u_brush; uniform vec3 u_brushCol; uniform vec3 u_soil;
void main(){
  vec2 w = v_wp.xy, uv = w / 21.0;
  float big = v_c.a;
  vec4 A = texture(u_tile, vec3(uv, 0.0)), B = texture(u_tile, vec3(uv * 1.13 + 0.37, 1.0)), C = texture(u_tile, vec3(uv * 1.31 + 0.71, 2.0));
  float mo = smoothstep(0.32, 0.68, v_c.r + (big - 0.5) * 0.55 + (B.a - A.a) * 0.35);
  float sa = smoothstep(0.35, 0.65, v_c.g + (big - 0.5) * 0.3 + (C.a - A.a) * 0.3);
  vec4 t = mix(mix(A, B, mo), C, sa);
  vec2 sl = mix(mix(texture(u_slope, vec3(uv, 0.0)).rg, texture(u_slope, vec3(uv * 1.13 + 0.37, 1.0)).rg, mo), texture(u_slope, vec3(uv * 1.31 + 0.71, 2.0)).rg, sa) - 0.502;
  vec3 n = normalize(v_n + vec3(sl, 0.0) * 1.7);
  vec3 c = t.rgb * mix(vec3(1.0), u_soil, 0.75);
  float near = smoothstep(26.0, 70.0, u_px);
  if (near > 0.0) { vec3 fine = texture(u_tile, vec3(uv * 4.1 + 0.2, sa > 0.5 ? 2.0 : mo > 0.5 ? 1.0 : 0.0)).rgb; c = mix(c, c * (0.35 + fine * 2.6), near * 0.42); float d = texture(u_tile, vec3(uv * 5.3, 2.0)).a, d2 = vnoise(w * 17.0) * 0.6 + vnoise(w * 41.0) * 0.4; c *= 1.0 + near * ((d - 0.5) * 0.4 + (d2 - 0.5) * 0.42); }
  c *= 0.78 + 0.44 * big;
  c *= mix(1.0, 0.72, v_c.b);
  float dh = v_wp.z - u_water, shore = smoothstep(0.75, 0.02, dh);
  c *= mix(vec3(1.0), vec3(0.5, 0.52, 0.5), shore * 0.85);
  c = moon(c);
  // Lluvia: el suelo se oscurece y los charcos aparecen en las zonas bajas de la trama.
  float pud = 0.0;
  if (u_rain > 0.0) { vec2 pw = mat2(0.8, 0.6, -0.6, 0.8) * w + 1.5 * vec2(vnoise(w * 0.7), vnoise(w * 0.7 + 8.0)); pud = u_rain * smoothstep(0.7, 0.8, vnoise(pw * 0.21 + 4.0) * 0.6 + vnoise(pw * 0.55) * 0.28 + (1.0 - t.a) * 0.22 - sa * 0.1) * (1.0 - mo * 0.8); }
  c *= 1.0 - 0.36 * u_rain; c *= 1.0 - 0.45 * pud;
  float gloss = max(shore * 0.55, u_rain * 0.2) * (0.35 + 0.65 * t.a) * (1.0 - pud);
  n = normalize(mix(n, vec3(0.0, 0.0, 1.0), pud * 0.9));
  if (dh < 0.0) { float k = vnoise(w * 1.1 + u_time * 0.25) * vnoise(w * 1.3 - u_time * 0.2 + 9.0); c *= 0.62; c += vec3(0.03, 0.05, 0.035) * smoothstep(0.3, 0.42, k) * smoothstep(0.55, 0.43, k) * smoothstep(-1.4, 0.0, dh); }
  vec3 r = lit(c, n, v_wp, gloss * 0.6, 0.0);
  if (pud > 0.02) {
    vec2 g = w * 1.7, id = floor(g), f = fract(g) - 0.5; float tt = fract(u_time * 1.1 + h21(id)), rr = length(f - (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.5);
    float ring = smoothstep(0.05, 0.0, abs(rr - tt * 0.42)) * (1.0 - tt);
    r += u_sky * pud * (0.10 + 0.14 * vnoise(w * 0.8 + u_time * 0.15) + 0.55 * ring);
  }
  float edge = min(min(w.x, w.y), min(u_n - w.x, u_n - w.y));
  // Feromonas: cada una con su trama.
  if (u_phOn > 0.0 && edge > 0.0) {
    vec3 p = texture(u_ph, w / u_n).rgb;
    float sum = p.r + p.g + p.b;
    if (sum > 0.004) {
      float fl = 0.65 + 0.35 * vnoise(w * 1.6 + vec2(u_time * 0.5, -u_time * 0.35));
      vec2 g1 = fract(w * 1.25 + vec2(0.0, 0.5) * mod(floor(w.x * 1.25), 2.0)) - 0.5;
      vec2 g2 = fract(w * 4.0 + vec2(0.0, 0.5) * mod(floor(w.x * 4.0), 2.0)) - 0.5;
      float dots = mix(smoothstep(0.24, 0.1, length(g1)) * 0.8, smoothstep(0.3, 0.12, length(g2)) * 0.75, smoothstep(22.0, 50.0, u_px)) * (0.55 + 0.45 * sin(u_time * 2.5 + (w.x + w.y) * 0.9));
      vec2 q = w * 0.95; float zig = abs(fract(q.y + abs(fract(q.x) - 0.5) - u_time * 0.35) - 0.5);
      vec2 q3 = w * 3.0; float zig3 = abs(fract(q3.y + abs(fract(q3.x) - 0.5) - u_time * 0.8) - 0.5);
      float spikes = mix(smoothstep(0.17, 0.08, zig), smoothstep(0.17, 0.06, zig3) * 0.6, smoothstep(26.0, 60.0, u_px));
      float waves = smoothstep(0.62, 0.95, sin(length(fract(w / 3.0) - 0.5) * 22.0 - u_time * 2.4) * 0.5 + 0.5);
      fl *= mix(1.0, 0.6, u_night);
      r *= 1.0 - 0.34 * min(1.0, sum) * u_phOn;
      r += u_phOn * vec3(0.52, 0.66, 0.06) * p.r * fl * (0.26 + 1.0 * dots);
      r += u_phOn * vec3(0.95, 0.12, 0.05) * p.g * fl * (0.28 + 0.95 * spikes);
      r += u_phOn * vec3(0.36, 0.16, 0.95) * p.b * fl * (0.3 + 0.95 * waves);
    }
  }
  if (u_brush.w > 0.0) { float d = length(w - u_brush.xy), px = 1.6 / u_px; float ring = smoothstep(px * 1.6, 0.0, abs(d - u_brush.z)) + 0.18 * smoothstep(u_brush.z, u_brush.z * 0.2, d); r += u_brushCol * ring * u_brush.w; }
  r = mix(vec3(0.0035, 0.006, 0.0035), r, smoothstep(-34.0, 2.0, edge));
  o = vec4(tone(r), 1.0);
}`;

export const WATER_VS = `in vec3 a_pos; uniform mat4 u_vp; uniform float u_water, u_n; out vec3 v_wp; void main(){ v_wp = vec3((a_pos.xy) * u_n, u_water); gl_Position = u_vp * vec4(v_wp, 1.0); }`;
export const WATER_FS = `${LIT}
in vec3 v_wp; out vec4 o; uniform sampler2D u_height; uniform float u_n, u_px;
// Suma de ondas dirigidas sobre un dominio deformado: sin la rejilla del ruido de valor.
float hgt(vec2 p){
  vec2 q = p + 1.3 * vec2(vnoise(p * 0.33 + u_time * 0.06), vnoise(p * 0.33 + 9.0 - u_time * 0.05));
  float t = u_time, h = sin(dot(q, vec2(0.9, 0.44)) * 1.3 + t * 0.9) + 0.75 * sin(dot(q, vec2(-0.5, 0.87)) * 2.1 + t * 1.2) + 0.5 * sin(dot(q, vec2(0.98, -0.2)) * 3.1 - t * 1.6 + 2.0 * vnoise(p * 0.5)) + 0.34 * sin(dot(q, vec2(0.6, 0.8)) * 5.3 + t * 2.1 + 3.0 * vnoise(p * 0.8));
  return 0.95 + 0.37 * h * (0.55 + 0.6 * vnoise(p * 0.22 - t * 0.04));
}
void main(){
  vec2 w = v_wp.xy; float d = v_wp.z - texture(u_height, w / u_n).r;
  if (d < 0.0) discard;
  float e = 0.12, h = hgt(w); vec3 n = normalize(vec3(h - hgt(w + vec2(e, 0)), h - hgt(w + vec2(0, e)), e * 7.0)); n = normalize(vec3(n.xy * 0.55, n.z));
  if (u_rain > 0.05) { vec2 g = w * 1.1, id = floor(g), f = fract(g) - 0.5; float t = fract(u_time * 0.9 + h21(id)); float r = length(f + (vec2(h21(id + 3.1), h21(id + 7.7)) - 0.5) * 0.5); float k = sin((r - t * 0.5) * 60.0) * smoothstep(0.09, 0.0, abs(r - t * 0.5)) * (1.0 - t) * u_rain; n = normalize(n + vec3(normalize(f + 0.001) * k * 0.7, 0.0)); }
  float k = smoothstep(0.0, 1.5, d);
  vec3 c = mix(vec3(0.13, 0.25, 0.17), vec3(0.018, 0.1, 0.1), k) * (0.8 + 0.28 * h) * (1.0 - 0.45 * u_rain) * mix(vec3(1.0), vec3(0.55, 0.7, 1.0), u_night);
  float nl = max(dot(n, u_sunDir), 0.0), sh = shadowAt(v_wp, 1.0);
  vec3 r = c * (u_sunCol * nl * (0.35 + 0.65 * sh) + u_sky * 1.3);
  vec3 hv = normalize(u_sunDir + u_viewDir);
  r += u_sunCol * (pow(max(dot(n, hv), 0.0), 900.0) * 0.5 + pow(max(dot(n, hv), 0.0), 90.0) * 0.045) * sh;
  float fr = 0.05 + 0.95 * pow(1.0 - max(dot(n, u_viewDir), 0.0), 3.0);
  r += u_sky * fr * 1.1 + u_sky * smoothstep(1.2, 2.0, h) * 0.1;
  float edge = 0.09 + 0.05 * sin(u_time * 1.1 + vnoise(w * 0.8) * 8.0), foam = smoothstep(edge, edge * 0.25, d) * (0.45 + 0.55 * vnoise(w * 5.0 + u_time * 0.4));
  float line = smoothstep(0.035, 0.0, abs(d - 0.24 - 0.05 * sin(u_time * 0.8 + w.x * 0.5))) * vnoise(w * 3.0) * 0.45;
  r = mix(r, (u_sunCol * 0.45 + u_sky) * 0.9, clamp(foam * 0.5 + line * 0.5, 0.0, 1.0));
  float al = mix(0.42, 0.95, smoothstep(0.0, 1.1, d)) * smoothstep(0.0, 0.03, d);
  float ed = min(min(w.x, w.y), min(u_n - w.x, u_n - w.y));
  o = vec4(tone(r), al * smoothstep(-13.0, 1.0, ed));
}`;

/** Niebla: velo de penumbra sobre lo que nadie ha pisado. Un plano a la altura media del suelo, con el borde deshilachado. */
export const FOG_VS = `in vec3 a_pos; uniform mat4 u_vp; uniform float u_n; out vec3 v_wp; void main(){ v_wp = vec3(((a_pos.xy - 0.5) * 1.45 + 0.5) * u_n, 3.1); gl_Position = u_vp * vec4(v_wp, 1.0); }`;
export const FOG_FS = `${LIT}
in vec3 v_wp; out vec4 o; uniform sampler2D u_fog; uniform float u_n; uniform vec4 u_brush; uniform vec3 u_brushCol;
void main(){
  vec2 w = v_wp.xy, q = w + 2.6 * (vec2(vnoise(w * 0.24 + u_time * 0.05), vnoise(w * 0.24 + 17.0 - u_time * 0.04)) - 0.5) + 1.1 * (vec2(vnoise(w * 0.8), vnoise(w * 0.8 + 5.0)) - 0.5);
  float f = texture(u_fog, q / u_n).r, a = smoothstep(0.05, 0.95, f);
  if (a < 0.01) discard;
  float ring = u_brush.w * smoothstep(0.32, 0.08, abs(length(w - u_brush.xy) - u_brush.z));
  float m = 0.8 + 0.4 * vnoise(w * 0.16 + u_time * 0.03) + 0.12 * vnoise(w * 0.9 - u_time * 0.05);
  o = vec4(mix(vec3(0.030, 0.052, 0.046), vec3(0.018, 0.034, 0.05), u_night) * m + u_brushCol * ring * 0.8, a * 0.9);
}`;

/** Partículas orientadas a la cámara. i1: tamaño, tipo, giro, alfa. */
export const PART_VS = `${HEAD}
uniform vec3 u_right, u_up; out vec2 v_q; out vec4 v_c; flat out float v_k;
void main(){
  vec2 q = a_pos.xy; float c = cos(i1.z), s = sin(i1.z);
  v_q = q; v_k = i1.y; v_c = vec4(i2.rgb, i1.w);
  vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * i1.x;
  gl_Position = u_vp * vec4(i0.xyz + u_right * r.x + u_up * r.y, 1.0);
}`;
export const PART_FS = `in vec2 v_q; in vec4 v_c; flat in float v_k; out vec4 o;
void main(){
  float r = length(v_q), a;
  if (v_k < 0.5) a = smoothstep(1.0, 0.0, r);
  else if (v_k < 1.5) a = smoothstep(1.0, 0.75, r) * (0.75 + 0.25 * v_q.y);
  else if (v_k < 2.5) a = smoothstep(0.16, 0.0, abs(r - 0.82));
  else { vec2 q = abs(v_q); a = smoothstep(1.0, 0.55, q.x * 0.55 + q.y * 1.6 + q.x * q.x * 0.5); }
  if (a <= 0.003) discard;
  o = vec4(v_c.rgb, v_c.a * a);
}`;
export const RAIN_VS = `uniform mat4 u_vp; uniform vec4 u_area; uniform float u_time; uniform float u_px; out float v_a;
float h(float n){ return fract(sin(n * 127.1) * 43758.5453); }
void main(){
  int id = gl_VertexID / 6, k = gl_VertexID % 6; float f = float(id);
  vec2 c = vec2(k == 0 || k == 3 || k == 5 ? 0.0 : 1.0, k < 2 || k == 3 ? 0.0 : 1.0);
  float t = fract(h(f) + u_time * (1.5 + h(f + 3.0) * 0.6));
  vec3 p = vec3(u_area.x + (h(f + 1.0) - 0.5) * u_area.z, u_area.y + (h(f + 2.0) - 0.5) * u_area.w, 0.0);
  float H = u_area.w * 0.55, L = u_area.w * 0.055;
  p.z = mix(H, 0.6, t) + c.y * L; p.x += (1.0 - t) * u_area.w * 0.06 + c.y * L * 0.11 + (c.x - 0.5) * 1.5 / u_px;
  v_a = c.y * 0.55 + 0.1;
  gl_Position = u_vp * vec4(p, 1.0);
}`;
export const RAIN_FS = `in float v_a; out vec4 o; uniform vec3 u_col; uniform float u_k; void main(){ o = vec4(u_col, v_a * u_k); }`;

/** Interior del nido: suelo en corte con túneles tallados a partir de un campo de distancia. */
export const NEST_FS = `${LIT}
in vec3 v_n, v_wp; in vec4 v_c; out vec4 o;
uniform sampler2D u_sdf; uniform sampler2DArray u_tile; uniform vec2 u_size; uniform float u_px, u_kind; uniform vec3 u_soil;
void main(){
  vec2 w = v_wp.xy, uv = w / u_size;
  float e = 0.22;
  float rough = (vnoise(w * 1.7) - 0.5) * 0.42 + (vnoise(w * 4.6) - 0.5) * 0.17;
  float d = texture(u_sdf, uv).r;
  vec2 g = vec2(texture(u_sdf, uv + vec2(e, 0) / u_size).r - texture(u_sdf, uv - vec2(e, 0) / u_size).r, texture(u_sdf, uv + vec2(0, e) / u_size).r - texture(u_sdf, uv - vec2(0, e) / u_size).r) / (2.0 * e);
  d += rough;
  vec4 A = texture(u_tile, vec3(w / 16.0, 2.0)), B = texture(u_tile, vec3(w / 9.0 + 0.3, 0.0));
  float depth = clamp(w.y / u_size.y, 0.0, 1.0);
  float strata = vnoise(vec2(w.x * 0.09, w.y * 0.55 + vnoise(w * 0.12) * 3.0));
  vec3 top = vec3(0.27, 0.2, 0.135), low = vec3(0.44, 0.3, 0.2);
  vec3 soil = mix(top, low, smoothstep(0.05, 0.75, depth + (strata - 0.5) * 0.35)) * (0.72 + 0.5 * strata) * (0.55 + 0.9 * A.a) * u_soil;
  bool leaf = u_kind > 0.5 && u_kind < 1.5, biv = u_kind > 1.5 && u_kind < 2.5;
  if (u_kind > 2.5) {
    // Raíces del árbol a cuyo pie se excava el nido.
    float q0 = abs(vnoise(vec2(w.x * 0.16 + vnoise(w * 0.2) * 0.9, w.y * 0.045)) - 0.5) * (1.0 + depth * 2.2), q1 = abs(vnoise(vec2(w.x * 0.33 + 9.0 + vnoise(w * 0.3), w.y * 0.08 + 4.0)) - 0.5) * (1.0 + depth * 5.0);
    float rt = max(smoothstep(0.045, 0.02, q0), smoothstep(0.03, 0.01, q1) * 0.8);
    soil = mix(soil, vec3(0.34, 0.25, 0.17) * (0.55 + 0.75 * vnoise(vec2(w.x * 7.0, w.y * 0.8))) * (1.0 - 0.6 * smoothstep(0.012, 0.04, q0) * step(0.02, q1)), rt * 0.85);
  }
  float dc = texture(u_sdf, uv).g + rough * 0.6, bough = 0.0;
  if (biv) soil = mix(vec3(0.2, 0.12, 0.07), vec3(0.1, 0.06, 0.04), vnoise(w * 2.3));
  if (leaf) {
    // Copa del árbol desenfocada, con claros de luz; los pasillos son ramas.
    mat2 M = mat2(0.8, 0.6, -0.6, 0.8); vec2 ww = w + 2.2 * vec2(vnoise(w * 0.21), vnoise(w * 0.21 + 7.0));
    float b0 = (vnoise(ww * 0.16 + 3.0) + vnoise(M * ww * 0.19)) * 0.5, b1 = vnoise(M * ww * 0.4 + 11.0) * 0.6 + vnoise(M * M * ww * 0.33 + 5.0) * 0.4;
    soil = mix(vec3(0.07, 0.13, 0.08), vec3(0.25, 0.37, 0.15), smoothstep(0.25, 0.85, b0 * 0.65 + b1 * 0.35)) * (1.15 - 0.55 * depth);
    soil += vec3(0.22, 0.27, 0.1) * smoothstep(0.6, 0.85, b1) * (1.0 - depth);
    bough = smoothstep(0.1, -0.02, d) * smoothstep(-0.05, 0.1, dc);
  }
  float wall = smoothstep(-0.06, 0.1, d);
  vec3 floorC = mix(soil * vec3(0.5, 0.45, 0.42), B.rgb * soil * 1.4, 0.35) * (0.55 + 0.9 * texture(u_tile, vec3(w / 5.0, 2.0)).a) + 0.012;
  if (leaf) floorC = mix(vec3(0.3, 0.34, 0.16), vec3(0.62, 0.6, 0.46), smoothstep(0.35, 0.75, vnoise(w * 0.9) * 0.6 + vnoise(vec2(w.x * 9.0 + w.y * 3.0, w.y * 1.5)) * 0.4)) * 0.62;
  vec3 n = normalize(vec3(-g * smoothstep(-1.1, 0.0, d) * smoothstep(0.5, 0.05, d) * 1.7, 1.0));
  n = normalize(n + vec3(A.a - 0.5, B.a - 0.5, 0.0) * 0.35);
  vec3 c = mix(floorC, soil, wall);
  if (leaf) { vec3 bark = vec3(0.42, 0.31, 0.21) * (0.6 + 0.6 * vnoise(vec2(dot(w, vec2(-g.y, g.x)) * 0.9, d * 14.0))); c = mix(c, bark, bough); n = mix(n, normalize(vec3(g * smoothstep(-0.55, 0.0, d) * 1.3, 1.0)), bough); }
  float ao = mix(0.5 + 0.5 * smoothstep(0.0, -1.5, d), 1.0, max(wall, bough));
  // El borde superior del corte proyecta sombra sobre el piso.
  float up = texture(u_sdf, uv + vec2(-0.5, -0.65) / u_size).r;
  float shade = mix(1.0, 0.45 + 0.55 * smoothstep(0.35, -0.45, up), (1.0 - wall) * (1.0 - bough));
  vec3 L = normalize(vec3(-0.5, -0.6, 0.75));
  float nl = max(dot(n, L), 0.0);
  vec3 r = c * c * (u_sunCol * nl * shade * ao + u_sky * ao);
  r += u_sunCol * wall * smoothstep(0.22, 0.02, d) * 0.055 * smoothstep(0.1, 0.8, nl);
  r *= mix(1.0, 0.55, smoothstep(0.35, 4.5, d) * wall);
  vec2 q = abs(uv - 0.5) * 2.0; r *= 1.0 - 0.75 * smoothstep(0.75, 1.12, max(q.x, q.y));
  // Sobre la superficie: resplandor de la hora del día.
  if (biv) {
    // El vivac cuelga de un tronco caído; alrededor solo hay penumbra.
    float e1 = length((w - vec2(u_size.x * 0.5, u_size.y * 0.42)) / vec2(u_size.x * 0.51, u_size.y * 0.62)) + rough * 0.05, out1 = smoothstep(0.97, 1.03, e1);
    float grain = vnoise(vec2(w.x * 0.35, w.y * 3.2 + vnoise(w * 0.3) * 2.0));
    vec3 dim = vec3(0.012, 0.014, 0.008) + vec3(0.02, 0.03, 0.012) * vnoise(w * 0.22);
    r = mix(r, dim, out1 * wall);
    float lg = smoothstep(0.55, -0.25, w.y - 0.3 + sin(w.x * 0.13) * 0.5 + rough);
    r = mix(r, vec3(0.085, 0.055, 0.032) * (0.35 + 1.0 * grain) * (0.5 + 0.5 * smoothstep(-7.0, 0.0, w.y)), lg);
  } else if (!leaf && w.y < 0.35 + rough) { float g0 = smoothstep(-7.0, 0.4, w.y); r = mix(vec3(0.003, 0.006, 0.004), vec3(0.045, 0.075, 0.03), g0 * g0) + vec3(0.05, 0.09, 0.02) * smoothstep(0.75, 0.0, abs(w.y - 0.1 - rough)); }
  o = vec4(tone(r), 1.0);
}`;
