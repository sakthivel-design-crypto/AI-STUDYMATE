import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

/**
 * Futuristic3DBackground — a subtle, always-on WebGL ambience layer.
 *
 * Soft floating 3D forms (spheres / torus rings / capsules) and
 * a drifting particle field sit behind the whole app at low opacity,
 * parallaxing gently with the pointer. It adapts to the `.dark` class
 * on <html>, pauses when the tab is hidden, renders a single static
 * frame for prefers-reduced-motion, and degrades to a CSS gradient if
 * WebGL is unavailable — it must never crash the app.
 */

interface Floater {
  mesh: THREE.Mesh;
  baseY: number;
  floatSpeed: number;
  floatAmount: number;
  rotSpeed: THREE.Vector3;
  phase: number;
}

const PALETTE = {
  dark: {
    forms: [0x60a5fa, 0xa78bfa, 0x2dd4bf, 0xf472b6, 0xfbbf24],
    particle: 0xc4b5fd,
    formOpacity: 0.18,
    particleOpacity: 0.45,
    ambient: 0.55,
    key: 1.5,
  },
  light: {
    forms: [0x2563eb, 0x7c3aed, 0x0d9488, 0xdb2777, 0xd97706],
    particle: 0x7c3aed,
    formOpacity: 0.12,
    particleOpacity: 0.26,
    ambient: 0.95,
    key: 1.1,
  },
} as const;

