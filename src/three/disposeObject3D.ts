import * as THREE from 'three';

const TEXTURE_SLOTS = [
  'map',
  'emissiveMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'lightMap',
  'envMap',
  'specularMap',
  'displacementMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
] as const;

export interface DisposeStats {
  geometries: number;
  materials: number;
  textures: number;
}

/**
 * Recursively disposes every BufferGeometry, Material, and Texture attached to a
 * Three.js Object3D / Scene hierarchy without double-disposing shared resources.
 */
export function disposeThreeObjectTree(root: THREE.Object3D | null | undefined): DisposeStats {
  const stats: DisposeStats = { geometries: 0, materials: 0, textures: 0 };
  if (!root) return stats;

  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  const disposedTex = new Set<THREE.Texture>();

  const disposeMaterial = (mat: THREE.Material) => {
    if (disposedMats.has(mat)) return;
    disposedMats.add(mat);

    const matRecord = mat as unknown as Record<string, unknown>;
    for (const slot of TEXTURE_SLOTS) {
      const candidate = matRecord[slot];
      if (
        candidate &&
        typeof candidate === 'object' &&
        typeof (candidate as THREE.Texture).dispose === 'function' &&
        !disposedTex.has(candidate as THREE.Texture)
      ) {
        disposedTex.add(candidate as THREE.Texture);
        (candidate as THREE.Texture).dispose();
        stats.textures += 1;
      }
    }

    if (typeof mat.dispose === 'function') {
      mat.dispose();
      stats.materials += 1;
    }
  };

  root.traverse((obj) => {
    const meshLike = obj as unknown as {
      geometry?: THREE.BufferGeometry;
      material?: THREE.Material | THREE.Material[];
    };

    if (
      meshLike.geometry &&
      typeof meshLike.geometry.dispose === 'function' &&
      !disposedGeos.has(meshLike.geometry)
    ) {
      disposedGeos.add(meshLike.geometry);
      meshLike.geometry.dispose();
      stats.geometries += 1;
    }

    if (Array.isArray(meshLike.material)) {
      for (const m of meshLike.material) {
        if (m) disposeMaterial(m);
      }
    } else if (meshLike.material) {
      disposeMaterial(meshLike.material);
    }
  });

  if (root instanceof THREE.Scene) {
    if (root.environment && typeof root.environment.dispose === 'function' && !disposedTex.has(root.environment)) {
      disposedTex.add(root.environment);
      root.environment.dispose();
      stats.textures += 1;
    }
    if (
      root.background &&
      typeof (root.background as THREE.Texture).dispose === 'function' &&
      !disposedTex.has(root.background as THREE.Texture)
    ) {
      disposedTex.add(root.background as THREE.Texture);
      (root.background as THREE.Texture).dispose();
      stats.textures += 1;
    }
  }

  return stats;
}

const SAFE_HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;

export function sanitizeHexColor(input: string | undefined, fallback = '#A855F7'): string {
  const clean = (input || '').trim();
  return SAFE_HEX_COLOR_RE.test(clean) ? clean : fallback;
}

export interface Safe3DLabelAnchorInput {
  id: string;
  kind: string;
  title: string;
  subtitle?: string;
  extra?: string;
  color: string;
}

/**
 * Safely renders a projected 3D scene label badge using DOM nodes and textContent
 * (zero innerHTML / HTML parsing sinks).
 */
