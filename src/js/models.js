/* ============================================================
   DUST PROTOCOL — procedural 3D models (viewmodels, bots, props)
   ============================================================ */
const VM = {};
let VM_MODELS = {};

function initVMMaterials() {
  VM.metal = new THREE.MeshStandardMaterial({ color: 0x515965, roughness: 0.36, metalness: 0.45 });
  VM.metalDark = new THREE.MeshStandardMaterial({ color: 0x30353d, roughness: 0.42, metalness: 0.42 });
  VM.dark = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.58, metalness: 0.28 });
  VM.black = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.62, metalness: 0.25 });
  VM.steel = new THREE.MeshStandardMaterial({ color: 0xc8d1da, roughness: 0.22, metalness: 0.64 });
  VM.steelDark = new THREE.MeshStandardMaterial({ color: 0x7d8690, roughness: 0.34, metalness: 0.55 });
  VM.polymer = new THREE.MeshStandardMaterial({ color: 0x3c4149, roughness: 0.78, metalness: 0.06 });
  VM.polymerLight = new THREE.MeshStandardMaterial({ color: 0x59606a, roughness: 0.74, metalness: 0.06 });
  VM.tan = new THREE.MeshStandardMaterial({ color: 0xb89e6e, roughness: 0.74, metalness: 0.05 });
  VM.tanDark = new THREE.MeshStandardMaterial({ color: 0x8c744c, roughness: 0.76, metalness: 0.05 });
  VM.olive = new THREE.MeshStandardMaterial({ color: 0x737b54, roughness: 0.72, metalness: 0.1 });
  VM.oliveDark = new THREE.MeshStandardMaterial({ color: 0x515a3c, roughness: 0.74, metalness: 0.1 });
  VM.wood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.68, metalness: 0.04 });
  VM.woodDark = new THREE.MeshStandardMaterial({ color: 0x633d22, roughness: 0.7, metalness: 0.04 });
  VM.glove = new THREE.MeshStandardMaterial({ color: 0x343941, roughness: 0.82 });
  VM.glovePad = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.78 });
  VM.gloveDark = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.84 });
  VM.sleeve = new THREE.MeshStandardMaterial({ color: 0x1e2a38, roughness: 0.95 });
  VM.cuff = new THREE.MeshStandardMaterial({ color: 0x3a7699, roughness: 0.8 });
  VM.blade = new THREE.MeshStandardMaterial({ color: 0xcdd6de, roughness: 0.16, metalness: 0.72 });
  VM.brass = new THREE.MeshStandardMaterial({ color: 0xc59c4a, roughness: 0.32, metalness: 0.6 });
  VM.red = new THREE.MeshStandardMaterial({ color: 0xc64232, roughness: 0.65 });
  VM.green = new THREE.MeshStandardMaterial({ color: 0x687650, roughness: 0.72 });
  VM.glass = new THREE.MeshStandardMaterial({ color: 0x223647, roughness: 0.12, metalness: 0.45 });
  VM.lens = new THREE.MeshStandardMaterial({ color: 0x1a3347, roughness: 0.1, metalness: 0.55, emissive: 0x0b2236, emissiveIntensity: 0.6 });
  VM.sightDot = new THREE.MeshBasicMaterial({ color: 0xff4a3a });
  VM.magTint = new THREE.MeshStandardMaterial({ color: 0x7d8a90, roughness: 0.28, metalness: 0.2, transparent: true, opacity: 0.62 });
  VM.flash = new THREE.MeshBasicMaterial({ map: TEX.flare, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  VM.flashSide = new THREE.MeshBasicMaterial({ color: 0xffc36b, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
}

function addBox(parent, mat, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addCyl(parent, mat, rTop, rBot, len, x, y, z, rx = Math.PI / 2, ry = 0, rz = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, len, seg), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addSphere(parent, mat, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 12) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 2)), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  parent.add(m); return m;
}
function addTorus(parent, mat, R, tube, x, y, z, rx = 0, ry = 0, rz = 0, arc = Math.PI * 2, seg = 16) {
  const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 7, seg, arc), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  parent.add(m); return m;
}
function addLimb(parent, from, to, rAtTo, rAtFrom, mat, seg = 10) {
  const dir = to.clone().sub(from); const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rAtTo, rAtFrom, len, seg), mat);
  m.position.copy(from).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  parent.add(m); return m;
}
function addRail(parent, x, y, z, len, teeth = 6, opts = {}) {
  const w = opts.w || 0.032, mat = opts.mat || VM.dark, toothMat = opts.tooth || VM.metalDark;
  addBox(parent, mat, w, 0.014, len, x, y, z);
  const step = len / teeth;
  for (let i = 0; i < teeth; i++) {
    addBox(parent, toothMat, w * 0.86, 0.011, step * 0.46, x, y + 0.012, z - len / 2 + step * (i + 0.5));
  }
}
function addSuppressor(g, x, y, z, r, len, mat = VM.steelDark) {
  if (r <= 0 || len <= 0) return;
  addCyl(g, mat, r, r, len, x, y, z, Math.PI / 2, 0, 0, 18);
  const n = Math.max(2, Math.floor(len / 0.065));
  for (let i = 0; i < n; i++) {
    const zz = z - len / 2 + 0.025 + i * ((len - 0.05) / (n - 1));
    addCyl(g, VM.dark, r * 1.045, r * 1.045, 0.011, x, y, zz, Math.PI / 2, 0, 0, 18);
  }
  addCyl(g, VM.dark, r * 1.08, r * 1.08, 0.015, x, y, z + len / 2 + 0.01, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.black, r * 0.72, r * 0.72, 0.006, x, y, z - len / 2 - 0.002, Math.PI / 2, 0, 0, 14);
}
function addScrew(g, x, y, z, axis = 'x', r = 0.0055) {
  if (axis === 'x') addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, 0, 0, Math.PI / 2, 8);
  else if (axis === 'z') addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, Math.PI / 2, 0, 0, 8);
  else addCyl(g, VM.steelDark, r, r, 0.007, x, y, z, 0, 0, 0, 8);
}

function addArmTo(g, handPos, handRot, endPos, opt = {}) {
  const hand = new THREE.Group();
  hand.position.set(handPos[0], handPos[1], handPos[2]);
  hand.rotation.set(handRot[0], handRot[1], handRot[2]);
  addBox(hand, VM.glove, 0.078, 0.09, 0.10, 0, 0, 0);
  addBox(hand, VM.glovePad, 0.086, 0.026, 0.064, 0, 0.048, 0.008);
  addBox(hand, VM.gloveDark, 0.076, 0.02, 0.028, 0, -0.045, -0.038);
  for (let i = 0; i < 4; i++) {
    const fx = -0.031 + i * 0.0205;
    addBox(hand, VM.glove, 0.0185, 0.027, 0.052, fx, 0.006, -0.062, 0.3, 0, 0);
    addBox(hand, VM.gloveDark, 0.018, 0.024, 0.036, fx, -0.014, -0.098, 0.95, 0, 0);
  }
  addBox(hand, VM.glove, 0.03, 0.032, 0.05, 0.05, -0.005, -0.035, 0.2, 0, -0.5);
  addBox(hand, VM.gloveDark, 0.027, 0.028, 0.035, 0.066, -0.02, -0.07, 0.7, 0, -0.3);
  g.add(hand);
  const start = new THREE.Vector3(handPos[0], handPos[1], handPos[2]).add(new THREE.Vector3(0.008, -0.02, 0.053));
  const end = new THREE.Vector3(endPos[0], endPos[1], endPos[2]);
  const mid = start.clone().lerp(end, 0.42).add(new THREE.Vector3(0.02, -0.035, 0.012));
  const dir = mid.clone().sub(start).normalize();
  addLimb(g, start, mid, 0.06, 0.052, VM.sleeve, 10);
  addLimb(g, mid.clone().addScaledVector(start.clone().sub(mid).normalize(), 0.006), end, 0.074, 0.058, VM.sleeve, 10);
  addLimb(g, start.clone().addScaledVector(dir, -0.012), start.clone().addScaledVector(dir, 0.05), 0.056, 0.056, VM.cuff, 10);
  const dir2 = end.clone().sub(mid).normalize();
  addLimb(g, mid.clone().addScaledVector(dir2, -0.02), mid.clone().addScaledVector(dir2, 0.024), 0.062, 0.062, VM.cuff, 10);
  return hand;
}

/* ============================================================
   FIRST-PERSON WEAPONS
   ============================================================ */
