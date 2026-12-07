import * as THREE from 'three';

/**
 * Builds a crisp GTA V Los Santos bright daytime sky dome, clean distant city skyline silhouettes,
 * and modern campus streetlamps without any muddy golden/orange color cast.
 */
export class EnvironmentAtmosphere {
  constructor(private scene: THREE.Scene) {}

  public build(): void {
    this.buildSkyDome();
    this.buildCitySkyline();
    this.buildStreetlamps();
  }

  private buildSkyDome(): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // Crisp bright Los Santos clear daytime sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.0, '#1d4ed8');
    grad.addColorStop(0.38, '#3b82f6');
    grad.addColorStop(0.68, '#93c5fd');
    grad.addColorStop(0.84, '#e0f2fe');
    grad.addColorStop(1.0, '#cbd5e1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(145, 32, 24),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
    );
    this.scene.add(sky);
  }

  private buildCitySkyline(): void {
    // Clean, atmospheric distant glass/slate high-rise silhouettes on the horizon
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.55,
      metalness: 0.25,
    });

    const count = 30;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = 84 + (i % 3) * 12;
      const w = 6 + (i % 4) * 2.4;
      const h = 16 + ((i * 13) % 30);
      const d = 6 + ((i * 5) % 4) * 2;

      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), towerMat);
      tower.position.set(x, h / 2 - 1, z);
      tower.rotation.y = -angle;
      this.scene.add(tower);
    }
  }

  private buildStreetlamps(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (const [lx, lz] of [
      [-26, 25],
      [0, 25],
      [24, 25],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 10), poleMat);
      pole.position.set(lx, 2.6, lz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), poleMat);
      arm.position.set(lx + 0.5, 5.15, lz);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.24), bulbMat);
      bulb.position.set(lx + 0.95, 5.08, lz);
      this.scene.add(pole, arm, bulb);
    }
  }
}
