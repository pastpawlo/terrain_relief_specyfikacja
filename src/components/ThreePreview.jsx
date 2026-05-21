import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// bundle: wynik buildAll(); layerColors: { id: hex }
export default function ThreePreview({ bundle, layerColors }) {
  const mountRef = useRef(null);
  const stateRef = useRef(null);

  // init renderer once
  useEffect(() => {
    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x15151a);
    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / mount.clientHeight, 0.1, 5000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 1.0);
    dir.position.set(120, 200, 80);
    scene.add(dir);
    const dir2 = new THREE.DirectionalLight(0xffffff, 0.4);
    dir2.position.set(-100, 80, -120);
    scene.add(dir2);

    const group = new THREE.Group();
    scene.add(group);

    let raf;
    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      if (!mount.clientWidth) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener('resize', onResize);

    stateRef.current = { scene, camera, renderer, controls, group };

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      stateRef.current = null;
    };
  }, []);

  // rebuild meshes when bundle/colors change
  useEffect(() => {
    const st = stateRef.current;
    if (!st || !bundle) return;
    const { group, camera, controls } = st;
    while (group.children.length) group.remove(group.children[0]);

    // teren — vertex colors
    const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, flatShading: false });
    const terrainMesh = new THREE.Mesh(bundle.terrain.previewGeometry, terrainMat);
    group.add(terrainMesh);

    // haczyki
    if (bundle.hookGeo) {
      const m = new THREE.Mesh(bundle.hookGeo.geometry, new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.9 }));
      group.add(m);
    }
    // śnieg
    if (bundle.snow) {
      const m = new THREE.Mesh(bundle.snow.geometry, new THREE.MeshStandardMaterial({ color: layerColors.snow || '#ffffff', roughness: 0.85 }));
      group.add(m);
    }
    // trasa — translucent
    if (bundle.routeGeo) {
      const m = new THREE.Mesh(bundle.routeGeo.geometry, new THREE.MeshStandardMaterial({
        color: layerColors.route || '#e23b2e', transparent: true, opacity: 0.8, roughness: 0.4, emissive: new THREE.Color(layerColors.route || '#e23b2e'), emissiveIntensity: 0.15,
      }));
      group.add(m);
    }

    // dopasuj kamerę do bbox
    const box = new THREE.Box3().setFromObject(group);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    controls.target.copy(center);
    camera.position.set(center.x + maxDim * 0.8, center.y + maxDim * 0.9, center.z + maxDim * 1.1);
    camera.near = maxDim / 100;
    camera.far = maxDim * 100;
    camera.updateProjectionMatrix();
  }, [bundle, layerColors]);

  return <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />;
}