function buildUSP() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.062, 0.068, 0.30, 0, 0.02, -0.08);
  addBox(g, VM.metalDark, 0.05, 0.022, 0.28, 0, 0.062, -0.09);
  addBox(g, VM.black, 0.026, 0.006, 0.07, 0.02, 0.074, -0.02);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.064, 0.034, 0.007, 0, 0.022, 0.045 - i * 0.016);
  addBox(g, VM.steelDark, 0.008, 0.014, 0.05, -0.032, 0.032, 0.02);
  addBox(g, VM.steelDark, 0.012, 0.022, 0.016, 0.034, 0.028, 0.035);
  addSuppressor(g, 0, 0.02, -0.335, 0.036, 0.21);
  addBox(g, VM.polymer, 0.058, 0.044, 0.25, 0, -0.03, -0.04);
  addBox(g, VM.polymerLight, 0.034, 0.012, 0.13, 0, -0.056, -0.11);
  addBox(g, VM.polymer, 0.056, 0.165, 0.078, 0, -0.112, 0.05, 0.18, 0, 0);
  addBox(g, VM.dark, 0.062, 0.042, 0.086, 0, -0.132, 0.058, 0.18, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.black, 0.06, 0.008, 0.012, 0, -0.085 - i * 0.025, 0.02 + i * 0.004, 0.18, 0, 0);
  addBox(g, VM.dark, 0.02, 0.01, 0.088, 0, -0.076, -0.048, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.032, 0.014, 0, -0.002, -0.028, 0.32, 0, 0);
  addBox(g, VM.dark, 0.026, 0.016, 0.022, 0, 0.076, 0.046);
  addBox(g, VM.black, 0.018, 0.02, 0.016, 0, 0.075, 0.046);
  addBox(g, VM.dark, 0.013, 0.018, 0.016, 0, 0.066, -0.212);
  addBox(g, VM.dark, 0.02, 0.014, 0.055, 0, 0.082, -0.435);
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.04, -0.02, 0.08, 0, Math.PI / 2, 0, 10, Math.PI * 1.5);
  addScrew(g, 0.032, -0.11, 0.06, 'x', 0.006);
  addArmTo(g, [0.012, -0.11, 0.085], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.145, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.02, -0.46), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildP250() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.06, 0.066, 0.245, 0, 0.022, -0.055);
  addBox(g, VM.steelDark, 0.052, 0.02, 0.24, 0, 0.06, -0.06);
  addBox(g, VM.black, 0.022, 0.006, 0.06, 0.02, 0.071, -0.03);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.062, 0.036, 0.008, 0, 0.024, 0.045 - i * 0.016);
  addRail(g, 0, -0.058, -0.11, 0.11, 4, { w: 0.028 });
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.024, 0, 0.024, -0.186, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.057, 0.044, 0.21, 0, -0.026, -0.035);
  addBox(g, VM.polymer, 0.056, 0.16, 0.078, 0, -0.108, 0.055, 0.2, 0, 0);
  addBox(g, VM.tan, 0.06, 0.098, 0.08, 0, -0.112, 0.057, 0.2, 0, 0);
  addBox(g, VM.tanDark, 0.064, 0.03, 0.02, 0, -0.108, 0.057, 0.2, 0, 0);
  addBox(g, VM.dark, 0.02, 0.01, 0.07, 0, -0.072, -0.04, 0.1, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, -0.002, -0.02, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.014, 0.02, 0, 0.066, 0.048);
  addBox(g, VM.dark, 0.013, 0.016, 0.016, 0, 0.064, -0.165);
  addBox(g, VM.dark, 0.062, 0.016, 0.075, 0, -0.186, 0.07, 0.2, 0, 0);
  addScrew(g, 0.033, -0.108, 0.055, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.142, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.024, -0.205), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildFiveSeven() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.062, 0.07, 0.26, 0, 0.024, -0.05);
  addBox(g, VM.metalDark, 0.05, 0.02, 0.22, 0, 0.064, -0.065);
  for (let i = 0; i < 3; i++) addBox(g, VM.black, 0.03, 0.008, 0.022, 0, 0.077, -0.145 - i * 0.042);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.064, 0.036, 0.008, 0, 0.026, 0.06 - i * 0.015);
  addBox(g, VM.black, 0.022, 0.006, 0.055, 0.021, 0.075, -0.03);
  addCyl(g, VM.steelDark, 0.016, 0.016, 0.022, 0, 0.026, -0.188, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.steelDark, 0.01, 0.016, 0.04, -0.033, 0.036, 0.03);
  addBox(g, VM.polymer, 0.058, 0.048, 0.225, 0, -0.028, -0.035);
  addBox(g, VM.polymer, 0.058, 0.175, 0.08, 0, -0.115, 0.055, 0.2, 0, 0);
  addBox(g, VM.black, 0.064, 0.105, 0.084, 0, -0.118, 0.057, 0.2, 0, 0);
  for (let i = 0; i < 5; i++) addBox(g, VM.polymerLight, 0.066, 0.01, 0.022, 0, -0.085 - i * 0.022, 0.042 + i * 0.006, 0.2, 0, 0);
  addBox(g, VM.dark, 0.066, 0.02, 0.09, 0, -0.205, 0.077, 0.2, 0, 0);
  addRail(g, 0, -0.062, -0.1, 0.11, 4, { w: 0.028 });
  addBox(g, VM.dark, 0.02, 0.01, 0.08, 0, -0.074, -0.045, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.032, 0.014, 0, -0.002, -0.018, 0.3, 0, 0);
  addBox(g, VM.dark, 0.024, 0.014, 0.02, 0, 0.07, 0.052);
  addBox(g, VM.dark, 0.014, 0.018, 0.016, 0, 0.066, -0.168);
  addScrew(g, 0.034, -0.115, 0.055, 'x', 0.007);
  addScrew(g, 0.034, -0.16, 0.068, 'x', 0.006);
  addArmTo(g, [0.012, -0.112, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.058, -0.145, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.026, -0.205), basePos: [0.26, -0.132, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildDeagle() {
  const g = new THREE.Group();
  addBox(g, VM.steelDark, 0.076, 0.092, 0.33, 0, 0.035, -0.075);
  addBox(g, VM.steel, 0.08, 0.026, 0.25, 0, 0.088, -0.095);
  addRail(g, 0, 0.11, -0.10, 0.12, 4, { w: 0.036, mat: VM.dark });
  addBox(g, VM.steelDark, 0.078, 0.03, 0.26, 0, 0.066, -0.1);
  for (let i = 0; i < 3; i++) addBox(g, VM.black, 0.012, 0.04, 0.05, 0.039, 0.03, -0.02 - i * 0.075);
  addBox(g, VM.steelDark, 0.073, 0.064, 0.105, 0, 0.035, -0.27);
  addBox(g, VM.black, 0.03, 0.03, 0.045, 0, 0.035, -0.332);
  addBox(g, VM.black, 0.08, 0.012, 0.022, 0, 0.035, -0.352);
  addBox(g, VM.steelDark, 0.07, 0.05, 0.22, 0, -0.032, -0.03);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.078, 0.04, 0.012, 0, 0.055, 0.055 - i * 0.024);
  addBox(g, VM.steelDark, 0.062, 0.175, 0.088, 0, -0.125, 0.06, 0.2, 0, 0);
  addBox(g, VM.wood, 0.068, 0.12, 0.09, 0, -0.122, 0.062, 0.2, 0, 0);
  addBox(g, VM.woodDark, 0.071, 0.03, 0.05, 0, -0.112, 0.062, 0.2, 0, 0);
  addScrew(g, 0.037, -0.12, 0.06, 'x', 0.008);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.082, -0.045, 0.12, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.018, 0, 0.002, -0.04, 0.32, 0, 0);
  addBox(g, VM.dark, 0.014, 0.018, 0.018, 0, 0.108, -0.27);
  addBox(g, VM.dark, 0.03, 0.018, 0.022, 0, 0.112, 0.06);
  addArmTo(g, [0.012, -0.118, 0.095], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.06, -0.16, 0.02], [0.35, -0.55, 0.5], [-0.23, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.035, -0.365), basePos: [0.26, -0.135, -0.53], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildMP9() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.086, 0.108, 0.40, 0, 0.0, -0.06);
  addBox(g, VM.polymerLight, 0.05, 0.03, 0.2, 0.048, -0.005, -0.06);
  addBox(g, VM.metal, 0.074, 0.036, 0.32, 0, 0.066, -0.09);
  addRail(g, 0, 0.088, -0.1, 0.30, 8, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.021, 0.021, 0.085, 0, 0.03, -0.295, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.028, 0.028, 0.05, 0, 0.03, -0.26, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.black, 0.012, 0.012, 0.02, 0, 0.03, -0.34, Math.PI / 2, 0, 0, 10);
  addBox(g, VM.metal, 0.03, 0.028, 0.24, 0.036, 0.035, 0.23);
  addBox(g, VM.metal, 0.03, 0.028, 0.24, -0.036, 0.035, 0.23);
  addBox(g, VM.polymer, 0.092, 0.118, 0.028, 0, 0.0, 0.345);
  addBox(g, VM.steelDark, 0.094, 0.03, 0.036, 0, -0.04, 0.345);
  addBox(g, VM.polymer, 0.062, 0.13, 0.075, 0, -0.1, 0.09, 0.14, 0, 0);
  addBox(g, VM.metal, 0.048, 0.21, 0.068, 0, -0.18, 0.092, 0.14, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.steelDark, 0.052, 0.012, 0.072, 0, -0.125 - i * 0.04, 0.086 + i * 0.006, 0.14, 0, 0);
  addBox(g, VM.dark, 0.058, 0.026, 0.082, 0, -0.283, 0.108, 0.14, 0, 0);
  addBox(g, VM.polymer, 0.046, 0.105, 0.06, 0, -0.095, -0.205, -0.3, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.dark, 0.05, 0.012, 0.014, 0, -0.07 - i * 0.022, -0.188 - i * 0.007, -0.3, 0, 0);
  addBox(g, VM.dark, 0.052, 0.022, 0.085, 0, 0.112, -0.06);
  addBox(g, VM.dark, 0.008, 0.036, 0.06, 0.024, 0.138, -0.06);
  addBox(g, VM.dark, 0.008, 0.036, 0.06, -0.024, 0.138, -0.06);
  addBox(g, VM.dark, 0.056, 0.008, 0.06, 0, 0.158, -0.06);
  addBox(g, VM.glass, 0.036, 0.028, 0.004, 0, 0.14, -0.086, 0.15, 0, 0);
  addBox(g, VM.sightDot, 0.006, 0.006, 0.005, 0, 0.14, -0.068);
  addBox(g, VM.steelDark, 0.04, 0.018, 0.03, 0.058, 0.045, -0.1);
  addBox(g, VM.black, 0.03, 0.008, 0.07, 0.044, 0.03, -0.02);
  addTorus(g, VM.steelDark, 0.014, 0.004, -0.044, -0.03, 0.1, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.1, 0.12], [0.2, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.025, -0.09, -0.2], [0.35, -0.3, 0.45], [-0.2, -0.44, 0.18]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.35), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildUMP45() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.086, 0.125, 0.36, 0, 0.0, -0.06);
  addBox(g, VM.polymerLight, 0.07, 0.028, 0.3, 0, 0.066, -0.09);
  addRail(g, 0, 0.082, -0.09, 0.28, 8, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.022, 0.022, 0.08, 0, 0.03, -0.285, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.028, 0.028, 0.045, 0, 0.03, -0.252, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.metal, 0.028, 0.03, 0.26, 0.038, 0.04, 0.235);
  addBox(g, VM.metal, 0.028, 0.03, 0.26, -0.038, 0.04, 0.235);
  addBox(g, VM.metal, 0.03, 0.1, 0.028, 0.036, -0.015, 0.36);
  addBox(g, VM.metal, 0.03, 0.1, 0.028, -0.036, -0.015, 0.36);
  addBox(g, VM.polymer, 0.096, 0.128, 0.03, 0, 0.005, 0.378);
  addBox(g, VM.dark, 0.098, 0.03, 0.034, 0, -0.04, 0.378);
  addBox(g, VM.metal, 0.05, 0.23, 0.075, 0, -0.19, 0.085, 0.1, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.steelDark, 0.054, 0.01, 0.08, 0, -0.11 - i * 0.045, 0.08 + i * 0.004, 0.1, 0, 0);
  addBox(g, VM.dark, 0.058, 0.024, 0.086, 0, -0.305, 0.107, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.062, 0.13, 0.075, 0, -0.105, 0.085, 0.22, 0, 0);
  addBox(g, VM.dark, 0.024, 0.012, 0.085, 0, -0.078, -0.005, 0.08, 0, 0);
  addBox(g, VM.dark, 0.018, 0.03, 0.014, 0, -0.008, 0.02, 0.3, 0, 0);
  addBox(g, VM.polymer, 0.09, 0.095, 0.22, 0, -0.005, -0.24);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.094, 0.07, 0.012, 0, -0.005, -0.17 - i * 0.035);
  addBox(g, VM.polymer, 0.05, 0.095, 0.055, 0, -0.09, -0.23, -0.22, 0, 0);
  addBox(g, VM.black, 0.032, 0.008, 0.07, 0.045, 0.03, -0.02);
  addScrew(g, -0.046, 0.02, -0.05, 'x', 0.008);
  addScrew(g, -0.046, -0.075, 0.06, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.11], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.085, -0.23], [0.3, -0.15, 0.38], [-0.2, -0.44, 0.15]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.33), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildMP5SD() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.076, 0.085, 0.36, 0, 0.02, -0.06);
  addBox(g, VM.black, 0.064, 0.05, 0.22, 0, 0.055, -0.05);
  addCyl(g, VM.black, 0.036, 0.036, 0.28, 0, 0.062, -0.11, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.steelDark, 0.044, 0.044, 0.24, 0, 0.036, -0.36, Math.PI / 2, 0, 0, 18);
  for (let i = 0; i < 6; i++) addCyl(g, VM.dark, 0.047, 0.047, 0.014, 0, 0.036, -0.30 - i * 0.034, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.metal, 0.048, 0.048, 0.028, 0, 0.036, -0.232, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.black, 0.024, 0.024, 0.012, 0, 0.036, -0.482, Math.PI / 2, 0, 0, 14);
  addTorus(g, VM.dark, 0.03, 0.007, 0, 0.105, -0.235, 0, 0, 0, 16, Math.PI * 1.5);
  addBox(g, VM.dark, 0.012, 0.038, 0.014, 0, 0.075, -0.235);
  addCyl(g, VM.dark, 0.028, 0.028, 0.045, 0, 0.105, 0.03, 0, 0, 0, 12);
  addBox(g, VM.black, 0.012, 0.022, 0.03, 0, 0.135, 0.03);
  addBox(g, VM.polymer, 0.082, 0.088, 0.2, 0, 0.0, -0.19);
  for (let i = 0; i < 4; i++) addBox(g, VM.black, 0.086, 0.018, 0.022, 0, 0.02, -0.125 - i * 0.042);
  addBox(g, VM.metalDark, 0.05, 0.12, 0.072, 0, -0.095, 0.03, 0.08, 0, 0);
  addBox(g, VM.metalDark, 0.05, 0.12, 0.07, 0, -0.19, 0.055, -0.2, 0, 0);
  addBox(g, VM.metalDark, 0.05, 0.085, 0.064, 0, -0.27, 0.105, -0.48, 0, 0);
  addBox(g, VM.dark, 0.056, 0.022, 0.072, 0, -0.305, 0.14, -0.48, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.14, 0.072, 0, -0.105, 0.095, 0.25, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.075, 0.0, 0.06, 0, 0);
  addBox(g, VM.dark, 0.016, 0.032, 0.014, 0, -0.002, 0.025, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.014, 0.03, 0.03, 0.044, -0.06, 0.06);
  addCyl(g, VM.metalDark, 0.032, 0.032, 0.17, 0, 0.035, 0.24, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.07, 0.125, 0.2, 0, -0.01, 0.29);
  addBox(g, VM.dark, 0.08, 0.15, 0.03, 0, -0.012, 0.4);
  addBox(g, VM.dark, 0.075, 0.03, 0.15, 0, 0.065, 0.28);
  addBox(g, VM.steelDark, 0.034, 0.02, 0.032, -0.05, 0.04, -0.12);
  addBox(g, VM.black, 0.03, 0.008, 0.07, 0.038, 0.045, 0.02);
  addScrew(g, 0.04, 0.0, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.12], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.085, -0.22], [0.28, -0.15, 0.36], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.036, -0.49), basePos: [0.255, -0.14, -0.57], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildP90() {
  const g = new THREE.Group();
  addBox(g, VM.polymer, 0.104, 0.128, 0.44, 0, 0.0, -0.09);
  addBox(g, VM.polymerLight, 0.086, 0.04, 0.18, 0, -0.066, -0.16);
  addBox(g, VM.dark, 0.11, 0.03, 0.42, 0, -0.058, -0.09);
  addBox(g, VM.magTint, 0.082, 0.04, 0.35, 0, 0.086, -0.1);
  addBox(g, VM.brass, 0.062, 0.012, 0.32, 0, 0.088, -0.1);
  for (let i = 0; i < 9; i++) addBox(g, VM.dark, 0.064, 0.014, 0.01, 0, 0.09, -0.235 + i * 0.034);
  addBox(g, VM.dark, 0.09, 0.016, 0.06, 0, 0.108, -0.26);
  addBox(g, VM.dark, 0.06, 0.014, 0.2, 0, 0.108, -0.05);
  addBox(g, VM.dark, 0.024, 0.05, 0.03, 0, 0.13, -0.17);
  addBox(g, VM.dark, 0.08, 0.014, 0.03, 0, 0.152, -0.17);
  addTorus(g, VM.dark, 0.045, 0.008, 0, 0.19, -0.17, 0, 0, 0, 20);
  addBox(g, VM.sightDot, 0.006, 0.006, 0.005, 0, 0.19, -0.174);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.09, 0, 0.015, -0.35, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.metalDark, 0.054, 0.05, 0.075, 0, 0.015, -0.39);
  addBox(g, VM.black, 0.036, 0.018, 0.05, 0, 0.015, -0.405);
  addBox(g, VM.black, 0.108, 0.06, 0.085, 0, -0.012, 0.045);
  addBox(g, VM.polymer, 0.062, 0.115, 0.075, 0, -0.105, 0.075, 0.2, 0, 0);
  addBox(g, VM.dark, 0.024, 0.012, 0.085, 0, -0.07, -0.005, 0.06, 0, 0);
  addBox(g, VM.polymer, 0.06, 0.07, 0.055, 0, -0.085, -0.21, -0.2, 0, 0);
  addBox(g, VM.steelDark, 0.03, 0.026, 0.036, 0.058, 0.03, -0.21);
  addBox(g, VM.steelDark, 0.03, 0.026, 0.036, -0.058, 0.03, -0.21);
  addBox(g, VM.dark, 0.11, 0.13, 0.026, 0, 0.0, 0.14);
  addBox(g, VM.steelDark, 0.05, 0.05, 0.05, 0.04, 0.04, 0.03);
  addScrew(g, 0.054, -0.02, 0.06, 'x', 0.008);
  addArmTo(g, [0.012, -0.1, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.018, -0.075, -0.21], [0.28, -0.14, 0.36], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.015, -0.43), basePos: [0.255, -0.142, -0.55], baseRot: [0.025, -0.09, 0.0], scale: 0.84 };
}

