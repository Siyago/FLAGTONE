// FLAGTONE colour math. Input/output RGB is sRGB; Lab uses D65 reference white.
const clamp01 = x => Math.min(1, Math.max(0, x));
const linearize = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

export function hexToRgb(hex) {
  const value = String(hex).replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(value)) throw new TypeError("Expected #RRGGBB");
  return [0, 2, 4].map(i => parseInt(value.slice(i, i + 2), 16));
}
export function rgbToLab(rgb) {
  if (!Array.isArray(rgb) || rgb.length !== 3 || rgb.some(x => !Number.isFinite(x) || x < 0 || x > 255)) {
    throw new TypeError("RGB must contain three values from 0 to 255");
  }
  const [r, g, b] = rgb.map(x => linearize(clamp01(x / 255)));
  const X = (0.4124564*r + 0.3575761*g + 0.1804375*b) / 0.95047;
  const Y = (0.2126729*r + 0.7151522*g + 0.0721750*b);
  const Z = (0.0193339*r + 0.1191920*g + 0.9503041*b) / 1.08883;
  const f = t => t > 216/24389 ? Math.cbrt(t) : (24389/27*t + 16)/116;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116*fy - 16, 500*(fx - fy), 200*(fy - fz)];
}
export function hexToLab(hex) { return rgbToLab(hexToRgb(hex)); }

// CIEDE2000; implementation follows Sharma, Wu & Dalal (2005).
export function deltaE00(lab1, lab2) {
  if (![lab1, lab2].every(v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite))) {
    throw new TypeError("Both Lab colours must be [L*, a*, b*]");
  }
  const [L1, a1, b1] = lab1, [L2, a2, b2] = lab2;
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
  const Cbar = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cbar ** 7 / (Cbar ** 7 + 25 ** 7)));
  const a1p = (1 + G) * a1, a2p = (1 + G) * a2;
  const C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (a, b) => {
    if (a === 0 && b === 0) return 0;
    const v = Math.atan2(b, a) * deg;
    return v < 0 ? v + 360 : v;
  };
  const h1p = h(a1p, b1), h2p = h(a2p, b2);
  const dLp = L2 - L1, dCp = C2p - C1p;
  let dhp = 0;
  if (C1p * C2p !== 0) {
    const d = h2p - h1p;
    if (Math.abs(d) <= 180) dhp = d;
    else if (d > 180) dhp = d - 360;
    else dhp = d + 360;
  }
  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * rad);
  const Lbar = (L1 + L2) / 2, Cbarp = (C1p + C2p) / 2;
  let hbar;
  if (C1p * C2p === 0) hbar = h1p + h2p;
  else if (Math.abs(h1p - h2p) <= 180) hbar = (h1p + h2p) / 2;
  else if (h1p + h2p < 360) hbar = (h1p + h2p + 360) / 2;
  else hbar = (h1p + h2p - 360) / 2;
  const T = 1 - 0.17*Math.cos((hbar-30)*rad) + 0.24*Math.cos(2*hbar*rad)
    + 0.32*Math.cos((3*hbar+6)*rad) - 0.20*Math.cos((4*hbar-63)*rad);
  const dTheta = 30 * Math.exp(-(((hbar - 275) / 25) ** 2));
  const Rc = 2 * Math.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25 ** 7));
  const Sl = 1 + (0.015 * (Lbar - 50) ** 2) / Math.sqrt(20 + (Lbar - 50) ** 2);
  const Sc = 1 + 0.045 * Cbarp;
  const Sh = 1 + 0.015 * Cbarp * T;
  const Rt = -Math.sin(2 * dTheta * rad) * Rc;
  const x = dLp / Sl, y = dCp / Sc, z = dHp / Sh;
  return Math.sqrt(x*x + y*y + z*z + Rt*y*z);
}
export function compareHex(hex1, hex2) { return deltaE00(hexToLab(hex1), hexToLab(hex2)); }
