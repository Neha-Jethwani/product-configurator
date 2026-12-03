import * as THREE from 'three';
import type { ProductDefinition, VariantDef } from '../types/product';

export interface MappedModel {
  root: THREE.Group;
  sectionMeshes: Map<string, THREE.Mesh>;
  frameMaterials: THREE.MeshStandardMaterial[];
}

const tangent = {
  front: (p: THREE.Vector3) => p.x,
  back: (p: THREE.Vector3) => -p.x,
  right: (p: THREE.Vector3) => -p.z,
  left: (p: THREE.Vector3) => p.z,
};

/**
 * Product-specific strategy: takes the supplied canopy GLB (one welded fabric mesh with a
 * baked UV atlas) and re-cuts the outer fabric into 8 independent surfaces (4 valances +
 * 4 roof slopes), each with its own planar UVs and its own material -> own CanvasTexture.
 * Another product would ship its own mapper (or named meshes) with the same return type.
 */
export function mapCanopy(
  gltfScene: THREE.Object3D, variant: VariantDef, product: ProductDefinition,
  getTexture: (id: string) => THREE.Texture,
): MappedModel {
  const src = gltfScene.clone(true);
  src.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(src.matrixWorld).invert();

  let outer: THREE.Mesh | undefined;
  const frameMaterials: THREE.MeshStandardMaterial[] = [];
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat.name === 'fabric_Mat') outer = m;
    else if (mat.name === 'Metal_mat') {
      m.material = mat.clone();
      frameMaterials.push(m.material as THREE.MeshStandardMaterial);
    } else if (mat.name === 'Inner_fabric') {
      m.material = mat.clone();
      (m.material as THREE.MeshStandardMaterial).color.set('#f4f4f2');
    }
  });
  if (!outer) throw new Error('fabric mesh not found in model');

  const geo = outer.geometry as THREE.BufferGeometry;
  const m4 = new THREE.Matrix4().multiplyMatrices(rootInv, outer.matrixWorld);
  const posA = geo.getAttribute('position'), norA = geo.getAttribute('normal');
  const index = geo.index;
  const triCount = (index ? index.count : posA.count) / 3;
  const P = Array.from({ length: posA.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(posA, i).applyMatrix4(m4));
  const N = Array.from({ length: posA.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(norA, i).transformDirection(m4));

  const box = new THREE.Box3().setFromPoints(P);
  const half = Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z);
  const apexY = box.max.y;
  const vTop = box.min.y + variant.valanceRatio * (box.max.y - box.min.y);
  const seamTolerance = 0.05 * (box.max.y - box.min.y);

  type Bucket = { v: number[]; n: number[]; uv: number[]; s: number[] };
  const buckets = new Map<string, Bucket>();
  const slopeOf = (p: THREE.Vector3, side: keyof typeof tangent) => {
    const out = side === 'front' ? p.z : side === 'back' ? -p.z : side === 'right' ? p.x : -p.x;
    return Math.hypot(out, apexY - p.y);
  };
  let slopeMax = 1e-6;

  for (let t = 0; t < triCount; t++) {
    const ids = [0, 1, 2].map((k) => (index ? index.getX(t * 3 + k) : t * 3 + k));
    const c = P[ids[0]].clone().add(P[ids[1]]).add(P[ids[2]]).multiplyScalar(1 / 3);
    const side = (Math.abs(c.x) > Math.abs(c.z) ? (c.x > 0 ? 'right' : 'left') : c.z > 0 ? 'front' : 'back') as keyof typeof tangent;
    // valance = near-vertical band near the bottom; the surface angle (not height alone) keeps the seam clean
    const fn = new THREE.Vector3().subVectors(P[ids[1]], P[ids[0]]).cross(new THREE.Vector3().subVectors(P[ids[2]], P[ids[0]])).normalize();
    const group = c.y < vTop + seamTolerance && Math.abs(fn.y) < 0.55 ? 'valance' : 'roof';
    const id = `${group}-${side}`;
    const b = buckets.get(id) ?? { v: [], n: [], uv: [], s: [] };
    for (const i of ids) {
      const p = P[i];
      b.v.push(p.x, p.y, p.z); b.n.push(N[i].x, N[i].y, N[i].z);
      const u = (tangent[side](p) / half + 1) / 2;
      if (group === 'valance') b.uv.push(u, THREE.MathUtils.clamp((p.y - box.min.y) / (vTop - box.min.y), 0, 1));
      else { const s = slopeOf(p, side); slopeMax = Math.max(slopeMax, s); b.s.push(s); b.uv.push(u, 0); }
    }
    buckets.set(id, b);
  }
  // roof v = 1 at the apex (top of canvas), 0 at the eave
  for (const [id, b] of buckets) if (id.startsWith('roof')) for (let k = 0; k < b.s.length; k++) b.uv[k * 2 + 1] = 1 - b.s[k] / slopeMax;

  const root = new THREE.Group();
  const sectionMeshes = new Map<string, THREE.Mesh>();
  for (const s of product.sections) {
    const b = buckets.get(s.id);
    if (!b) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.v, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    const mat = new THREE.MeshStandardMaterial({
      map: getTexture(s.id), roughness: 0.78, metalness: 0, side: THREE.DoubleSide,
      emissive: new THREE.Color('#2b50ff'), emissiveIntensity: 0,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = s.id; mesh.userData.sectionId = s.id;
    mesh.castShadow = true;
    root.add(mesh); sectionMeshes.set(s.id, mesh);
  }
  outer.visible = false;
  src.add(root);
  return { root: src as unknown as THREE.Group, sectionMeshes, frameMaterials };
}
