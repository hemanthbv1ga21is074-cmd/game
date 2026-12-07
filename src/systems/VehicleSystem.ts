import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';

export type VehicleKind = 'exec_chair' | 'mail_cart' | 'sports_car' | 'luxury_sedan' | 'golf_cart';

export interface RideableVehicle {
  id: string;
  name: string;
  kind: VehicleKind;
  mesh: THREE.Group;
  position: THREE.Vector3;
  heading: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
  radius: number;
  seatHeight: number;
  isCar: boolean;
  mapColor: string;
  occupantManagerId: string | null;
}

export class VehicleSystem {
  public vehicles: RideableVehicle[] = [];

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld
  ) {
    this.spawnInitialFleet();
  }

  private spawnInitialFleet(): void {
    // Drivable Turbo Rolling Office Chairs inside Room 2's aisles
    this.createVehicle('chair-1', 'Web Team Turbo Chair', 'exec_chair', 4.5, -5.8, -0.4);
    this.createVehicle('chair-2', 'Window Aisle Drift Chair', 'exec_chair', -6.8, 3.2, 0.2);

    // Exterior Corridor Utility Cart outside the "RV INFORMATION" Double Doors
    this.createVehicle('cart-1', 'IT Express Mail Cart', 'mail_cart', 13.5, 2.5, 0);

    // Outdoor Parking Lot Cars & Security Cart
    this.createVehicle('car-1', 'CEO V8 Coupe', 'sports_car', -19.7, 20.5, 0);
    this.createVehicle('car-2', 'Manager Luxury Sedan', 'luxury_sedan', -10.5, 20.5, 0);
    this.createVehicle('car-3', 'Campus Patrol Golf Cart', 'golf_cart', 8, 24, -Math.PI / 2);
  }

  public spawnBonusGoldenChair(x: number, z: number): RideableVehicle {
    return this.createVehicle(`gold-chair-${Date.now()}`, 'Golden CFO Chair', 'exec_chair', x, z, 0, 0xf5b942);
  }

  private createVehicle(
    id: string,
    name: string,
    kind: VehicleKind,
    x: number,
    z: number,
    heading: number,
    overrideColor?: number
  ): RideableVehicle {
    const group = new THREE.Group();

    let maxSpeed = 13.5;
    let accel = 18;
    let turnRate = 3.4;
    let radius = 0.72;
    let seatHeight = 0.42;
    let isCar = false;
    let mapColor = '#38bdf8';

    if (kind === 'exec_chair') {
      const seatColor = overrideColor ?? 0x1e293b;
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.48, 0.52, 0.1, 6),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 })
      );
      base.position.y = 0.1;
      const seat = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.14, 0.75),
        new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.45 })
      );
      seat.position.y = 0.52;
      seat.castShadow = true;

      const backrest = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.85, 0.14),
        new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.45 })
      );
      backrest.position.set(0, 0.98, -0.32);
      backrest.castShadow = true;

      // Dual Espresso Nitro Cylinders on backrest
      for (const nx of [-0.18, 0.18]) {
        const nitro = new THREE.Mesh(
          new THREE.CylinderGeometry(0.07, 0.07, 0.42, 10),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.2 })
        );
        nitro.position.set(nx, 0.95, -0.43);
        group.add(nitro);
      }

      group.add(base, seat, backrest);
      maxSpeed = 14.5;
      accel = 24;
      turnRate = 4.2;
      radius = 0.65;
      seatHeight = 0.48;
      mapColor = '#60a5fa';
    } else if (kind === 'mail_cart' || kind === 'golf_cart') {
      const bodyColor = kind === 'golf_cart' ? 0xf8fafc : 0xeab308;
      const chassis = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.52, 2.35),
        new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.4 })
      );
      chassis.position.y = 0.46;
      chassis.castShadow = true;
      group.add(chassis);

      if (kind === 'golf_cart') {
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(1.42, 0.1, 2.0),
          new THREE.MeshStandardMaterial({ color: 0x1e293b })
        );
        roof.position.y = 1.85;
        group.add(roof);
      }
      this.addWheels(group, 0.72, 0.88, 0.26);
      maxSpeed = 17.5;
      accel = 22;
      turnRate = 3.0;
      radius = 1.05;
      seatHeight = 0.56;
      isCar = kind === 'golf_cart';
      mapColor = '#facc15';
    } else {
      // Sleek Sculpted GTA V Sports Coupe & Luxury Sedan with Clearcoat Paint + Alloy Wheels + Taillights!
      const carColor = kind === 'sports_car' ? 0xdc2626 : 0x1d4ed8;
      const paintMat = new THREE.MeshPhysicalMaterial({
        color: carColor,
        metalness: 0.65,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x090d16,
        metalness: 0.25,
        roughness: 0.08,
        clearcoat: 1.0,
      });

      // Soft ground shadow under car
      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.3, 4.3),
        new THREE.MeshBasicMaterial({ color: 0x050810, transparent: true, opacity: 0.45 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.y = 0.02;
      group.add(shadow);

      // Lower sculpted chassis + sloped front hood
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.56, 3.95), paintMat);
      chassis.position.set(0, 0.52, 0);
      chassis.castShadow = true;

      const hood = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.14, 1.35), paintMat);
      hood.position.set(0, 0.81, 1.15);
      hood.rotation.x = 0.08;

      // Aerodynamic greenhouse cabin + sloped windshield & rear glass
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.52, 1.72), glassMat);
      cabin.position.set(0, 1.04, -0.18);
      cabin.castShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 1.32), paintMat);
      roof.position.set(0, 1.31, -0.2);

      // Front grille + splitter + side mirrors
      const darkTrim = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4, metalness: 0.5 });
      const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.25), darkTrim);
      splitter.position.set(0, 0.25, 1.92);

      for (const mx of [-1.04, 1.04]) {
        const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.14), paintMat);
        mirror.position.set(mx, 0.88, 0.52);
        group.add(mirror);
      }

      // Rear spoiler on CEO V8 Coupe
      if (kind === 'sports_car') {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.07, 0.28), darkTrim);
        wing.position.set(0, 1.02, -1.82);
        group.add(wing);
      }

      // Glowing LED Headlights & Red Taillight Bar
      const hlMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
      const tlMat = new THREE.MeshBasicMaterial({ color: 0xff2a3c });
      for (const hx of [-0.68, 0.68]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), hlMat);
        hl.position.set(hx, 0.6, 1.97);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.08), tlMat);
        tl.position.set(hx, 0.66, -1.97);
        group.add(hl, tl);
      }

      group.add(chassis, hood, cabin, roof, splitter);
      this.addWheels(group, 0.98, 1.28, 0.34);

      maxSpeed = kind === 'sports_car' ? 24.0 : 20.5;
      accel = kind === 'sports_car' ? 28 : 23;
      turnRate = 2.75;
      radius = 1.38;
      seatHeight = 0.62;
      isCar = true;
      mapColor = kind === 'sports_car' ? '#f87171' : '#60a5fa';
    }

    const vehicle: RideableVehicle = {
      id,
      name,
      kind,
      mesh: group,
      position: new THREE.Vector3(x, 0, z),
      heading,
      speed: 0,
      maxSpeed,
      accel,
      turnRate,
      radius,
      seatHeight,
      isCar,
      mapColor,
      occupantManagerId: null,
    };

    group.position.copy(vehicle.position);
    group.rotation.y = heading;
    this.scene.add(group);
    this.vehicles.push(vehicle);
    return vehicle;
  }

  private addWheels(group: THREE.Group, halfX: number, halfZ: number, wheelR: number): void {
    const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 18);
    wheelGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wheelR * 0.6, wheelR * 0.6, 0.255, 12);
    rimGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.88, roughness: 0.22 });
    for (const wx of [-halfX, halfX]) {
      for (const wz of [-halfZ, halfZ]) {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, wheelR, wz);
        const rim = new THREE.Mesh(rimGeo, rimMat);
        rim.position.set(wx, wheelR, wz);
        group.add(w, rim);
      }
    }
  }

  public findNearestAvailable(pos: THREE.Vector3, maxDist = 3.1): RideableVehicle | null {
    let best: RideableVehicle | null = null;
    let bestDist = maxDist;
    for (const v of this.vehicles) {
      if (v.occupantManagerId) continue;
      const d = v.position.distanceTo(pos);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  public updateVehiclePhysics(
    v: RideableVehicle,
    dt: number,
    throttle: number,
    steer: number,
    handbrake: boolean,
    speedBoostMult = 1.0
  ): void {
    const cap = v.maxSpeed * speedBoostMult;
    if (Math.abs(throttle) > 0.01) {
      v.speed += throttle * v.accel * dt;
    } else {
      v.speed *= Math.pow(0.18, dt);
    }

    if (handbrake) {
      v.speed *= Math.pow(0.28, dt);
    }

    v.speed = THREE.MathUtils.clamp(v.speed, -cap * 0.48, cap);
    if (Math.abs(v.speed) < 0.08 && Math.abs(throttle) < 0.01) {
      v.speed = 0;
    }

    const steerFactor = v.kind === 'exec_chair' ? 1.0 : Math.min(1.0, Math.abs(v.speed) / 3.5);
    const reverseSign = v.speed >= -0.1 ? 1 : -1;
    const driftBonus = handbrake ? 1.55 : 1.0;
    v.heading -= steer * v.turnRate * steerFactor * driftBonus * reverseSign * dt;

    v.position.x += Math.sin(v.heading) * v.speed * dt;
    v.position.z += Math.cos(v.heading) * v.speed * dt;

    // Campus bounds + static wall collisions
    v.position.x = THREE.MathUtils.clamp(v.position.x, -42.5, 42.5);
    v.position.z = THREE.MathUtils.clamp(v.position.z, -27.2, 48.8);
    const hitWall = this.physics.resolveCircleCollisions(v.position, v.radius);
    if (hitWall) {
      v.speed *= 0.55;
    }

    v.mesh.position.copy(v.position);
    v.mesh.rotation.y = v.heading;
  }

  public updateIdleVehicles(dt: number): void {
    for (const v of this.vehicles) {
      if (!v.occupantManagerId && Math.abs(v.speed) > 0.05) {
        this.updateVehiclePhysics(v, dt, 0, 0, false);
      }
    }
  }
}