function buildFAMAS() {
  const g = new THREE.Group();
  addBox(g, VM.olive, 0.086, 0.148, 0.6, 0, 0.0, -0.02);
  addBox(g, VM.oliveDark, 0.088, 0.04, 0.56, 0, -0.062, -0.02);
  addBox(g, VM.tan, 0.08, 0.12, 0.22, 0, -0.002, -0.35);
  addBox(g, VM.dark, 0.088, 0.03, 0.3, 0, 0.088, -0.22);
  addBox(g, VM.dark, 0.046, 0.03, 0.4, 0, 0.155, -0.12);
  addRail(g, 0, 0.176, -0.12, 0.33, 7, { w: 0.036, mat: VM.dark });
  addBox(g, VM.dark, 0.05, 0.075, 0.05, 0, 0.112, 0.045);
  addBox(g, VM.dark, 0.05, 0.08, 0.045, 0, 0.112, -0.275);
  addBox(g, VM.black, 0.024, 0.026, 0.03, 0, 0.19, 0.03);
  addBox(g, VM.black, 0.014, 0.034, 0.02, 0, 0.186, -0.275);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.22, 0, 0.032, -0.53, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.031, 0.031, 0.085, 0, 0.032, -0.665, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.066, 0.012, 0.012, 0, 0.032, -0.64 - i * 0.022);
  addBox(g, VM.metal, 0.052, 0.2, 0.085, 0, -0.155, 0.145, 0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(g, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.105 - i * 0.05, 0.14 + i * 0.006, 0.1, 0, 0);
  addBox(g, VM.dark, 0.058, 0.026, 0.095, 0, -0.262, 0.158, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.11, 0.02, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.076, -0.065, 0.14, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, -0.04, 0.28, 0, 0);
  addBox(g, VM.dark, 0.09, 0.17, 0.03, 0, -0.01, 0.315);
  addBox(g, VM.dark, 0.07, 0.05, 0.24, 0, 0.075, 0.19);
  addBox(g, VM.polymer, 0.08, 0.02, 0.065, 0, -0.072, -0.355);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.045, 0.02, 0.07, 0, 0, 0, 10, Math.PI * 1.5);
  addScrew(g, 0.045, 0.0, 0.06, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.045], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.085, -0.34], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.715), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildM4A4() {
  const g = new THREE.Group();
  addBox(g, VM.metal, 0.078, 0.105, 0.33, 0, 0.01, -0.03);
  addBox(g, VM.metalDark, 0.082, 0.026, 0.24, 0, 0.068, -0.045);
  addBox(g, VM.black, 0.03, 0.008, 0.075, 0.042, 0.045, -0.02);
  addBox(g, VM.steelDark, 0.016, 0.03, 0.028, 0.048, 0.04, 0.075);
  addBox(g, VM.steelDark, 0.036, 0.016, 0.03, -0.052, 0.03, 0.07);
  addBox(g, VM.polymer, 0.078, 0.086, 0.28, 0, 0.012, -0.33);
  for (let i = 0; i < 5; i++) addBox(g, VM.dark, 0.084, 0.086, 0.012, 0, 0.012, -0.215 - i * 0.052);
  addRail(g, 0, 0.064, -0.33, 0.26, 8, { w: 0.04 });
  addBox(g, VM.tan, 0.054, 0.02, 0.17, 0, 0.082, -0.31);
  addBox(g, VM.tan, 0.066, 0.028, 0.11, 0, 0.063, 0.3);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.26, 0, 0.032, -0.58, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.027, 0.024, 0.085, 0, 0.032, -0.70, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.056, 0.01, 0.01, 0, 0.032, -0.676 - i * 0.022);
  addCyl(g, VM.dark, 0.03, 0.03, 0.02, 0, 0.032, -0.5, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.042, 0.028, 0.3, 0, 0.122, -0.07);
  addBox(g, VM.dark, 0.05, 0.065, 0.05, 0, 0.09, 0.045);
  addBox(g, VM.dark, 0.05, 0.065, 0.045, 0, 0.09, -0.195);
  addBox(g, VM.black, 0.02, 0.024, 0.024, 0, 0.152, -0.2);
  addBox(g, VM.dark, 0.032, 0.025, 0.045, 0, 0.148, 0.055);
  addBox(g, VM.black, 0.014, 0.018, 0.016, 0, 0.15, 0.055);
  addCyl(g, VM.steelDark, 0.026, 0.026, 0.22, 0, 0.025, 0.245, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.075, 0.135, 0.20, 0, -0.015, 0.30);
  addBox(g, VM.dark, 0.082, 0.15, 0.03, 0, -0.018, 0.405);
  addBox(g, VM.polymer, 0.07, 0.05, 0.16, 0, 0.045, 0.29);
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.0, -0.045, 0.37, 0, 0, 0, 10, Math.PI * 1.4);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.108, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.076, -0.01, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  addBox(g, VM.metal, 0.052, 0.20, 0.086, 0, -0.15, -0.085, -0.14, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.105 - i * 0.036, -0.079 + i * 0.005, -0.14, 0, 0);
  addBox(g, VM.dark, 0.058, 0.02, 0.094, 0, -0.252, -0.058, -0.14, 0, 0);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.108, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.075, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.75), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildM4A1S() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.076, 0.102, 0.32, 0, 0.01, -0.03);
  addBox(g, VM.black, 0.08, 0.024, 0.26, 0, 0.066, -0.045);
  addBox(g, VM.black, 0.03, 0.008, 0.075, 0.042, 0.043, -0.02);
  addBox(g, VM.steelDark, 0.036, 0.016, 0.03, -0.05, 0.03, 0.07);
  addBox(g, VM.polymer, 0.076, 0.084, 0.30, 0, 0.012, -0.33);
  for (let i = 0; i < 6; i++) addBox(g, VM.black, 0.081, 0.078, 0.012, 0, 0.012, -0.2 - i * 0.048);
  addRail(g, 0, 0.063, -0.33, 0.28, 9, { w: 0.038 });
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.2, 0, 0.032, -0.57, Math.PI / 2, 0, 0, 12);
  addSuppressor(g, 0, 0.032, -0.79, 0.034, 0.25, VM.steelDark);
  addRail(g, 0, 0.088, -0.05, 0.22, 7, { w: 0.034 });
  addBox(g, VM.dark, 0.04, 0.04, 0.035, 0, 0.115, 0.05);
  addBox(g, VM.black, 0.02, 0.024, 0.022, 0, 0.14, 0.05);
  addBox(g, VM.dark, 0.04, 0.052, 0.036, 0, 0.112, -0.25);
  addBox(g, VM.black, 0.012, 0.03, 0.014, 0, 0.148, -0.25);
  addBox(g, VM.dark, 0.05, 0.03, 0.03, 0, 0.03, 0.095);
  addCyl(g, VM.steelDark, 0.025, 0.025, 0.22, 0, 0.025, 0.24, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.polymer, 0.07, 0.125, 0.2, 0, -0.012, 0.3);
  addBox(g, VM.dark, 0.078, 0.145, 0.03, 0, -0.015, 0.402);
  addBox(g, VM.polymer, 0.064, 0.045, 0.15, 0, 0.04, 0.29);
  addTorus(g, VM.steelDark, 0.017, 0.005, 0.0, -0.045, 0.37, 0, 0, 0, 10, Math.PI * 1.4);
  addBox(g, VM.polymer, 0.056, 0.132, 0.066, 0, -0.105, 0.075, 0.3, 0, 0);
  addBox(g, VM.black, 0.022, 0.012, 0.088, 0, -0.075, -0.01, 0.1, 0, 0);
  addBox(g, VM.black, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  addBox(g, VM.metalDark, 0.05, 0.155, 0.082, 0, -0.128, -0.085, -0.12, 0, 0);
  for (let i = 0; i < 3; i++) addBox(g, VM.steelDark, 0.054, 0.012, 0.084, 0, -0.09 - i * 0.036, -0.08 + i * 0.005, -0.12, 0, 0);
  addBox(g, VM.dark, 0.056, 0.02, 0.09, 0, -0.208, -0.07, -0.12, 0, 0);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.075, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.032, -0.92), basePos: [0.26, -0.142, -0.6], baseRot: [0.025, -0.09, 0.0], scale: 0.78 };
}

function buildAUG() {
  const g = new THREE.Group();
  addBox(g, VM.olive, 0.09, 0.148, 0.58, 0, 0.0, -0.04);
  addBox(g, VM.oliveDark, 0.094, 0.05, 0.5, 0, -0.07, -0.03);
  addBox(g, VM.olive, 0.085, 0.14, 0.25, 0, 0.075, 0.17);
  addBox(g, VM.dark, 0.094, 0.17, 0.035, 0, -0.005, 0.3);
  addBox(g, VM.olive, 0.082, 0.06, 0.2, 0, 0.14, 0.14);
  addBox(g, VM.dark, 0.054, 0.03, 0.34, 0, 0.098, -0.07);
  addCyl(g, VM.dark, 0.042, 0.042, 0.2, 0, 0.142, -0.06, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.steelDark, 0.052, 0.042, 0.065, 0, 0.142, -0.185, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.dark, 0.048, 0.042, 0.05, 0, 0.142, 0.055, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.lens, 0.047, 0.047, 0.008, 0, 0.142, -0.22, Math.PI / 2, 0, 0, 18);
  addCyl(g, VM.lens, 0.041, 0.041, 0.008, 0, 0.142, 0.082, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.steelDark, 0.017, 0.017, 0.028, 0, 0.19, -0.06, 0, 0, 0, 12);
  addCyl(g, VM.steelDark, 0.016, 0.016, 0.026, 0.045, 0.142, -0.06, 0, 0, Math.PI / 2, 12);
  addBox(g, VM.dark, 0.03, 0.035, 0.03, 0, 0.108, -0.17);
  addBox(g, VM.dark, 0.03, 0.035, 0.03, 0, 0.108, 0.01);
  addCyl(g, VM.steelDark, 0.02, 0.02, 0.22, 0, 0.03, -0.44, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.metal, 0.029, 0.029, 0.085, 0, 0.03, -0.56, Math.PI / 2, 0, 0, 12);
  for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.06, 0.012, 0.012, 0, 0.03, -0.532 - i * 0.022);
  addBox(g, VM.dark, 0.07, 0.07, 0.16, 0, 0.03, -0.3);
  addBox(g, VM.polymer, 0.052, 0.135, 0.055, 0, -0.108, -0.28, -0.12, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.dark, 0.056, 0.01, 0.058, 0, -0.075 - i * 0.028, -0.272 + i * 0.003, -0.12, 0, 0);
  addBox(g, VM.metalDark, 0.052, 0.2, 0.085, 0, -0.155, 0.125, 0.1, 0, 0);
  addBox(g, VM.dark, 0.058, 0.026, 0.094, 0, -0.262, 0.138, 0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(g, VM.steelDark, 0.056, 0.012, 0.088, 0, -0.11 - i * 0.045, 0.124 + i * 0.004, 0.1, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.135, 0.07, 0, -0.108, 0.0, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.09, 0, -0.075, -0.08, 0.12, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, -0.045, 0.3, 0, 0);
  addBox(g, VM.black, 0.03, 0.012, 0.075, 0.04, 0.055, 0.07);
  addBox(g, VM.steelDark, 0.014, 0.03, 0.03, -0.048, 0.04, 0.055);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.046, -0.03, 0.26, 0, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.105, 0.035], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.018, -0.078, -0.28], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.14]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.61), basePos: [0.26, -0.14, -0.58], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildAWPLike(ssg) {
  const g = new THREE.Group();
  const bodyMat = ssg ? VM.oliveDark : VM.olive;
  const bw = ssg ? 0.068 : 0.085, bh = ssg ? 0.095 : 0.115;
  addBox(g, bodyMat, bw, bh, ssg ? 0.54 : 0.64, 0, 0.0, -0.08);
  if (!ssg) {
    addBox(g, bodyMat, 0.084, 0.165, 0.33, 0, -0.015, 0.34);
    addBox(g, VM.dark, 0.088, 0.07, 0.2, 0, 0.03, 0.3);
    addBox(g, VM.dark, 0.096, 0.185, 0.035, 0, -0.02, 0.515);
    addBox(g, bodyMat, 0.09, 0.05, 0.25, 0, 0.085, 0.33);
    addBox(g, bodyMat, 0.078, 0.095, 0.26, 0, -0.005, -0.43);
    addCyl(g, VM.steelDark, 0.019, 0.021, 0.52, 0, 0.03, -0.75, Math.PI / 2, 0, 0, 12);
    addCyl(g, VM.metal, 0.03, 0.03, 0.095, 0, 0.03, -1.04, Math.PI / 2, 0, 0, 12);
    for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.064, 0.014, 0.016, 0, 0.03, -1.01 - i * 0.028);
    addCyl(g, VM.dark, 0.043, 0.043, 0.36, 0, 0.132, -0.09, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.dark, 0.056, 0.043, 0.09, 0, 0.132, -0.315, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.dark, 0.05, 0.043, 0.075, 0, 0.132, 0.125, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.lens, 0.05, 0.05, 0.01, 0, 0.132, -0.362, Math.PI / 2, 0, 0, 18);
    addCyl(g, VM.lens, 0.04, 0.04, 0.008, 0, 0.132, 0.165, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.02, 0.02, 0.032, 0, 0.185, -0.09, 0, 0, 0, 12);
    addCyl(g, VM.steelDark, 0.018, 0.018, 0.03, 0.055, 0.132, -0.09, 0, 0, Math.PI / 2, 12);
    addBox(g, VM.steelDark, 0.028, 0.06, 0.035, 0, 0.092, -0.18);
    addBox(g, VM.steelDark, 0.028, 0.06, 0.035, 0, 0.092, 0.01);
    addCyl(g, VM.steel, 0.012, 0.012, 0.10, 0.075, 0.02, 0.06, 0, 0, Math.PI / 2.6, 8);
    addSphere(g, VM.steel, 0.022, 0.115, -0.012, 0.06, 1, 1, 1, 10);
    addCyl(g, VM.steel, 0.02, 0.02, 0.09, 0.028, 0.02, 0.06, Math.PI / 2, 0, 0, 10);
    addBox(g, VM.metal, 0.062, 0.10, 0.115, 0, -0.088, -0.01);
    addBox(g, VM.dark, 0.024, 0.012, 0.09, 0, -0.075, -0.12, 0.15, 0, 0);
    addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, -0.115, 0.3, 0, 0);
    addCyl(g, VM.dark, 0.011, 0.011, 0.28, 0.035, -0.035, -0.62, Math.PI / 2 + 0.12, 0, 0.1, 8);
    addCyl(g, VM.dark, 0.011, 0.011, 0.28, -0.035, -0.035, -0.62, Math.PI / 2 + 0.12, 0, -0.1, 8);
    addBox(g, VM.dark, 0.09, 0.035, 0.035, 0, -0.082, 0.3);
    addArmTo(g, [0.012, -0.095, 0.07], [0.25, 0.05, -0.08], [0.18, -0.46, 0.38]);
    addArmTo(g, [-0.02, -0.07, -0.42], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.06]);
  } else {
    addBox(g, bodyMat, 0.066, 0.10, 0.26, 0, -0.01, 0.27);
    addBox(g, VM.dark, 0.072, 0.03, 0.2, 0, 0.05, 0.27);
    addBox(g, VM.dark, 0.078, 0.15, 0.03, 0, -0.01, 0.43);
    addBox(g, VM.black, 0.06, 0.06, 0.11, 0, 0.008, 0.31);
    addBox(g, bodyMat, 0.07, 0.075, 0.25, 0, -0.005, -0.4);
    addCyl(g, VM.steelDark, 0.016, 0.018, 0.5, 0, 0.03, -0.66, Math.PI / 2, 0, 0, 12);
    addCyl(g, VM.metal, 0.027, 0.024, 0.085, 0, 0.03, -0.95, Math.PI / 2, 0, 0, 12);
    for (let i = 0; i < 3; i++) addBox(g, VM.dark, 0.058, 0.012, 0.014, 0, 0.03, -0.925 - i * 0.024);
    addCyl(g, VM.dark, 0.034, 0.034, 0.3, 0, 0.125, -0.08, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.dark, 0.046, 0.034, 0.08, 0, 0.125, -0.27, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.dark, 0.04, 0.034, 0.065, 0, 0.125, 0.1, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.lens, 0.041, 0.041, 0.008, 0, 0.125, -0.312, Math.PI / 2, 0, 0, 16);
    addCyl(g, VM.lens, 0.032, 0.032, 0.008, 0, 0.125, 0.135, Math.PI / 2, 0, 0, 14);
    addCyl(g, VM.steelDark, 0.016, 0.016, 0.028, 0, 0.168, -0.08, 0, 0, 0, 10);
    addCyl(g, VM.steelDark, 0.015, 0.015, 0.026, 0.046, 0.125, -0.08, 0, 0, Math.PI / 2, 10);
    addBox(g, VM.steelDark, 0.024, 0.052, 0.03, 0, 0.086, -0.16);
    addBox(g, VM.steelDark, 0.024, 0.052, 0.03, 0, 0.086, 0.01);
    addCyl(g, VM.steel, 0.011, 0.011, 0.095, 0.062, 0.022, 0.05, 0, 0, Math.PI / 2.5, 8);
    addSphere(g, VM.steel, 0.02, 0.098, -0.008, 0.05, 1, 1, 1, 10);
    addCyl(g, VM.steel, 0.017, 0.017, 0.08, 0.024, 0.022, 0.05, Math.PI / 2, 0, 0, 10);
    addBox(g, VM.metalDark, 0.052, 0.09, 0.1, 0, -0.082, -0.02);
    addBox(g, VM.dark, 0.022, 0.012, 0.085, 0, -0.07, -0.12, 0.15, 0, 0);
    addBox(g, VM.dark, 0.014, 0.028, 0.014, 0, -0.002, -0.115, 0.3, 0, 0);
    addBox(g, VM.polymer, 0.05, 0.12, 0.06, 0, -0.098, 0.06, 0.25, 0, 0);
    addCyl(g, VM.dark, 0.009, 0.009, 0.24, 0.03, -0.03, -0.58, Math.PI / 2 + 0.1, 0, 0.12, 8);
    addCyl(g, VM.dark, 0.009, 0.009, 0.24, -0.03, -0.03, -0.58, Math.PI / 2 + 0.1, 0, -0.12, 8);
    addTorus(g, VM.steelDark, 0.015, 0.004, 0.04, -0.06, 0.32, 0, 0, 0, 10, Math.PI * 1.4);
    addArmTo(g, [0.012, -0.092, 0.07], [0.25, 0.05, -0.08], [0.18, -0.46, 0.38]);
    addArmTo(g, [-0.018, -0.066, -0.38], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.08]);
  }
  return g;
}

