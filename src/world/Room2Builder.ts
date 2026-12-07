import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';

export interface WorkstationSeat {
  x: number;
  z: number;
  rotY: number;
  deskX: number;
  deskZ: number;
  occupantName?: string;
  team?: 'web' | 'video' | 'general' | 'exec' | 'meeting';
  seatHeight?: number;
  approachRadius?: number;
}

/**
 * Photo-accurate 3D reconstruction of ROOM 2 (`18m wide × 26m deep`: X in [-9..+9], Z in [-13..+13])
 * matched to all 4 reference angles in `image/rooms/`:
 * - West Long Wall (X = -9): 2 wide security-grille windows with half-open zebra blinds + center whiteboard + open window aisle
 * - North Short Wall (Z = -13): 2 wide closed zebra-blind windows + 2 split AC units + NW corner fan + maple cabinet
 * - East Long Wall (X = +9): Grey panelled "RV INFORMATION" double-door entrance + biometric terminal + NE/SE whiteboard & black beanbag
 * - South Short Wall (Z = +13): 65" wall-mounted TV + 2 dark plaques + maple credenza + rear service door
 * - Web Team (4 seats next to each other from NW corner): Hemanth, Harshitha, Vidya, Ullas
 * - Video Team (2 ending seatings, 4 people): Chaitra, Anagha, Pramod, Prajwal
 * - Central iMac + Mac Studio Spine: 3 additional workstations (11 total seated devs!)
 */
export class Room2Builder {
  private ceilingFans: THREE.Group[] = [];
  private tvScreenMesh!: THREE.Mesh;
  public workstationSeats: WorkstationSeat[] = [];

