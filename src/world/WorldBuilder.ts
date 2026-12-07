import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { Room2Builder, WorkstationSeat } from './Room2Builder';
import { Rooms1And3Builder } from './Rooms1And3Builder';

export interface ZoneDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  mapColor: string;
  isSafeZone?: boolean;
  isRestricted?: boolean;
}

export class WorldBuilder {
  public zones: ZoneDef[] = [];
  public serverTerminals: THREE.Vector3[] = [];
  public safeStallPos = new THREE.Vector3(-24, 0, 32);
  public espressoBarPos = new THREE.Vector3(7.5, 0, 10.6);
  public room2: Room2Builder;
  private rooms1And3: Rooms1And3Builder;
  public allSeats: WorkstationSeat[] = [];

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld
  ) {
    this.room2 = new Room2Builder(scene, physics);
    this.rooms1And3 = new Rooms1And3Builder(scene, physics);
  }

  public build(): void {
    this.defineZones();
    this.buildOutdoorGroundAndCorridor();
    this.room2.build();
    this.rooms1And3.build();
    this.allSeats = [...this.room2.workstationSeats, ...this.rooms1And3.seats];
    this.buildOutdoorCampus();

    this.serverTerminals = [
      new THREE.Vector3(-6.7, 0, -7.2),
      new THREE.Vector3(-2.2, 0, -7.2),
      new THREE.Vector3(-5.8, 0, 0),
    ];
  }

  private defineZones(): void {
    this.zones = [
      {
        id: 'r2_web_team',
        name: 'ROOM 2 — WEB TEAM BAY (HEMANTH, HARSHITHA, VIDYA, ULLAS)',
        minX: -9,
        maxX: 3,
        minZ: -13,
        maxZ: -5.5,
        mapColor: '#1e3a5f',
      },
      {
        id: 'r2_video_team',
        name: 'ROOM 2 — VIDEO TEAM BAY (CHAITRA, ANAGHA, PRAMOD, PRAJWAL)',
        minX: -6,
        maxX: 9,
        minZ: 5.5,
        maxZ: 13,
        mapColor: '#4a2e1f',
      },
      {
        id: 'r2_center',
        name: 'ROOM 2 — CENTRAL FLOOR & WINDOW AISLE',
        minX: -9,
        maxX: 9,
        minZ: -5.5,
        maxZ: 5.5,
        mapColor: '#5c402b',
      },
      {
        id: 'r1_cubicle',
        name: 'ROOM 1 — MANAGER CUBICLE',
        minX: 14.5,
        maxX: 23,
        minZ: -13,
        maxZ: -6.5,
        mapColor: '#1e3a5f',
      },
      {
        id: 'r1_glass',
        name: 'ROOM 1 — GLASS SMALL MEETING ROOM',
        minX: 24.5,
        maxX: 33,
        minZ: -13,
        maxZ: 0,
        mapColor: '#164e63',
      },
      {
        id: 'r1_main',
        name: 'ROOM 1 — OFFICE WING',
        minX: 14.5,
        maxX: 33,
        minZ: -13,
        maxZ: 0,
        mapColor: '#24344d',
      },
      {
        id: 'r3_big',
        name: 'ROOM 3 — BIG 4-SEAT MEETING ROOM',
        minX: 14.5,
        maxX: 33,
        minZ: 0,
        maxZ: 13.5,
        mapColor: '#362348',
      },
      {
        id: 'hallway',
        name: 'RV CORRIDOR (ROOMS 1, 2 & 3)',
        minX: 9,
        maxX: 14.5,
        minZ: -13,
        maxZ: 16,
        mapColor: '#2d3748',
      },
      {
        id: 'safe_chai',
        name: 'OFF-SITE CHAI & COFFEE SAFE STALL',
        minX: -30,
        maxX: -18,
        minZ: 27,
        maxZ: 37,
        mapColor: '#194d30',
        isSafeZone: true,
      },
      {
        id: 'parking_lot',
        name: 'OFFICE PARKING LOT & CAMPUS',
        minX: -40,
        maxX: 40,
        minZ: 13,
        maxZ: 46,
        mapColor: '#1a1f29',
      },
    ];
  }

  public getZoneAt(x: number, z: number): ZoneDef {
    for (const zone of this.zones) {
      if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
        return zone;
      }
    }
    return this.zones[this.zones.length - 1];
  }

  private createAsphaltTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#252b36';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4500; i++) {
      const x = (i * 73) % 512;
      const y = (i * 137) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 5);
    tex.anisotropy = 8;
    return tex;
  }

  private buildOutdoorGroundAndCorridor(): void {
    const grass = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: 0x265432, roughness: 0.9 })
    );
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.04;
    grass.receiveShadow = true;
    this.scene.add(grass);

    // Exterior tiled corridor between Room 2 (X = 9) and Rooms 1 & 3 (X = 14.5)
    const corridorFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 29),
      new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.5 })
    );
    corridorFloor.rotation.x = -Math.PI / 2;
    corridorFloor.position.set(11.8, 0.005, 1.5);
    corridorFloor.receiveShadow = true;
    this.scene.add(corridorFloor);

    // Crisp textured Outdoor Parking Lot Asphalt (Z = 15..45)
    const asphalt = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 32),
      new THREE.MeshStandardMaterial({ map: this.createAsphaltTexture(), roughness: 0.82 })
    );
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, -0.01, 30);
    asphalt.receiveShadow = true;
    this.scene.add(asphalt);

    const curbMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.7 });
    const curbs: [number, number, number, number][] = [
      [0, 46.5, 82, 1.2],
      [-40.5, 18, 1.2, 58],
      [40.5, 18, 1.2, 58],
    ];
    for (const [cx, cz, cw, cd] of curbs) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(cw, 1.2, cd), curbMat);
      m.position.set(cx, 0.6, cz);
      this.scene.add(m);
      this.physics.addStaticBox(cx, 0.6, cz, cw, 1.2, cd, true);
    }
  }

  private buildOutdoorCampus(): void {
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    for (let i = 0; i < 6; i++) {
      const x = -22 + i * 4.6;
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 5.5), stripeMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(x, 0.01, 20.5);
      this.scene.add(line);
    }

    const yellowMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    for (let x = -34; x <= 34; x += 6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.22), yellowMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.01, 29);
      this.scene.add(dash);
    }

    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(4.8, 1.7, 8),
      new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 })
    );
    canopy.position.set(this.safeStallPos.x, 3.2, this.safeStallPos.z);
    canopy.castShadow = true;
    this.scene.add(canopy);

    const safeRing = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.5, 36),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide })
    );
    safeRing.rotation.x = -Math.PI / 2;
    safeRing.position.set(this.safeStallPos.x, 0.03, this.safeStallPos.z);
    this.scene.add(safeRing);
  }

  public update(_elapsed: number, dt = 1 / 60): void {
    this.room2.update(dt);
  }
}