function buildAWP() {
  const g = buildAWPLike(false);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -1.095), basePos: [0.265, -0.148, -0.64], baseRot: [0.02, -0.085, 0.0], scale: 0.77 };
}
function buildSSG08() {
  const g = buildAWPLike(true);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.03, -0.995), basePos: [0.26, -0.145, -0.62], baseRot: [0.02, -0.085, 0.0], scale: 0.78 };
}

function buildMag7() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.088, 0.115, 0.3, 0, 0.012, -0.06);
  addBox(g, VM.black, 0.07, 0.026, 0.25, 0, 0.072, -0.08);
  addRail(g, 0, 0.088, -0.08, 0.2, 5, { w: 0.036 });
  addBox(g, VM.black, 0.03, 0.008, 0.08, 0.036, 0.05, -0.02);
  addCyl(g, VM.steelDark, 0.03, 0.032, 0.36, 0, 0.045, -0.38, Math.PI / 2, 0, 0, 16);
  for (let i = 0; i < 4; i++) addCyl(g, VM.dark, 0.035, 0.035, 0.022, 0, 0.045, -0.235 - i * 0.07, Math.PI / 2, 0, 0, 16);
  addCyl(g, VM.black, 0.022, 0.022, 0.012, 0, 0.045, -0.562, Math.PI / 2, 0, 0, 14);
  addBox(g, VM.dark, 0.024, 0.03, 0.03, 0, 0.09, -0.53);
  addCyl(g, VM.metal, 0.024, 0.024, 0.34, 0, -0.008, -0.37, Math.PI / 2, 0, 0, 14);
  addCyl(g, VM.dark, 0.028, 0.028, 0.025, 0, -0.008, -0.535, Math.PI / 2, 0, 0, 14);
  addBox(g, VM.dark, 0.036, 0.03, 0.035, 0, 0.018, -0.5);
  addBox(g, VM.tanDark, 0.078, 0.075, 0.16, 0, -0.008, -0.25);
  for (let i = 0; i < 5; i++) addBox(g, VM.tan, 0.082, 0.01, 0.016, 0, -0.008, -0.19 - i * 0.03);
  addBox(g, VM.polymer, 0.05, 0.075, 0.05, 0, -0.085, -0.24, -0.22, 0, 0);
  addBox(g, VM.polymer, 0.058, 0.135, 0.07, 0, -0.105, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.074, -0.01, 0.08, 0, 0);
  addBox(g, VM.dark, 0.016, 0.032, 0.014, 0, -0.004, 0.02, 0.3, 0, 0);
  addBox(g, VM.polymer, 0.066, 0.12, 0.18, 0, -0.02, 0.19);
  addBox(g, VM.dark, 0.074, 0.14, 0.03, 0, -0.025, 0.29);
  addBox(g, VM.dark, 0.07, 0.04, 0.1, 0, 0.05, 0.17);
  addTorus(g, VM.dark, 0.026, 0.007, 0, 0.095, 0.03, 0, 0, 0, 14, Math.PI * 1.6);
  for (let i = 0; i < 3; i++) addCyl(g, VM.red, 0.012, 0.012, 0.05, 0.04, -0.04, 0.16 + i * 0.04, 0, 0, 0, 8);
  addArmTo(g, [0.012, -0.105, 0.1], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.02, -0.075, -0.24], [0.28, -0.15, 0.35], [-0.2, -0.44, 0.16]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.045, -0.575), basePos: [0.255, -0.142, -0.56], baseRot: [0.025, -0.09, 0.0], scale: 0.82 };
}

function buildKnife() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0.02, 0.034);
  shape.lineTo(0.16, 0.038);
  shape.lineTo(0.24, 0.034);
  shape.lineTo(0.36, -0.008);
  shape.lineTo(0.23, -0.036);
  shape.lineTo(0.02, -0.03);
  shape.closePath();
  const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.011, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 1 });
  bladeGeo.translate(0, 0, -0.0055);
  bladeGeo.rotateY(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, VM.blade);
  blade.position.set(0, 0.0, -0.01);
  g.add(blade);
  addBox(g, VM.steelDark, 0.014, 0.008, 0.2, 0, 0.02, -0.13);
  addBox(g, VM.black, 0.016, 0.003, 0.2, 0, 0.039, -0.12);
  for (let i = 0; i < 6; i++) addBox(g, VM.steelDark, 0.014, 0.012, 0.012, 0, 0.04, -0.08 - i * 0.024);
  addBox(g, VM.dark, 0.03, 0.108, 0.022, 0, 0.0, 0.0);
  addBox(g, VM.metalDark, 0.034, 0.022, 0.03, 0, -0.05, 0.0);
  addBox(g, VM.polymer, 0.038, 0.052, 0.17, 0, -0.002, 0.09);
  for (let i = 0; i < 6; i++) addBox(g, VM.dark, 0.042, 0.056, 0.012, 0, -0.002, 0.025 + i * 0.027);
  for (let i = 0; i < 4; i++) addScrew(g, 0.02, -0.002, 0.035 + i * 0.04, 'x', 0.005);
  addCyl(g, VM.dark, 0.018, 0.018, 0.014, 0, 0.0, 0.186, Math.PI / 2, 0, 0, 12);
  addTorus(g, VM.steelDark, 0.022, 0.006, 0, 0.0, 0.2, 0, 0, 0, 12);
  addArmTo(g, [0.005, -0.015, 0.1], [0.12, 0.1, -0.1], [0.17, -0.43, 0.36]);
  g.rotation.set(-0.1, 0.32, 0.35);
  return { inner: g, muzzle: new THREE.Vector3(0, 0, -0.35), basePos: [0.25, -0.132, -0.49], baseRot: [0.0, 0.0, 0.0], scale: 0.93, knife: true };
}

function buildNadeModel(type) {
  const g = new THREE.Group();
  if (type === 'he') {
    addSphere(g, VM.green, 0.075, 0, -0.02, -0.03, 0.92, 1.15, 0.92, 16);
    addCyl(g, VM.oliveDark, 0.067, 0.067, 0.02, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.oliveDark, 0.061, 0.061, 0.018, 0, -0.075, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.028, 0.03, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addCyl(g, VM.dark, 0.032, 0.032, 0.012, 0, 0.055, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.12, 0.012, 0.038, 0.02, -0.03, 0, 0, -0.15);
    addBox(g, VM.dark, 0.014, 0.014, 0.02, 0.052, 0.078, -0.03);
    addTorus(g, VM.steel, 0.03, 0.007, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
    addTorus(g, VM.steel, 0.05, 0.007, 0.085, 0.01, -0.03, Math.PI / 2, 0, 0.1, 14, Math.PI * 1.2);
    addBox(g, VM.brass, 0.08, 0.025, 0.02, 0, 0.01, -0.03, 0, 0, 0);
    addBox(g, VM.black, 0.03, 0.014, 0.006, 0, -0.02, -0.102);
  } else if (type === 'flash') {
    addCyl(g, VM.steelDark, 0.05, 0.05, 0.135, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steel, 0.052, 0.052, 0.022, 0, 0.03, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steel, 0.052, 0.052, 0.022, 0, -0.065, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.053, 0.053, 0.012, 0, -0.015, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.dark, 0.03, 0.034, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.11, 0.012, 0.04, 0.02, -0.03, 0, 0, -0.15);
    addTorus(g, VM.steel, 0.028, 0.006, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
    addBox(g, VM.black, 0.03, 0.012, 0.006, 0, -0.02, -0.082);
  } else {
    addCyl(g, VM.dark, 0.052, 0.052, 0.14, 0, -0.02, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.054, 0.054, 0.026, 0, 0.028, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.tan, 0.054, 0.054, 0.018, 0, -0.062, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.polymerLight, 0.053, 0.053, 0.03, 0, -0.018, -0.03, 0, 0, 0, 16);
    addCyl(g, VM.steelDark, 0.03, 0.034, 0.05, 0, 0.075, -0.03, 0, 0, 0, 12);
    addBox(g, VM.steelDark, 0.018, 0.11, 0.012, 0.04, 0.02, -0.03, 0, 0, -0.15);
    addTorus(g, VM.steel, 0.028, 0.006, 0.085, 0.075, -0.03, 0, Math.PI / 2, 0, 16);
  }
  addArmTo(g, [0.015, -0.035, 0.055], [0.3, 0.1, -0.1], [0.18, -0.44, 0.36]);
  addArmTo(g, [-0.06, -0.045, 0.02], [0.3, -0.6, 0.55], [-0.2, -0.43, 0.33]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0, -0.05), basePos: [0.25, -0.128, -0.49], baseRot: [0.0, -0.08, 0.0], scale: 0.92, nade: type };
}

function buildGlock() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.058, 0.072, 0.23, 0, 0.022, -0.055);
  addBox(g, VM.black, 0.04, 0.02, 0.2, 0, 0.064, -0.06);
  addBox(g, VM.black, 0.022, 0.006, 0.055, 0.019, 0.073, -0.03);
  for (let i = 0; i < 6; i++) addBox(g, VM.steelDark, 0.06, 0.036, 0.008, 0, -0.008, 0.045 - i * 0.015);
  addBox(g, VM.polymer, 0.056, 0.052, 0.2, 0, -0.026, -0.04);
  addRail(g, 0, -0.056, -0.1, 0.1, 4, { w: 0.026 });
  addBox(g, VM.polymer, 0.054, 0.16, 0.075, 0, -0.105, 0.055, 0.2, 0, 0);
  addBox(g, VM.polymerLight, 0.058, 0.1, 0.078, 0, -0.108, 0.057, 0.2, 0, 0);
  for (let i = 0; i < 5; i++) addBox(g, VM.black, 0.06, 0.012, 0.02, 0, -0.08 - i * 0.02, 0.04 + i * 0.006, 0.2, 0, 0);
  addBox(g, VM.dark, 0.06, 0.018, 0.08, 0, -0.19, 0.073, 0.2, 0, 0);
  addBox(g, VM.dark, 0.02, 0.012, 0.085, 0, -0.07, -0.04, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, 0.0, -0.02, 0.3, 0, 0);
  addBox(g, VM.dark, 0.024, 0.014, 0.02, 0, 0.068, 0.05);
  addBox(g, VM.steel, 0.01, 0.012, 0.014, 0, 0.07, 0.05);
  addBox(g, VM.dark, 0.014, 0.018, 0.016, 0, 0.066, -0.16);
  addBox(g, VM.steel, 0.008, 0.012, 0.014, 0, 0.068, -0.16);
  addBox(g, VM.dark, 0.02, 0.012, 0.05, 0, 0.03, -0.175);
  addScrew(g, 0.031, -0.105, 0.055, 'x', 0.006);
  addTorus(g, VM.steelDark, 0.018, 0.005, 0.04, -0.02, 0.08, 0, Math.PI / 2, 0, 10, Math.PI * 1.5);
  addArmTo(g, [0.012, -0.105, 0.088], [0.22, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.055, -0.14, 0.02], [0.35, -0.55, 0.5], [-0.22, -0.44, 0.34]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.024, -0.175), basePos: [0.26, -0.13, -0.52], baseRot: [0.04, -0.1, 0.0], scale: 0.9 };
}

