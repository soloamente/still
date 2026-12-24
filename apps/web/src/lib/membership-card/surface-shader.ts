export const SURFACE_VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

/** The printed face of a membership card. Lengths are CSS px, y down. */
export const SURFACE_FRAGMENT = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;
uniform float uDpr;
uniform float uRadius;
uniform vec2  uSeed;
uniform vec3  uFrom;
uniform vec3  uTo;
uniform vec3  uFoil;
uniform vec3  uInk;
uniform int   uPattern; // see PATTERN_INDEX
uniform float uFilm;
uniform float uBrushed;
uniform vec2  uLight;   // where the light lands
uniform float uLit;     // 0 at rest, 1 with a pointer over the card
uniform vec2  uTilt;    // -1..1 each way
uniform vec3  uPress;   // x, y, seconds since the press (negative for none)
uniform vec4  uMark;    // x, y, size of the Sense mark, 1 once its texture is in
uniform sampler2D uMarkTexture;
uniform sampler2D uTypeTexture; // r: ink, g: ink times how far down its line

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float land(vec2 p) {
  return noise(p) * 0.62 + noise(p * 2.07 + 9.1) * 0.27 + noise(p * 4.3 + 3.7) * 0.11;
}
float markAt(vec2 p, vec2 origin, float size) {
  vec2 uv = (p - origin) / size;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
  return texture(uMarkTexture, uv).r;
}

