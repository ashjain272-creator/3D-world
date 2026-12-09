import * as THREE from 'three';
import type { Face } from './schema';

/**
 * Face decals: brows, eyes and a mouth drawn on a transparent canvas, mounted on the front of a
 * figure's head (the skin shows round them). One texture per expression, cached.
 */
const cache = new Map<Face, THREE.CanvasTexture>();

export function faceTexture(face: Face): THREE.CanvasTexture {
  const hit = cache.get(face);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const ink = '#1a120e';
  // eyes: whites, irises, pupils, a catch-light; shocked eyes are wide, angry ones narrowed
  const open = face === 'shocked' ? 1.35 : face === 'angry' || face === 'clenched' ? 0.6 : face === 'smirk' ? 0.8 : 1;
  for (const sx of [-1, 1]) {
    const x = 128 + sx * 46;
    const y = 112;
    g.fillStyle = '#fbf8f2';
    g.beginPath();
    g.ellipse(x, y, 24, 20 * open, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = ink;
    g.stroke();
    const look = face === 'worried' ? -4 : 0;
    g.fillStyle = '#4a3020';
    g.beginPath();
    g.arc(x + look * sx * 0.3, y + look, face === 'shocked' ? 10 : 12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = ink;
    g.beginPath();
    g.arc(x + look * sx * 0.3, y + look, face === 'shocked' ? 5 : 6.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(x + 5, y - 6, 3.5, 0, Math.PI * 2);
    g.fill();
    // brows
    g.lineWidth = 9;
    g.strokeStyle = ink;
    g.beginPath();
    const inner = 128 + sx * 20;
    const outer = 128 + sx * 66;
    const b = 76;
    if (face === 'angry' || face === 'clenched') {
      g.moveTo(inner, b + 14);
      g.lineTo(outer, b - 4);
    } else if (face === 'worried') {
      g.moveTo(inner, b - 8);
      g.lineTo(outer, b + 8);
    } else if (face === 'shocked') {
      g.moveTo(inner, b - 18);
      g.quadraticCurveTo((inner + outer) / 2, b - 30, outer, b - 14);
    } else if (face === 'smirk' && sx > 0) {
      g.moveTo(inner, b - 10);
      g.lineTo(outer, b - 2);
    } else {
      g.moveTo(inner, b);
      g.lineTo(outer, b);
    }
    g.stroke();
  }
  // mouth
  g.lineWidth = 7;
  g.strokeStyle = ink;
  g.fillStyle = '#5a1a1a';
  g.beginPath();
  const my = 186;
  switch (face) {
    case 'shocked':
      g.ellipse(128, my, 18, 24, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      break;
    case 'worried':
      g.moveTo(98, my + 8);
      g.quadraticCurveTo(128, my - 10, 158, my + 8);
      g.stroke();
      break;
    case 'angry':
      g.moveTo(96, my + 6);
      g.quadraticCurveTo(128, my - 8, 160, my + 6);
      g.lineTo(96, my + 6);
      g.fill();
      g.stroke();
      break;
    case 'clenched':
      g.fillStyle = '#f4f0e8';
      g.rect(96, my - 12, 64, 22);
      g.fill();
      g.stroke();
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(96, my);
      g.lineTo(160, my);
      for (let x = 108; x < 160; x += 12) {
        g.moveTo(x, my - 12);
        g.lineTo(x, my + 10);
      }
      g.stroke();
      break;
    case 'smirk':
      g.moveTo(100, my + 2);
      g.quadraticCurveTo(136, my + 10, 162, my - 12);
      g.stroke();
      break;
    default:
      g.moveTo(104, my);
      g.quadraticCurveTo(128, my + 8, 152, my);
      g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(face, tex);
  return tex;
}