function buildMAC10() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.078, 0.106, 0.25, 0, 0.01, -0.03);
  addBox(g, VM.polymer, 0.084, 0.034, 0.25, 0, 0.072, -0.03);
  addRail(g, 0, 0.092, -0.03, 0.18, 5, { w: 0.036 });
  addCyl(g, VM.steelDark, 0.022, 0.022, 0.07, 0, 0.028, -0.19, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.black, 0.03, 0.03, 0.035, 0, 0.028, -0.17, Math.PI / 2, 0, 0, 12);
  // wire stock
  addBox(g, VM.steelDark, 0.026, 0.022, 0.2, 0.034, 0.045, 0.2);
  addBox(g, VM.steelDark, 0.026, 0.022, 0.2, -0.034, 0.045, 0.2);
  addBox(g, VM.steelDark, 0.03, 0.1, 0.024, 0.036, -0.005, 0.3);
  addBox(g, VM.steelDark, 0.03, 0.1, 0.024, -0.036, -0.005, 0.3);
  addBox(g, VM.polymer, 0.088, 0.105, 0.026, 0, 0.015, 0.315);
  // grip & long mag
  addBox(g, VM.polymer, 0.06, 0.115, 0.072, 0, -0.085, 0.065, 0.16, 0, 0);
  addBox(g, VM.metal, 0.05, 0.24, 0.068, 0, -0.185, 0.07, 0.16, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.steelDark, 0.054, 0.012, 0.072, 0, -0.11 - i * 0.046, 0.066 + i * 0.008, 0.16, 0, 0);
  addBox(g, VM.dark, 0.058, 0.026, 0.08, 0, -0.31, 0.096, 0.16, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.08, 0, -0.062, -0.035, 0.08, 0, 0);
  addBox(g, VM.dark, 0.014, 0.03, 0.014, 0, 0.0, -0.01, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.034, 0.02, 0.03, 0.052, 0.04, -0.08);
  addBox(g, VM.black, 0.028, 0.008, 0.07, 0.042, 0.026, -0.01);
  addTorus(g, VM.steelDark, 0.032, 0.006, 0, 0.115, 0.02, Math.PI / 2, 0, 0, 14, Math.PI * 1.5);
  addArmTo(g, [0.012, -0.095, 0.095], [0.22, 0.05, -0.08], [0.18, -0.46, 0.38]);
  addArmTo(g, [-0.03, -0.095, -0.13], [0.32, -0.25, 0.45], [-0.2, -0.44, 0.2]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.028, -0.235), basePos: [0.255, -0.14, -0.54], baseRot: [0.025, -0.09, 0.0], scale: 0.86 };
}

function buildAK47() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.084, 0.11, 0.42, 0, 0.012, -0.06);
  addBox(g, VM.metal, 0.08, 0.03, 0.26, 0, 0.068, -0.02);
  addBox(g, VM.black, 0.03, 0.008, 0.09, 0.043, 0.044, -0.01);
  // wood handguard & gas tube
  addBox(g, VM.wood, 0.08, 0.088, 0.24, 0, 0.008, -0.34);
  addBox(g, VM.woodDark, 0.084, 0.022, 0.2, 0, -0.032, -0.33);
  addBox(g, VM.steelDark, 0.05, 0.035, 0.2, 0, 0.088, -0.33);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.32, 0, 0.036, -0.57, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.dark, 0.026, 0.026, 0.085, 0, 0.036, -0.72, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.03, 0.08, 0.035, 0, 0.075, -0.62);
  addBox(g, VM.black, 0.014, 0.045, 0.018, 0, 0.12, -0.62);
  addBox(g, VM.dark, 0.034, 0.032, 0.05, 0, 0.118, -0.06);
  addBox(g, VM.black, 0.022, 0.02, 0.03, 0, 0.14, -0.06);
  // wood stock
  addBox(g, VM.wood, 0.072, 0.125, 0.27, 0, -0.028, 0.26);
  addBox(g, VM.woodDark, 0.078, 0.145, 0.035, 0, -0.032, 0.4);
  addBox(g, VM.wood, 0.06, 0.07, 0.16, 0, 0.055, 0.20, -0.12, 0, 0);
  // curved magazine (3 segments)
  addBox(g, VM.metal, 0.054, 0.12, 0.078, 0, -0.11, -0.09, -0.18, 0, 0);
  addBox(g, VM.metal, 0.054, 0.11, 0.074, 0, -0.2, -0.055, -0.42, 0, 0);
  addBox(g, VM.metal, 0.054, 0.085, 0.07, 0, -0.275, 0.005, -0.68, 0, 0);
  for (let i = 0; i < 4; i++) addBox(g, VM.steelDark, 0.058, 0.012, 0.08, 0, -0.1 - i * 0.04, -0.085 + i * 0.016, -0.3, 0, 0);
  addBox(g, VM.dark, 0.058, 0.02, 0.078, 0, -0.315, 0.04, -0.68, 0, 0);
  // grip & trigger guard
  addBox(g, VM.woodDark, 0.058, 0.14, 0.07, 0, -0.115, 0.065, 0.28, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.078, -0.03, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.005, 0.005, 0.3, 0, 0);
  addBox(g, VM.steelDark, 0.036, 0.018, 0.035, -0.052, 0.05, -0.01);
  addScrew(g, 0.043, 0.008, 0.06, 'x', 0.007);
  addTorus(g, VM.steelDark, 0.016, 0.005, 0.045, -0.03, 0.30, 0, 0, 0, 10, Math.PI * 1.4);
  addArmTo(g, [0.012, -0.108, 0.09], [0.24, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.08, -0.33], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.036, -0.77), basePos: [0.26, -0.142, -0.59], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildGalil() {
  const g = new THREE.Group();
  addBox(g, VM.metalDark, 0.082, 0.108, 0.4, 0, 0.012, -0.06);
  addBox(g, VM.metal, 0.078, 0.028, 0.24, 0, 0.066, -0.02);
  addBox(g, VM.wood, 0.078, 0.085, 0.23, 0, 0.008, -0.33);
  addBox(g, VM.woodDark, 0.08, 0.02, 0.2, 0, -0.03, -0.33);
  addCyl(g, VM.steelDark, 0.018, 0.018, 0.3, 0, 0.034, -0.56, Math.PI / 2, 0, 0, 12);
  addCyl(g, VM.dark, 0.026, 0.026, 0.08, 0, 0.034, -0.69, Math.PI / 2, 0, 0, 12);
  addBox(g, VM.dark, 0.034, 0.055, 0.03, 0, 0.085, -0.6);
  addBox(g, VM.black, 0.012, 0.04, 0.016, 0, 0.12, -0.6);
  addRail(g, 0, 0.088, -0.08, 0.22, 6, { w: 0.034 });
  addBox(g, VM.dark, 0.036, 0.035, 0.04, 0, 0.115, 0.04);
  addBox(g, VM.dark, 0.03, 0.035, 0.04, 0, 0.11, -0.17);
  // skeleton stock
  addBox(g, VM.metalDark, 0.03, 0.03, 0.24, 0.034, 0.048, 0.25);
  addBox(g, VM.metalDark, 0.03, 0.03, 0.24, -0.034, 0.048, 0.25);
  addBox(g, VM.metalDark, 0.032, 0.13, 0.03, 0.034, -0.015, 0.37);
  addBox(g, VM.metalDark, 0.032, 0.13, 0.03, -0.034, -0.015, 0.37);
  addBox(g, VM.dark, 0.086, 0.15, 0.03, 0, 0.0, 0.385);
  addBox(g, VM.polymer, 0.072, 0.04, 0.15, 0, 0.065, 0.27);
  // straight-ish mag
  addBox(g, VM.metal, 0.05, 0.2, 0.08, 0, -0.155, -0.085, -0.1, 0, 0);
  for (let i = 0; i < 3; i++) addBox(g, VM.steelDark, 0.054, 0.012, 0.084, 0, -0.1 - i * 0.045, -0.08 + i * 0.004, -0.1, 0, 0);
  addBox(g, VM.dark, 0.056, 0.02, 0.088, 0, -0.26, -0.067, -0.1, 0, 0);
  addBox(g, VM.polymer, 0.056, 0.135, 0.068, 0, -0.108, 0.075, 0.3, 0, 0);
  addBox(g, VM.dark, 0.022, 0.012, 0.088, 0, -0.076, -0.01, 0.1, 0, 0);
  addBox(g, VM.dark, 0.016, 0.03, 0.014, 0, -0.004, 0.022, 0.3, 0, 0);
  addBox(g, VM.black, 0.028, 0.008, 0.075, 0.042, 0.044, -0.01);
  addScrew(g, 0.042, 0.012, 0.07, 'x', 0.007);
  addArmTo(g, [0.012, -0.105, 0.1], [0.23, 0.05, -0.08], [0.18, -0.46, 0.36]);
  addArmTo(g, [-0.02, -0.078, -0.32], [0.28, -0.15, 0.35], [-0.19, -0.44, 0.12]);
  return { inner: g, muzzle: new THREE.Vector3(0, 0.034, -0.745), basePos: [0.26, -0.142, -0.59], baseRot: [0.025, -0.09, 0.0], scale: 0.8 };
}

function buildSG553() {
  const m = buildAUG();
  return { inner: m.inner, muzzle: m.muzzle, basePos: [0.26, -0.14, -0.58], baseRot: [0.025, -0.09, 0.0], scale: 0.81 };
}

function buildViewModels() {
  initVMMaterials();
  VM_MODELS = {
    usp: buildUSP(), p250: buildP250(), fiveseven: buildFiveSeven(), deagle: buildDeagle(),
    ump45: buildUMP45(), mp9: buildMP9(), mp5sd: buildMP5SD(), p90: buildP90(),
    famas: buildFAMAS(), m4a1s: buildM4A1S(), m4a4: buildM4A4(), aug: buildAUG(),
    ssg08: buildSSG08(), awp: buildAWP(), mag7: buildMag7(),
    glock: buildGlock(), mac10: buildMAC10(), ak47: buildAK47(), galil: buildGalil(), sg553: buildSG553(),
    knife: buildKnife(),
    he: buildNadeModel('he'), flash: buildNadeModel('flash'), smoke: buildNadeModel('smoke')
  };
  for (const id in VM_MODELS) {
    const m = VM_MODELS[id];
    const outer = new THREE.Group();
    outer.add(m.inner);
    m.outer = outer;
    m.base = new THREE.Vector3(m.basePos[0], m.basePos[1], m.basePos[2]);
    m.baseRot = new THREE.Euler(m.baseRot[0], m.baseRot[1], m.baseRot[2]);
    outer.position.copy(m.base);
    outer.rotation.copy(m.baseRot);
    outer.scale.setScalar(m.scale || 1);
    outer.visible = false;
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), VM.flash);
    fm.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -0.05));
    fm.visible = false; fm.renderOrder = 5;
    m.inner.add(fm); m.flashMesh = fm;
    const fs = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.34), VM.flashSide);
    fs.position.copy(m.muzzle).add(new THREE.Vector3(0, 0, -0.08));
    fs.rotation.y = Math.PI / 2; fs.visible = false;
    m.inner.add(fs); m.flashSide = fs;
    vmScene.add(outer);
  }
}

const BOT_BAKE_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0.2 });

// Merge all opaque coloured meshes under a group into a single vertex-coloured mesh.
// Keeps draw calls low for dozens of detailed bot parts without losing visual detail.
function collapseGroup(root) {
  const jobs = [];
  const visit = (node, parentMat) => {
    node.updateMatrix();
    const mat = new THREE.Matrix4().multiplyMatrices(parentMat, node.matrix);
    if (node.isMesh) {
      const m = node.material;
      if (m && m.color && !m.transparent && !node.userData.skipMerge) jobs.push({ mesh: node, mat, color: m.color });
      return;
    }
    for (const ch of node.children) visit(ch, mat);
  };
  for (const ch of root.children.slice()) visit(ch, new THREE.Matrix4());
  if (!jobs.length) return;
  const pos = [], nor = [], col = [];
  for (const job of jobs) {
    const src = job.mesh.geometry;
    const g = src.index ? src.toNonIndexed() : src.clone();
    g.applyMatrix4(job.mat);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    const c = job.color;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]);
      nor.push(n[i], n[i + 1], n[i + 2]);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
    if (job.mesh.parent) job.mesh.parent.remove(job.mesh);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(geo, BOT_BAKE_MAT);
  mesh.castShadow = true; mesh.receiveShadow = false;
  root.add(mesh);
}

/* ============================================================
   WORLD GUNS (bots)
   ============================================================ */