// The pattern as a landscape: a line is pressed wherever it crosses a level.
float heightOf(vec2 p, float unit) {
  vec2 q = p / unit;
  if (uPattern == 1) {
    // Still: one drop in still water, rings easing apart as they travel.
    vec2 drop = vec2(250.0, 92.0) + fract(uSeed) * vec2(80.0, 46.0);
    float r = length((q - drop) * vec2(1.0, 1.18));
    return pow(r, 0.86) / 6.6 + noise(q / 110.0 + uSeed) * 0.5;
  }
  if (uPattern == 2) {
    // Attuned: strings, swelling and settling as they are played.
    float phase = fract(uSeed.x) * 6.28;
    float swell = 0.5 + 0.5 * sin(q.x / 74.0 + phase);
    float wave = sin(q.x / 25.0 + phase + q.y / 88.0) * swell;
    return (q.y + wave * 17.0 + sin(q.x / 96.0 + phase * 2.0) * 13.0) / 12.5;
  }
  if (uPattern == 3) {
    // Devoted: an engraved rosette, its petals turning as they open.
    vec2 heart = vec2(268.0, 102.0) + fract(uSeed) * vec2(48.0, 36.0);
    vec2 d = q - heart;
    float r = length(d);
    float petals = cos(9.0 * atan(d.y, d.x) + r / 34.0);
    return r * (1.0 + 0.13 * petals) / 13.0;
  }
  // Immersed and staff: contours of a deep landscape.
  return land(p / (92.0 * unit) + uSeed) * 11.0;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  float unit = uRes.x / 420.0;

  // A press sends one soft ring outward. It bends the print as it passes.
  vec2 away = at - uPress.xy;
  float reach = length(away);
  float ring = 0.0;
  if (uPress.z >= 0.0) {
    float front = uPress.z * 520.0 * unit;
    float off = (reach - front) / (20.0 * unit);
    ring = exp(-off * off) * exp(-uPress.z * 3.4);
  }
  vec2 p = at + (reach > 0.001 ? away / reach : vec2(0.0)) * ring * 7.0 * unit;

  // Print: a dark-to-colour gradient, 125 degrees as in CSS.
  vec2 dir = normalize(vec2(0.82, 0.57));
  float along = dot(p, dir) / dot(uRes, dir);
  vec3 color = mix(uFrom, uTo, smoothstep(0.12, 1.02, along));

  // Metal stock: long horizontal scratches that shift as the card turns.
  float brushing = noise(vec2(p.x * 0.012 + 3.0, p.y * 2.6)) - 0.5;
  float sweep = 0.5 + 0.5 * cos((along - 0.35 - uTilt.x * 0.28 - uTilt.y * 0.12) * 7.0);
  color += uBrushed * (brushing * 0.085 + (sweep - 0.5) * 0.085);

  float spot = exp(-pow(length(at - uLight) / (118.0 * unit), 2.0)) * uLit;

  // Lines pressed into the surface: the plan picks the pattern, the handle moves it.
  float height = heightOf(p, unit);
  float slope = max(fwidth(height), 0.0001);
  float distanceToLine = abs(fract(height) - 0.5) / slope / uDpr;
  float line = 1.0 - smoothstep(0.35, 1.25, distanceToLine);
  line *= 1.0 - smoothstep(0.35, 0.95, along) * 0.5;
  // One flank faces the light, the other falls away: that is what reads as relief.
  vec2 grade = vec2(dFdx(height), -dFdy(height));
  vec2 toLight = normalize(uLight - at + vec2(0.001));
  float flank = dot(normalize(grade + vec2(0.00001)), toLight) * sign(fract(height) - 0.5);
  // Quieter behind the two rows of type, so the lines never fight the words.
  float row = at.y / uRes.y;
  float open = smoothstep(0.28, 0.42, row) * (1.0 - smoothstep(0.6, 0.74, row));
  float relief = line * (0.17 + spot * (0.5 + 0.28 * flank) * mix(0.36, 1.0, open));
  color = mix(color, uFoil, clamp(relief, 0.0, 1.0));

  // The stock itself catches a little of the light.
  color += uFoil * spot * mix(0.07, 0.03, uBrushed);

  // Film: colour that turns with the angle, only where the light lands.
  float turn = 0.5 + 0.5 * sin(dot(at - uLight, dir) / (44.0 * unit) + uTilt.x * 1.8);
  vec3 film = mix(vec3(0.10, 0.34, 0.52), vec3(0.62, 0.20, 0.56), turn);
  color = mix(color, color * 0.45 + film * 0.62, uFilm * spot);

  if (uMark.w > 0.5) {
    // A large mark under the surface, there only when light crosses it.
    float hiddenSize = uRes.y * 0.92;
    float hidden = markAt(p, vec2(uRes.x - hiddenSize * 0.92, uRes.y * 0.12), hiddenSize);
    color = mix(color, uFoil, hidden * spot * 0.13);

    // The foil mark, raised, with a horizon reflected in it.
    float soft = uMark.z * 0.03;
    float ink = markAt(p, uMark.xy, uMark.z);
    float dx = markAt(p + vec2(soft, 0.0), uMark.xy, uMark.z) - markAt(p - vec2(soft, 0.0), uMark.xy, uMark.z);
    float dy = markAt(p + vec2(0.0, soft), uMark.xy, uMark.z) - markAt(p - vec2(0.0, soft), uMark.xy, uMark.z);
    float lie = (p.y - uMark.y) / uMark.z + (p.x - uMark.x) / uMark.z * 0.35;
    float sky = 0.5 + 0.5 * sin(lie * 6.5 + uTilt.y * 2.4 - uTilt.x * 2.0 + 0.6);
    vec3 foil = uFoil * mix(0.62, 1.12, sky);
    foil += (-dx * 0.5 - dy) * 0.16;
    color = mix(color, foil, ink);
  }

  // The type, in the same foil under the same horizon. Where the print is close
  // to the foil's own brightness it leans to the ink colour, to stay readable.
  vec4 type = texture(uTypeTexture, p / uRes);
  if (type.r > 0.004) {
    vec2 px = vec2(0.7) / uRes;
    float lie = type.g / type.r + (p.x - uMark.x) / max(uMark.z, 1.0) * 0.35;
    float sky = 0.5 + 0.5 * sin(lie * 6.5 + uTilt.y * 2.4 - uTilt.x * 2.0 + 0.6);
    float close = smoothstep(0.05, 0.6, along);
    vec3 low = mix(uFoil * 0.68, mix(uFoil, uInk, 0.55), close);
    vec3 high = mix(uFoil * 1.12, uInk, close);
    vec3 foil = mix(low, high, sky);
    float dx = texture(uTypeTexture, p / uRes + vec2(px.x, 0.0)).r - texture(uTypeTexture, p / uRes - vec2(px.x, 0.0)).r;
    float dy = texture(uTypeTexture, p / uRes + vec2(0.0, px.y)).r - texture(uTypeTexture, p / uRes - vec2(0.0, px.y)).r;
    foil += (-dx * 0.5 - dy) * 0.2 + uFoil * spot * 0.12 * (1.0 - uBrushed);
    color = mix(color, foil, type.r);
  }

  color += ring * uFoil * 0.10;

  // Grain keeps the print matte and stops the gradient banding.
  color += (hash(floor(at * uDpr) + 0.5) - 0.5) * mix(0.052, 0.03, uBrushed);

  // A thin bevel, brighter on the side turned to the light.
  vec2 q = abs(at - uRes * 0.5) - uRes * 0.5 + uRadius;
  float inside = -(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius);
  float bevel = 1.0 - smoothstep(0.5, 1.6, inside);
  vec2 facing = normalize(at - uRes * 0.5);
  float catching = clamp(dot(facing, normalize(vec2(-0.55, -0.85) + uTilt)), 0.0, 1.0);
  color = mix(color, uFoil, bevel * (0.10 + 0.42 * catching));

  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

export const SURFACE_UNIFORMS = [
	"uRes",
	"uDpr",
	"uRadius",
	"uSeed",
	"uFrom",
	"uTo",
	"uFoil",
	"uInk",
	"uPattern",
	"uFilm",
	"uBrushed",
	"uLight",
	"uLit",
	"uTilt",
	"uPress",
	"uMark",
	"uMarkTexture",
	"uTypeTexture",
] as const;
