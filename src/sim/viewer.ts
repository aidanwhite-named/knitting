import {
  AmbientLight, BufferAttribute, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry,
  LineBasicMaterial, LineLoop, BufferGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene,
  TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Profile } from './profile';

const SEGMENTS = 48;
const ACCENT = 0xc8643b;

/** Three.js lathe preview. update() rebuilds the mesh; the camera refits only on big size changes. */
export class Viewer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(40, 1, 0.01, 1000);
  private readonly controls: OrbitControls;
  private readonly group = new Group();
  private readonly resize: ResizeObserver;
  private fittedSize = 0;

  constructor(private readonly container: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.append(this.renderer.domElement);
    this.scene.background = new Color(0xfaf7f2);
    this.scene.add(new HemisphereLight(0xffffff, 0xd9cfc4, 1.6));
    this.scene.add(new AmbientLight(0xffffff, 0.35));
    const sun = new DirectionalLight(0xffffff, 1.4);
    sun.position.set(3, 5, 4);
    this.scene.add(sun);
    this.scene.add(this.group);
    this.camera.position.set(0, 2, 6);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.addEventListener('change', () => this.render());
    this.resize = new ResizeObserver(() => this.onResize());
    this.resize.observe(container);
    this.onResize();
  }

  update(profile: Profile, roundColors: string[], highlightRound?: number): void {
    this.clear();
    const pts = profile.points;
    if (pts.length < 2) { this.render(); return; }

    const lathe = new LatheGeometry(pts.map((p) => new Vector2(Math.max(p.r, 0.0001), p.z)), SEGMENTS);
    // LatheGeometry vertices: for each segment, every profile point in order.
    const colors = new Float32Array(lathe.attributes.position.count * 3);
    const c = new Color();
    for (let v = 0; v < lathe.attributes.position.count; v++) {
      const j = v % pts.length;
      const ri = Math.max(1, pts[j].roundIndex);
      c.set(roundColors[ri - 1] ?? roundColors[0] ?? '#e8b4b8');
      colors.set([c.r, c.g, c.b], v * 3);
    }
    lathe.setAttribute('color', new BufferAttribute(colors, 3));
    this.group.add(new Mesh(lathe, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.9 })));

    const size = Math.max(profile.heightCm, profile.maxDiameterCm, 0.5);
    const lineMat = new LineBasicMaterial({ color: 0x5a4d44, transparent: true, opacity: 0.35 });
    for (const p of pts.slice(1)) {
      if (p.r <= 0) continue;
      const circle: Vector3[] = [];
      const rr = p.r + size * 0.002;
      for (let k = 0; k < 64; k++) {
        const a = (k / 64) * Math.PI * 2;
        circle.push(new Vector3(Math.cos(a) * rr, p.z, Math.sin(a) * rr));
      }
      this.group.add(new LineLoop(new BufferGeometry().setFromPoints(circle), lineMat));
    }

    const hp = highlightRound !== undefined ? pts.find((p) => p.roundIndex === highlightRound) : undefined;
    if (hp && hp.r > 0) {
      const torus = new Mesh(new TorusGeometry(hp.r + size * 0.004, size * 0.012, 8, 96),
        new MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 0.3 }));
      torus.rotation.x = Math.PI / 2;
      torus.position.y = hp.z;
      this.group.add(torus);
    }

    this.group.position.y = -profile.heightCm / 2;
    if (!this.fittedSize || size / this.fittedSize > 1.3 || this.fittedSize / size > 1.3) this.fit(size);
    this.render();
  }

  toDataURL(): string {
    this.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose(): void {
    this.clear();
    this.resize.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private fit(size: number): void {
    this.fittedSize = size;
    const dist = size * 2.2;
    this.camera.position.set(0, size * 0.6, dist);
    this.camera.near = size / 100;
    this.camera.far = size * 100;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  private clear(): void {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      const m = child as Mesh;
      m.geometry?.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    }
  }

  private onResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.render();
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
  }
}
