import * as THREE from 'three';

export class InputManager {
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  public mouseDown = false;
  public mouseJustPressed = false;
  public mouseNDC = new THREE.Vector2(0, 0);
  public wheelDelta = 0;

  // GTA V 3D Camera Orbit (yaw & pitch)
  public camYaw = 0; // 0 = looking North (-Z)
  public camPitch = 0.24; // slight downward over-the-shoulder angle
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
  private aimTarget = new THREE.Vector3();

  constructor(private canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (this.isTypingInUI(e.target)) return;
      const code = e.code;
      if (code === 'Tab' || code === 'Space') {
        e.preventDefault();
      }
      if (!this.keysDown.has(code)) {
        this.keysJustPressed.add(code);
      }
      this.keysDown.add(code);
    });

    window.addEventListener('keyup', (e) => {
      this.keysDown.delete(e.code);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.mouseDown = false;
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (document.pointerLockElement === this.canvas) {
        this.camYaw -= e.movementX * 0.0032;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + e.movementY * 0.0025, 0.05, 0.72);
      } else if (this.isDraggingOrbit) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.camYaw -= dx * 0.0055;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.05, 0.72);
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.isModalOpen()) return;
      if (e.button === 2 || e.button === 1) {
        // Right-click drag orbits the 3D camera smoothly
        this.isDraggingOrbit = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      } else if (e.button === 0) {
        this.mouseDown = true;
        this.mouseJustPressed = true;
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 0) {
        this.mouseDown = false;
      }
      if (e.button === 2 || e.button === 1) {
        this.isDraggingOrbit = false;
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.isModalOpen()) return;
        this.wheelDelta += Math.sign(e.deltaY);
      },
      { passive: true }
    );
  }

  private isModalOpen(): boolean {
    const dlg = document.getElementById('roster-dialog') as HTMLDialogElement | null;
    const title = document.getElementById('title-screen');
    const radial = document.getElementById('radial-wheel-overlay');
    return Boolean(
      (dlg && dlg.open) ||
        (title && !title.classList.contains('hidden')) ||
        (radial && !radial.hidden && !radial.hasAttribute('data-closing'))
    );
  }

  private isTypingInUI(target: EventTarget | null): boolean {
    if (this.isModalOpen()) return true;
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  public isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.keysJustPressed.has(code);
  }

  public getAimPoint(camera: THREE.Camera, fallbackOrigin: THREE.Vector3, fallbackForward: THREE.Vector3): THREE.Vector3 {
    this.raycaster.setFromCamera(this.mouseNDC, camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.aimTarget);
    if (hit) {
      return hit;
    }
    return this.aimTarget.copy(fallbackOrigin).addScaledVector(fallbackForward, 10);
  }

  public endFrame(): void {
    this.keysJustPressed.clear();
    this.mouseJustPressed = false;
    this.wheelDelta = 0;
  }
}
