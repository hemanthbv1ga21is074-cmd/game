import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { AudioManager } from '../core/AudioManager';

export interface WeaponDef {
  id: 'shove' | 'stapler' | 'paper_bomb';
  name: string;
  icon: string;
  cooldown: number;
}

export const OFFICE_WEAPONS: WeaponDef[] = [
  { id: 'stapler', name: 'Red Stapler Blaster', icon: '📎', cooldown: 0.16 },
  { id: 'paper_bomb', name: 'Reply-All Paper Bomb', icon: '📄', cooldown: 0.65 },
  { id: 'shove', name: 'Executive Power Shove', icon: '👊', cooldown: 0.38 },
];

export interface DynamicProp {
  mesh: THREE.Object3D;
  body: CANNON.Body;
  kind: 'box' | 'cooler' | 'cone';
}

export interface SmashablePrinter {
  id: string;
  group: THREE.Group;
  position: THREE.Vector3;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  smokeTimer: number;
  bodyMesh: THREE.Mesh;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  kind: 'staple' | 'bomb';
  life: number;
}

interface PaperParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  maxRadius: number;
}

export interface EspressoPickup {
  mesh: THREE.Group;
  position: THREE.Vector3;
  respawnTimer: number;
}

export interface TrophyPickup {
  mesh: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
}

export class ChaosPropsSystem {
  public props: DynamicProp[] = [];
  public printers: SmashablePrinter[] = [];
  public espressos: EspressoPickup[] = [];
  public trophies: TrophyPickup[] = [];
  public collectedTrophies = 0;
  public weaponIndex = 0;

  private projectiles: Projectile[] = [];
  private papers: PaperParticle[] = [];
  private rings: ShockwaveRing[] = [];
  private fireCooldown = 0;