export const Futuristic3DBackground: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;
    const isDark = (): boolean =>
      document.documentElement.classList.contains('dark');

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;
    let disposed = false;
    const disposables: Array<{ dispose: () => void }> = [];

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        55,
        window.innerWidth / Math.max(window.innerHeight, 1),
        0.1,
        100,
      );
      camera.position.set(0, 0, 14);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'low-power',
      });
      const pixelRatioCap = window.innerWidth < 640 ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.style.display = 'block';
      renderer.domElement.setAttribute('aria-hidden', 'true');
      mount.appendChild(renderer.domElement);

      /* ---------------- Lights ---------------- */
      const ambient = new THREE.AmbientLight(0xffffff, 0.6);
      scene.add(ambient);
      const keyLight = new THREE.PointLight(0x7c3aed, 60, 60, 1.6);
      keyLight.position.set(7, 6, 8);
      scene.add(keyLight);
      const violetLight = new THREE.PointLight(0x0d9488, 45, 60, 1.6);
      violetLight.position.set(-8, -5, 6);
      scene.add(violetLight);
      const rimLight = new THREE.DirectionalLight(0xffffff, 0.7);
      rimLight.position.set(-4, 8, 10);
      scene.add(rimLight);

      /* ---------------- Floating soft 3D forms ---------------- */
      const group = new THREE.Group();
      scene.add(group);

      const geometries: THREE.BufferGeometry[] = [
        new THREE.SphereGeometry(0.85, 36, 24),
        new THREE.TorusGeometry(0.85, 0.3, 20, 48),
        new THREE.CapsuleGeometry(0.5, 0.85, 10, 24),
        new THREE.SphereGeometry(0.62, 32, 22),
        new THREE.TorusGeometry(0.62, 0.22, 18, 44),
      ];
      geometries.forEach((g) => disposables.push(g));

      // Deterministic pseudo-random so the layout is stable per load.
      let seed = 42;
      const rand = (): number => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const floaters: Floater[] = [];
      const materials: THREE.MeshPhysicalMaterial[] = [];
      const COUNT = window.innerWidth < 640 ? 12 : 18;

      for (let i = 0; i < COUNT; i += 1) {
        const material = new THREE.MeshPhysicalMaterial({
          color: 0x7c3aed,
          metalness: 0.1,
          roughness: 0.28,
          transparent: true,
          opacity: 0.16,
          clearcoat: 1,
          clearcoatRoughness: 0.15,
          emissive: 0x4c1d95,
          emissiveIntensity: 0.18,
          flatShading: false,
        });
        materials.push(material);
        disposables.push(material);

        const mesh = new THREE.Mesh(
          geometries[i % geometries.length],
          material,
        );
        const scale = 0.35 + rand() * 1.15;
        mesh.scale.setScalar(scale);
        mesh.position.set(
          (rand() - 0.5) * 22,
          (rand() - 0.5) * 13,
          -2 - rand() * 7,
        );
        mesh.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
        group.add(mesh);

        floaters.push({
          mesh,
          baseY: mesh.position.y,
          floatSpeed: 0.25 + rand() * 0.5,
          floatAmount: 0.25 + rand() * 0.55,
          rotSpeed: new THREE.Vector3(
            (rand() - 0.5) * 0.35,
            (rand() - 0.5) * 0.45,
            (rand() - 0.5) * 0.2,
          ),
          phase: rand() * Math.PI * 2,
        });
      }

      /* ---------------- Particle field ---------------- */
      const PARTICLES = window.innerWidth < 640 ? 350 : 700;
      const positions = new Float32Array(PARTICLES * 3);
      for (let i = 0; i < PARTICLES; i += 1) {
        positions[i * 3] = (rand() - 0.5) * 30;
        positions[i * 3 + 1] = (rand() - 0.5) * 18;
        positions[i * 3 + 2] = -1 - rand() * 11;
      }
      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute(
        'position',
        new THREE.BufferAttribute(positions, 3),
      );
      disposables.push(particleGeometry);
      const particleMaterial = new THREE.PointsMaterial({
        color: 0xc4b5fd,
        size: 0.055,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      disposables.push(particleMaterial);
      const particles = new THREE.Points(particleGeometry, particleMaterial);
      scene.add(particles);

      /* ---------------- Theme adaptation ---------------- */
      const applyTheme = (): void => {
        const theme = isDark() ? PALETTE.dark : PALETTE.light;
        materials.forEach((material, i) => {
          material.color.setHex(theme.forms[i % theme.forms.length]);
          material.opacity = theme.formOpacity;
          material.emissiveIntensity = isDark() ? 0.22 : 0.08;
        });
        particleMaterial.color.setHex(theme.particle);
        particleMaterial.opacity = theme.particleOpacity;
        particleMaterial.blending = isDark()
          ? THREE.AdditiveBlending
          : THREE.NormalBlending;
        ambient.intensity = theme.ambient;
        keyLight.intensity = 60 * theme.key;
      };
      applyTheme();

      const themeObserver = new MutationObserver(applyTheme);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class'],
      });

      /* ---------------- Pointer parallax ---------------- */
      const pointer = { x: 0, y: 0 };
      const eased = { x: 0, y: 0 };
      const onPointerMove = (event: PointerEvent): void => {
        pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
        pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
      };
      window.addEventListener('pointermove', onPointerMove, { passive: true });

      /* ---------------- Resize ---------------- */
      const onResize = (): void => {
        if (!renderer) return;
        camera.aspect = window.innerWidth / Math.max(window.innerHeight, 1);
        camera.updateProjectionMatrix();
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, window.innerWidth < 640 ? 1.5 : 2),
        );
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (reducedMotion) renderer.render(scene, camera);
      };
      window.addEventListener('resize', onResize);

      /* ---------------- Animation loop ---------------- */
      const clock = new THREE.Clock();
      let running = false;

      const renderFrame = (): void => {
        const t = clock.getElapsedTime();
        floaters.forEach((f) => {
          f.mesh.position.y =
            f.baseY + Math.sin(t * f.floatSpeed + f.phase) * f.floatAmount;
          f.mesh.rotation.x += f.rotSpeed.x * 0.016;
          f.mesh.rotation.y += f.rotSpeed.y * 0.016;
          f.mesh.rotation.z += f.rotSpeed.z * 0.016;
        });
        particles.rotation.y = t * 0.012;
        particles.position.y = Math.sin(t * 0.08) * 0.35;

        eased.x += (pointer.x - eased.x) * 0.035;
        eased.y += (pointer.y - eased.y) * 0.035;
        group.rotation.y = eased.x * 0.14;
        group.rotation.x = eased.y * 0.09;
        camera.position.x = eased.x * 0.9;
        camera.position.y = -eased.y * 0.6;
        camera.lookAt(0, 0, -2);

        renderer?.render(scene, camera);
      };

      const loop = (): void => {
        if (disposed) return;
        renderFrame();
        rafId = requestAnimationFrame(loop);
      };

      const start = (): void => {
        if (running || disposed || reducedMotion) return;
        running = true;
        clock.start();
        rafId = requestAnimationFrame(loop);
      };
      const stop = (): void => {
        running = false;
        cancelAnimationFrame(rafId);
      };

      const onVisibility = (): void => {
        if (document.hidden) stop();
        else start();
      };
      document.addEventListener('visibilitychange', onVisibility);

      if (reducedMotion) {
        // One calm, static frame — no loop, no parallax.
        renderFrame();
      } else if (!document.hidden) {
        start();
      }

      /* ---------------- Cleanup ---------------- */
      return () => {
        disposed = true;
        stop();
        themeObserver.disconnect();
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('resize', onResize);
        document.removeEventListener('visibilitychange', onVisibility);
        disposables.forEach((d) => d.dispose());
        if (renderer) {
          renderer.dispose();
          renderer.forceContextLoss();
          renderer.domElement.remove();
          renderer = null;
        }
      };
    } catch (error) {
      // WebGL unavailable / context creation failed: CSS gradient fallback.
      console.warn('[Futuristic3DBackground] WebGL unavailable, using gradient fallback.', error);
      if (renderer) {
        try {
          renderer.dispose();
          renderer.domElement.remove();
        } catch {
          /* already gone */
        }
        renderer = null;
      }
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          /* ignore */
        }
      });
      setWebglFailed(true);
      return undefined;
    }
  }, []);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(60rem_40rem_at_85%_-10%,rgba(37,99,235,0.16),transparent_60%),radial-gradient(50rem_36rem_at_-10%_30%,rgba(124,58,237,0.14),transparent_60%),radial-gradient(44rem_32rem_at_50%_115%,rgba(13,148,136,0.14),transparent_60%)]"
      />
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-50 dark:opacity-70"
    />
  );
};

export default Futuristic3DBackground;
