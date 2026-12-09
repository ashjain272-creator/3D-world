import * as THREE from 'three';
import type { PropKind } from './schema';

/**
 * Lore props for the story: a carved stone monument, a blueprint on a drafting table, a warning
 * monitor whose countdown runs on the shot clock, and a framed photograph on an easel. Faces are
 * drawn on canvases; `update(t)` redraws anything that changes with time.
 */
export interface LoreProp {
  group: THREE.Group;
  update(t: number): void;
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function texture(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A little deterministic grain for stone and paper. */
function grain(g: CanvasRenderingContext2D, w: number, h: number, n: number, alpha: number, seed = 1) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rnd() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function monument(lines: string[]): LoreProp {
  const [c, g] = canvas(512, 768);
  g.fillStyle = '#9a9184';
  g.fillRect(0, 0, 512, 768);
  grain(g, 512, 768, 9000, 0.18, 3);
  // a weathered border and a carved sun disc over the lines
  g.strokeStyle = 'rgba(40,34,28,0.55)';
  g.lineWidth = 10;
  g.strokeRect(26, 26, 460, 716);
  g.beginPath();
  g.arc(256, 150, 62, 0, Math.PI * 2);
  g.stroke();
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 74, 150 + Math.sin(a) * 74);
    g.lineTo(256 + Math.cos(a) * 98, 150 + Math.sin(a) * 98);
    g.stroke();
  }
  // carved letters: a dark cut with a light lower lip
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const rows = lines.length ? lines : ['NEVER LOOK UP', 'NEVER CROSS'];
  rows.forEach((row, i) => {
    // one carved line per row, as large as fits between the borders
    const y = 330 + i * 140;
    let size = 84;
    g.font = `900 ${size}px Georgia, 'Times New Roman', serif`;
    while (size > 30 && g.measureText(row).width > 420) {
      size -= 2;
      g.font = `900 ${size}px Georgia, 'Times New Roman', serif`;
    }
    g.fillStyle = 'rgba(235,228,214,0.55)';
    g.fillText(row, 256, y + 3);
    g.fillStyle = '#2a241e';
    g.fillText(row, 256, y);
  });
  const tex = texture(c);
  const stone = new THREE.MeshStandardMaterial({ color: '#a39a8c', roughness: 0.92 });
  const face = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: -2.5, roughness: 0.9 });
  const group = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 1.2), stone);
  plinth.position.y = 0.225;
  const step = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 1.6), stone);
  step.position.y = 0.09;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.55, 0.42), [stone, stone, stone, stone, face, stone]);
  slab.position.y = 0.45 + 1.275;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.16, 0.54), stone);
  cap.position.y = 0.45 + 2.55 + 0.08;
  for (const m of [plinth, step, slab, cap]) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return { group, update: () => undefined };
}

function blueprint(): LoreProp {
  const [c, g] = canvas(1024, 704);
  g.fillStyle = '#123a7a';
  g.fillRect(0, 0, 1024, 704);
  g.strokeStyle = 'rgba(160,200,255,0.18)';
  g.lineWidth = 1;
  for (let x = 0; x < 1024; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 704);
    g.stroke();
  }
  for (let y = 0; y < 704; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(1024, y);
    g.stroke();
  }
  g.strokeStyle = '#e8f2ff';
  g.lineWidth = 3;
  // elevation of the floating decks over the tower, with the lift shafts and cables
  g.beginPath();
  g.moveTo(80, 640);
  g.lineTo(944, 640);
  g.stroke();
  g.strokeRect(470, 300, 84, 340);
  for (const [cx, w] of [
    [512, 300],
    [230, 150],
    [800, 170],
  ] as const) {
    g.beginPath();
    g.moveTo(cx - w / 2, 170);
    g.lineTo(cx + w / 2, 170);
    g.lineTo(cx + w * 0.12, 240);
    g.lineTo(cx - w * 0.12, 240);
    g.closePath();
    g.stroke();
  }
  g.setLineDash([10, 8]);
  for (const x of [490, 534]) {
    g.beginPath();
    g.moveTo(x, 300);
    g.lineTo(x, 240);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(362, 170);
  g.quadraticCurveTo(300, 420, 160, 640);
  g.moveTo(662, 170);
  g.quadraticCurveTo(730, 420, 880, 640);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#e8f2ff';
  g.font = '700 30px "JetBrains Mono", monospace';
  g.fillText('DECK ARRAY / LIFT SHAFTS A-D', 70, 70);
  g.font = '400 20px "JetBrains Mono", monospace';
  g.fillText('ELEV. 318 m   LOAD 4.1e6 kg   CLASS: SEALED', 70, 104);
  g.fillText('DO NOT CROSS ABOVE 140 m', 640, 690);
  grain(g, 1024, 704, 3000, 0.06, 5);
  const tex = texture(c);
  const group = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#5a3e2a', roughness: 0.7 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 1.1), wood);
  top.position.y = 0.9;
  top.rotation.x = -0.18;
  group.add(top);
  for (const [x, z] of [
    [-0.7, -0.45],
    [0.7, -0.45],
    [-0.7, 0.45],
    [0.7, 0.45],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.06), wood);
    leg.position.set(x, 0.45 + z * 0.1, z);
    group.add(leg);
  }
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.03), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.15 }));
  sheet.rotation.x = -Math.PI / 2 - 0.18;
  sheet.position.y = 0.935;
  group.add(sheet);
  group.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return { group, update: () => undefined };
}