function createWorldGun(id) {
  const g = new THREE.Group();
  const dark = VM.dark, poly = VM.polymer, polyL = VM.polymerLight, steel = VM.steelDark, wood = VM.wood, woodD = VM.woodDark;
  let muzzleZ = -0.5, muzzleY = 0.03;
  const isPistol = ['usp', 'p250', 'fiveseven', 'deagle', 'glock'].includes(id);
  const isSmg = ['mp9', 'mac10', 'ump45', 'mp5sd', 'p90'].includes(id);
  const isSniper = ['awp', 'ssg08'].includes(id);
  if (id === 'knife') {
    addBox(g, dark, 0.032, 0.042, 0.16, 0, 0, 0.02);
    addBox(g, steel, 0.03, 0.09, 0.02, 0, 0, -0.065);
    addBox(g, VM.blade, 0.012, 0.056, 0.28, 0, 0.012, -0.2);
    addBox(g, VM.steel, 0.011, 0.02, 0.07, 0, 0.036, -0.29);
    muzzleZ = -0.3;
  } else if (isPistol) {
    if (id === 'deagle') {
      addBox(g, steel, 0.05, 0.075, 0.29, 0, 0.035, -0.06);
      addBox(g, dark, 0.042, 0.05, 0.2, 0, 0.06, -0.09);
      addBox(g, VM.steel, 0.045, 0.065, 0.1, 0, 0.03, -0.25);
      addBox(g, VM.black, 0.026, 0.02, 0.05, 0, 0.03, -0.31);
      addBox(g, poly, 0.044, 0.15, 0.062, 0, -0.06, 0.03, 0.2, 0, 0);
      addBox(g, woodD, 0.05, 0.09, 0.068, 0, -0.065, 0.035, 0.2, 0, 0);
      muzzleZ = -0.34;
    } else {
      const long = id === 'fiveseven';
      const supp = id === 'usp';
      addBox(g, id === 'glock' ? poly : steel, id === 'glock' ? 0.045 : 0.042, id === 'glock' ? 0.072 : 0.066, long ? 0.27 : 0.22, 0, 0.03, -0.06);
      addBox(g, dark, 0.038, 0.026, 0.2, 0, 0.07, -0.07);
      addBox(g, poly, 0.04, 0.14, 0.06, 0, -0.06, 0.03, 0.2, 0, 0);
      if (supp) addSuppressor(g, 0, 0.03, -0.24, 0.026, 0.16, VM.steelDark);
      else addCyl(g, steel, 0.016, 0.016, 0.02, 0, 0.03, long ? -0.2 : -0.175, Math.PI / 2, 0, 0, 8);
      if (id === 'fiveseven') { addBox(g, poly, 0.042, 0.15, 0.062, 0, -0.065, 0.035, 0.2, 0, 0); addBox(g, dark, 0.044, 0.024, 0.07, 0, -0.145, 0.05, 0.2, 0, 0); }
      muzzleZ = supp ? -0.34 : (long ? -0.21 : -0.19);
    }
  } else if (isSmg) {
    if (id === 'p90') {
      addBox(g, poly, 0.09, 0.12, 0.44, 0, 0.0, -0.08);
      addBox(g, VM.magTint, 0.072, 0.036, 0.34, 0, 0.085, -0.08);
      addBox(g, dark, 0.052, 0.06, 0.08, 0, 0.018, -0.36);
      addBox(g, poly, 0.052, 0.11, 0.065, 0, -0.095, 0.09, 0.2, 0, 0);
      addTorus(g, dark, 0.04, 0.008, 0, 0.155, -0.16, 0, 0, 0, 14);
      addBox(g, dark, 0.06, 0.03, 0.1, 0, 0.1, -0.04);
      muzzleZ = -0.36;
    } else if (id === 'mp5sd') {
      addBox(g, VM.metalDark, 0.062, 0.08, 0.36, 0, 0.02, -0.06);
      addSuppressor(g, 0, 0.035, -0.34, 0.036, 0.24, steel);
      addBox(g, poly, 0.07, 0.07, 0.19, 0, 0.0, -0.19);
      addBox(g, dark, 0.044, 0.11, 0.066, 0, -0.09, 0.03, 0.1, 0, 0);
      addBox(g, dark, 0.044, 0.1, 0.062, 0, -0.18, 0.052, -0.25, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.06, 0, -0.09, 0.1, 0.25, 0, 0);
      addBox(g, poly, 0.06, 0.11, 0.19, 0, -0.01, 0.28);
      addBox(g, dark, 0.068, 0.13, 0.025, 0, -0.012, 0.385);
      addCyl(g, dark, 0.025, 0.025, 0.02, 0, 0.1, -0.11, 0, 0, 0, 10);
      muzzleZ = -0.49;
    } else if (id === 'ump45') {
      addBox(g, poly, 0.068, 0.11, 0.34, 0, 0.02, -0.07);
      addBox(g, polyL, 0.058, 0.06, 0.2, 0, -0.005, -0.25);
      addBox(g, dark, 0.05, 0.22, 0.066, 0, -0.15, 0.02, 0.1, 0, 0);
      addBox(g, poly, 0.05, 0.12, 0.06, 0, -0.09, 0.09, 0.2, 0, 0);
      addBox(g, poly, 0.046, 0.04, 0.25, 0, 0.035, 0.25);
      addBox(g, poly, 0.064, 0.11, 0.025, 0, 0.0, 0.375);
      addCyl(g, steel, 0.017, 0.017, 0.07, 0, 0.03, -0.275, Math.PI / 2, 0, 0, 8);
      muzzleZ = -0.31;
    } else if (id === 'mac10') {
      addBox(g, dark, 0.068, 0.1, 0.26, 0, 0.02, -0.04);
      addBox(g, poly, 0.056, 0.19, 0.064, 0, -0.13, 0.02, 0.08, 0, 0);
      addCyl(g, steel, 0.02, 0.02, 0.07, 0, 0.03, -0.2, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.05, 0.02, 0.2, 0, 0.045, 0.16);
      addBox(g, poly, 0.052, 0.14, 0.025, 0, -0.02, 0.255);
      muzzleZ = -0.24;
    } else {
      addBox(g, poly, 0.065, 0.095, 0.36, 0, 0.03, -0.06);
      addBox(g, dark, 0.05, 0.03, 0.26, 0, 0.09, -0.08);
      addCyl(g, steel, 0.018, 0.018, 0.09, 0, 0.04, -0.29, Math.PI / 2, 0, 0, 8);
      addBox(g, steel, 0.045, 0.19, 0.06, 0, -0.13, 0.02, 0.12, 0, 0);
      addBox(g, poly, 0.05, 0.12, 0.055, 0, -0.09, 0.09, 0.15, 0, 0);
      addBox(g, poly, 0.06, 0.09, 0.04, 0, 0.0, 0.19);
      addBox(g, dark, 0.044, 0.028, 0.08, 0, 0.115, -0.06);
      muzzleZ = -0.34;
    }
  } else if (id === 'mag7') {
    addBox(g, VM.metalDark, 0.074, 0.1, 0.28, 0, 0.02, -0.05);
    addCyl(g, steel, 0.027, 0.027, 0.34, 0, 0.045, -0.36, Math.PI / 2, 0, 0, 10);
    addCyl(g, VM.metal, 0.021, 0.021, 0.32, 0, -0.005, -0.35, Math.PI / 2, 0, 0, 10);
    addBox(g, VM.tanDark, 0.068, 0.066, 0.15, 0, -0.005, -0.24);
    addBox(g, poly, 0.05, 0.12, 0.06, 0, -0.09, 0.07, 0.25, 0, 0);
    addBox(g, poly, 0.058, 0.11, 0.17, 0, -0.015, 0.19);
    addBox(g, dark, 0.066, 0.13, 0.025, 0, -0.02, 0.285);
    muzzleZ = -0.54;
  } else if (isSniper) {
    const slim = id === 'ssg08';
    addBox(g, slim ? VM.oliveDark : VM.olive, slim ? 0.058 : 0.07, slim ? 0.085 : 0.105, slim ? 0.52 : 0.62, 0, 0.01, -0.1);
    addBox(g, slim ? VM.oliveDark : VM.olive, slim ? 0.058 : 0.068, slim ? 0.11 : 0.14, 0.3, 0, -0.015, 0.32);
    addBox(g, dark, slim ? 0.062 : 0.072, slim ? 0.12 : 0.15, 0.028, 0, -0.02, 0.48);
    addCyl(g, steel, slim ? 0.014 : 0.018, slim ? 0.015 : 0.019, slim ? 0.48 : 0.56, 0, 0.03, slim ? -0.62 : -0.72, Math.PI / 2, 0, 0, 10);
    addCyl(g, dark, slim ? 0.024 : 0.028, slim ? 0.024 : 0.028, 0.08, 0, 0.03, slim ? -0.88 : -1.02, Math.PI / 2, 0, 0, 10);
    addCyl(g, dark, slim ? 0.032 : 0.04, slim ? 0.032 : 0.04, slim ? 0.28 : 0.34, 0, 0.125, -0.1, Math.PI / 2, 0, 0, 12);
    addCyl(g, dark, slim ? 0.044 : 0.052, slim ? 0.034 : 0.042, 0.075, 0, 0.125, slim ? -0.27 : -0.31, Math.PI / 2, 0, 0, 12);
    addBox(g, dark, 0.024, 0.05, 0.03, 0, 0.085, -0.18);
    addBox(g, dark, 0.024, 0.05, 0.03, 0, 0.085, 0.01);
    addCyl(g, VM.steel, 0.01, 0.01, 0.085, 0.055, 0.025, 0.06, 0, 0, Math.PI / 2.5, 8);
    addBox(g, dark, slim ? 0.048 : 0.054, 0.09, 0.1, 0, -0.09, 0.0);
    addBox(g, poly, 0.045, 0.11, 0.055, 0, -0.09, 0.075, 0.25, 0, 0);
    muzzleZ = slim ? -0.93 : -1.08;
  } else {
    const isAK = id === 'ak47' || id === 'galil';
    const isFamas = id === 'famas';
    const isAug = id === 'aug';
    const isM4S = id === 'm4a1s';
    if (isFamas) {
      addBox(g, VM.olive, 0.066, 0.125, 0.54, 0, 0.02, -0.05);
      addBox(g, VM.tanDark, 0.058, 0.09, 0.19, 0, 0.015, -0.36);
      addBox(g, dark, 0.036, 0.03, 0.34, 0, 0.11, -0.1);
      addBox(g, dark, 0.04, 0.06, 0.04, 0, 0.085, 0.03);
      addBox(g, dark, 0.04, 0.06, 0.04, 0, 0.085, -0.24);
      addCyl(g, steel, 0.016, 0.016, 0.22, 0, 0.035, -0.52, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.024, 0.024, 0.075, 0, 0.035, -0.64, Math.PI / 2, 0, 0, 8);
      addBox(g, dark, 0.044, 0.18, 0.068, 0, -0.13, 0.12, 0.1, 0, 0);
      addBox(g, poly, 0.046, 0.11, 0.055, 0, -0.09, 0.02, 0.25, 0, 0);
      addBox(g, dark, 0.068, 0.135, 0.028, 0, 0.0, 0.29);
      muzzleZ = -0.69;
    } else if (isAug) {
      addBox(g, VM.olive, 0.07, 0.13, 0.54, 0, 0.02, -0.05);
      addBox(g, VM.oliveDark, 0.074, 0.05, 0.46, 0, -0.045, -0.04);
      addCyl(g, dark, 0.036, 0.036, 0.24, 0, 0.135, -0.07, Math.PI / 2, 0, 0, 10);
      addCyl(g, steel, 0.016, 0.016, 0.22, 0, 0.035, -0.46, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.024, 0.024, 0.08, 0, 0.035, -0.58, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.038, 0.1, 0.045, 0, -0.09, -0.27);
      addBox(g, dark, 0.044, 0.18, 0.068, 0, -0.13, 0.12, 0.1, 0, 0);
      addBox(g, poly, 0.046, 0.11, 0.055, 0, -0.09, 0.02, 0.25, 0, 0);
      addBox(g, VM.olive, 0.07, 0.13, 0.24, 0, 0.03, 0.22);
      addBox(g, dark, 0.076, 0.15, 0.028, 0, 0.02, 0.35);
      muzzleZ = -0.62;
    } else if (isAK) {
      addBox(g, steel, 0.062, 0.095, 0.42, 0, 0.025, -0.08);
      addBox(g, id === 'ak47' ? wood : woodD, 0.06, 0.085, 0.22, 0, 0.012, -0.38);
      addBox(g, id === 'ak47' ? wood : woodD, 0.056, 0.11, 0.22, 0, -0.015, 0.23);
      addCyl(g, steel, 0.017, 0.017, 0.3, 0, 0.035, -0.61, Math.PI / 2, 0, 0, 8);
      addCyl(g, dark, 0.023, 0.023, 0.06, 0, 0.035, -0.78, Math.PI / 2, 0, 0, 8);
      addBox(g, dark, 0.036, 0.03, 0.06, 0, 0.09, 0.02);
      addBox(g, dark, 0.02, 0.055, 0.025, 0, 0.11, -0.42);
      addBox(g, steel, 0.044, 0.19, 0.07, 0, -0.12, -0.1, -0.35, 0, 0);
      addBox(g, steel, 0.044, 0.13, 0.066, 0, -0.2, 0.02, -0.55, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.055, 0, -0.085, 0.075, 0.25, 0, 0);
      if (id === 'galil') { addBox(g, steel, 0.046, 0.014, 0.26, 0, 0.085, -0.12); addBox(g, dark, 0.05, 0.03, 0.03, 0, 0.1, -0.25); }
      muzzleZ = -0.82;
    } else {
      addBox(g, isM4S ? VM.metalDark : VM.metal, 0.064, 0.095, 0.3, 0, 0.025, -0.05);
      addBox(g, poly, 0.066, 0.078, 0.26, 0, 0.022, -0.31);
      addBox(g, dark, 0.056, 0.02, 0.24, 0, 0.068, -0.31);
      if (!isM4S) {
        addBox(g, dark, 0.036, 0.03, 0.28, 0, 0.115, -0.07);
        addBox(g, dark, 0.042, 0.055, 0.045, 0, 0.085, 0.02);
        addBox(g, dark, 0.042, 0.055, 0.04, 0, 0.085, -0.19);
      } else {
        addBox(g, dark, 0.03, 0.02, 0.24, 0, 0.105, -0.07);
        addBox(g, dark, 0.034, 0.04, 0.03, 0, 0.12, -0.19);
      }
      addCyl(g, steel, 0.016, 0.016, 0.2, 0, 0.035, -0.52, Math.PI / 2, 0, 0, 8);
      if (isM4S) addSuppressor(g, 0, 0.035, -0.75, 0.03, 0.24, steel);
      else addCyl(g, dark, 0.024, 0.022, 0.075, 0, 0.035, -0.66, Math.PI / 2, 0, 0, 8);
      addBox(g, poly, 0.058, 0.105, 0.19, 0, -0.005, 0.29);
      addBox(g, dark, 0.064, 0.125, 0.028, 0, -0.01, 0.385);
      addBox(g, poly, 0.052, 0.045, 0.16, 0, 0.045, 0.28);
      addBox(g, steel, isM4S ? 0.042 : 0.046, isM4S ? 0.15 : 0.18, 0.07, 0, -0.125, -0.09, -0.12, 0, 0);
      addBox(g, poly, 0.044, 0.12, 0.055, 0, -0.085, 0.075, 0.28, 0, 0);
      muzzleZ = isM4S ? -0.89 : -0.7;
    }
  }
  return { group: g, muzzle: new THREE.Vector3(0, muzzleY, muzzleZ) };
}

