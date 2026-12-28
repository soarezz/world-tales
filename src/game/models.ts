import * as THREE from 'three';
import { ART_PALETTE, RESOURCE_DEFS } from './palette';
import type { ResourceId } from './types';

export interface ExplorerRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfTail: THREE.Mesh;
  lanternOrb: THREE.Mesh;
  lanternLight: THREE.PointLight | null;
}

export interface SharedMaterials {
  contactShadow: THREE.MeshBasicMaterial;
  trunk: THREE.MeshStandardMaterial;
  pineLeafA: THREE.MeshStandardMaterial;
  pineLeafB: THREE.MeshStandardMaterial;
  roundLeafA: THREE.MeshStandardMaterial;
  roundLeafB: THREE.MeshStandardMaterial;
  blossom: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  rockMoss: THREE.MeshStandardMaterial;
  ruinStone: THREE.MeshStandardMaterial;
  ruinCarved: THREE.MeshStandardMaterial;
  ruinRune: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Gera uma textura procedural de sombra de contato suave (radial gradient).
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(26, 34, 24, 0.45)');
  grad.addColorStop(0.55, 'rgba(26, 34, 24, 0.2)');
  grad.addColorStop(1, 'rgba(26, 34, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Textura sutil de relevo (bumpMap linear) para terreno e pedra estilizados.
 */
export function createGrainBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  // Ondulações macro orgânicas de solo e relva
  for (let i = 0; i < 220; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 24;
    const v = Math.floor(110 + rand() * 36);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${v},${v},${v},0.35)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grãos finos de seixo e textura natural
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 3.0;
    const v = Math.floor(96 + rand() * 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pequenos traços de relva/fibra natural
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const ang = rand() * Math.PI * 2;
    const len = 3 + rand() * 6;
    const v = Math.floor(116 + rand() * 38);
    ctx.strokeStyle = `rgba(${v},${v},${v},0.45)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(20, 20);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Textura estilizada de cáusticas e ondulações aquáticas suaves (albedo em SRGB).
 */
export function createWaterFoamTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e8f9fc';
  ctx.fillRect(0, 0, size, size);

  // Células suaves de cáusticas ensolaradas
  let seed = 4207;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 18 + rand() * 38;
    const ry = rx * (0.55 + rand() * 0.45);
    const g = ctx.createRadialGradient(x, y, rx * 0.15, x, y, rx);
    g.addColorStop(0, 'rgba(170, 232, 245, 0.28)');
    g.addColorStop(0.75, 'rgba(255, 255, 255, 0.42)');
    g.addColorStop(1, 'rgba(232, 249, 252, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cristas orgânicas de ondulação em duas direções cruzadas
  for (let i = 0; i < 24; i++) {
    const y = (i / 24) * size;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.58)' : 'rgba(195, 242, 252, 0.42)';
    ctx.lineWidth = i % 3 === 0 ? 4.2 : 2.6;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const wave =
        Math.sin((x / size) * Math.PI * 2 + i * 1.15) * 9 +
        Math.cos((x / size) * Math.PI * 4 - i * 0.7) * 3.5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Biblioteca compartilhada de materiais PBR estilizados com contraste de rugosidade.
 */
export function createSharedMaterials(): SharedMaterials {
  const shadowTex = createContactShadowTexture();
  const contactShadow = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });

  const trunk = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.trunkWarm,
    roughness: 0.9,
    metalness: 0.0,
  });
  const pineLeafA = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.pineDark,
    roughness: 0.78,
    metalness: 0.0,
  });
  const pineLeafB = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.pineMid,
    roughness: 0.72,
    metalness: 0.0,
  });
  const roundLeafA = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.canopyWarm,
    roughness: 0.68,
    metalness: 0.0,
  });
  const roundLeafB = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.canopyGold,
    roughness: 0.64,
    metalness: 0.0,
  });
  const blossom = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.blossomPink,
    roughness: 0.62,
    metalness: 0.0,
  });
  const rock = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.cliffStone,
    roughness: 0.88,
    metalness: 0.04,
    flatShading: true,
  });
  const rockMoss = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.cliffMoss,
    roughness: 0.92,
    metalness: 0.0,
    flatShading: true,
  });
  const ruinStone = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.ruinStone,
    roughness: 0.85,
    metalness: 0.05,
  });
  const ruinCarved = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.ruinCarved,
    roughness: 0.62,
    metalness: 0.08,
  });
  const ruinRune = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.ruinRune,
    emissive: new THREE.Color(ART_PALETTE.ruinRune),
    emissiveIntensity: 1.1,
    roughness: 0.25,
    metalness: 0.15,
  });

  const all: THREE.Material[] = [
    contactShadow,
    trunk,
    pineLeafA,
    pineLeafB,
    roundLeafA,
    roundLeafB,
    blossom,
    rock,
    rockMoss,
    ruinStone,
    ruinCarved,
    ruinRune,
  ];

  return {
    contactShadow,
    trunk,
    pineLeafA,
    pineLeafB,
    roundLeafA,
    roundLeafB,
    blossom,
    rock,
    rockMoss,
    ruinStone,
    ruinCarved,
    ruinRune,
    dispose: () => {
      shadowTex.dispose();
      all.forEach((m) => m.dispose());
    },
  };
}

function addContactShadow(parent: THREE.Object3D, radius: number, mats: SharedMaterials): void {
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mats.contactShadow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  parent.add(disc);
}

function addGlossyEyes(
  parent: THREE.Object3D,
  eyeX: number,
  eyeY: number,
  eyeZ: number,
  radius: number,
  irisColor = '#2d231e',
  scaleY = 1.18,
  scleraColor = '#f7f3ea',
): void {
  const scleraMat = new THREE.MeshStandardMaterial({
    color: scleraColor,
    roughness: 0.25,
    metalness: 0.0,
  });
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: irisColor,
    roughness: 0.08,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const glintMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  ([-1, 1] as const).forEach((side) => {
    const g = new THREE.Group();
    g.position.set(side * eyeX, eyeY, eyeZ);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 12, 10), scleraMat);
    sclera.scale.set(0.95, scaleY * 0.96, 0.48);
    g.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.88, 12, 10), irisMat);
    iris.scale.set(0.88, scaleY * 0.9, 0.56);
    iris.position.set(side * -radius * 0.06, 0, radius * 0.22);
    g.add(iris);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.28, 8, 8), glintMat);
    glint.position.set(side * -radius * 0.22, radius * 0.34, radius * 0.62);
    g.add(glint);

    const glintSmall = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.14, 6, 6), glintMat);
    glintSmall.position.set(side * radius * 0.16, -radius * 0.24, radius * 0.58);
    g.add(glintSmall);

    parent.add(g);
  });
}

/**
 * Personagem explorador 3D esculpido (silhueta rica em camadas, olhos brilhantes, chapéu curvado e capa).
 * Inspirado no realismo estilizado e acolhedor de Genshin Impact + Zelda.
 */
export function createExplorerModel(mats: SharedMaterials, includePointLight = true): ExplorerRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.78, mats);

  const body = new THREE.Group();
  root.add(body);

  const cloakMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroCloak,
    roughness: 0.64,
    metalness: 0.05,
  });
  const cloakDarkMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroCloakDark,
    roughness: 0.72,
    metalness: 0.06,
  });
  const tunicCreamMat = new THREE.MeshStandardMaterial({
    color: '#f5ebd6',
    roughness: 0.78,
    metalness: 0.0,
  });
  const scarfMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroScarf,
    roughness: 0.82,
    metalness: 0.0,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroSkin,
    roughness: 0.56,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroHair,
    roughness: 0.48,
    metalness: 0.08,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroLeather,
    roughness: 0.52,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: ART_PALETTE.heroGold,
    roughness: 0.24,
    metalness: 0.86,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: '#ea8f82',
    roughness: 0.82,
  });
  const lanternMat = new THREE.MeshPhysicalMaterial({
    color: ART_PALETTE.lanternGlow,
    emissive: new THREE.Color(ART_PALETTE.lanternGlow),
    emissiveIntensity: 1.45,
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 1.0,
  });

  // Túnica esculpida via LatheGeometry com cintura ajustada e saia evasê fluida
  const tunicPts = [
    new THREE.Vector2(0.01, 0.3),
    new THREE.Vector2(0.39, 0.31),
    new THREE.Vector2(0.35, 0.44),
    new THREE.Vector2(0.25, 0.6),
    new THREE.Vector2(0.27, 0.82),
    new THREE.Vector2(0.23, 0.96),
    new THREE.Vector2(0.01, 0.97),
  ];
  const tunic = new THREE.Mesh(new THREE.LatheGeometry(tunicPts, 20), cloakMat);
  tunic.castShadow = true;
  body.add(tunic);

  // Barra dourada inferior da túnica e gola creme em V
  const tunicHem = new THREE.Mesh(new THREE.TorusGeometry(0.382, 0.022, 8, 24), goldMat);
  tunicHem.rotation.x = Math.PI / 2;
  tunicHem.position.y = 0.32;
  body.add(tunicHem);

  const chestPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.36, 10), tunicCreamMat);
  chestPanel.position.set(0, 0.78, 0.14);
  chestPanel.scale.set(1.0, 1.0, 0.6);
  body.add(chestPanel);

  // Manto de ombros arredondado e elegante com fivela frontal
  const mantlePts = [
    new THREE.Vector2(0.41, 0.71),
    new THREE.Vector2(0.37, 0.84),
    new THREE.Vector2(0.29, 0.95),
    new THREE.Vector2(0.22, 0.98),
  ];
  const capeShoulder = new THREE.Mesh(new THREE.LatheGeometry(mantlePts, 20), cloakDarkMat);
  capeShoulder.castShadow = true;
  body.add(capeShoulder);

  const capeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.405, 0.018, 8, 24), goldMat);
  capeTrim.rotation.x = Math.PI / 2;
  capeTrim.position.y = 0.71;
  body.add(capeTrim);

  // Cinto duplo de couro + bolsa lateral + fivela dourada esculpida
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.272, 0.292, 0.085, 18), leatherMat);
  belt.position.y = 0.59;
  body.add(belt);

  const buckle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.016, 8, 12), goldMat);
  buckle.position.set(0, 0.59, 0.275);
  body.add(buckle);

  const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.15, 0.09), leatherMat);
  pouch.position.set(-0.27, 0.5, 0.14);
  pouch.rotation.y = -0.35;
  body.add(pouch);

  const pouchClasp = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), goldMat);
  pouchClasp.position.set(-0.295, 0.52, 0.185);
  body.add(pouchClasp);

  // Mochila de couro arredondada + alças + rolo de tecido
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.41, 0.19), leatherMat);
  backpack.position.set(0, 0.74, -0.25);
  backpack.castShadow = true;
  body.add(backpack);

  const packFlap = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.21, 10, 1, false, 0, Math.PI), cloakDarkMat);
  packFlap.rotation.set(0, Math.PI / 2, Math.PI / 2);
  packFlap.position.set(0, 0.89, -0.25);
  body.add(packFlap);

  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.082, 0.44, 14), scarfMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.99, -0.24);
  body.add(bedroll);

  ([-0.14, 0.14] as const).forEach((sx) => {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.015, 6, 12), leatherMat);
    strap.rotation.y = Math.PI / 2;
    strap.position.set(sx, 0.99, -0.24);
    body.add(strap);
  });

  // Lanterna em moldura de latão pendurada na mochila
  const lanternFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.14, 8), goldMat);
  lanternFrame.position.set(0.24, 0.61, -0.28);
  body.add(lanternFrame);

  const lanternOrb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), lanternMat);
  lanternOrb.position.set(0.24, 0.61, -0.28);
  body.add(lanternOrb);

  let lanternLight: THREE.PointLight | null = null;
  if (includePointLight) {
    lanternLight = new THREE.PointLight('#ffcf6e', 1.45, 9.5, 2);
    lanternLight.position.set(0.24, 0.76, -0.34);
    body.add(lanternLight);
  }

  // Cachecol volumoso + ponta flutuante com franja dourada
  const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.072, 12, 22), scarfMat);
  scarfRing.rotation.x = Math.PI / 2;
  scarfRing.position.y = 0.99;
  body.add(scarfRing);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.48), scarfMat);
  scarfTail.position.set(0.08, 0.93, -0.29);
  scarfTail.rotation.x = -0.28;
  body.add(scarfTail);

  // Cabeça expressiva com olhos com reflexo especular, nariz delicado e cabelo em mechas
  const head = new THREE.Group();
  head.position.y = 1.24;
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.31, 22, 18), skinMat);
  headMesh.scale.set(1.0, 0.96, 0.98);
  headMesh.castShadow = true;
  head.add(headMesh);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skinMat);
  nose.position.set(0, -0.025, 0.302);
  nose.scale.set(0.95, 0.85, 1.1);
  head.add(nose);

  // Cabelo esculpido em camadas e mechas laterais
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.338, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.74),
    hairMat,
  );
  hairCap.position.set(0, 0.012, -0.042);
  hairCap.rotation.x = -0.32;
  hairCap.castShadow = true;
  head.add(hairCap);

  const bangsCenter = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), hairMat);
  bangsCenter.scale.set(1.35, 0.62, 0.72);
  bangsCenter.position.set(-0.06, 0.145, 0.238);
  bangsCenter.rotation.z = 0.22;
  head.add(bangsCenter);

  ([-1, 1] as const).forEach((side) => {
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.18, 6, 10), hairMat);
    lock.position.set(side * 0.275, -0.04, 0.08);
    lock.rotation.z = side * 0.18;
    lock.rotation.x = 0.2;
    head.add(lock);
  });

  // Chapéu de explorador esculpido em LatheGeometry com aba curva e emblema de bússola dourada
  const brimPts = [
    new THREE.Vector2(0.24, 0.21),
    new THREE.Vector2(0.38, 0.175),
    new THREE.Vector2(0.51, 0.15),
    new THREE.Vector2(0.525, 0.165),
    new THREE.Vector2(0.41, 0.205),
    new THREE.Vector2(0.26, 0.245),
  ];
  const hatBrim = new THREE.Mesh(new THREE.LatheGeometry(brimPts, 28), cloakDarkMat);
  hatBrim.rotation.x = -0.14;
  hatBrim.position.set(0, 0.02, -0.015);
  hatBrim.castShadow = true;
  head.add(hatBrim);

  const crownPts = [
    new THREE.Vector2(0.27, 0.21),
    new THREE.Vector2(0.24, 0.34),
    new THREE.Vector2(0.14, 0.48),
    new THREE.Vector2(0.04, 0.56),
    new THREE.Vector2(0.0, 0.57),
  ];
  const hatCrown = new THREE.Mesh(new THREE.LatheGeometry(crownPts, 22), cloakMat);
  hatCrown.rotation.x = -0.16;
  hatCrown.position.set(0, 0.02, -0.04);
  hatCrown.castShadow = true;
  head.add(hatCrown);

  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.026, 10, 24), leatherMat);
  hatBand.rotation.x = Math.PI / 2 - 0.14;
  hatBand.position.set(0, 0.248, -0.015);
  head.add(hatBand);

  const hatEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), goldMat);
  hatEmblem.position.set(0, 0.285, 0.25);
  hatEmblem.scale.set(1.0, 1.0, 0.45);
  head.add(hatEmblem);

  // Olhos brilhantes e bochechas suaves
  addGlossyEyes(head, 0.11, 0.005, 0.278, 0.048, '#2b4744', 1.22);

  ([-1, 1] as const).forEach((side) => {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), cheekMat);
    cheek.position.set(side * 0.18, -0.068, 0.254);
    cheek.scale.set(1.12, 0.58, 0.38);
    head.add(cheek);
  });

  // Braços com punho dobrado e luvas leves
  const makeArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.31, 0.9, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.095, 0.25, 12), cloakMat);
    sleeve.position.y = -0.11;
    sleeve.castShadow = true;
    pivot.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.022, 8, 14), scarfMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.23;
    pivot.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), skinMat);
    hand.position.y = -0.29;
    pivot.add(hand);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Pernas com botas dobradas de explorador
  const makeLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14, 0.36, 0);
    const pant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.084, 0.19, 12), cloakDarkMat);
    pant.position.y = -0.08;
    pivot.add(pant);
    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.09, 0.06, 12), scarfMat);
    bootCuff.position.y = -0.18;
    pivot.add(bootCuff);
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.11, 6, 10), leatherMat);
    boot.rotation.x = Math.PI / 2;
    boot.position.set(0, -0.28, 0.04);
    boot.scale.set(1.0, 1.0, 0.85);
    boot.castShadow = true;
    pivot.add(boot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfTail,
    lanternOrb,
    lanternLight,
  };
}

/**
 * Pinheiro estilizado em 3 camadas cônicas arredondadas com tronco sólido.
 */
export function createPineTreeGroup(scale: number, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.55 * scale, mats);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 1.8, 8), mats.trunk);
  trunk.position.y = 0.85;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.0, 9), mats.pineLeafA);
  tier1.position.y = 2.05;
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  g.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.75, 9), mats.pineLeafB);
  tier2.position.y = 3.15;
  tier2.castShadow = true;
  g.add(tier2);

  const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.38, 8), mats.pineLeafA);
  tier3.position.y = 4.15;
  tier3.castShadow = true;
  g.add(tier3);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Árvore fofa arredondada (estilo Animal Crossing / Ghibli) com copa em 4 nuvens.
 */
export function createRoundTreeGroup(
  scale: number,
  mats: SharedMaterials,
  isBlossom = false,
): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.65 * scale, mats);

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 2.1, 9), mats.trunk);
  trunk.position.y = 1.0;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 1.0, 7), mats.trunk);
  branch.position.set(0.32, 1.7, 0.08);
  branch.rotation.z = -0.58;
  g.add(branch);

  const mainMat = isBlossom ? mats.blossom : mats.roundLeafA;
  const sideMat = isBlossom ? mats.blossom : mats.roundLeafB;

  const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.38, 1), mainMat);
  crown.position.set(0, 2.85, 0);
  crown.scale.set(1.05, 0.92, 1.02);
  crown.castShadow = true;
  crown.receiveShadow = true;
  g.add(crown);

  const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), sideMat);
  puff1.position.set(0.92, 2.65, 0.35);
  puff1.castShadow = true;
  g.add(puff1);

  const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.86, 1), mainMat);
  puff2.position.set(-0.85, 2.55, -0.3);
  puff2.castShadow = true;
  g.add(puff2);

  const puff3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), sideMat);
  puff3.position.set(0.15, 3.6, -0.25);
  puff3.castShadow = true;
  g.add(puff3);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Formação rochosa composta com musgo no topo.
 */
export function createRockGroup(scale: number, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.3 * scale, mats);

  const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), mats.rock);
  base.position.y = 0.52;
  base.scale.set(1.15, 0.78, 0.95);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const side = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 0), mats.rock);
  side.position.set(0.68, 0.32, 0.36);
  side.scale.set(1.1, 0.72, 1.0);
  side.castShadow = true;
  g.add(side);

  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.66, 0), mats.rockMoss);
  mossCap.position.set(-0.1, 0.88, -0.05);
  mossCap.scale.set(1.18, 0.34, 1.0);
  g.add(mossCap);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Arco antigo do santuário (marco visual alto visível desde a tela inicial e do spawn).
 */
export function createShrineArch(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();

  // Base de pedra circular espessa e bem assentada no terreno (zero clipping)
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.4, 1.35, 22), mats.ruinStone);
  dais.position.y = -0.32;
  dais.receiveShadow = true;
  g.add(dais);

  const innerRing = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 0.42, 20), mats.ruinCarved);
  innerRing.position.y = 0.24;
  innerRing.receiveShadow = true;
  g.add(innerRing);

  const runeCircle = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.08, 8, 32), mats.ruinRune);
  runeCircle.rotation.x = Math.PI / 2;
  runeCircle.position.y = 0.46;
  g.add(runeCircle);

  // Dois pilares imponentes com capitéis e runas brilhantes
  ([-3.4, 3.4] as const).forEach((px) => {
    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.5), mats.ruinStone);
    pedestal.position.set(px, 0.52, 0);
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    g.add(pedestal);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.64, 4.7, 10), mats.ruinCarved);
    col.position.set(px, 3.1, 0);
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.25, 10), mats.ruinRune);
    band.position.set(px, 2.8, 0);
    g.add(band);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 1.55), mats.ruinStone);
    cap.position.set(px, 5.55, 0);
    cap.castShadow = true;
    g.add(cap);
  });

  // Verga curva superior e cristal flutuante
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.9, 1.45), mats.ruinCarved);
  lintel.position.set(0, 6.2, 0);
  lintel.castShadow = true;
  g.add(lintel);

  const crest = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.7, 1.15), mats.ruinStone);
  crest.position.set(0, 6.95, 0);
  crest.castShadow = true;
  g.add(crest);

  const archCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), mats.ruinRune);
  archCrystal.name = 'floating_arch_crystal';
  archCrystal.position.set(0, 4.2, 0);
  g.add(archCrystal);

  return g;
}

/**
 * Fogueira acolhedora com pedras ao redor, lenha e chamas estilizadas.
 */
export function createCampfireGroup(mats: SharedMaterials): {
  group: THREE.Group;
  flame: THREE.Mesh;
  light: THREE.PointLight;
} {
  const group = new THREE.Group();
  addContactShadow(group, 1.25, mats);

  // Anel de pedras
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mats.rock);
    stone.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.78);
    stone.scale.set(1.1, 0.75, 1.0);
    stone.castShadow = true;
    group.add(stone);
  }

  // Troncos cruzados
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.05, 8), mats.trunk);
    log.position.y = 0.2;
    log.rotation.z = Math.PI / 2 - 0.18;
    log.rotation.y = (i / 3) * Math.PI;
    group.add(log);
  }

  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff5c1a' });
  const embers = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12), emberMat);
  embers.rotation.x = -Math.PI / 2;
  embers.position.y = 0.08;
  group.add(embers);

  const flameMat = new THREE.MeshStandardMaterial({
    color: '#ff9630',
    emissive: new THREE.Color('#ff6a14'),
    emissiveIntensity: 1.85,
    roughness: 0.15,
    metalness: 0.0,
    transparent: true,
    opacity: 0.92,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: '#ffe57f',
    transparent: true,
    opacity: 0.95,
  });

  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), flameMat);
  flame.scale.set(1.0, 1.85, 1.0);
  flame.position.y = 0.56;
  group.add(flame);

  // Línguas de chama secundárias para volume orgânico animado em conjunto
  const tongueL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), flameMat);
  tongueL.scale.set(0.75, 1.15, 0.75);
  tongueL.position.set(-0.18, -0.06, 0.06);
  tongueL.rotation.z = 0.28;
  flame.add(tongueL);

  const tongueR = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), flameMat);
  tongueR.scale.set(0.72, 1.05, 0.72);
  tongueR.position.set(0.17, -0.08, -0.05);
  tongueR.rotation.z = -0.32;
  flame.add(tongueR);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), innerFlameMat);
  core.scale.set(0.9, 1.15, 0.9);
  core.position.set(0, -0.08, 0);
  flame.add(core);

  const light = new THREE.PointLight('#ffaa55', 2.4, 14, 2);
  light.position.set(0, 1.2, 0);
  group.add(light);

  return { group, flame, light };
}

/**
 * Cria o mesh 3D composto de cada tipo de recurso coletável, 1:1 com os ícones SVG da mochila.
 */
export function createResourceMesh(
  type: ResourceId,
  mats: SharedMaterials,
): THREE.Group {
  const g = new THREE.Group();
  const def = RESOURCE_DEFS[type];
  addContactShadow(g, 0.72, mats);

  // Anel sutil de destaque no chão para legibilidade imediata em toque/mobile
  const ringMat = new THREE.MeshBasicMaterial({
    color: def.accentColor,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 24), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.name = 'highlight_ring';
  g.add(ring);

  const visual = new THREE.Group();
  visual.name = 'visual_body';
  g.add(visual);

  if (type === 'madeira') {
    const woodA = new THREE.MeshStandardMaterial({ color: '#9c6639', roughness: 0.88 });
    const cutFace = new THREE.MeshStandardMaterial({ color: '#e2bd89', roughness: 0.78 });
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.86, 10), woodA);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, i === 2 ? 0.34 : 0.16, i === 2 ? 0 : i === 0 ? -0.17 : 0.17);
      log.castShadow = true;
      visual.add(log);

      const cap = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10), cutFace);
      cap.position.set(0.435, log.position.y, log.position.z);
      cap.rotation.y = Math.PI / 2;
      visual.add(cap);
    }
  } else if (type === 'pedra') {
    const stoneMat = new THREE.MeshStandardMaterial({
      color: '#9aa7b2',
      roughness: 0.74,
      metalness: 0.06,
      flatShading: true,
    });
    const stoneLight = new THREE.MeshStandardMaterial({
      color: '#c1cbd2',
      roughness: 0.58,
      metalness: 0.08,
      flatShading: true,
    });
    const p1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), stoneMat);
    p1.position.set(-0.14, 0.25, 0.05);
    p1.scale.set(1.2, 0.75, 1.0);
    p1.castShadow = true;
    const p2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stoneLight);
    p2.position.set(0.25, 0.18, -0.1);
    p2.scale.set(1.0, 0.78, 0.95);
    p2.castShadow = true;
    const p3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneLight);
    p3.position.set(0.02, 0.44, 0.02);
    visual.add(p1, p2, p3);
  } else if (type === 'fruta_brilha') {
    const bushMat = new THREE.MeshStandardMaterial({ color: '#3f9653', roughness: 0.78 });
    const berryMat = new THREE.MeshStandardMaterial({
      color: '#ff8a3d',
      emissive: new THREE.Color('#ff6e24'),
      emissiveIntensity: 0.35,
      roughness: 0.26,
    });
    const leafTop = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 1), bushMat);
    leafTop.position.y = 0.34;
    leafTop.scale.set(1.18, 0.86, 1.12);
    leafTop.castShadow = true;
    visual.add(leafTop);
    const offsets: [number, number, number][] = [
      [0.24, 0.42, 0.22],
      [-0.22, 0.38, 0.25],
      [0.02, 0.56, -0.18],
      [-0.12, 0.54, 0.12],
    ];
    offsets.forEach(([ox, oy, oz]) => {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), berryMat);
      berry.position.set(ox, oy, oz);
      visual.add(berry);
    });
  } else if (type === 'flor_solar') {
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4d9f48', roughness: 0.78 });
    const petalMat = new THREE.MeshStandardMaterial({
      color: '#ffd24c',
      emissive: new THREE.Color('#f7a723'),
      emissiveIntensity: 0.35,
      roughness: 0.35,
    });
    const coreMat = new THREE.MeshStandardMaterial({ color: '#fff6d1', roughness: 0.4 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.56, 8), stemMat);
    stem.position.y = 0.28;
    visual.add(stem);
    const head = new THREE.Group();
    head.position.set(0, 0.6, 0);
    head.rotation.x = 0.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), petalMat);
      petal.scale.set(1.2, 0.45, 0.75);
      petal.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
      petal.rotation.y = -a;
      head.add(petal);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), coreMat);
    core.position.y = 0.04;
    head.add(core);
    visual.add(head);
  } else {
    // cristal_bruma
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#52e3db',
      emissive: new THREE.Color('#28b8c9'),
      emissiveIntensity: 0.72,
      roughness: 0.16,
      metalness: 0.28,
    });
    const baseRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), mats.rock);
    baseRock.position.y = 0.12;
    baseRock.scale.set(1.25, 0.55, 1.15);
    visual.add(baseRock);

    const shardMain = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), crystalMat);
    shardMain.scale.set(0.75, 1.85, 0.75);
    shardMain.position.set(0, 0.56, 0);
    shardMain.castShadow = true;
    visual.add(shardMain);

    const shardL = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), crystalMat);
    shardL.scale.set(0.68, 1.5, 0.68);
    shardL.position.set(-0.22, 0.38, 0.08);
    shardL.rotation.z = 0.38;
    visual.add(shardL);

    const shardR = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), crystalMat);
    shardR.scale.set(0.68, 1.35, 0.68);
    shardR.position.set(0.2, 0.34, -0.06);
    shardR.rotation.z = -0.44;
    visual.add(shardR);
  }

  return g;
}

/**
 * Palmeira estilizada inclinada para a Praia das Conchas.
 */
export function createPalmTreeGroup(scale: number, mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  addContactShadow(g, 1.45 * scale, mats);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 1.35, 0.1),
    new THREE.Vector3(0.65, 2.75, 0.18),
    new THREE.Vector3(0.82, 3.85, 0.12),
  ]);
  const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.2, 8, false);
  const trunk = new THREE.Mesh(trunkGeo, mats.trunk);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  const top = new THREE.Group();
  top.position.set(0.82, 3.85, 0.12);
  const frondCount = 6;
  for (let i = 0; i < frondCount; i++) {
    const a = (i / frondCount) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = a;
    const frond = new THREE.Mesh(
      new THREE.ConeGeometry(0.56, 2.15, 5),
      i % 2 === 0 ? mats.roundLeafA : mats.roundLeafB,
    );
    frond.rotation.z = -Math.PI * 0.62;
    frond.scale.set(0.55, 1, 0.95);
    frond.position.set(0.95, -0.18, 0);
    frond.castShadow = true;
    frondPivot.add(frond);
    top.add(frondPivot);
  }
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#5b3922', roughness: 0.85 });
  for (let c = 0; c < 3; c++) {
    const ca = (c / 3) * Math.PI * 2;
    const coco = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), coconutMat);
    coco.position.set(Math.cos(ca) * 0.22, -0.18, Math.sin(ca) * 0.22);
    top.add(coco);
  }
  g.add(top);

  g.scale.setScalar(scale);
  return g;
}

/**
 * Cais de madeira rústico na Praia das Conchas com lanterna na ponta.
 */
export function createDockGroup(mats: SharedMaterials): THREE.Group {
  const g = new THREE.Group();
  const plankMat = new THREE.MeshStandardMaterial({ color: '#8f5e39', roughness: 0.86 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#613c24', roughness: 0.9 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffcf6e',
    emissive: new THREE.Color('#ffaa42'),
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  for (let i = 0; i < 10; i++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.14, 0.58), plankMat);
    plank.position.set(0, 0.55, i * 0.72);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);
  }

  ([-1.25, 1.25] as const).forEach((px) => {
    [0.5, 3.2, 6.2].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 2.2, 8), postMat);
      post.position.set(px, 0.15, pz);
      post.castShadow = true;
      g.add(post);
    });
  });

  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), lanternMat);
  lamp.position.set(1.25, 1.5, 6.2);
  g.add(lamp);

  return g;
}

/**
 * Farol/Obelisco antigo no topo do Pico da Bruma.
 */
export function createBeaconObelisk(mats: SharedMaterials): {
  group: THREE.Group;
  orb: THREE.Mesh;
} {
  const group = new THREE.Group();

  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 0.9, 10), mats.ruinStone);
  base.position.y = 0.25;
  base.receiveShadow = true;
  group.add(base);

  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.25, 5.4, 6), mats.ruinCarved);
  spire.position.y = 3.1;
  spire.castShadow = true;
  group.add(spire);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.14, 8, 20), mats.ruinRune);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 5.4;
  group.add(collar);

  const orbMat = new THREE.MeshStandardMaterial({
    color: '#9db6ff',
    emissive: new THREE.Color('#6f8ef5'),
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.25,
  });
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 0), orbMat);
  orb.position.y = 6.65;
  group.add(orb);

  return { group, orb };
}

/**
 * Barreira mágica rúnica entre dois pilares de pedra para áreas bloqueadas.
 */
export function createGateBarrierGroup(
  width: number,
  accentHex: string,
  mats: SharedMaterials,
): {
  group: THREE.Group;
  barrier: THREE.Mesh;
  seal: THREE.Mesh;
} {
  const group = new THREE.Group();
  const half = width * 0.5 + 0.55;

  ([-half, half] as const).forEach((px) => {
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.8, 1.25), mats.ruinStone);
    ped.position.set(px, 0.2, 0);
    ped.castShadow = true;
    ped.receiveShadow = true;
    group.add(ped);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 3.8, 9), mats.ruinCarved);
    pillar.position.set(px, 2.35, 0);
    pillar.castShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 1.15), mats.ruinStone);
    cap.position.set(px, 4.35, 0);
    cap.castShadow = true;
    group.add(cap);

    const gemMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: new THREE.Color(accentHex),
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), gemMat);
    gem.position.set(px, 4.95, 0);
    group.add(gem);
  });

  const barrierMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const barrier = new THREE.Mesh(new THREE.PlaneGeometry(width, 3.8), barrierMat);
  barrier.position.y = 2.0;
  group.add(barrier);

  const sealMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.65,
  });
  const seal = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.12, 10, 24), sealMat);
  seal.position.set(0, 2.0, 0);
  group.add(seal);

  return { group, barrier, seal };
}

/**
 * Pedestal e relíquia flutuante da Chave Solar escondida na Praia das Conchas.
 */
export function createKeyPickupGroup(accentHex: string, mats: SharedMaterials): {
  group: THREE.Group;
  keyMesh: THREE.Group;
  ring: THREE.Mesh;
} {
  const group = new THREE.Group();
  addContactShadow(group, 1.15, mats);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.85, 10), mats.ruinCarved);
  pedestal.position.y = 0.42;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.16, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#ffd24c',
    emissive: new THREE.Color('#e8a320'),
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.85,
  });
  const keyMesh = new THREE.Group();
  keyMesh.position.y = 1.65;

  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 10, 20), goldMat);
  bow.position.y = 0.35;
  keyMesh.add(bow);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.85, 8), goldMat);
  shaft.position.y = -0.25;
  keyMesh.add(shaft);

  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.09), goldMat);
  tooth1.position.set(0.16, -0.52, 0);
  keyMesh.add(tooth1);

  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.09), goldMat);
  tooth2.position.set(0.12, -0.34, 0);
  keyMesh.add(tooth2);

  group.add(keyMesh);
  return { group, keyMesh, ring };
}

export interface CreatureRig {
  root: THREE.Group;
  body: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  telegraphRing: THREE.Mesh;
  hpBarGroup: THREE.Group;
  hpFill: THREE.Mesh;
  halo?: THREE.Object3D;
}

/**
 * Modelos 3D fofos e estilizados para o combate leve da Etapa 3 (sem violência).
 * - gota_brisa: slime folhinha verde-menta saltitante (Bosque)
 * - bolha_mare: espírito-bolha turquesa com coroa de concha (Praia)
 * - espirito_sol: espírito-lanterna dourado com halo giratório (Ruínas e Pico)
 */
export function createCreatureModel(
  kind: 'gota_brisa' | 'bolha_mare' | 'espirito_sol',
  mats: SharedMaterials,
): CreatureRig {
  const root = new THREE.Group();
  addContactShadow(root, kind === 'espirito_sol' ? 0.72 : 0.78, mats);

  const body = new THREE.Group();
  root.add(body);

  const cheekMat = new THREE.MeshStandardMaterial({ color: '#ff9ca0', roughness: 0.78 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#d9a441',
    roughness: 0.26,
    metalness: 0.84,
  });

  let bodyMat: THREE.MeshStandardMaterial;
  let halo: THREE.Object3D | undefined;

  if (kind === 'gota_brisa') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#46cf7b',
      emissive: new THREE.Color('#1a6639'),
      emissiveIntensity: 0.2,
      roughness: 0.14,
      metalness: 0.02,
      clearcoat: 1.0,
      clearcoatRoughness: 0.09,
      transparent: true,
      opacity: 0.92,
    });
    // Corpo em gota orgânica esculpida com núcleo brilhante interno
    const dropPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.48, 0.06),
      new THREE.Vector2(0.68, 0.34),
      new THREE.Vector2(0.64, 0.64),
      new THREE.Vector2(0.42, 0.92),
      new THREE.Vector2(0.14, 1.08),
      new THREE.Vector2(0.0, 1.12),
    ];
    const jelly = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 24), bodyMat);
    jelly.castShadow = true;
    body.add(jelly);

    // Semente-cristal luminosa visível suavemente dentro da gota
    const innerMat = new THREE.MeshStandardMaterial({
      color: '#c9ff8a',
      emissive: new THREE.Color('#70e865'),
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const seedCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.19, 1), innerMat);
    seedCore.position.set(0, 0.48, -0.02);
    body.add(seedCore);

    // Talo curvo + duas folhas esculpidas e botão floral no topo
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.08, 0),
      new THREE.Vector3(0.04, 1.24, -0.02),
      new THREE.Vector3(0.08, 1.38, 0.03),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 8, 0.032, 8, false), mats.roundLeafA);
    body.add(stem);

    const leafA = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mats.roundLeafB);
    leafA.scale.set(1.55, 0.24, 0.65);
    leafA.position.set(0.26, 1.34, 0.02);
    leafA.rotation.z = -0.35;
    body.add(leafA);

    const leafB = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mats.roundLeafA);
    leafB.scale.set(1.45, 0.22, 0.6);
    leafB.position.set(-0.1, 1.31, -0.04);
    leafB.rotation.z = 0.55;
    body.add(leafB);

    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), mats.blossom);
    bud.position.set(0.09, 1.42, 0.03);
    body.add(bud);

    addGlossyEyes(body, 0.21, 0.54, 0.56, 0.078, '#1d472e', 1.24);
    ([-1, 1] as const).forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), cheekMat);
      cheek.position.set(side * 0.36, 0.42, 0.5);
      cheek.scale.set(1.15, 0.58, 0.42);
      body.add(cheek);
    });
  } else if (kind === 'bolha_mare') {
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#3ecce0',
      emissive: new THREE.Color('#14789c'),
      emissiveIntensity: 0.28,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.9,
    });
    // Domo de água-viva perolada em LatheGeometry
    const bellPts = [
      new THREE.Vector2(0.0, 1.24),
      new THREE.Vector2(0.26, 1.2),
      new THREE.Vector2(0.52, 1.02),
      new THREE.Vector2(0.62, 0.72),
      new THREE.Vector2(0.54, 0.5),
      new THREE.Vector2(0.32, 0.56),
    ];
    const bell = new THREE.Mesh(new THREE.LatheGeometry(bellPts, 24), bodyMat);
    bell.castShadow = true;
    body.add(bell);

    // Colar perolado e babados
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: '#ffeed9',
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.7,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.075, 10, 24), shellMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.52;
    body.add(rim);

    // 6 tentáculos graciosos curvados com TubeGeometry
    const ribbonMat = new THREE.MeshPhysicalMaterial({
      color: '#9bf3fa',
      emissive: new THREE.Color('#2fb5cc'),
      emissiveIntensity: 0.32,
      roughness: 0.25,
      clearcoat: 0.8,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rx = Math.cos(a) * 0.38;
      const rz = Math.sin(a) * 0.38;
      const tCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(rx, 0.5, rz),
        new THREE.Vector3(rx * 1.18, 0.28, rz * 1.18),
        new THREE.Vector3(rx * 0.85, 0.08, rz * 0.85),
      ]);
      const tent = new THREE.Mesh(new THREE.TubeGeometry(tCurve, 10, 0.048, 7, false), ribbonMat);
      body.add(tent);
    }

    // Coroa de coral cristalino no topo
    const finMat = new THREE.MeshStandardMaterial({
      color: '#ff8da1',
      emissive: new THREE.Color('#c74a66'),
      emissiveIntensity: 0.18,
      roughness: 0.36,
    });
    const crestCenter = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), finMat);
    crestCenter.scale.set(0.75, 1.45, 0.45);
    crestCenter.position.set(0, 1.38, 0);
    body.add(crestCenter);

    ([-1, 1] as const).forEach((s) => {
      const sideCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), finMat);
      sideCrest.scale.set(0.65, 1.2, 0.4);
      sideCrest.position.set(s * 0.18, 1.3, 0);
      sideCrest.rotation.z = s * -0.4;
      body.add(sideCrest);
    });

    addGlossyEyes(body, 0.2, 0.82, 0.54, 0.072, '#134e69', 1.22);
    ([-1, 1] as const).forEach((side) => {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), cheekMat);
      cheek.position.set(side * 0.34, 0.68, 0.47);
      cheek.scale.set(1.12, 0.58, 0.42);
      body.add(cheek);
    });
  } else {
    // espirito_sol — espírito-lanterna celestial em bronze e núcleo solar
    bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#ffd25e',
      emissive: new THREE.Color('#e38d1e'),
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.18,
      clearcoat: 1.0,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.49, 20, 16), bodyMat);
    core.position.y = 0.94;
    core.castShadow = true;
    body.add(core);

    // Gaiola / cúpula ornamentada de bronze ao redor do núcleo
    const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.26, 8), goldMat);
    capTop.position.y = 1.48;
    body.add(capTop);

    const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.16, 0.22, 8), goldMat);
    basePlate.position.y = 0.42;
    body.add(basePlate);

    // Astrolábio dourado giratório com 6 pétalas de cristal solar
    const haloGroup = new THREE.Group();
    haloGroup.position.y = 0.94;

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.032, 8, 32), goldMat);
    ringA.rotation.x = Math.PI * 0.38;
    haloGroup.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.022, 8, 28), goldMat);
    ringB.rotation.y = Math.PI * 0.35;
    ringB.rotation.x = -0.3;
    haloGroup.add(ringB);

    const petalMat = new THREE.MeshStandardMaterial({
      color: '#fff4c2',
      emissive: new THREE.Color('#ffbe3b'),
      emissiveIntensity: 0.78,
      roughness: 0.2,
    });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), petalMat);
      p.scale.set(0.65, 1.4, 0.45);
      p.position.set(Math.cos(a) * 0.94, Math.sin(a * 2) * 0.08, Math.sin(a) * 0.94);
      p.rotation.z = Math.PI / 2;
      p.rotation.y = -a;
      haloGroup.add(p);
    }
    body.add(haloGroup);
    halo = haloGroup;

    addGlossyEyes(body, 0.18, 0.96, 0.46, 0.068, '#5c3108', 1.24);
  }

  // Anel de aviso antes da investida (telegraph claro e amigável)
  const telegraphMat = new THREE.MeshBasicMaterial({
    color: '#ff7754',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const telegraphRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.18, 28), telegraphMat);
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.08;
  root.add(telegraphRing);

  // Mini barra de vida flutuante acima da criatura (visível quando machucada ou perto)
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.y = kind === 'espirito_sol' ? 1.85 : 1.58;
  hpBarGroup.visible = false;

  const hpBg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 0.17),
    new THREE.MeshBasicMaterial({ color: '#3b312b', side: THREE.DoubleSide }),
  );
  hpBarGroup.add(hpBg);

  const hpFillGeo = new THREE.PlaneGeometry(0.96, 0.1);
  hpFillGeo.translate(0.48, 0, 0);
  const hpFill = new THREE.Mesh(
    hpFillGeo,
    new THREE.MeshBasicMaterial({ color: '#ff6f5e', side: THREE.DoubleSide }),
  );
  hpFill.position.set(-0.48, 0, 0.01);
  hpBarGroup.add(hpFill);
  root.add(hpBarGroup);

  return { root, body, bodyMat, telegraphRing, hpBarGroup, hpFill, halo };
}

/**
 * Arco de vento brilhante em frente ao personagem ao atacar (estilo Zelda/Genshin).
 */
export function createAttackSlashMesh(): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: '#ffe9a6',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Em RingGeometry o ângulo -PI/2 fica em (0, -r, 0); após rotation.x = -PI/2 aponta para +Z (frente do herói)
  const geo = new THREE.RingGeometry(1.05, 2.35, 24, 1, -Math.PI * 0.98, Math.PI * 0.96);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(0, 0.92, 0.15);
  mesh.visible = false;
  return mesh;
}

export interface MountRig {
  root: THREE.Group;
  body: THREE.Group;
  riderSeatY: number;
  primaryMat: THREE.MeshStandardMaterial;
  secondaryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  rarityRing: THREE.Mesh;
  leftLimb?: THREE.Object3D;
  rightLimb?: THREE.Object3D;
  leftBackLimb?: THREE.Object3D;
  rightBackLimb?: THREE.Object3D;
}

/**
 * Montarias 3D estilizadas da Etapa 5B (terra: Cervo de Cristal, água: Tartaruga Marinha, céu: Ave do Vento).
 * Permite trocar cores e brilho dinamicamente entre versões comuns e raras.
 */
export function createMountRig(
  env: 'terra' | 'agua' | 'ceu',
  mats: SharedMaterials,
): MountRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const primaryMat = new THREE.MeshStandardMaterial({ color: '#f2ddc0', roughness: 0.54, metalness: 0.04 });
  const secondaryMat = new THREE.MeshStandardMaterial({ color: '#2d9c96', roughness: 0.58, metalness: 0.08 });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: '#56e6de',
    emissive: new THREE.Color('#25b5ad'),
    emissiveIntensity: 0.62,
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: '#e6b84c',
    roughness: 0.26,
    metalness: 0.82,
  });
  const darkHoofMat = new THREE.MeshStandardMaterial({
    color: '#342c28',
    roughness: 0.38,
    metalness: 0.15,
  });

  const rarityRingMat = new THREE.MeshBasicMaterial({
    color: '#ffd978',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rarityRing = new THREE.Mesh(new THREE.RingGeometry(1.22, 1.56, 32), rarityRingMat);
  rarityRing.rotation.x = -Math.PI / 2;
  rarityRing.position.y = 0.08;
  root.add(rarityRing);

  let riderSeatY = 1.15;
  let leftLimb: THREE.Object3D | undefined;
  let rightLimb: THREE.Object3D | undefined;
  let leftBackLimb: THREE.Object3D | undefined;
  let rightBackLimb: THREE.Object3D | undefined;

  if (env === 'terra') {
    // Cervo de Cristal Majestoso — proporções elegantes e galhada ramificada em TubeGeometry
    addContactShadow(root, 1.38, mats);
    riderSeatY = 1.1;

    // Peitoral largo e torso esculpido em perfil orgânico
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), primaryMat);
    chest.scale.set(0.92, 1.02, 1.24);
    chest.position.set(0, 1.12, 0.38);
    chest.castShadow = true;
    body.add(chest);

    const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 0.95, 10, 16), primaryMat);
    belly.rotation.x = Math.PI / 2;
    belly.position.set(0, 1.08, -0.05);
    belly.castShadow = true;
    body.add(belly);

    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.46, 16, 14), primaryMat);
    rump.scale.set(0.94, 0.98, 1.12);
    rump.position.set(0, 1.1, -0.56);
    rump.castShadow = true;
    body.add(rump);

    // Crina / colar fofo ajustado no peito
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10), secondaryMat);
    ruff.scale.set(0.86, 1.08, 0.68);
    ruff.position.set(0, 1.24, 0.72);
    body.add(ruff);

    // Sela de veludo justa com borda dourada elegante
    const blanket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.425, 0.44, 0.68, 18, 1, false, -0.78, 1.56),
      secondaryMat,
    );
    blanket.rotation.z = Math.PI / 2;
    blanket.rotation.y = Math.PI / 2;
    blanket.position.set(0, 1.15, -0.04);
    body.add(blanket);

    const saddleSeat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.09, 0.54), secondaryMat);
    saddleSeat.position.set(0, 1.48, -0.04);
    body.add(saddleSeat);

    const saddleTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.032, 0.58), goldTrimMat);
    saddleTrim.position.set(0, 1.44, -0.04);
    body.add(saddleTrim);

    const girth = new THREE.Mesh(new THREE.TorusGeometry(0.415, 0.028, 8, 22), darkHoofMat);
    girth.position.set(0, 1.09, 0.06);
    body.add(girth);

    // Pescoço arqueado musculoso em TubeGeometry + cabeça refinada com focinho e orelhas
    const neckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.24, 0.56),
      new THREE.Vector3(0, 1.58, 0.78),
      new THREE.Vector3(0, 1.92, 0.88),
    ]);
    const neck = new THREE.Mesh(new THREE.TubeGeometry(neckCurve, 12, 0.23, 14, false), primaryMat);
    neck.castShadow = true;
    body.add(neck);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 2.02, 0.94);
    body.add(headGroup);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 14), primaryMat);
    skull.scale.set(0.92, 0.94, 1.18);
    skull.castShadow = true;
    headGroup.add(skull);

    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.36, 12), primaryMat);
    muzzle.rotation.x = Math.PI / 2 + 0.18;
    muzzle.position.set(0, -0.06, 0.32);
    headGroup.add(muzzle);

    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), darkHoofMat);
    noseTip.position.set(0, -0.075, 0.49);
    headGroup.add(noseTip);

    // Olhos nobres com reflexo especular
    addGlossyEyes(headGroup, 0.19, 0.05, 0.16, 0.058, '#1e5c5c', 1.12);

    // Orelhas pontudas e galhadas ramificadas de cristal luminoso
    ([-1, 1] as const).forEach((side) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 8), primaryMat);
      ear.position.set(side * 0.22, 0.16, -0.08);
      ear.rotation.z = side * -0.95;
      ear.rotation.x = -0.3;
      headGroup.add(ear);

      const mainAntlerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.13, 0.2, -0.04),
        new THREE.Vector3(side * 0.32, 0.56, -0.14),
        new THREE.Vector3(side * 0.56, 0.86, -0.06),
        new THREE.Vector3(side * 0.68, 1.16, 0.14),
      ]);
      const mainAntler = new THREE.Mesh(new THREE.TubeGeometry(mainAntlerCurve, 14, 0.045, 8, false), accentMat);
      headGroup.add(mainAntler);

      const tineA = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.3, 0.5, -0.12),
        new THREE.Vector3(side * 0.42, 0.72, 0.16),
      ]);
      headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tineA, 6, 0.032, 7, false), accentMat));

      const tineB = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.52, 0.8, -0.08),
        new THREE.Vector3(side * 0.72, 0.96, -0.22),
      ]);
      headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(tineB, 6, 0.028, 7, false), accentMat));
    });

    // Cauda elegante luminosa em tufos
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), accentMat);
    tail.scale.set(0.85, 1.25, 1.35);
    tail.position.set(0, 1.16, -1.04);
    body.add(tail);

    // 4 Pernas atléticas com joelho/canela refinados e cascos escuros
    const makeLeg = (px: number, pz: number): THREE.Group => {
      const p = new THREE.Group();
      p.position.set(px, 0.94, pz);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.095, 0.46, 10), primaryMat);
      upper.position.y = -0.2;
      upper.castShadow = true;
      p.add(upper);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.092, 8, 8), secondaryMat);
      knee.position.y = -0.44;
      p.add(knee);
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.062, 0.42, 10), primaryMat);
      lower.position.y = -0.64;
      lower.castShadow = true;
      p.add(lower);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.098, 0.14, 10), darkHoofMat);
      hoof.position.y = -0.88;
      p.add(hoof);
      body.add(p);
      return p;
    };
    leftLimb = makeLeg(-0.31, 0.52);
    rightLimb = makeLeg(0.31, 0.52);
    leftBackLimb = makeLeg(-0.31, -0.54);
    rightBackLimb = makeLeg(0.31, -0.54);
  } else if (env === 'agua') {
    // Tartaruga Marinha Ancestral — casco hexagonal em placas, recife de cristal e almofada tecida
    riderSeatY = 0.68;

    const foamMat = new THREE.MeshBasicMaterial({
      color: '#e6fcff',
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const foamInner = new THREE.Mesh(new THREE.RingGeometry(1.22, 1.56, 32), foamMat);
    foamInner.rotation.x = -Math.PI / 2;
    foamInner.position.y = 0.06;
    root.add(foamInner);

    const foamOuter = new THREE.Mesh(new THREE.RingGeometry(1.72, 1.88, 32), foamMat);
    foamOuter.rotation.x = -Math.PI / 2;
    foamOuter.position.y = 0.05;
    root.add(foamOuter);

    // Casco principal abaulado + borda esculpida dourada
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1.22, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55),
      primaryMat,
    );
    shell.scale.set(1.04, 0.72, 1.24);
    shell.position.y = 0.14;
    shell.castShadow = true;
    body.add(shell);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.14, 10, 28), secondaryMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.02, 1.2, 1);
    rim.position.y = 0.18;
    body.add(rim);

    const goldRim = new THREE.Mesh(new THREE.TorusGeometry(1.21, 0.036, 8, 28), goldTrimMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.scale.set(1.02, 1.2, 1);
    goldRim.position.y = 0.28;
    body.add(goldRim);

    // Placas hexagonais ornamentais no casco
    const plateOffsets: Array<[number, number, number]> = [
      [0, 0.88, 0.26],
      [-0.56, 0.72, 0.18],
      [0.56, 0.72, 0.18],
      [-0.48, 0.68, -0.45],
      [0.48, 0.68, -0.45],
      [0, 0.84, -0.35],
    ];
    plateOffsets.forEach(([px, py, pz]) => {
      const scute = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.14, 6), secondaryMat);
      scute.position.set(px, py, pz);
      scute.rotation.x = pz * 0.22;
      scute.rotation.z = -px * 0.34;
      body.add(scute);
    });

    // Almofada confortável no topo do casco
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.58, 0.18, 16), goldTrimMat);
    cushion.position.set(0, 0.96, 0.02);
    body.add(cushion);

    // Pequeno cristal luminoso atrás da sela
    const reefCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), accentMat);
    reefCrystal.scale.set(0.85, 1.55, 0.85);
    reefCrystal.position.set(0, 1.12, -0.78);
    reefCrystal.rotation.x = -0.32;
    body.add(reefCrystal);

    // Pescoço e cabeça gentil com olhos brilhantes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), secondaryMat);
    head.scale.set(0.98, 0.84, 1.28);
    head.position.set(0, 0.36, 1.54);
    body.add(head);

    addGlossyEyes(body, 0.24, 0.45, 1.78, 0.068, '#124c66', 1.15);

    // Nadadeiras curvas em formato de hidrofólio
    const makeFlipper = (side: -1 | 1, zOff: number, len: number): THREE.Group => {
      const p = new THREE.Group();
      p.position.set(side * 1.1, 0.18, zOff);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * len * 0.58, 0.02, -len * 0.14),
        new THREE.Vector3(side * len * 1.05, -0.04, -len * 0.42),
      ]);
      const fin = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, len > 0.7 ? 0.16 : 0.11, 8, false), secondaryMat);
      fin.scale.set(1, 0.45, 1.6);
      p.add(fin);
      body.add(p);
      return p;
    };
    leftLimb = makeFlipper(-1, 0.46, 1.05);
    rightLimb = makeFlipper(1, 0.46, 1.05);
    leftBackLimb = makeFlipper(-1, -0.78, 0.62);
    rightBackLimb = makeFlipper(1, -0.78, 0.62);
  } else {
    // Ave do Vento Mítica — corpo aerodinâmico, asas curvas em penas arredondadas e cauda em leque real
    addContactShadow(root, 1.28, mats);
    riderSeatY = 0.78;

    // Torso orgânico (frente cheia em +Z, afunilamento elegante para a cauda em -Z)
    const torsoCore = new THREE.Mesh(new THREE.CapsuleGeometry(0.46, 0.88, 10, 18), primaryMat);
    torsoCore.rotation.x = Math.PI / 2;
    torsoCore.scale.set(1.06, 1.0, 0.86);
    torsoCore.position.set(0, 0.66, 0.02);
    torsoCore.castShadow = true;
    body.add(torsoCore);

    // Gola emplumada real no peito
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), secondaryMat);
    chest.scale.set(1.04, 0.9, 1.08);
    chest.position.set(0, 0.62, 0.48);
    body.add(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 14), primaryMat);
    head.position.set(0, 1.0, 0.88);
    body.add(head);

    // Bico dourado curvado de águia celestial
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 8), goldTrimMat);
    beak.rotation.x = Math.PI / 2 + 0.16;
    beak.position.set(0, 0.95, 1.28);
    body.add(beak);

    addGlossyEyes(body, 0.21, 1.06, 1.08, 0.06, '#2e4e6e', 1.15);

    // 3 penas de crista varridas para trás
    for (let i = -1; i <= 1; i++) {
      const crestFeather = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.46 - Math.abs(i) * 0.08, 6), accentMat);
      crestFeather.position.set(i * 0.1, 1.26, 0.72 - Math.abs(i) * 0.05);
      crestFeather.rotation.x = -0.82;
      crestFeather.rotation.z = i * -0.22;
      body.add(crestFeather);
    }

    // Cauda em leque orgânico de 5 penas arredondadas sobrepostas + 2 fitas luminosas laterais
    for (let i = -2; i <= 2; i++) {
      const angle = i * 0.26;
      const tailLen = 0.72 - Math.abs(i) * 0.07;
      const f = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 12, 8),
        i === 0 ? primaryMat : Math.abs(i) === 1 ? secondaryMat : accentMat,
      );
      f.scale.set(0.76, 0.14, tailLen * 2.1);
      f.position.set(Math.sin(angle) * 0.46, 0.62 - Math.abs(i) * 0.015, -0.78 - Math.cos(angle) * 0.34);
      f.rotation.y = angle;
      f.rotation.x = 0.12;
      f.castShadow = true;
      body.add(f);
    }
    ([-1, 1] as const).forEach((side) => {
      const streamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.22, 0.64, -0.72),
        new THREE.Vector3(side * 0.44, 0.56, -1.35),
        new THREE.Vector3(side * 0.36, 0.44, -1.96),
      ]);
      const stream = new THREE.Mesh(new THREE.TubeGeometry(streamCurve, 12, 0.042, 7, false), goldTrimMat);
      body.add(stream);
    });

    // Asas majestosas orgânicas em leque sem frestas (base airfoil curva + 6 penas primárias arredondadas)
    const makeWing = (side: -1 | 1): THREE.Group => {
      const p = new THREE.Group();
      p.position.set(side * 0.42, 0.76, 0.08);

      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.36);
      wingShape.quadraticCurveTo(1.1, 0.46, 2.35, -0.02);
      wingShape.quadraticCurveTo(2.0, -0.45, 1.05, -0.52);
      wingShape.quadraticCurveTo(0.42, -0.58, 0, -0.42);
      wingShape.closePath();

      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.09,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      wingGeo.rotateX(-Math.PI / 2);
      if (side === -1) {
        wingGeo.scale(-1, 1, 1);
        wingGeo.computeVertexNormals();
      }
      const baseWing = new THREE.Mesh(wingGeo, primaryMat);
      baseWing.castShadow = true;
      p.add(baseWing);

      // Barra dourada elegante acompanhando a borda de ataque da asa
      const leadCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.06, 0.06, -0.34),
        new THREE.Vector3(side * 0.95, 0.08, -0.38),
        new THREE.Vector3(side * 1.92, 0.05, -0.14),
      ]);
      const leadTrim = new THREE.Mesh(new THREE.TubeGeometry(leadCurve, 12, 0.048, 8, false), goldTrimMat);
      p.add(leadTrim);

      // Penas primárias arredondadas e sobrepostas em degradê suave
      for (let f = 0; f < 6; f++) {
        const t = f / 5;
        const feather = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 10, 8),
          f >= 4 ? accentMat : f % 2 === 0 ? primaryMat : secondaryMat,
        );
        feather.scale.set(1.95 + t * 0.72, 0.16, 0.68 - t * 0.12);
        feather.position.set(
          side * (0.9 + t * 1.48),
          0.015 - t * 0.01,
          0.18 + t * 0.14,
        );
        feather.rotation.y = side * -(0.22 + t * 0.28);
        feather.castShadow = true;
        p.add(feather);
      }

      body.add(p);
      return p;
    };
    leftLimb = makeWing(-1);
    rightLimb = makeWing(1);
  }

  return {
    root,
    body,
    riderSeatY,
    primaryMat,
    secondaryMat,
    accentMat,
    rarityRing,
    leftLimb,
    rightLimb,
    leftBackLimb,
    rightBackLimb,
  };
}

/**
 * Ilha flutuante estilizada no céu (combinando com a Ave do Vento da Etapa 5B).
 */
export function createFloatingSkyIsland(
  radius: number,
  hasTree: boolean,
  mats: SharedMaterials,
): THREE.Group {
  const g = new THREE.Group();

  // Camada superior de grama fofa com borda arredondada
  const topMat = new THREE.MeshStandardMaterial({ color: '#61c65b', roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: '#459e4c', roughness: 0.88 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.96, 1.05, 16), topMat);
  top.position.y = -0.52;
  top.receiveShadow = true;
  g.add(top);

  const turfLip = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, 0.42, 7, 16), rimMat);
  turfLip.rotation.x = Math.PI / 2;
  turfLip.position.y = -0.92;
  g.add(turfLip);

  // Base rochosa esculpida em blocos irregulares (visual orgânico estilizado)
  const rockMat = new THREE.MeshStandardMaterial({ color: '#8f8375', roughness: 0.92, flatShading: true });
  const rockDarkMat = new THREE.MeshStandardMaterial({ color: '#6d6257', roughness: 0.94, flatShading: true });

  const belly = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.72, 1), rockMat);
  belly.scale.set(1.18, 0.62, 1.15);
  belly.position.y = -radius * 0.42;
  g.add(belly);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.56, radius * 0.9, 7), rockDarkMat);
  spire.rotation.x = Math.PI;
  spire.rotation.y = 0.4;
  spire.position.set(0.25, -radius * 0.88, -0.15);
  g.add(spire);

  // Contrafortes laterais de rocha
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(radius * 0.28, 0), i % 2 === 0 ? rockMat : rockDarkMat);
    chunk.scale.set(1.05, 1.35, 0.95);
    chunk.position.set(Math.cos(a) * radius * 0.52, -radius * 0.44 - (i % 2) * 0.8, Math.sin(a) * radius * 0.52);
    g.add(chunk);
  }

  // Pedrinhas flutuantes ao redor da ilha
  const miniOffsets: Array<[number, number, number, number]> = [
    [-radius * 0.95, -2.6, radius * 0.3, 0.85],
    [radius * 0.85, -3.4, -radius * 0.35, 0.65],
    [radius * 0.2, -radius * 1.15, radius * 0.55, 0.55],
  ];
  miniOffsets.forEach(([mx, my, mz, ms]) => {
    const mini = new THREE.Mesh(new THREE.DodecahedronGeometry(ms, 0), rockMat);
    mini.position.set(mx, my, mz);
    g.add(mini);
  });

  // Cristal flutuante embaixo dando energia mágica
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#63ece3',
    emissive: new THREE.Color('#28b8c9'),
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });
  const underCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), crystalMat);
  underCrystal.scale.set(0.75, 1.65, 0.75);
  underCrystal.position.y = -radius * 1.32 - 0.9;
  g.add(underCrystal);

  // Anel dourado luminoso no topo como marco aéreo
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.14, 8, 24),
    mats.ruinRune,
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.08;
  g.add(ring);

  if (hasTree) {
    const tree = createRoundTreeGroup(0.95, mats, true);
    tree.position.set(radius * 0.38, 0, -radius * 0.26);
    g.add(tree);
  }

  return g;
}

export interface StoryMarkerRig {
  group: THREE.Group;
  body: THREE.Object3D;
  ring: THREE.Mesh;
  beacon: THREE.Mesh;
}

/**
 * Personagem amigável da história da ilha (Lira no Bosque, Orin no Pico).
 */
export function createStoryNpcModel(
  cloakHex: string,
  accentHex: string,
  mats: SharedMaterials,
): StoryMarkerRig {
  const group = new THREE.Group();
  addContactShadow(group, 0.78, mats);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 1.0, 32), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  const body = new THREE.Group();
  group.add(body);

  const cloakMat = new THREE.MeshStandardMaterial({ color: cloakHex, roughness: 0.66, metalness: 0.06 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f4d3b0', roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: '#4f3a31', roughness: 0.52 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#e5b84c', roughness: 0.24, metalness: 0.85 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: '#e99488', roughness: 0.82 });
  const trimMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.65,
    roughness: 0.18,
    clearcoat: 1.0,
  });

  // Manto evasê esculpido via LatheGeometry com barra dourada
  const robePts = [
    new THREE.Vector2(0.01, 0.02),
    new THREE.Vector2(0.52, 0.04),
    new THREE.Vector2(0.42, 0.42),
    new THREE.Vector2(0.28, 0.88),
    new THREE.Vector2(0.24, 1.18),
    new THREE.Vector2(0.01, 1.2),
  ];
  const robe = new THREE.Mesh(new THREE.LatheGeometry(robePts, 20), cloakMat);
  robe.castShadow = true;
  body.add(robe);

  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.026, 8, 24), goldMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.06;
  body.add(hem);

  // Xale draped nos ombros
  const shawlPts = [
    new THREE.Vector2(0.44, 0.94),
    new THREE.Vector2(0.36, 1.12),
    new THREE.Vector2(0.24, 1.22),
  ];
  const shawl = new THREE.Mesh(new THREE.LatheGeometry(shawlPts, 18), trimMat);
  shawl.castShadow = true;
  body.add(shawl);

  // Cabeça expressiva com cabelo e olhos brilhantes
  const head = new THREE.Group();
  head.position.y = 1.48;
  body.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.29, 18, 16), skinMat);
  headMesh.castShadow = true;
  head.add(headMesh);

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.312, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.72),
    hairMat,
  );
  hairCap.position.set(0, 0.01, -0.04);
  hairCap.rotation.x = -0.3;
  head.add(hairCap);

  ([-1, 1] as const).forEach((side) => {
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.24, 6, 8), hairMat);
    lock.position.set(side * 0.24, -0.08, 0.04);
    head.add(lock);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), cheekMat);
    cheek.position.set(side * 0.16, -0.055, 0.24);
    cheek.scale.set(1.1, 0.6, 0.4);
    head.add(cheek);
  });

  addGlossyEyes(head, 0.1, 0.015, 0.262, 0.045, '#3b2b4a', 1.2);

  // Chapéu sábio com aba ondulada e faixa dourada
  const brimPts = [
    new THREE.Vector2(0.22, 0.19),
    new THREE.Vector2(0.46, 0.14),
    new THREE.Vector2(0.47, 0.16),
    new THREE.Vector2(0.24, 0.22),
  ];
  const hatBrim = new THREE.Mesh(new THREE.LatheGeometry(brimPts, 24), cloakMat);
  hatBrim.rotation.x = -0.1;
  hatBrim.position.y = 0.04;
  hatBrim.castShadow = true;
  head.add(hatBrim);

  const hatCrown = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.56, 16), cloakMat);
  hatCrown.position.set(0, 0.48, -0.04);
  hatCrown.rotation.x = -0.18;
  hatCrown.castShadow = true;
  head.add(hatCrown);

  const hatBand = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.025, 8, 22), goldMat);
  hatBand.rotation.x = Math.PI / 2 - 0.1;
  hatBand.position.set(0, 0.245, -0.01);
  head.add(hatBand);

  // Cajado esculpido segurando um cristal flutuante entre anéis de latão
  const staffCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.54, 0.02, 0.16),
    new THREE.Vector3(0.52, 0.85, 0.18),
    new THREE.Vector3(0.55, 1.62, 0.14),
  ]);
  const staff = new THREE.Mesh(new THREE.TubeGeometry(staffCurve, 12, 0.042, 8, false), mats.trunk);
  body.add(staff);

  const cradleRingA = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 8, 20), goldMat);
  cradleRingA.position.set(0.55, 1.78, 0.14);
  body.add(cradleRingA);

  const cradleRingB = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 20), goldMat);
  cradleRingB.rotation.y = Math.PI / 2;
  cradleRingB.position.set(0.55, 1.78, 0.14);
  body.add(cradleRingB);

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), trimMat);
  orb.position.set(0.55, 1.78, 0.14);
  body.add(orb);

  // Cristal indicador flutuante acima do personagem
  const beaconMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.9,
  });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), beaconMat);
  beacon.scale.set(0.85, 1.35, 0.85);
  beacon.position.y = 2.66;
  group.add(beacon);

  return { group, body, ring, beacon };
}

/**
 * Bilhete luminoso ou pedra rúnica antiga espalhada pela ilha.
 */
export function createStoryNoteModel(
  kind: 'bilhete' | 'ruina',
  accentHex: string,
  mats: SharedMaterials,
): StoryMarkerRig {
  const group = new THREE.Group();
  addContactShadow(group, 0.65, mats);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 28), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);

  const body = new THREE.Group();
  group.add(body);

  const glowMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.72,
    roughness: 0.25,
  });

  if (kind === 'bilhete') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.72, 8), mats.trunk);
    post.position.y = 0.36;
    body.add(post);

    const paperMat = new THREE.MeshStandardMaterial({
      color: '#fbf2da',
      emissive: new THREE.Color('#ffda7a'),
      emissiveIntensity: 0.25,
      roughness: 0.7,
    });
    const scroll = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.08), paperMat);
    scroll.position.set(0, 1.05, 0);
    scroll.rotation.x = -0.25;
    body.add(scroll);

    const seal = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), glowMat);
    seal.position.set(0, 0.95, 0.06);
    body.add(seal);
  } else {
    // Pedra rúnica antiga
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.35, 0.85), mats.ruinStone);
    plinth.position.y = 0.18;
    body.add(plinth);

    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.65, 0.34), mats.ruinCarved);
    tablet.position.y = 1.15;
    tablet.castShadow = true;
    body.add(tablet);

    const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
    rune.scale.set(0.85, 1.35, 0.35);
    rune.position.set(0, 1.28, 0.19);
    body.add(rune);
  }

  const beaconMat = new THREE.MeshBasicMaterial({
    color: accentHex,
    transparent: true,
    opacity: 0.9,
  });
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), beaconMat);
  beacon.scale.set(0.8, 1.35, 0.8);
  beacon.position.y = kind === 'ruina' ? 2.52 : 1.78;
  group.add(beacon);

  return { group, body, ring, beacon };
}