function monitor(countdown: number): LoreProp {
  const [c, g] = canvas(1024, 640);
  const tex = texture(c);
  let shown = '';
  const draw = (t: number) => {
    const left = Math.max(0, countdown - t);
    const mm = Math.floor(left / 60);
    const ss = Math.floor(left % 60);
    const cs = Math.floor((left * 100) % 100);
    const label = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    const blink = Math.floor(t * 2.5) % 2 === 0;
    const key = label + blink;
    if (key === shown) return;
    shown = key;
    g.fillStyle = '#070205';
    g.fillRect(0, 0, 1024, 640);
    // scan lines and a red frame
    g.fillStyle = 'rgba(255,40,40,0.05)';
    for (let y = 0; y < 640; y += 4) g.fillRect(0, y, 1024, 2);
    g.strokeStyle = '#ff2a2a';
    g.lineWidth = 14;
    g.strokeRect(20, 20, 984, 600);
    // hazard stripes
    for (let x = -40; x < 1024; x += 56) {
      g.fillStyle = '#ffcc00';
      g.beginPath();
      g.moveTo(x, 40);
      g.lineTo(x + 28, 40);
      g.lineTo(x + 58, 92);
      g.lineTo(x + 30, 92);
      g.closePath();
      g.fill();
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = blink ? '#ff3030' : '#b01818';
    g.font = '900 150px Inter, Arial, sans-serif';
    g.fillText('WARNING', 512, 200);
    g.fillStyle = '#ffe9e0';
    g.font = '700 34px "JetBrains Mono", monospace';
    g.fillText('DECK ARRAY DESCENT IMMINENT', 512, 300);
    g.fillStyle = '#ff5a3a';
    g.font = '700 168px "JetBrains Mono", monospace';
    g.fillText(label, 512, 452);
    g.fillStyle = '#ffb0a0';
    g.font = '500 26px "JetBrains Mono", monospace';
    g.fillText('SECTOR 7  /  LUMEN PLAZA  /  EVACUATE', 512, 570);
    tex.needsUpdate = true;
  };
  draw(0);
  const group = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: '#16181c', metalness: 0.6, roughness: 0.35 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 10), dark);
  post.position.y = 0.65;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.06, 20), dark);
  foot.position.y = 0.03;
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.08, 0.12), dark);
  box.position.y = 1.85;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.0), new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 2.2, roughness: 0.75, metalness: 0 }));
  screen.position.set(0, 1.85, 0.062);
  for (const m of [post, foot, box]) {
    m.castShadow = true;
    group.add(m);
  }
  group.add(screen);
  // the screen washes red light over whoever stands before it
  const glow = new THREE.PointLight('#ff3a2a', 6, 9, 1.6);
  glow.position.set(0, 1.1, 1.3);
  group.add(glow);
  return { group, update: draw };
}

function photo(lines: string[]): LoreProp {
  const [c, g] = canvas(512, 640);
  // a faded print: two figures under the decks, a date written below
  const sky = g.createLinearGradient(0, 0, 0, 480);
  sky.addColorStop(0, '#c9b48a');
  sky.addColorStop(1, '#e8d8b0');
  g.fillStyle = '#efe6d2';
  g.fillRect(0, 0, 512, 640);
  g.fillStyle = sky;
  g.fillRect(36, 36, 440, 440);
  g.fillStyle = '#6a5a44';
  g.beginPath();
  g.ellipse(256, 120, 170, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(244, 140, 24, 340);
  g.fillStyle = '#3a3026';
  for (const [x, h] of [
    [190, 120],
    [320, 104],
  ] as const) {
    g.beginPath();
    g.arc(x, 476 - h - 16, 15, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x - 15, 476 - h, 30, h);
  }
  grain(g, 512, 640, 4000, 0.1, 7);
  g.fillStyle = '#4a3a2a';
  g.font = 'italic 34px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(lines[0] ?? 'the last day, before', 256, 548);
  g.font = 'italic 26px Georgia, serif';
  g.fillText(lines[1] ?? '', 256, 594);
  const tex = texture(c);
  const group = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#b08a3a', metalness: 0.8, roughness: 0.35 });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.04), gold);
  frame.position.y = 1.3;
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
  pic.position.set(0, 1.3, 0.021);
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3424', roughness: 0.7 });
  const group2 = new THREE.Group();
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.5, 0.04), wood);
    leg.position.set(s * 0.22, 0.72, 0.05);
    leg.rotation.z = s * -0.08;
    group2.add(leg);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.5, 0.04), wood);
  back.position.set(0, 0.72, -0.3);
  back.rotation.x = -0.25;
  group2.add(back);
  group.add(frame, pic, group2);
  frame.rotation.x = pic.rotation.x = -0.08;
  return { group, update: () => undefined };
}

export function makeLoreProp(kind: PropKind, opts: { text?: string[]; countdown?: number } = {}): LoreProp {
  switch (kind) {
    case 'monument':
      return monument(opts.text ?? []);
    case 'blueprint':
      return blueprint();
    case 'monitor':
      return monitor(opts.countdown ?? 90);
    case 'photo':
      return photo(opts.text ?? []);
  }
}

/** The countdown text the monitor shows at time t (seconds into the shot). */
export function countdownLabel(start: number, t: number): string {
  const left = Math.max(0, start - t);
  return `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}.${String(Math.floor((left * 100) % 100)).padStart(2, '0')}`;
}