/* ============================================================
   BOT HUMANOIDS
   ============================================================ */
function createBotMesh(team, weaponId, variant = 0) {
  const C = (BOT_PALETTES[team] && BOT_PALETTES[team][variant % BOT_PALETTES[team].length]) || BOT_COLORS[team];
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  root.add(tilt);
  const body = new THREE.Group();
  const matPrimary = new THREE.MeshStandardMaterial({ color: C.primary, roughness: 0.86 });
  const matSecondary = new THREE.MeshStandardMaterial({ color: C.secondary, roughness: 0.88 });
  const matAccent = new THREE.MeshStandardMaterial({ color: C.accent, roughness: 0.7 });
  const matSkin = new THREE.MeshStandardMaterial({ color: C.skin, roughness: 0.8 });
  const matGear = new THREE.MeshStandardMaterial({ color: C.gear, roughness: 0.8 });
  const matGearDark = new THREE.MeshStandardMaterial({ color: 0x2b2f2c, roughness: 0.85 });
  const matBoot = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.9 });
  const matSole = new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.95 });
  const matDark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8 });
  const matPad = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.75 });
  const matMetal = new THREE.MeshStandardMaterial({ color: 0x7a8288, roughness: 0.4, metalness: 0.5 });
  const matCloth = new THREE.MeshStandardMaterial({ color: C.primary, roughness: 0.92 });

  // ---- legs ----
  const legL = new THREE.Group(); legL.position.set(-0.15, 0.9, 0);
  const legR = new THREE.Group(); legR.position.set(0.15, 0.9, 0);
  for (const [leg, side] of [[legL, -1], [legR, 1]]) {
    addBox(leg, matSecondary, 0.2, 0.44, 0.24, 0, -0.22, 0);
    addBox(leg, matPrimary, 0.185, 0.4, 0.22, 0, -0.62, 0);
    addBox(leg, matPad, 0.2, 0.13, 0.08, 0, -0.44, -0.13);
    addBox(leg, matPad, 0.16, 0.025, 0.05, 0, -0.4, -0.175);
    addBox(leg, matDark, 0.19, 0.11, 0.24, 0, -0.83, 0.01);
    addBox(leg, matSole, 0.2, 0.045, 0.34, 0, -0.885, -0.05);
    addBox(leg, matBoot, 0.2, 0.14, 0.33, 0, -0.805, -0.05);
    addBox(leg, matBoot, 0.17, 0.05, 0.09, 0, -0.755, -0.175);
    addBox(leg, matSecondary, 0.07, 0.13, 0.2, side * 0.11, -0.27, 0.0);
  }
  if (team === CT) {
    addBox(legR, matDark, 0.07, 0.18, 0.1, 0.14, -0.2, -0.01);
    addBox(legR, matPad, 0.075, 0.035, 0.21, 0.05, -0.1, 0.01);
    addBox(legR, matPad, 0.075, 0.03, 0.21, 0.05, -0.28, 0.01);
  } else {
    addBox(legL, matGear, 0.07, 0.16, 0.17, -0.1, -0.28, 0.03);
    addBox(legL, matDark, 0.075, 0.03, 0.2, -0.08, -0.2, 0.02);
  }
  collapseGroup(legL); collapseGroup(legR);
  tilt.add(legL); tilt.add(legR);

  // ---- hips / belt ----
  addBox(body, matSecondary, 0.48, 0.2, 0.29, 0, 0.9, 0);
  addBox(body, matDark, 0.52, 0.085, 0.32, 0, 0.98, 0);
  addBox(body, matMetal, 0.075, 0.06, 0.025, 0, 0.98, -0.168);
  addBox(body, matGear, 0.11, 0.15, 0.09, 0.21, 0.95, 0.08, 0, 0.2, 0);
  addBox(body, matGear, 0.1, 0.13, 0.08, -0.22, 0.96, 0.04, 0, -0.15, 0);
  addBox(body, matDark, 0.16, 0.15, 0.07, 0, 0.95, 0.16);

  // ---- torso ----
  addBox(body, matPrimary, 0.5, 0.44, 0.28, 0, 1.25, 0);
  addBox(body, matSecondary, 0.53, 0.32, 0.33, 0, 1.28, -0.012);
  addBox(body, matGearDark, 0.4, 0.19, 0.345, 0, 1.27, -0.02);
  for (let i = 0; i < 3; i++) {
    addBox(body, matGear, 0.115, 0.15, 0.075, -0.145 + i * 0.145, 1.08, -0.2);
    addBox(body, matGearDark, 0.12, 0.032, 0.08, -0.145 + i * 0.145, 1.155, -0.2);
  }
  addBox(body, matGear, 0.15, 0.1, 0.05, 0.17, 1.36, -0.185, 0.1, 0, 0);
  addBox(body, matDark, 0.04, 0.09, 0.04, 0.19, 1.45, -0.16);
  addBox(body, matMetal, 0.015, 0.24, 0.015, 0.2, 1.58, 0.25, 0, 0, 0.08);
  addBox(body, matGear, 0.07, 0.36, 0.3, -0.16, 1.38, 0.02, 0.12, 0, 0);
  addBox(body, matGear, 0.07, 0.36, 0.3, 0.16, 1.38, 0.02, 0.12, 0, 0);
  addBox(body, matPrimary, 0.64, 0.14, 0.25, 0, 1.46, 0);
  addSphere(body, matGear, 0.105, -0.33, 1.45, 0, 1.15, 0.8, 1.25, 10);
  addSphere(body, matGear, 0.105, 0.33, 1.45, 0, 1.15, 0.8, 1.25, 10);
  addBox(body, matAccent, 0.19, 0.05, 0.3, team === CT ? -0.33 : 0.33, 1.46, 0);
  addCyl(body, matSecondary, 0.095, 0.11, 0.08, 0, 1.52, 0, 0, 0, 0, 10);
  addBox(body, matGear, 0.36, 0.38, 0.16, 0, 1.23, 0.22);
  addBox(body, matGearDark, 0.3, 0.1, 0.17, 0, 1.1, 0.23);
  addBox(body, matAccent, 0.31, 0.045, 0.18, 0, 1.36, 0.225);
  addBox(body, matGear, 0.26, 0.09, 0.08, 0, 1.46, 0.23);
  if (team === TT) addCyl(body, matGear, 0.085, 0.085, 0.34, 0, 1.53, 0.2, 0, 0, Math.PI / 2, 10);
  else addCyl(body, matDark, 0.05, 0.05, 0.32, 0, 1.26, 0.31, 0, 0, Math.PI / 2, 10);
  addBox(body, matSecondary, 0.2, 0.14, 0.06, 0, 1.14, 0.33);

  // ---- head ----
  const head = new THREE.Group(); head.position.set(0, 1.66, 0);
  addCyl(head, matSkin, 0.07, 0.082, 0.1, 0, -0.12, 0, 0, 0, 0, 10);
  addTorus(head, matCloth, 0.085, 0.032, 0, -0.1, 0, Math.PI / 2, 0, 0, 14);
  addSphere(head, matSkin, 0.152, 0, 0.0, 0, 1, 1.08, 1, 14);
  addBox(head, matSkin, 0.042, 0.055, 0.045, 0, -0.015, -0.15, 0.15, 0, 0);
  addSphere(head, matSkin, 0.035, -0.15, 0.0, 0.01, 0.5, 1, 0.8, 8);
  addSphere(head, matSkin, 0.035, 0.15, 0.0, 0.01, 0.5, 1, 0.8, 8);
  if (team === CT) {
    addSphere(head, matGear, 0.175, 0, 0.055, 0.01, 1.02, 0.8, 1.05, 14);
    addTorus(head, matGearDark, 0.165, 0.022, 0, 0.05, 0.01, Math.PI / 2, 0, 0, 16);
    addBox(head, matGearDark, 0.04, 0.03, 0.2, -0.17, 0.075, 0.0);
    addBox(head, matGearDark, 0.04, 0.03, 0.2, 0.17, 0.075, 0.0);
    addBox(head, matGearDark, 0.06, 0.045, 0.04, 0, 0.15, -0.14);
    addBox(head, matDark, 0.05, 0.06, 0.03, 0, 0.18, -0.1, 0.4, 0, 0);
    addSphere(head, matDark, 0.15, 0, -0.055, 0.008, 0.98, 0.62, 0.98, 12);
    addBox(head, matPad, 0.27, 0.07, 0.07, 0, 0.035, -0.125);
    addBox(head, matDark, 0.24, 0.05, 0.02, 0, 0.035, -0.166);
    addBox(head, VM.lens, 0.095, 0.036, 0.01, -0.062, 0.035, -0.178);
    addBox(head, VM.lens, 0.095, 0.036, 0.01, 0.062, 0.035, -0.178);
    addBox(head, matDark, 0.285, 0.024, 0.05, 0, 0.035, 0.0);
    if (variant % 2 === 1) {
      addBox(head, matGearDark, 0.03, 0.07, 0.06, -0.16, 0.0, -0.02);
      addCyl(head, matMetal, 0.008, 0.008, 0.12, -0.19, -0.05, -0.11, 0.7, 0, 0.3, 6);
    }
  } else {
    addSphere(head, matSecondary, 0.165, 0, 0.045, 0.016, 1.02, 0.84, 1.02, 14);
    addTorus(head, matAccent, 0.16, 0.03, 0, 0.075, 0.01, Math.PI / 2, 0, 0, 16);
    addBox(head, matAccent, 0.06, 0.07, 0.035, 0.145, 0.03, 0.02, 0.2, 0, 0.1);
    addSphere(head, matSecondary, 0.154, 0, -0.06, 0.006, 1.0, 0.64, 1.0, 12);
    addBox(head, matDark, 0.22, 0.05, 0.05, 0, 0.0, -0.135);
    addBox(head, VM.lens, 0.075, 0.03, 0.012, -0.055, 0.0, -0.162);
    addBox(head, VM.lens, 0.075, 0.03, 0.012, 0.055, 0.0, -0.162);
    addBox(head, matDark, 0.025, 0.028, 0.02, 0, 0.0, -0.168);
    if (variant === 2) {
      addCyl(head, matGear, 0.175, 0.16, 0.035, 0, 0.12, 0.0, 0, 0, 0, 14);
      addBox(head, matGear, 0.09, 0.08, 0.12, -0.12, 0.08, 0.02, 0, 0, 0.4);
    }
    if (variant % 2 === 1) addCyl(head, matDark, 0.03, 0.036, 0.09, 0.17, -0.06, -0.03, 0, 0, 0.15, 8);
  }
  body.add(head);

  collapseGroup(body);
  tilt.add(body);

  // ---- arms ----
  const makeArm = (side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.355, 1.42, 0);
    addBox(arm, matPrimary, 0.155, 0.33, 0.18, 0, -0.165, 0);
    addSphere(arm, matGear, 0.102, 0, -0.33, 0, 1.05, 0.85, 1.15, 10);
    const fore = new THREE.Group();
    fore.position.set(0, -0.34, 0);
    addBox(fore, matPrimary, 0.135, 0.31, 0.155, 0, -0.155, 0);
    addBox(fore, matPad, 0.142, 0.055, 0.162, 0, -0.06, 0);
    addBox(fore, matSecondary, 0.14, 0.1, 0.16, 0, -0.31, 0);
    addBox(fore, matDark, 0.11, 0.1, 0.12, 0, -0.39, -0.01);
    for (let i = 0; i < 3; i++) addBox(fore, matPad, 0.026, 0.06, 0.04, -0.03 + i * 0.03, -0.42, -0.065, 0.35, 0, 0);
    arm.add(fore);
    if (side < 0) addBox(arm, matAccent, 0.162, 0.06, 0.188, 0, -0.14, 0);
    return arm;
  };
  const armL = makeArm(-1), armR = makeArm(1);
  collapseGroup(armL); collapseGroup(armR);
  armR.rotation.set(-1.12, 0.08, 0.2);
  armL.rotation.set(-1.28, -0.1, -0.5);
  tilt.add(armL); tilt.add(armR);

  // ---- weapon ----
  const isPistol = ['usp', 'p250', 'fiveseven', 'deagle', 'glock'].includes(weaponId);
  const gun = createWorldGun(weaponId);
  gun.group.position.set(0.19, 1.29, -0.34);
  tilt.add(gun.group);
  addBox(gun.group, matPad, 0.085, 0.095, 0.11, 0.005, -0.09, 0.075, 0.28, 0, 0);
  addBox(gun.group, matPad, 0.085, 0.085, 0.11, -0.005, -0.06, isPistol ? 0.02 : -0.26, 0.1, 0, 0.5);
  if (!isPistol) addBox(gun.group, matAccent, 0.06, 0.03, 0.07, -0.005, 0.0, -0.26, 0, 0, 0);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flare, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd58a }));
  flash.position.copy(gun.muzzle).add(new THREE.Vector3(0, 0, -0.05));
  flash.scale.set(0.7, 0.7, 0.7);
  flash.visible = false;
  gun.group.add(flash);
  collapseGroup(gun.group);
  const pack = new THREE.Group();
  addBox(pack, matDark, 0.29, 0.2, 0.1, 0, 0, 0);
  addBox(pack, matGear, 0.19, 0.08, 0.035, -0.02, 0.02, 0.06);
  addBox(pack, matGearDark, 0.08, 0.05, 0.02, 0.085, -0.055, 0.06);
  const led = addBox(pack, new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 2 }), 0.04, 0.04, 0.03, 0.09, 0.06, 0.06);
  addCyl(pack, matAccent, 0.012, 0.012, 0.24, -0.03, 0.08, -0.01, 0, 0, Math.PI / 2, 6);
  addCyl(pack, matMetal, 0.012, 0.012, 0.22, 0.03, 0.075, 0.0, 0, 0, Math.PI / 2, 6);
  led.userData.skipMerge = true;
  collapseGroup(pack);
  pack.position.set(0, 1.22, 0.37);
  pack.visible = false;
  tilt.add(pack);

  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return { root, tilt, legL, legR, armL, armR, head, gun: gun.group, muzzle: gun.muzzle, flash, pack, led, materials: { matPrimary, matSecondary, matAccent }, armLBase: { x: -1.28, y: -0.1, z: -0.5 }, armRBase: { x: -1.12, y: 0.08, z: 0.2 } };
}