  public readonly minX = -9;
  public readonly maxX = 9;
  public readonly minZ = -13;
  public readonly maxZ = 13;

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld
  ) {}

  public build(): void {
    this.buildWalnutWoodFloor();
    this.buildPerimeterWallsAndEntrance();
    this.buildWestWindowAndWhiteboardWall();
    this.buildNorthWindowAcAndFanWall();
    this.buildEastWhiteboardAndBeanbagWall();
    this.buildSouthTvWall();
    this.buildAllCubicleWorkstations();
    this.buildWindowSunbeams();
    this.buildIndustrialCeilingPipesFansAndLights();
  }

  private createWalnutPlankTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#7c5337';
    ctx.fillRect(0, 0, 1024, 1024);

    const tones = ['#7a5034', '#895c3d', '#6e472d', '#825739', '#916344', '#744b30'];
    const cols = 14;
    const plankW = 1024 / cols;

    for (let c = 0; c < cols; c++) {
      const x = c * plankW;
      let y = -((c * 97) % 220);
      while (y < 1024) {
        const plankH = 210 + ((c * 37 + y) % 90);
        ctx.fillStyle = tones[Math.abs(c * 7 + Math.floor(y / 50)) % tones.length];
        ctx.fillRect(x, y, plankW - 1.5, plankH - 1.5);

        ctx.fillStyle = 'rgba(40, 20, 8, 0.12)';
        for (let g = 0; g < 4; g++) {
          const gx = x + 6 + ((g * 17 + c * 9) % (plankW - 12));
          ctx.fillRect(gx, y + 4, 1.5, plankH - 8);
        }

        ctx.fillStyle = 'rgba(32, 16, 6, 0.45)';
        ctx.fillRect(x, y + plankH - 1.5, plankW, 1.5);
        y += plankH;
      }
      ctx.fillStyle = 'rgba(28, 14, 5, 0.5)';
      ctx.fillRect(x + plankW - 1.5, 0, 1.5, 1024);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 4);
    tex.anisotropy = 8;
    return tex;
  }

  private buildWalnutWoodFloor(): void {
    const woodTex = this.createWalnutPlankTexture();
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 26),
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.34,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.01, 0);
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private addWall(x: number, z: number, w: number, d: number, h = 3.85, color = 0xcfd4dc): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 })
    );
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.physics.addStaticBox(x, h / 2, z, w, h, d, true);

    const skirt = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.04, 0.12, d + 0.04),
      new THREE.MeshStandardMaterial({ color: 0x4a2e1b, roughness: 0.6 })
    );
    skirt.position.set(x, 0.06, z);
    this.scene.add(skirt);
    return mesh;
  }

  private buildPerimeterWallsAndEntrance(): void {
    // North Short Wall (Z = -13)
    this.addWall(0, -13.15, 18.6, 0.35, 3.85);
    // West Long Wall (X = -9)
    this.addWall(-9.15, 0, 0.35, 26.6, 3.85);
    // South Short Wall (Z = +13) with small rear service door opening at X = -2.8 .. -1.0
    this.addWall(-6.0, 13.15, 6.4, 0.35, 3.85);
    this.addWall(4.2, 13.15, 10.2, 0.35, 3.85);
    this.addGreyPanelDoor(-1.9, 13.08, 0);

    // East Long Wall (X = +9) with the main "RV INFORMATION" Double-Door Entrance at Z = -5.4 .. -2.2
    this.addWall(9.15, -9.3, 0.35, 7.8, 3.85); // North-East pier
    this.addWall(9.15, 5.5, 0.35, 15.6, 3.85); // East center-to-south wall

    // Structural Pilasters
    const pilasterMat = new THREE.MeshStandardMaterial({ color: 0xc2c8d0, roughness: 0.7 });
    for (const [px, pz] of [
      [8.88, -6.2],
      [8.88, 2.2],
      [-8.88, -12.88],
    ]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.85, 0.42), pilasterMat);
      col.position.set(px, 1.925, pz);
      this.scene.add(col);
    }

    // --- EAST MAIN ENTRANCE: Grey Panelled Double Door + Glass Transom + "RV INFORMATION" Sign ---
    const transomFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.95, 3.2),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.5 })
    );
    transomFrame.position.set(9.15, 3.38, -3.8);
    this.scene.add(transomFrame);

    const transomGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.65, 2.9),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45 })
    );
    transomGlass.position.set(9.15, 3.32, -3.8);
    this.scene.add(transomGlass);

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 64;
    const sctx = signCanvas.getContext('2d')!;
    sctx.fillStyle = '#1e3a8a';
    sctx.fillRect(0, 0, 512, 64);
    sctx.fillStyle = '#ffffff';
    sctx.font = '900 28px "Segoe UI", sans-serif';
    sctx.textAlign = 'center';
    sctx.fillText('RV INFORMATION TECHNOLOGIES', 256, 42);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 0.32),
      new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
    );
    signMesh.rotation.y = -Math.PI / 2;
    signMesh.position.set(8.98, 2.86, -3.8);
    this.scene.add(signMesh);

    this.addGreyPanelDoor(8.48, -5.25, 0.35);
    this.addGreyPanelDoor(9.12, -2.75, Math.PI / 2);

    // Biometric terminal right beside the entrance
    const biometric = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.34, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.25 })
    );
    biometric.position.set(8.95, 1.55, -1.6);
    this.scene.add(biometric);
  }

  private addGreyPanelDoor(x: number, z: number, rotY: number): void {
    const doorGroup = new THREE.Group();
    const leaf = new THREE.Mesh(
      new THREE.BoxGeometry(1.02, 2.65, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55 })
    );
    leaf.position.y = 1.325;
    leaf.castShadow = true;
    doorGroup.add(leaf);

    const panelMat = new THREE.MeshStandardMaterial({ color: 0x88919e, roughness: 0.6 });
    for (const py of [0.55, 1.25, 1.98]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.48, 0.1), panelMat);
      p.position.y = py;
      doorGroup.add(p);
    }
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85 })
    );
    handle.position.set(0.35, 1.15, 0);
    doorGroup.add(handle);

    doorGroup.position.set(x, 0, z);
    doorGroup.rotation.y = rotY;
    this.scene.add(doorGroup);
  }

  private buildWestWindowAndWhiteboardWall(): void {
    // 2 Wide Security-Grille Windows with half-open striped blinds along West Wall (X = -9)
    this.addZebraWindow(-8.94, 1.95, -6.5, 6.2, 1.9, Math.PI / 2, false);
    this.addZebraWindow(-8.94, 1.95, 6.5, 6.2, 1.9, Math.PI / 2, false);

    // Center Whiteboard between the 2 West windows
    this.addWrittenWhiteboard(-8.93, 1.95, 0, 3.6, 1.35, Math.PI / 2, true);
  }

  private buildNorthWindowAcAndFanWall(): void {
    // 2 Closed Zebra-Blind Windows on North Wall (Z = -13)
    this.addZebraWindow(-4.4, 1.92, -12.94, 4.4, 1.85, 0, true);
    this.addZebraWindow(1.2, 1.92, -12.94, 4.4, 1.85, 0, true);

    // 2 White Split AC Units high above the North windows + 1 on NW West corner
    this.addSplitAcUnit(-4.4, 3.28, -12.82, 0);
    this.addSplitAcUnit(1.2, 3.28, -12.82, 0);
    this.addSplitAcUnit(-8.82, 3.28, -11.4, Math.PI / 2);

    // NW Corner Crompton Wall Fan
    const fanCage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.14, 18),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    fanCage.rotation.x = Math.PI / 2;
    fanCage.rotation.z = -0.4;
    fanCage.position.set(-7.9, 2.95, -12.75);
    this.scene.add(fanCage);

    // Low Maple Storage Cabinet under North-West window
    const northCab = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.82, 0.68),
      new THREE.MeshStandardMaterial({ color: 0xd9be96, roughness: 0.55 })
    );
    northCab.position.set(-1.6, 0.41, -12.5);
    this.scene.add(northCab);
  }

  private buildEastWhiteboardAndBeanbagWall(): void {
    // Whiteboard + Black Beanbag + Side Cabinet on East Wall (Image_569CB949)
    this.addWrittenWhiteboard(8.93, 1.95, 6.2, 3.6, 1.35, -Math.PI / 2, false);

    const beanbag = new THREE.Mesh(
      new THREE.SphereGeometry(0.66, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.88 })
    );
    beanbag.scale.set(1.1, 0.68, 1.05);
    beanbag.position.set(8.0, 0.44, 10.6);
    beanbag.castShadow = true;
    this.scene.add(beanbag);

    const sideCab = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.82, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xdfc49b, roughness: 0.55 })
    );
    sideCab.position.set(8.5, 0.41, 8.2);
    this.scene.add(sideCab);
    this.physics.addStaticBox(8.5, 0.45, 8.2, 0.75, 0.9, 2.2);
  }

  private buildSouthTvWall(): void {
    // 65" Wall-Mounted Black Flatscreen TV on South Wall (Z = +13)
    const tvBezel = new THREE.Mesh(
      new THREE.BoxGeometry(2.75, 1.55, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.16, metalness: 0.35 })
    );
    tvBezel.position.set(2.8, 1.95, 12.92);
    this.scene.add(tvBezel);

    this.tvScreenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.58, 1.38),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.tvScreenMesh.position.set(2.8, 1.95, 12.86);
    this.tvScreenMesh.rotation.y = Math.PI;
    this.scene.add(this.tvScreenMesh);
    this.setTvState('idle');

    // Light-maple low storage credenza below/beside the TV
    const tvCab = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.85, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xdfc49b, roughness: 0.5 })
    );
    tvCab.position.set(2.8, 0.425, 12.55);
    this.scene.add(tvCab);
    this.physics.addStaticBox(2.8, 0.45, 12.55, 2.5, 0.9, 0.7);
  }

  private addZebraWindow(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    blindsClosed: boolean
  ): void {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.16, h + 0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
    );
    g.add(frame);

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    if (blindsClosed) {
      for (let sy = 0; sy < 256; sy += 16) {
        ctx.fillStyle = sy % 32 === 0 ? '#f7f3df' : '#ebe4c8';
        ctx.fillRect(0, sy, 512, 13);
        ctx.fillStyle = '#cfc6a8';
        ctx.fillRect(0, sy + 13, 512, 3);
      }
    } else {
      for (let sy = 0; sy < 96; sy += 18) {
        ctx.fillStyle = sy % 36 === 0 ? '#ede6cf' : '#d6ccb0';
        ctx.fillRect(0, sy, 512, 18);
      }
      const skyGrad = ctx.createLinearGradient(0, 96, 0, 256);
      skyGrad.addColorStop(0, '#bae6fd');
      skyGrad.addColorStop(0.45, '#86efac');
      skyGrad.addColorStop(1, '#22543d');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 96, 512, 160);

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      for (let gx = 0; gx <= 512; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 96);
        ctx.lineTo(gx, 256);
        ctx.stroke();
      }
      for (let gy = 110; gy <= 256; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(512, gy);
        ctx.stroke();
      }
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 96, 504, 156);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    pane.position.z = 0.06;
    g.add(pane);

    const pelmet = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.24, 0.18, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xf5f1e4, roughness: 0.5 })
    );
    pelmet.position.set(0, h / 2 + 0.08, 0.08);
    g.add(pelmet);

    g.position.set(x, y, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  private addSplitAcUnit(x: number, y: number, z: number, rotY: number): void {
    const ac = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.38, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 })
    );
    const vent = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.06, 0.29),
      new THREE.MeshStandardMaterial({ color: 0x334155 })
    );
    vent.position.y = -0.13;
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.08, 0.3),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 })
    );
    badge.position.y = 0.04;
    ac.add(body, vent, badge);
    ac.position.set(x, y, z);
    ac.rotation.y = rotY;
    this.scene.add(ac);
  }

  private addWrittenWhiteboard(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    blackFrame: boolean
  ): void {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 220;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = blackFrame ? '#f8fafc' : '#eef5f9';
    ctx.fillRect(0, 0, 512, 220);

    if (blackFrame) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 212);
    }

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 18px monospace';
    ctx.fillText('WEB & VIDEO SPRINT BOARD', 24, 34);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    for (let col = 0; col < 4; col++) {
      const cx = 24 + col * 120;
      ctx.strokeRect(cx, 50, 106, 145);
      for (let row = 0; row < 6; row++) {
        ctx.fillStyle = row === 0 ? '#dc2626' : '#475569';
        ctx.fillRect(cx + 8, 62 + row * 21, 65 + ((col * 19 + row * 11) % 28), 3);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, 0.05),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.22 })
    );
    board.position.set(x, y, z);
    board.rotation.y = rotY;
    this.scene.add(board);
  }

  private addSignaturePartition(
    x: number,
    z: number,
    length: number,
    alongZ: boolean,
    upperScheme: 'yellow' | 'sage' | 'mixed' = 'mixed',
    height = 1.38
  ): void {
    const thickness = 0.09;
    const g = new THREE.Group();

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x141619, roughness: 0.45, metalness: 0.3 });
    const core = new THREE.Mesh(new THREE.BoxGeometry(length, height, thickness), frameMat);
    core.position.y = height / 2;
    core.castShadow = true;
    g.add(core);

    const segments = Math.max(2, Math.round(length / 1.15));
    const segW = (length - 0.08) / segments;
    const lowerH = height * 0.6;
    const upperH = height * 0.32;

    const mapleMat = new THREE.MeshStandardMaterial({ color: 0xdfc49b, roughness: 0.58 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xdcc14e, roughness: 0.72 });
    const sageMat = new THREE.MeshStandardMaterial({ color: 0xb7c97a, roughness: 0.72 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });

    for (let i = 0; i < segments; i++) {
      const sx = -length / 2 + 0.04 + segW * (i + 0.5);
      const lowPanel = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.04, lowerH, thickness + 0.016), mapleMat);
      lowPanel.position.set(sx, 0.05 + lowerH / 2, 0);
      g.add(lowPanel);

      let upMat = yellowMat;
      if (upperScheme === 'sage') {
        upMat = sageMat;
      } else if (upperScheme === 'mixed') {
        upMat = i % 3 === 1 ? whiteMat : i % 2 === 0 ? yellowMat : sageMat;
      }
      const upPanel = new THREE.Mesh(new THREE.BoxGeometry(segW - 0.04, upperH, thickness + 0.016), upMat);
      upPanel.position.set(sx, 0.08 + lowerH + upperH / 2, 0);
      g.add(upPanel);
    }

    g.position.set(x, 0, z);
    if (alongZ) g.rotation.y = Math.PI / 2;
    this.scene.add(g);

    const w = alongZ ? thickness + 0.08 : length;
    const d = alongZ ? length : thickness + 0.08;
    this.physics.addStaticBox(x, height / 2, z, w, height, d, true);
  }

  /**
   * Photo-accurate Room 2 Cubicle Layout:
   * 1. WEB TEAM (4 seatings next to each other from NW corner — Hemanth, Harshitha, Vidya, Ullas)
   * 2. CENTRAL DOUBLE-SIDED IMAC & MAC STUDIO SPINE (3 desks, with clear West window aisle!)
   * 3. VIDEO TEAM (2 ending seatings, 4 people — Chaitra, Anagha, Pramod, Prajwal)
   */
  private buildAllCubicleWorkstations(): void {
    // --- 1. WEB TEAM: 4 SEATINGS NEXT TO EACH OTHER STARTING FROM NW CORNER (Image_A428B0B3) ---
    // Partition runs East-West along Z = -9.6, X = -7.8 .. +1.2; chairs face North toward the partition!
    this.addSignaturePartition(-3.3, -9.6, 9.0, false, 'mixed', 1.38);
    this.addSignaturePartition(-7.8, -8.9, 1.5, true, 'yellow', 1.38);
    this.addSignaturePartition(1.2, -8.9, 1.5, true, 'sage', 1.38);
    this.addMapleDeskStrip(-3.3, -8.95, 8.8, 1.25, true);

    const webTeam: { x: number; name: string; screen: 'imac' | 'black_monitor' | 'beach_monitor' }[] = [
      { x: -6.7, name: 'Hemanth', screen: 'imac' },
      { x: -4.45, name: 'Harshitha', screen: 'black_monitor' },
      { x: -2.2, name: 'Vidya', screen: 'imac' },
      { x: 0.05, name: 'Ullas', screen: 'black_monitor' },
    ];
    for (const member of webTeam) {
      this.populateWorkstation(member.x, -8.95, 0, member.screen, true, member.name, 'web');
    }

    // --- 2. CENTRAL DOUBLE-SIDED SPINE (X = -3.4, Z = -3.6 .. +3.6, clear West window aisle at X = -8.8 .. -5.5!) ---
    this.addSignaturePartition(-3.4, 0, 7.4, true, 'mixed', 1.4);
    this.addSignaturePartition(-3.4, -3.7, 3.4, false, 'yellow', 1.4);
    this.addSignaturePartition(-3.4, 3.7, 3.4, false, 'sage', 1.4);

    // West-facing side of Central Spine (chairs in open West window aisle X ≈ -5.1 facing East)
    this.addMapleDeskStrip(-4.25, 0, 1.35, 7.1, false);
    this.populateWorkstation(-4.25, -1.8, -Math.PI / 2, 'imac_studio', true, undefined, 'general');
    this.populateWorkstation(-4.25, 1.8, -Math.PI / 2, 'beach_monitor', true, undefined, 'general');

    // East-facing side of Central Spine (chair in central aisle X ≈ -1.7 facing West)
    this.addMapleDeskStrip(-2.55, 0, 1.35, 7.1, false);
    this.populateWorkstation(-2.55, 0, Math.PI / 2, 'imac', true, undefined, 'general');

    // --- 3. VIDEO TEAM: 2 ENDING SEATINGS (4 PEOPLE: Chaitra, Anagha, Pramod, Prajwal) ---
    // Ending Pod A (South-West/Center-South Pod at Z = +7.4)
    this.addSignaturePartition(-2.8, 7.4, 4.6, false, 'yellow', 1.38);
    this.addSignaturePartition(-5.1, 8.1, 1.5, true, 'sage', 1.38);
    this.addSignaturePartition(-0.5, 8.1, 1.5, true, 'yellow', 1.38);
    this.addMapleDeskStrip(-2.8, 8.05, 4.4, 1.25, true);
    this.populateWorkstation(-3.85, 8.05, 0, 'imac', true, 'Chaitra', 'video');
    this.populateWorkstation(-1.75, 8.05, 0, 'imac_studio', true, 'Anagha', 'video');

    // Ending Pod B (South-East Pod at Z = +7.4, X = +4.2)
    this.addSignaturePartition(4.2, 7.4, 4.6, false, 'mixed', 1.38);
    this.addSignaturePartition(1.9, 8.1, 1.5, true, 'yellow', 1.38);
    this.addSignaturePartition(6.5, 8.1, 1.5, true, 'sage', 1.38);
    this.addMapleDeskStrip(4.2, 8.05, 4.4, 1.25, true);
    this.populateWorkstation(3.15, 8.05, 0, 'black_monitor', true, 'Pramod', 'video');
    this.populateWorkstation(5.25, 8.05, 0, 'imac', true, 'Prajwal', 'video');
  }

  private addMapleDeskStrip(x: number, z: number, w: number, d: number, wideX: boolean): void {
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.06, d),
      new THREE.MeshStandardMaterial({ color: 0xe6cda6, roughness: 0.48 })
    );
    top.position.set(x, 0.75, z);
    top.castShadow = true;
    top.receiveShadow = true;
    this.scene.add(top);

    const legMat = new THREE.MeshStandardMaterial({ color: 0xd4b68c, roughness: 0.62 });
    if (wideX) {
      for (const lx of [x - w / 2 + 0.08, x + w / 2 - 0.08]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, d * 0.85), legMat);
        leg.position.set(lx, 0.36, z);
        this.scene.add(leg);
      }
    } else {
      for (const lz of [z - d / 2 + 0.08, z + d / 2 - 0.08]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.72, 0.08), legMat);
        leg.position.set(x, 0.36, lz);
        this.scene.add(leg);
      }
    }

    this.physics.addStaticBox(x, 0.5, z, w, 0.9, d, true);
  }

  private populateWorkstation(
    x: number,
    z: number,
    rotY: number,
    screenStyle: 'imac' | 'imac_studio' | 'beach_monitor' | 'black_monitor',
    includeChair: boolean,
    occupantName?: string,
    team?: 'web' | 'video' | 'general'
  ): void {
    const g = new THREE.Group();

    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.01, 0.36),
      new THREE.MeshStandardMaterial({
        color: screenStyle.startsWith('imac') ? 0x312e81 : 0x1e293b,
        roughness: 0.7,
      })
    );
    matMesh.position.set(0, 0.785, 0.14);
    g.add(matMesh);

    const isImac = screenStyle.startsWith('imac');
    const bezelColor = isImac ? 0xe2e8f0 : 0x111827;
    const screenEmissive =
      screenStyle === 'beach_monitor' ? 0x0284c7 : isImac ? 0x1e293b : 0x0f172a;

    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.22, 0.12),
      new THREE.MeshStandardMaterial({ color: isImac ? 0xcbd5e1 : 0x1f2937, metalness: 0.5 })
    );
    stand.position.set(0, 0.89, -0.18);

    const monitor = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.44, 0.04),
      new THREE.MeshStandardMaterial({ color: bezelColor, roughness: 0.3 })
    );
    monitor.position.set(0, 1.12, -0.18);

    const display = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.35),
      new THREE.MeshStandardMaterial({
        color: screenStyle === 'beach_monitor' ? 0x38bdf8 : 0x1e293b,
        emissive: screenEmissive,
        emissiveIntensity: screenStyle === 'beach_monitor' ? 0.75 : 0.4,
      })
    );
    display.position.set(0, 1.14, -0.158);
    g.add(stand, monitor, display);

    const kb = new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.015, 0.12),
      new THREE.MeshStandardMaterial({ color: isImac ? 0xf8fafc : 0x0f172a })
    );
    kb.position.set(-0.04, 0.795, 0.16);
    const mouse = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.02, 0.1),
      new THREE.MeshStandardMaterial({ color: isImac ? 0xf8fafc : 0x0f172a })
    );
    mouse.position.set(0.22, 0.795, 0.16);
    g.add(kb, mouse);

    if (screenStyle === 'imac_studio') {
      const macStudio = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.09, 0.19),
        new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.75, roughness: 0.22 })
      );
      macStudio.position.set(-0.46, 0.825, -0.12);

      const phone = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.09, 0.2),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9 })
      );
      phone.position.set(-0.44, 0.825, 0.16);
      g.add(macStudio, phone);
    }

    if (includeChair) {
      const chair = new THREE.Group();
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.54, 0.09, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.7 })
      );
      seat.position.y = 0.46;
      const back = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.62, 0.07),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.65 })
      );
      back.position.set(0, 0.8, 0.24);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 0.38, 8),
        new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.6 })
      );
      stem.position.y = 0.24;
      const starBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.3, 0.05, 5),
        new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.5 })
      );
      starBase.position.y = 0.04;
      chair.add(seat, back, stem, starBase);
      chair.position.set(0, 0, 0.84);
      g.add(chair);

      const worldSeatX = x + Math.sin(rotY) * 0.8;
      const worldSeatZ = z + Math.cos(rotY) * 0.8;
      this.workstationSeats.push({
        x: worldSeatX,
        z: worldSeatZ,
        rotY: rotY + Math.PI,
        deskX: x,
        deskZ: z,
        occupantName,
        team,
      });
    }

    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }

  private buildWindowSunbeams(): void {
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    for (const wz of [-6.5, 6.5]) {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 4.8), beamMat);
      beam.position.set(-6.4, 1.45, wz);
      beam.rotation.set(0, Math.PI / 2, -0.58);
      this.scene.add(beam);
    }
  }

  private buildIndustrialCeilingPipesFansAndLights(): void {
    // Dark-charcoal ceiling slab (FrontSide facing downward so sky-zoom & top views stay unobstructed!)
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 26),
      new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.85, side: THREE.FrontSide })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 3.86, 0);
    this.scene.add(ceiling);

    const pipeY = 3.72;

    // White PVC pipe running N-S down center
    this.addOverheadPipe(-1.2, pipeY + 0.06, 0, 25.4, 0.095, true, 0xf1f5f9);
    // Crimson-red sprinkler pipe along East wall & crossing North
    this.addOverheadPipe(6.6, pipeY + 0.04, 0, 25.4, 0.085, true, 0xa82828);
    this.addOverheadPipe(0, pipeY + 0.05, -10.5, 17.4, 0.08, false, 0xa82828);
    // Mustard-yellow & forest-green conduits
    this.addOverheadPipe(2.2, pipeY - 0.04, 0, 25.4, 0.055, true, 0xd49b28);
    this.addOverheadPipe(-4.6, pipeY - 0.04, 0, 25.4, 0.055, true, 0x2d613b);

    // Suspended Linear LED Bar Lights
    for (const [lx, lz] of [
      [-4.8, -5.5],
      [-4.8, 4.5],
      [2.5, -5.5],
      [2.5, 4.5],
    ]) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.09, 3.4),
        new THREE.MeshStandardMaterial({
          color: 0x18181b,
          emissive: 0xfef3c7,
          emissiveIntensity: 0.85,
        })
      );
      bar.position.set(lx, 3.35, lz);
      this.scene.add(bar);
    }

    // Spinning 3-Blade White Ceiling Fans
    for (const [fx, fz] of [
      [-3.5, -6.5],
      [3.5, -6.5],
      [-3.5, 4.5],
      [3.5, 4.5],
    ]) {
      const fanGroup = new THREE.Group();
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.42, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      rod.position.y = 0.21;
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.08, 16),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc })
      );
      fanGroup.add(rod, hub);

      const bladeGeo = new THREE.BoxGeometry(0.75, 0.02, 0.14);
      const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
      for (let b = 0; b < 3; b++) {
        const pivot = new THREE.Group();
        pivot.rotation.y = (b * Math.PI * 2) / 3;
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.x = 0.46;
        pivot.add(blade);
        fanGroup.add(pivot);
      }

      fanGroup.position.set(fx, 3.38, fz);
      this.scene.add(fanGroup);
      this.ceilingFans.push(fanGroup);
    }
  }

  private addOverheadPipe(
    x: number,
    y: number,
    z: number,
    len: number,
    radius: number,
    alongZ: boolean,
    color: number
  ): void {
    const geo = new THREE.CylinderGeometry(radius, radius, len, 12);
    if (alongZ) geo.rotateX(Math.PI / 2);
    else geo.rotateZ(Math.PI / 2);

    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.25 })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
  }

  public setTvState(state: 'idle' | 'alert' | 'deployed' | 'video_alert' | 'video_deployed'): void {
    if (!this.tvScreenMesh) return;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 280;
    const ctx = canvas.getContext('2d')!;

    if (state === 'alert') {
      ctx.fillStyle = '#450a0a';
      ctx.fillRect(0, 0, 512, 280);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 264);
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 30px Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('⚠ WEB PROD ALERT ⚠', 256, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 42px Impact, sans-serif';
      ctx.fillText('502 BAD GATEWAY!', 256, 152);
      ctx.fillStyle = '#fca5a5';
      ctx.font = '700 18px monospace';
      ctx.fillText('WEB TEAM: MERGE ALL 4 HOTFIX COMMITS!', 256, 208);
    } else if (state === 'deployed') {
      ctx.fillStyle = '#052e16';
      ctx.fillRect(0, 0, 512, 280);
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 264);
      ctx.fillStyle = '#86efac';
      ctx.font = '900 28px Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WEB TEAM DEPLOY', 256, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 40px Impact, sans-serif';
      ctx.fillText('BUILD GREEN — LIVE!', 256, 152);
      ctx.fillStyle = '#fde047';
      ctx.font = '700 18px monospace';
      ctx.fillText('HEMANTH • HARSHITHA • VIDYA • ULLAS', 256, 208);
    } else if (state === 'video_alert') {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(0, 0, 512, 280);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 264);
      ctx.fillStyle = '#fde047';
      ctx.font = '900 28px Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎬 VIDEO DEADLINE 🎬', 256, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px Impact, sans-serif';
      ctx.fillText('4K LAUNCH REEL DUE!', 256, 152);
      ctx.fillStyle = '#fed7aa';
      ctx.font = '700 18px monospace';
      ctx.fillText('CHAITRA • ANAGHA • PRAMOD • PRAJWAL', 256, 208);
    } else if (state === 'video_deployed') {
      ctx.fillStyle = '#0c1938';
      ctx.fillRect(0, 0, 512, 280);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, 496, 264);
      ctx.fillStyle = '#fde047';
      ctx.font = '900 28px Impact, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SACHIN // VIDEO TEAM', 256, 92);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px Impact, sans-serif';
      ctx.fillText('4K MASTER STREAMING!', 256, 152);
      ctx.fillStyle = '#86efac';
      ctx.font = '700 18px monospace';
      ctx.fillText('ROOM 3 SCREENING APPROVED!', 256, 208);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 512, 280);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('RV INFORMATION // ROOM 2', 256, 114);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 18px monospace';
      ctx.fillText('WEB TEAM (4) • VIDEO TEAM (4)', 256, 158);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    (this.tvScreenMesh.material as THREE.MeshBasicMaterial).map = tex;
    (this.tvScreenMesh.material as THREE.MeshBasicMaterial).needsUpdate = true;
  }

  public update(dt: number): void {
    for (const fan of this.ceilingFans) {
      fan.rotation.y += dt * 7.5;
    }
  }
}
