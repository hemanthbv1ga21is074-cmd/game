import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { WorkstationSeat } from './Room2Builder';

/**
 * Builds ROOM 1 and ROOM 3 connected directly across the RV Corridor (X = +9.15 .. +14.5) from Room 2:
 * - ROOM 1 (X: +14.5 .. +32.5, Z: -13 .. 0):
 *     * Left Corner: Manager Cubicle (walnut + frosted glass half-walls, L-desk, dual curved monitors)
 *     * Right Side: Enclosed Glass Room with Small Meeting Room (4-seat table & display)
 * - ROOM 3 (X: +14.5 .. +32.5, Z: 0 .. +13):
 *     * Big Meeting Room vibe with acoustic wood slats, panoramic screen, credenza & Big Seating for 4
 */
export class Rooms1And3Builder {
  public seats: WorkstationSeat[] = [];

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld
  ) {}

  public build(): void {
    this.buildFloorsAndCeilings();
    this.buildRoom1();
    this.buildRoom3();
  }

  private buildFloorsAndCeilings(): void {
    // Room 1 Slate Tile Floor (X: 14.5..32.5 = 18m, Z: -13..0 = 13m)
    const r1Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 13),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.5 })
    );
    r1Floor.rotation.x = -Math.PI / 2;
    r1Floor.position.set(23.5, 0.01, -6.5);
    r1Floor.receiveShadow = true;
    this.scene.add(r1Floor);

    // Room 1 Manager Cubicle Navy Rug + Glass Meeting Teal Rug
    this.addCarpet(18.5, -9.8, 7.2, 5.6, 0x1e3a5f);
    this.addCarpet(28.5, -6.5, 6.8, 10.6, 0x164e63);

    // Room 3 Plush Executive Floor (X: 14.5..32.5 = 18m, Z: 0..13 = 13m)
    const r3Floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 13),
      new THREE.MeshStandardMaterial({ color: 0x2b1e3d, roughness: 0.72 })
    );
    r3Floor.rotation.x = -Math.PI / 2;
    r3Floor.position.set(23.5, 0.01, 6.5);
    r3Floor.receiveShadow = true;
    this.scene.add(r3Floor);

    // Room 3 Centerpiece Crimson-Plum Rug under 4-seat grand table
    this.addCarpet(24.0, 6.5, 9.6, 9.6, 0x4c1d3d);

    // Backface-culled dark-charcoal ceilings (transparent from 2D overhead, visible in 3D!)
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.85, side: THREE.FrontSide });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(18, 26), ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(23.5, 3.86, 0);
    this.scene.add(ceil);
  }

  private addCarpet(x: number, z: number, w: number, d: number, color: number): void {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.8 })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.016, z);
    m.receiveShadow = true;
    this.scene.add(m);
  }

  private addWall(x: number, z: number, w: number, d: number, h = 3.85, color = 0xd1d5db, glass = false): void {
    const mat = glass
      ? new THREE.MeshPhysicalMaterial({
          color: 0x7dd3fc,
          transparent: true,
          opacity: 0.34,
          roughness: 0.12,
        })
      : new THREE.MeshStandardMaterial({ color, roughness: 0.68 });

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = !glass;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.physics.addStaticBox(x, h / 2, z, w, h, d, true);
  }

  private addRoomSign(text: string, x: number, y: number, z: number, rotY: number, accent: string): void {
    const canvas = document.createElement('canvas');
    canvas.width = 440;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 440, 96);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7;
    ctx.strokeRect(5, 5, 430, 86);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 220, 49);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.78, 0.12),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    this.scene.add(sign);
  }

  private buildRoom1(): void {
    // Outer shell for Room 1 (X: 14.5..32.5, Z: -13..0)
    this.addWall(23.5, -13.15, 18.4, 0.35); // North wall
    this.addWall(32.65, -6.5, 0.35, 13.4); // East outer wall
    this.addWall(23.5, 0, 18.0, 0.35); // Shared divider wall between Room 1 and Room 3

    // West wall facing RV Corridor (open doorway at Z = -5.5 .. -2.5)
    this.addWall(14.5, -9.25, 0.35, 7.5);
    this.addWall(14.5, -1.25, 0.35, 2.5);
    this.addRoomSign('ROOM 1', 14.3, 3.1, -4.0, -Math.PI / 2, '#38bdf8');

    // --- LEFT CORNER: MANAGER CUBICLE (X: 15 .. 22.5, Z: -12.6 .. -6.8) ---
    this.addWall(22.2, -10.5, 0.25, 4.8, 1.65, 0x5c3a21);
    this.addWall(17.5, -6.9, 5.2, 0.25, 1.65, 0x5c3a21);

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.8, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.38 })
    );
    desk.position.set(18.5, 0.4, -10.8);
    desk.castShadow = true;
    this.scene.add(desk);
    this.physics.addStaticBox(18.5, 0.45, -10.8, 3.4, 0.9, 1.35);

    const sideReturn = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.8, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.38 })
    );
    sideReturn.position.set(16.4, 0.4, -9.2);
    this.scene.add(sideReturn);
    this.physics.addStaticBox(16.4, 0.45, -9.2, 1.2, 0.9, 2.2);

    // Dual curved monitors + executive chair in Manager Cubicle
    for (const dx of [-0.65, 0.65]) {
      const mon = new THREE.Mesh(
        new THREE.BoxGeometry(1.0, 0.55, 0.08),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.6 })
      );
      mon.position.set(18.5 + dx, 1.12, -11.05);
      this.scene.add(mon);
    }
    this.addExecutiveChair(18.5, -9.6, Math.PI, 0x1e293b, 0.85);
    this.seats.push({
      x: 18.5,
      z: -9.65,
      rotY: Math.PI,
      deskX: 18.5,
      deskZ: -10.8,
      team: 'exec',
      seatHeight: 0.48,
      approachRadius: 0.42,
    });

    // --- RIGHT SIDE: ENCLOSED GLASS ROOM WITH SMALL MEETING ROOM (X: 25 .. 32.3, Z: -12.6 .. -0.6) ---
    this.addWall(25.0, -9.2, 0.25, 7.2, 3.4, 0x38bdf8, true); // West glass wall north
    this.addWall(25.0, -1.6, 0.25, 2.8, 3.4, 0x38bdf8, true); // West glass wall south (2.6m glass door opening!)

    const smallTable = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.78, 4.4),
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.3 })
    );
    smallTable.position.set(28.6, 0.39, -6.5);
    smallTable.castShadow = true;
    this.scene.add(smallTable);
    this.physics.addStaticBox(28.6, 0.45, -6.5, 2.2, 0.9, 4.4);

    // 4 neat small-meeting-room chairs
    const smallMeetingSeats: [number, number, number][] = [
      [27.0, -5.3, Math.PI / 2],
      [27.0, -7.7, Math.PI / 2],
      [30.2, -5.3, -Math.PI / 2],
      [30.2, -7.7, -Math.PI / 2],
    ];
    for (const [cx, cz, ry] of smallMeetingSeats) {
      this.addExecutiveChair(cx, cz, ry, 0x0284c7, 0.75);
      this.seats.push({
        x: cx,
        z: cz,
        rotY: ry,
        deskX: 28.6,
        deskZ: -6.5,
        team: 'meeting',
        seatHeight: 0.44,
        approachRadius: 0.44,
      });
    }

    const smallTv = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 1.35, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0284c7, emissiveIntensity: 0.65 })
    );
    smallTv.position.set(28.6, 1.95, -12.85);
    this.scene.add(smallTv);
  }

  private buildRoom3(): void {
    // Outer shell for Room 3 (X: 14.5..32.5, Z: 0..13)
    this.addWall(23.5, 13.15, 18.4, 0.35); // South outer wall
    this.addWall(32.65, 6.5, 0.35, 13.4); // East outer wall

    // West wall facing RV Corridor (wide open entrance at Z = 4.5 .. 8.5)
    this.addWall(14.5, 2.25, 0.35, 4.5);
    this.addWall(14.5, 10.75, 0.35, 4.5);
    this.addRoomSign('ROOM 3', 14.3, 3.1, 6.5, -Math.PI / 2, '#f59e0b');

    // Warm Walnut Acoustic Slats on East Wall
    for (let z = 1.5; z <= 11.5; z += 2.2) {
      const slat = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 3.2, 0.75),
        new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.52 })
      );
      slat.position.set(32.35, 1.6, z);
      this.scene.add(slat);
    }

    // Panoramic Presentation Screen on South Wall
    const megaTv = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.2, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1d4ed8, emissiveIntensity: 0.65 })
    );
    megaTv.position.set(24.0, 2.0, 12.85);
    this.scene.add(megaTv);

    // Credenza Sideboard along East Wall
    const credenza = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, 6.2),
      new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.4 })
    );
    credenza.position.set(31.6, 0.425, 6.5);
    this.scene.add(credenza);
    this.physics.addStaticBox(31.6, 0.45, 6.5, 1.1, 0.9, 6.2);

    // --- GRAND 4-PERSON EXECUTIVE MEETING TABLE & 4 BIG PLUSH ARMCHAIRS ---
    const tx = 23.8;
    const tz = 6.5;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 1.25, 0.78, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 })
    );
    pedestal.position.set(tx, 0.39, tz);
    this.scene.add(pedestal);

    const grandTop = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 0.18, 4.2),
      new THREE.MeshStandardMaterial({ color: 0x4a2c18, roughness: 0.25, metalness: 0.12 })
    );
    grandTop.position.set(tx, 0.84, tz);
    grandTop.castShadow = true;
    this.scene.add(grandTop);

    const inlay = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.04, 1.9),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.18 })
    );
    inlay.position.set(tx, 0.94, tz);
    this.scene.add(inlay);
    this.physics.addStaticBox(tx, 0.5, tz, 4.2, 1.0, 4.2);

    // 4 Oversized Plush Leather Armchairs facing the grand table
    const bigFour: [number, number, number][] = [
      [tx, tz - 3.35, 0],
      [tx + 3.35, tz, -Math.PI / 2],
      [tx, tz + 3.35, Math.PI],
      [tx - 3.35, tz, Math.PI / 2],
    ];
    for (const [sx, sz, ry] of bigFour) {
      this.addExecutiveChair(sx, sz, ry, 0x9a4e24, 1.28);
      this.physics.addStaticBox(sx, 0.6, sz, 1.5, 1.2, 1.5);
      // Offset hips slightly forward onto the plush seat cushion so knees clear the front edge
      this.seats.push({
        x: sx + Math.sin(ry) * 0.42,
        z: sz + Math.cos(ry) * 0.42,
        rotY: ry,
        deskX: tx,
        deskZ: tz,
        team: 'exec',
        seatHeight: 0.68,
        approachRadius: 1.35,
      });
    }
  }

  private addExecutiveChair(x: number, z: number, rotY: number, color: number, scale = 1): void {
    const g = new THREE.Group();
    const leatherMat = new THREE.MeshStandardMaterial({ color, roughness: 0.45 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xf5b942, metalness: 0.7, roughness: 0.28 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 1.1), leatherMat);
    seat.position.y = 0.44;
    seat.castShadow = true;

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.86, 0.24), leatherMat);
    back.position.set(0, 0.9, -0.44);
    back.castShadow = true;

    const armGeo = new THREE.BoxGeometry(0.2, 0.42, 1.05);
    const leftArm = new THREE.Mesh(armGeo, leatherMat);
    leftArm.position.set(-0.56, 0.62, 0);
    const rightArm = new THREE.Mesh(armGeo, leatherMat);
    rightArm.position.set(0.56, 0.62, 0);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.14, 14), baseMat);
    base.position.y = 0.08;

    g.add(base, seat, back, leftArm, rightArm);
    g.scale.setScalar(scale);
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    this.scene.add(g);
  }
}