/* ---------- bomb prop ---------- */
function createBombMesh() {
  const g = new THREE.Group();
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x2a2c2a, roughness: 0.8 }), 0.36, 0.11, 0.25, 0, 0.055, 0);
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x1b1e1c, roughness: 0.7 }), 0.22, 0.02, 0.17, -0.04, 0.12, 0);
  addBox(g, new THREE.MeshStandardMaterial({ color: 0xb8a15e, roughness: 0.6 }), 0.09, 0.015, 0.06, 0.07, 0.12, 0.045);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) addBox(g, new THREE.MeshStandardMaterial({ color: 0x6b6f6a, roughness: 0.6 }), 0.018, 0.008, 0.02, 0.045 + i * 0.026, 0.133, 0.03 + j * 0.028);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff2a1a, emissiveIntensity: 2.4 });
  const led = addBox(g, ledMat, 0.035, 0.025, 0.035, 0.115, 0.125, -0.06);
  const wireMat = new THREE.MeshStandardMaterial({ color: 0xb8482f, roughness: 0.7 });
  addCyl(g, wireMat, 0.008, 0.008, 0.24, -0.02, 0.125, -0.09, 0, 0, Math.PI / 2, 6);
  addCyl(g, new THREE.MeshStandardMaterial({ color: 0xc7a63d, roughness: 0.7 }), 0.008, 0.008, 0.2, -0.03, 0.125, 0.08, 0, 0, Math.PI / 2, 6);
  addCyl(g, new THREE.MeshStandardMaterial({ color: 0x3d7fa0, roughness: 0.7 }), 0.007, 0.007, 0.22, -0.01, 0.135, 0.0, 0, 0.3, Math.PI / 2, 6);
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x9a8d74, roughness: 0.8 }), 0.38, 0.012, 0.05, 0, 0.115, -0.09);
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x3a3c38, roughness: 0.8 }), 0.39, 0.025, 0.03, 0, 0.06, 0.095);
  addBox(g, new THREE.MeshStandardMaterial({ color: 0x3a3c38, roughness: 0.8 }), 0.39, 0.025, 0.03, 0, 0.06, -0.095);
  const glowMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xff3b22, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const glow = new THREE.Sprite(glowMat);
  glow.position.set(0.115, 0.13, -0.06); glow.scale.set(0.55, 0.55, 1);
  g.add(glow);
  g.userData.led = led; g.userData.ledMat = ledMat; g.userData.ledGlow = glow; g.userData.glowMat = glowMat;
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  g.scale.setScalar(1.35);
  return g;
}

/* ---------- palm tree ---------- */
function createPalm(x, z, height = 9.5, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  let prev = new THREE.Vector3(0, 0, 0);
  const segs = 7, leanX = rand(-0.6, 0.6) * scale, leanZ = rand(-0.5, 0.5) * scale;
  const trunkMerger = new MeshMerger();
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const p = new THREE.Vector3(leanX * t * t, height * t, leanZ * t * t);
    const dir = p.clone().sub(prev); const len = dir.length();
    const cgeo = new THREE.CylinderGeometry(0.16 * scale * (1 - t * 0.45), 0.25 * scale * (1 - (t - 1 / segs) * 0.42), len, 7);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mat4 = new THREE.Matrix4().compose(prev.clone().addScaledVector(dir, 0.5), q, new THREE.Vector3(1, 1, 1));
    trunkMerger.add(cgeo, MAT.palmTrunk, mat4); cgeo.dispose();
    if (i < segs) {
      const tgeo = new THREE.TorusGeometry(0.2 * scale * (1 - t * 0.5), 0.035 * scale, 6, 10);
      const tm = new THREE.Matrix4().compose(p.clone(), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1));
      trunkMerger.add(tgeo, MAT.palmTrunk, tm); tgeo.dispose();
    }
    prev = p;
  }
  trunkMerger.build(g, true, false);
  const positions = [], colors = [], indices = [];
  const frondCount = 11;
  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2 + rand(-0.2, 0.2);
    const len = (2.7 + rand(0.8)) * scale;
    const lift = 0.7 + rand(0.55);
    const droop = 1.9 + rand(0.7);
    const segN = 8, base = positions.length / 3;
    const dirX = Math.cos(ang), dirZ = Math.sin(ang);
    const sideX = -dirZ, sideZ = dirX;
    const shade = 0.74 + rand(0.3);
    for (let s = 0; s <= segN; s++) {
      const t = s / segN;
      const rr = len * t;
      const yy = prev.y + lift * t - droop * t * t;
      const w = (0.54 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.08)) + 0.04) * scale * (1 - t * 0.35);
      const cx = prev.x + dirX * rr, cz = prev.z + dirZ * rr;
      positions.push(cx + sideX * w, yy, cz + sideZ * w);
      positions.push(cx - sideX * w, yy, cz - sideZ * w);
      const r = 0.3 * shade, gg = 0.47 * shade, b = 0.22 * shade;
      colors.push(r, gg, b, r, gg, b);
      if (s < segN) { const a = base + s * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices); geo.computeVertexNormals();
  const leaves = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
  leaves.castShadow = true; g.add(leaves);
  return g;
}

/* ============================================================
   WORLD PROPS (market stall, fountain, barrels, lanterns)
   ============================================================ */
function createMarketStall(alongZ, variant = 0) {
  const g = new THREE.Group();
  const W = alongZ ? 1.86 : 3.72, D = alongZ ? 3.72 : 1.86;
  const woodA = new THREE.MeshStandardMaterial({ color: 0x8a6038, roughness: 0.85 });
  const woodB = new THREE.MeshStandardMaterial({ color: 0x6b4526, roughness: 0.88 });
  const cloth = new THREE.MeshStandardMaterial({ color: variant ? 0x8f3a2a : 0x2c6f76, roughness: 0.9, side: THREE.DoubleSide });
  const clothL = new THREE.MeshStandardMaterial({ color: 0xe2cfa8, roughness: 0.9, side: THREE.DoubleSide });
  const hx = W / 2 - 0.1, hz = D / 2 - 0.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(g, woodB, 0.1, 0.92, 0.1, sx * hx, 0.46, sz * hz);
  addBox(g, woodA, W, 0.09, D, 0, 0.96, 0);
  addBox(g, woodB, W - 0.12, 0.74, 0.045, 0, 0.52, -hz);
  addBox(g, woodB, W - 0.12, 0.74, 0.045, 0, 0.52, hz);
  addBox(g, woodB, 0.045, 0.74, D - 0.12, hx, 0.52, 0);
  addBox(g, woodB, 0.045, 0.74, D - 0.12, -hx, 0.52, 0);
  for (let i = 0; i < 5; i++) {
    if (alongZ) addBox(g, woodA, W * 0.025, 0.7, 0.03, -hx + 0.02, 0.52, -hz + 0.35 + i * 0.68);
    else addBox(g, woodA, 0.03, 0.7, D * 0.025, -hx + 0.35 + i * 0.68, 0.52, -hz - 0.01);
  }
  addBox(g, woodB, W - 0.22, 0.05, D - 0.3, 0, 0.3, 0);
  addBox(g, woodA, 0.72, 0.22, 0.52, -W * 0.22, 1.115, D * 0.12, 0, 0.1, 0);
  addBox(g, woodB, 0.5, 0.2, 0.44, W * 0.26, 1.1, -D * 0.18, 0, -0.1, 0);
  const fruitMats = [new THREE.MeshStandardMaterial({ color: 0xe08a2e, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0xb63a2c, roughness: 0.6 }), new THREE.MeshStandardMaterial({ color: 0x7d9a45, roughness: 0.65 }), new THREE.MeshStandardMaterial({ color: 0xd9b84a, roughness: 0.65 })];
  for (let b = 0; b < 2; b++) {
    const bx = b === 0 ? -W * 0.22 : W * 0.26, bz = b === 0 ? D * 0.12 : -D * 0.18;
    for (let i = 0; i < 6; i++) {
      const fm = fruitMats[(i + b + variant) % fruitMats.length];
      addSphere(g, fm, 0.075, bx + ((i % 3) - 1) * 0.15 + rand(-0.02, 0.02), 1.27 + (i > 2 ? 0.05 : 0), bz + (i > 2 ? 0.09 : -0.08) + rand(-0.03, 0.03), 1, 1, 1, 8);
    }
  }
  for (let i = 0; i < 4; i++) addBox(g, i % 2 ? clothL : cloth, 0.28, 0.38, 0.025, -W * 0.34 + i * (W * 0.66 / 3), 1.35, D * 0.2, 0, 0, 0.06);
  for (let i = 0; i < 3; i++) addCyl(g, new THREE.MeshStandardMaterial({ color: 0x9b6a3c, roughness: 0.5 }), 0.075, 0.09, 0.2, -W * 0.3 + i * 0.22, 1.11, -D * 0.32, 0, 0, 0, 10);
  const sack = addSphere(g, MAT.sack, 0.28, -hx - 0.02, 0.2, hz * 0.4, 1.1, 0.75, 0.9, 10); sack.rotation.y = 0.4;
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createFountainProp() {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xb99b72, roughness: 0.92 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x8f7452, roughness: 0.95 });
  const water = new THREE.MeshStandardMaterial({ color: 0x2f8ba3, roughness: 0.12, metalness: 0.35, emissive: 0x0b2f3a, emissiveIntensity: 0.5, transparent: true, opacity: 0.9 });
  addCyl(g, stoneDark, 2.0, 2.08, 0.22, 0, 0.11, 0, 0, 0, 0, 8);
  addCyl(g, stone, 1.92, 1.92, 0.62, 0, 0.5, 0, 0, 0, 0, 8);
  addCyl(g, stoneDark, 2.02, 1.95, 0.16, 0, 0.86, 0, 0, 0, 0, 8);
  addCyl(g, water, 1.72, 1.72, 0.04, 0, 0.955, 0, 0, 0, 0, 28);
  addCyl(g, stone, 0.36, 0.5, 0.85, 0, 1.2, 0, 0, 0, 0, 10);
  addCyl(g, stoneDark, 0.7, 0.2, 0.22, 0, 1.68, 0, 0, 0, 0, 12);
  addCyl(g, water, 0.57, 0.57, 0.035, 0, 1.805, 0, 0, 0, 0, 22);
  addCyl(g, stone, 0.12, 0.17, 0.55, 0, 2.02, 0, 0, 0, 0, 8);
  addSphere(g, stoneDark, 0.2, 0, 2.34, 0, 1, 1.15, 1, 12);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    addBox(g, new THREE.MeshStandardMaterial({ color: 0x3a7d8c, roughness: 0.7 }), 0.24, 0.02, 0.34, Math.cos(a) * 1.82, 0.945, Math.sin(a) * 1.82, 0, -a + Math.PI / 2, 0);
  }
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xd8f2f7, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.5 + i * 0.38, 0.55 + i * 0.38, 24), rippleMat);
    ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.98;
    g.add(ripple);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.dust, color: 0xcdeaf2, transparent: true, opacity: 0.55, depthWrite: false }));
    sp.position.set(Math.cos(a) * 0.55, 1.86, Math.sin(a) * 0.55); sp.scale.set(0.36, 0.36, 1);
    g.add(sp);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createBarrelProp(x, z, color = 0x3d5068) {
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.35 });
  const rust = new THREE.MeshStandardMaterial({ color: 0x6e4a32, roughness: 0.75, metalness: 0.2 });
  addCyl(g, mat, 0.32, 0.32, 0.9, 0, 0.45, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.335, 0.335, 0.05, 0, 0.2, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.335, 0.335, 0.05, 0, 0.7, 0, 0, 0, 0, 14);
  addCyl(g, mat, 0.3, 0.3, 0.03, 0, 0.905, 0, 0, 0, 0, 14);
  addCyl(g, rust, 0.06, 0.06, 0.03, 0.12, 0.925, 0.05, 0, 0, 0, 8);
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

function createLanternString(x1, z1, x2, z2, y, count = 9, sag = 0.55) {
  const g = new THREE.Group();
  const merger = new MeshMerger();
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x2c2620, roughness: 0.8 });
  const glowMat = new THREE.MeshStandardMaterial({ color: 0xffcf7a, emissive: 0xff9e3a, emissiveIntensity: 1.9, roughness: 0.5 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x3b2c1f, roughness: 0.7 });
  let prev = null;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = lerp(x1, x2, t), z = lerp(z1, z2, t), yy = y - Math.sin(Math.PI * t) * sag;
    const p = new THREE.Vector3(x, yy, z);
    if (prev) {
      const dir = p.clone().sub(prev); const len = dir.length();
      const wgeo = new THREE.CylinderGeometry(0.012, 0.012, len, 5);
      const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
      const wm = new THREE.Matrix4().compose(prev.clone().addScaledVector(dir, 0.5), q, new THREE.Vector3(1, 1, 1));
      merger.add(wgeo, wireMat, wm); wgeo.dispose();
    }
    prev = p;
    if (i > 0 && i < count) {
      merger.addGeo(new THREE.CylinderGeometry(0.035, 0.045, 0.06, 8), capMat, x, yy - 0.06, z);
      merger.addGeo(new THREE.SphereGeometry(0.085, 10, 8), glowMat, x, yy - 0.16, z, 0, 0, 0, 0.85, 1.2, 0.85);
      merger.addGeo(new THREE.CylinderGeometry(0.03, 0.035, 0.035, 8), capMat, x, yy - 0.265, z);
    }
  }
  merger.build(g, false, false);
  return g;
}