export function renderSafe3DLabel(el: HTMLElement, anc: Safe3DLabelAnchorInput): void {
  const doc = el.ownerDocument;
  const color = sanitizeHexColor(anc.color, '#A855F7');
  el.replaceChildren();

  const root = doc.createElement('div');

  if (anc.kind === 'roomPill' || anc.kind === 'exchangePill') {
    root.style.background = 'rgba(12,7,26,0.92)';
    root.style.border = `1.5px solid ${color}`;
    root.style.boxShadow = `0 0 12px ${color}55`;
    root.style.borderRadius = '999px';
    root.style.padding = '2px 10px';
    root.style.fontSize = '10px';
    root.style.fontWeight = '700';
    root.style.color = color;
    root.style.letterSpacing = '0.04em';
    root.appendChild(doc.createTextNode(anc.title));
    if (anc.subtitle) {
      const sub = doc.createElement('span');
      sub.style.color = '#E2E8F0';
      sub.style.fontWeight = '500';
      sub.textContent = ` · ${anc.subtitle}`;
      root.appendChild(sub);
    }
  } else if (anc.kind === 'crewBubble') {
    root.className = 'font-mono-num';
    root.style.background = '#FFFFFF';
    root.style.border = '1.5px solid #CBD5E1';
    root.style.borderRadius = '10px';
    root.style.padding = '3px 9px';
    root.style.fontSize = '10px';
    root.style.fontWeight = '700';
    root.style.color = '#0F172A';
    root.style.boxShadow = '0 4px 12px rgba(0,0,0,0.45)';
    root.textContent = anc.title;
  } else if (anc.kind === 'councilName') {
    root.style.background = 'rgba(12,7,26,0.94)';
    root.style.border = `1px solid ${color}`;
    root.style.borderRadius = '6px';
    root.style.padding = '2px 8px';
    root.style.fontSize = '10px';
    root.style.fontWeight = '700';
    root.style.color = color;
    root.appendChild(doc.createTextNode(anc.title));
    if (anc.extra) {
      const badge = doc.createElement('span');
      badge.style.marginLeft = '5px';
      badge.style.padding = '1px 5px';
      badge.style.borderRadius = '4px';
      badge.style.background = anc.extra === 'YES' ? '#00F59B' : '#FF3B5C';
      badge.style.color = '#04120a';
      badge.style.fontWeight = '800';
      badge.textContent = anc.extra;
      root.appendChild(badge);
    }
  } else if (anc.kind === 'councilBubble') {
    const isQuant = anc.id.includes('THE QUANT');
    const isMoggy = anc.id.includes('MOGGY');
    root.className = 'font-mono-num';
    if (isMoggy) {
      root.style.background = '#04140c';
      root.style.border = '2px solid #00F59B';
      root.style.outline = '2px solid #00F59B';
      root.style.outlineOffset = '2px';
      root.style.borderRadius = '2px';
      root.style.padding = '3px 10px';
      root.style.fontSize = '11px';
      root.style.fontWeight = '800';
      root.style.color = '#00F59B';
      root.style.letterSpacing = '0.04em';
    } else {
      root.style.background = isQuant ? '#04140c' : 'rgba(248,250,252,0.96)';
      root.style.border = `1.5px solid ${color}`;
      root.style.borderRadius = '8px';
      root.style.padding = '3px 9px';
      root.style.fontSize = '10px';
      root.style.fontWeight = '700';
      root.style.color = isQuant ? '#4ade80' : '#120a26';
      root.style.boxShadow = '0 2px 8px rgba(0,0,0,0.35)';
    }
    root.textContent = anc.title;
  } else if (anc.kind === 'councilVote') {
    const isYes = anc.title === 'YES';
    root.style.width = '30px';
    root.style.height = '30px';
    root.style.borderRadius = '999px';
    root.style.background = isYes ? '#064E3B' : '#7F1D1D';
    root.style.color = '#FFFFFF';
    root.style.display = 'flex';
    root.style.alignItems = 'center';
    root.style.justifyContent = 'center';
    root.style.fontSize = '10px';
    root.style.fontWeight = '800';
    root.style.border = `2px solid ${color}`;
    root.textContent = anc.title;
  } else if (anc.kind === 'planetLabel') {
    root.style.background = 'rgba(12,7,26,0.88)';
    root.style.border = `1px solid ${color}88`;
    root.style.borderRadius = '999px';
    root.style.padding = '1px 8px';
    root.style.fontSize = '10px';
    root.style.fontWeight = '600';
    root.style.color = '#E9D5FF';
    root.textContent = anc.title;
  } else if (anc.kind === 'sunLabel' || anc.kind === 'vortexLabel') {
    root.className = 'font-mono-num';
    root.style.background = 'rgba(12,7,26,0.92)';
    root.style.border = `1.5px solid ${color}`;
    root.style.borderRadius = '10px';
    root.style.padding = '3px 10px';
    root.style.textAlign = 'center';
    root.style.boxShadow = `0 0 14px ${color}55`;

    const titleEl = doc.createElement('div');
    titleEl.style.fontSize = '11px';
    titleEl.style.fontWeight = '700';
    titleEl.style.color = color;
    titleEl.textContent = anc.title;
    root.appendChild(titleEl);

    if (anc.subtitle) {
      const subEl = doc.createElement('div');
      subEl.style.fontSize = '10px';
      subEl.style.color = '#CBD5E1';
      subEl.textContent = anc.subtitle;
      root.appendChild(subEl);
    }
  } else if (anc.kind === 'categoryLabel') {
    root.style.fontSize = '10.5px';
    root.style.fontWeight = '700';
    root.style.color = color;
    root.style.letterSpacing = '0.04em';
    root.style.textShadow = `0 0 8px ${color}`;
    root.textContent = anc.title;
  } else if (anc.kind === 'laneLabel') {
    root.className = 'font-mono-num';
    root.style.fontSize = '10px';
    root.style.color = '#93C5FD';
    root.style.opacity = '0.85';
    root.textContent = anc.title;
  } else {
    root.style.fontSize = '10px';
    root.style.color = '#E2E8F0';
    root.textContent = anc.title;
  }

  el.appendChild(root);
}
