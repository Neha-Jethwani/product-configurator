import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getVariant } from '../products/canopy';
import { product, useConfigStore } from '../store/configStore';
import { surfaces } from '../core/surfaces';
import { mapCanopy } from './canopyMapper';
import { registerCapture } from './previewCapture';

const SIDE_AZIMUTH = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 } as const;

function TentModel() {
  const variantId = useConfigStore((s) => s.config.variantId);
  const finish = useConfigStore((s) => s.config.options.frameFinish);
  const selected = useConfigStore((s) => s.selectedSection);
  const select = useConfigStore((s) => s.select);
  const invalidate = useThree((s) => s.invalidate);
  const variant = getVariant(product, variantId);
  const gltf = useGLTF(variant.modelUrl);

  // One CanvasTexture per section, fed by the same canvas the 2D editor uses.
  const textures = useMemo(() => new Map<string, THREE.CanvasTexture>(), []);
  const getTexture = (id: string) => {
    let t = textures.get(id);
    if (!t) {
      t = new THREE.CanvasTexture(surfaces.get(id));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      textures.set(id, t);
    }
    return t;
  };

  const mapped = useMemo(() => {
    // surfaces are re-sized on variant change; textures must follow the new canvas size
    textures.forEach((t, id) => { t.image = surfaces.get(id); t.needsUpdate = true; });
    return mapCanopy(gltf.scene, variant, product, getTexture);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene, variant]);

  // 2D -> 3D: any panel redraw flags its texture dirty and requests a frame.
  useEffect(() => surfaces.subscribe((id) => {
    const t = textures.get(id);
    if (t) { t.image = surfaces.get(id); t.needsUpdate = true; invalidate(); }
  }), [textures, invalidate]);

  // re-frame the camera whenever a different size (model) is loaded
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (!controls) return;
    const box = new THREE.Box3().setFromObject(mapped.root);
    const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
    const dist = Math.max(size.x, size.y) * 2.5;
    const dir = camera.position.clone().sub(controls.target).normalize();
    controls.target.set(0, mid.y, 0);
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.minDistance = dist * 0.45; controls.maxDistance = dist * 2.2;
    controls.update(); invalidate();
  }, [mapped, controls, camera, invalidate]);

  // option -> 3D (frame finish tints the metal material)
  useEffect(() => {
    mapped.frameMaterials.forEach((m) => m.color.set(finish === 'black' ? '#2a2c30' : '#ffffff'));
    invalidate();
  }, [finish, mapped, invalidate]);

  // selection highlight
  useEffect(() => {
    mapped.sectionMeshes.forEach((m, id) => { (m.material as THREE.MeshStandardMaterial).emissiveIntensity = id === selected ? 0.16 : 0; });
    invalidate();
  }, [selected, mapped, invalidate]);

  return (
    <primitive
      object={mapped.root}
      onClick={(e: any) => { const id = e.object?.userData?.sectionId; if (id) { e.stopPropagation(); select(id); } }}
      onPointerOver={(e: any) => { if (e.object?.userData?.sectionId) document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    />
  );
}

/** 3D follows 2D: selecting a panel swings the camera to that side. */
function CameraRig({ controls }: { controls: React.RefObject<OrbitControlsImpl> }) {
  const selected = useConfigStore((s) => s.selectedSection);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const target = useRef<{ az: number; pol: number; t: number } | null>(null);

  useEffect(() => {
    const def = product.sections.find((s) => s.id === selected);
    if (!def) return;
    target.current = { az: SIDE_AZIMUTH[def.side], pol: def.group === 'roof' ? 0.95 : 1.3, t: 0 };
    invalidate();
  }, [selected, invalidate]);

  useFrame((_, dt) => {
    const tg = target.current, c = controls.current;
    if (!tg || !c) return;
    const off = camera.position.clone().sub(c.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    const k = 1 - Math.exp(-dt * 6);
    sph.theta += wrap(tg.az - sph.theta) * k;
    sph.phi += (tg.pol - sph.phi) * k;
    camera.position.copy(c.target).add(new THREE.Vector3().setFromSpherical(sph));
    camera.lookAt(c.target);
    tg.t += dt;
    if (Math.abs(wrap(tg.az - sph.theta)) < 0.004 && Math.abs(tg.pol - sph.phi) < 0.004 || tg.t > 1.5) target.current = null;
    else invalidate();
  });
  return null;
}

function Capture() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    registerCapture((opts) => {
      const prev = camera.position.clone();
      if (opts?.side) {
        const sph = new THREE.Spherical().setFromVector3(prev.clone().setY(prev.y));
        sph.theta = SIDE_AZIMUTH[opts.side]; sph.phi = 1.15;
        camera.position.setFromSpherical(sph); camera.lookAt(0, 1.2, 0);
      }
      gl.render(scene, camera);
      const data = gl.domElement.toDataURL('image/jpeg', 0.88);
      camera.position.copy(prev); camera.lookAt(0, 1.2, 0);
      gl.render(scene, camera);
      return data;
    });
  }, [gl, scene, camera]);
  return null;
}

export default function Viewport3D() {
  const controls = useRef<OrbitControlsImpl>(null);
  return (
    <Canvas
      frameloop="demand" dpr={[1, 1.75]} shadows
      camera={{ position: [3.6, 2.6, 4.4], fov: 32, near: 0.1, far: 60 }}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }}
      style={{ touchAction: 'none' }}
    >
      <color attach="background" args={['#e9edf2']} />
      <hemisphereLight args={['#ffffff', '#b8c0cc', 1.15]} />
      <directionalLight position={[4, 7, 5]} intensity={2.1} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-5, 3, -4]} intensity={0.8} />
      <Suspense fallback={null}>
        <TentModel />
        <ContactShadows position={[0, 0.001, 0]} opacity={0.35} scale={9} blur={2.4} far={3} frames={1} />
      </Suspense>
      <OrbitControls ref={controls} makeDefault target={[0, 1.25, 0]} enableDamping={false}
        maxPolarAngle={Math.PI / 2.02} />
      <CameraRig controls={controls} />
      <Capture />
    </Canvas>
  );
}
