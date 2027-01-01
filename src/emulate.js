// Log-area ridge model. Keep feature order identical to tools/emulator.py.
function emulate(model, p) {
  if (
    p.start !== 34190 ||
    p.seed !== 91 ||
    p.wind > 35 ||
    p.temp < 15 ||
    p.temp > 45 ||
    p.rh < 5 ||
    p.rh > 65
  )
    return null;
  const u = p.wind / 35,
    a = (p.bearing * Math.PI) / 180,
    t = (p.temp - 30) / 15,
    h = (p.rh - 35) / 30;
  const inputs = [1, t, h, u, u * u, u * Math.sin(a), u * Math.cos(a), t * h, t * t, h * h];
  return Math.exp(inputs.reduce((sum, x, i) => sum + model.beta[i] * x, 0));
}
if (typeof module !== "undefined") module.exports = emulate;