  public onPrinterDestroyed: ((printer: SmashablePrinter) => void) | null = null;
  public onChaosEvent: ((heatAmount: number, cashBonus: number, reason: string) => void) | null = null;
  public onAreaImpulse: ((center: THREE.Vector3, radius: number, force: number) => void) | null = null;

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld,
    private audio: AudioManager
  ) {
    this.spawnPrinters();
    this.spawnPhysicsProps();
    this.spawnEspressoCups();
    this.spawnGoldenTrophies();
  }

  public get currentWeapon(): WeaponDef {
    return OFFICE_WEAPONS[this.weaponIndex];
  }

  public cycleWeapon(dir: number): void {
    this.weaponIndex = (this.weaponIndex + dir + OFFICE_WEAPONS.length) % OFFICE_WEAPONS.length;
  }

  private spawnPrinters(): void {
    const locations: [number, number][] = [
      [7.4, -11.4], // Room 2 NE Corner
      [-7.6, -11.4], // Room 2 NW Corner
      [-7.6, 11.2], // Room 2 SW Corner
      [6.8, 2.2], // Room 2 East Wall
      [0.4, 11.4], // Room 2 South near TV
    ];

    locations.forEach(([x, z], idx) => {
      const group = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.05, 0.95),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
      );
      base.position.y = 0.525;
      base.castShadow = true;

      const tray = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.16, 0.78),
        new THREE.MeshStandardMaterial({ color: 0x334155 })
      );
      tray.position.y = 1.12;

      const statusLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.1, 0.06),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      statusLed.position.set(0, 0.88, 0.49);

      group.add(base, tray, statusLed);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.printers.push({
        id: `printer-${idx + 1}`,
        group,
        position: new THREE.Vector3(x, 0, z),
        hp: 100,
        maxHp: 100,
        destroyed: false,
        smokeTimer: 0,
        bodyMesh: base,
      });
    });
  }

  public resetAllPrinters(): void {
    for (const p of this.printers) {
      p.hp = p.maxHp;
      p.destroyed = false;
      p.group.scale.set(1, 1, 1);
      (p.bodyMesh.material as THREE.MeshStandardMaterial).color.setHex(0xe2e8f0);
    }
  }

  private spawnPhysicsProps(): void {
    const boxSpots: [number, number][] = [
      [-6.8, -4.5],
      [-6.8, 4.5],
      [2.2, -3.5],
      [2.2, 3.5],
      [6.2, -6.5],
      [12.5, -3.5],
    ];
    for (const [x, z] of boxSpots) {
      this.addRigidBox(x, 0.35, z, 0.56, 0.56, 0.56, 0xf8fafc, 'box', 1.4);
      this.addRigidBox(x + 0.08, 0.94, z, 0.46, 0.46, 0.46, 0xfef08a, 'box', 1.1);
    }

    const coolerSpots: [number, number][] = [
      [7.6, -9.2],
      [-7.6, 8.5],
      [11.5, -1.2],
    ];
    for (const [x, z] of coolerSpots) {
      const group = new THREE.Group();
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(0.52, 0.85, 0.52),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9 })
      );
      stand.castShadow = true;
      const jug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.55, 12),
        new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.68 })
      );
      jug.position.y = 0.7;
      group.add(stand, jug);
      this.scene.add(group);

      const body = new CANNON.Body({
        mass: 2.0,
        material: this.physics.propMat,
        position: new CANNON.Vec3(x, 0.6, z),
        shape: new CANNON.Box(new CANNON.Vec3(0.26, 0.65, 0.26)),
      });
      this.physics.world.addBody(body);
      this.props.push({ mesh: group, body, kind: 'cooler' });
    }

    // Outdoor Parking Cones (super fun to plow through with cars!)
    for (let i = 0; i < 12; i++) {
      const cx = -24 + i * 4.4;
      const cz = i % 2 === 0 ? 25.5 : 32.5;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.75, 10),
        new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 })
      );
      cone.castShadow = true;
      this.scene.add(cone);

      const body = new CANNON.Body({
        mass: 0.8,
        material: this.physics.propMat,
        position: new CANNON.Vec3(cx, 0.4, cz),
        shape: new CANNON.Box(new CANNON.Vec3(0.28, 0.38, 0.28)),
      });
      this.physics.world.addBody(body);
      this.props.push({ mesh: cone, body, kind: 'cone' });
    }
  }

  private addRigidBox(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    kind: 'box',
    mass: number
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);

    const body = new CANNON.Body({
      mass,
      material: this.physics.propMat,
      position: new CANNON.Vec3(x, y, z),
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
    });
    this.physics.world.addBody(body);
    this.props.push({ mesh, body, kind });
  }

  private spawnEspressoCups(): void {
    const spots: [number, number][] = [
      [5.5, -10.5], // Room 2 NE Corner
      [-6.8, -1.5], // Room 2 West Window Aisle
      [1.8, 0.5], // Room 2 Central Aisle
      [-24, 32.0], // Outdoor Safe Chai Stall
    ];

    for (const [x, z] of spots) {
      const group = new THREE.Group();
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.18, 0.42, 14),
        new THREE.MeshStandardMaterial({
          color: 0xf5b942,
          emissive: 0xb45309,
          emissiveIntensity: 0.6,
          roughness: 0.25,
        })
      );
      cup.position.y = 0.55;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.48, 24),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      group.add(cup, ring);
      group.position.set(x, 0, z);
      this.scene.add(group);

      this.espressos.push({
        mesh: group,
        position: new THREE.Vector3(x, 0, z),
        respawnTimer: 0,
      });
    }
  }

  private spawnGoldenTrophies(): void {
    const spots: [number, number][] = [
      [7.8, 10.6], // Room 2 East Beanbag Corner
      [-7.8, -11.6], // Room 2 NW Corner near wall fan
      [-2.55, 2.8], // Room 2 Central Spine
      [13.8, -8.5], // RV Corridor North
      [-24, 32], // Outdoor Safe Chai Stall
    ];
    for (const [x, z] of spots) {
      const g = new THREE.Group();
      const cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.14, 0.5, 12),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xd97706,
          emissiveIntensity: 0.75,
          metalness: 0.85,
          roughness: 0.18,
        })
      );
      cup.position.y = 0.78;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.56, 24),
        new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      g.add(cup, ring);
      g.position.set(x, 0, z);
      this.scene.add(g);
      this.trophies.push({ mesh: g, position: new THREE.Vector3(x, 0, z), collected: false });
    }
  }

  public checkTrophyPickup(playerPos: THREE.Vector3): number {
    for (const t of this.trophies) {
      if (!t.collected && t.position.distanceTo(playerPos) < 1.55) {
        t.collected = true;
        t.mesh.visible = false;
        this.collectedTrophies++;
        this.audio.playMissionPassed();
        return this.collectedTrophies;
      }
    }
    return 0;
  }

  public tryFireWeapon(
    origin: THREE.Vector3,
    aimPoint: THREE.Vector3,
    overdriveActive: boolean
  ): boolean {
    if (this.fireCooldown > 0) return false;
    const w = this.currentWeapon;
    this.fireCooldown = overdriveActive ? w.cooldown * 0.42 : w.cooldown;

    const dir = new THREE.Vector3(aimPoint.x - origin.x, 0, aimPoint.z - origin.z);
    if (dir.lengthSq() < 0.001) dir.set(0, 0, 1);
    dir.normalize();

    if (w.id === 'shove') {
      this.audio.playShove();
      const center = origin.clone().addScaledVector(dir, 1.6);
      this.triggerShockwave(center, 3.8, 16, 45, 0x60a5fa);
      return true;
    }

    if (w.id === 'stapler') {
      this.audio.playShot(overdriveActive ? 480 : 360);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.08, 0.34),
        new THREE.MeshBasicMaterial({ color: 0xff3b4e })
      );
      const start = origin.clone().setY(1.15).addScaledVector(dir, 0.75);
      mesh.position.copy(start);
      mesh.rotation.y = Math.atan2(dir.x, dir.z);
      this.scene.add(mesh);

      this.projectiles.push({
        mesh,
        pos: start,
        vel: dir.clone().multiplyScalar(28),
        kind: 'staple',
        life: 1.1,
      });
      return true;
    }

    // Reply-All Paper Bomb
    this.audio.playShot(220);
    const ream = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.2, 0.46),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xf59e0b, emissiveIntensity: 0.35 })
    );
    const start = origin.clone().setY(1.35).addScaledVector(dir, 0.7);
    ream.position.copy(start);
    this.scene.add(ream);

    const vel = dir.clone().multiplyScalar(14);
    vel.y = 6.2;
    this.projectiles.push({
      mesh: ream,
      pos: start,
      vel,
      kind: 'bomb',
      life: 2.2,
    });
    return true;
  }

  public triggerShockwave(
    center: THREE.Vector3,
    radius: number,
    impulseStrength: number,
    printerDamage: number,
    ringColor = 0xf5b942
  ): void {
    // Visual expanding shockwave ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.35, 0.65, 32),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(center.x, 0.08, center.z);
    this.scene.add(ring);
    this.rings.push({ mesh: ring, age: 0, maxRadius: radius });

    // Impulse on rigid-body props
    let hitAnyProp = false;
    for (const p of this.props) {
      const dx = p.body.position.x - center.x;
      const dz = p.body.position.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        p.body.wakeUp();
        const factor = (1 - dist / radius) * impulseStrength;
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        p.body.applyImpulse(new CANNON.Vec3(nx * factor, factor * 0.65 + 3, nz * factor));
        hitAnyProp = true;
      }
    }

    if (hitAnyProp) {
      this.spawnPaperConfetti(center, 10);
      this.onChaosEvent?.(14, 25, 'Office property Rearranged!');
    }

    // Damage nearby printers
    for (const pr of this.printers) {
      if (!pr.destroyed && pr.position.distanceTo(center) < radius + 0.7) {
        this.damagePrinter(pr, printerDamage);
      }
    }

    // Notify NPC / HR knockback
    this.onAreaImpulse?.(center, radius, impulseStrength);
  }

  public damagePrinter(printer: SmashablePrinter, dmg: number): void {
    if (printer.destroyed) return;
    printer.hp -= dmg;
    this.spawnPaperConfetti(printer.position.clone().setY(1.1), 7);

    if (printer.hp <= 0) {
      printer.hp = 0;
      printer.destroyed = true;
      printer.group.scale.set(1.08, 0.42, 1.08);
      (printer.bodyMesh.material as THREE.MeshStandardMaterial).color.setHex(0x1f2937);
      this.audio.playExplosion();
      this.spawnPaperConfetti(printer.position.clone().setY(1.2), 28);
      this.triggerShockwave(printer.position, 4.2, 14, 0, 0xef4444);
      this.onChaosEvent?.(85, 350, 'PC LOAD LETTER — Printer Demolished!');
      this.onPrinterDestroyed?.(printer);
    } else {
      (printer.bodyMesh.material as THREE.MeshStandardMaterial).color.setHex(0xfca5a5);
      this.onChaosEvent?.(18, 20, 'Damaging Office Equipment');
    }
  }

  public spawnPaperConfetti(origin: THREE.Vector3, count: number): void {
    const geo = new THREE.PlaneGeometry(0.24, 0.32);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 5 === 0 ? 0xfef08a : 0xffffff,
        side: THREE.DoubleSide,
      });
      const sheet = new THREE.Mesh(geo, mat);
      sheet.position.copy(origin);
      this.scene.add(sheet);

      this.papers.push({
        mesh: sheet,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          3.2 + Math.random() * 5.5,
          (Math.random() - 0.5) * 9
        ),
        rotVel: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 1.6 + Math.random() * 0.9,
      });
    }
  }

  public applyMoverRamming(moverPos: THREE.Vector3, moverRadius: number, moverSpeed: number): void {
    if (moverSpeed < 3.5) return;
    for (const p of this.props) {
      const dx = p.body.position.x - moverPos.x;
      const dz = p.body.position.z - moverPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < moverRadius + 0.75) {
        p.body.wakeUp();
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        const push = Math.min(20, moverSpeed * 1.15);
        p.body.velocity.set(nx * push, 4.5, nz * push);
      }
    }
    if (moverSpeed > 8.5) {
      for (const pr of this.printers) {
        if (!pr.destroyed && pr.position.distanceTo(moverPos) < moverRadius + 0.85) {
          this.damagePrinter(pr, 60);
        }
      }
    }
  }

  public checkEspressoPickup(playerPos: THREE.Vector3): boolean {
    for (const cup of this.espressos) {
      if (cup.respawnTimer <= 0 && cup.position.distanceTo(playerPos) < 1.35) {
        cup.respawnTimer = 16;
        cup.mesh.visible = false;
        this.audio.playCoffeeBoost();
        return true;
      }
    }
    return false;
  }

  public update(dt: number, elapsed: number): void {
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);

    // Sync cannon-es rigid bodies -> Three.js meshes
    for (const p of this.props) {
      p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
      p.mesh.quaternion.set(
        p.body.quaternion.x,
        p.body.quaternion.y,
        p.body.quaternion.z,
        p.body.quaternion.w
      );
    }

    // Espresso bobbing & respawn
    for (const cup of this.espressos) {
      if (cup.respawnTimer > 0) {
        cup.respawnTimer -= dt;
        if (cup.respawnTimer <= 0) cup.mesh.visible = true;
      } else {
        cup.mesh.children[0].position.y = 0.55 + Math.sin(elapsed * 4) * 0.1;
        cup.mesh.children[0].rotation.y = elapsed * 2.2;
      }
    }

    for (const t of this.trophies) {
      if (!t.collected) {
        t.mesh.children[0].position.y = 0.78 + Math.sin(elapsed * 3.5) * 0.14;
        t.mesh.children[0].rotation.y = elapsed * 2.4;
      }
    }

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      if (proj.kind === 'bomb') {
        proj.vel.y -= 18 * dt;
        proj.mesh.rotation.x += dt * 7;
        proj.mesh.rotation.z += dt * 5;
      }
      proj.pos.addScaledVector(proj.vel, dt);
      proj.mesh.position.copy(proj.pos);

      let hit = false;
      if (proj.kind === 'staple') {
        // Check printers
        for (const pr of this.printers) {
          if (!pr.destroyed && Math.hypot(pr.position.x - proj.pos.x, pr.position.z - proj.pos.z) < 0.9) {
            this.damagePrinter(pr, 34);
            hit = true;
            break;
          }
        }
        // Check rigid props
        if (!hit) {
          for (const p of this.props) {
            if (Math.hypot(p.body.position.x - proj.pos.x, p.body.position.z - proj.pos.z) < 0.65) {
              p.body.wakeUp();
              p.body.applyImpulse(new CANNON.Vec3(proj.vel.x * 0.25, 3.2, proj.vel.z * 0.25));
              this.spawnPaperConfetti(proj.pos, 3);
              hit = true;
              break;
            }
          }
        }
        // Knockback HR / NPCs
        this.onAreaImpulse?.(proj.pos, 1.05, 11);
      } else if (proj.kind === 'bomb' && proj.pos.y <= 0.18) {
        this.audio.playExplosion();
        this.spawnPaperConfetti(proj.pos.clone().setY(0.5), 26);
        this.triggerShockwave(proj.pos, 5.2, 19, 75, 0xfbbf24);
        hit = true;
      }

      if (hit || proj.life <= 0) {
        this.scene.remove(proj.mesh);
        this.projectiles.splice(i, 1);
      }
    }

    // Fluttering paper sheets
    for (let i = this.papers.length - 1; i >= 0; i--) {
      const pa = this.papers[i];
      pa.life -= dt;
      pa.vel.y -= 9.5 * dt;
      pa.vel.x *= 0.98;
      pa.vel.z *= 0.98;
      pa.mesh.position.addScaledVector(pa.vel, dt);
      if (pa.mesh.position.y < 0.03) {
        pa.mesh.position.y = 0.03;
        pa.vel.set(0, 0, 0);
      } else {
        pa.mesh.rotation.x += pa.rotVel.x * dt;
        pa.mesh.rotation.y += pa.rotVel.y * dt;
      }
      if (pa.life <= 0) {
        this.scene.remove(pa.mesh);
        this.papers.splice(i, 1);
      }
    }

    // Shockwave rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt * 4.2;
      const scale = 1 + r.age * r.maxRadius;
      r.mesh.scale.set(scale, scale, 1);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - r.age);
      if (r.age >= 1) {
        this.scene.remove(r.mesh);
        this.rings.splice(i, 1);
      }
    }
  }
}
