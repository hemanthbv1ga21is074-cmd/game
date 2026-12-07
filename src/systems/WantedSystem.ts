import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { AudioManager } from '../core/AudioManager';

export interface PursuerAgent {
  mesh: THREE.Group;
  freezeRing: THREE.Mesh;
  position: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  speed: number;
  stunTimer: number;
  roleLabel: string;
}

interface AmbientCoworker {
  mesh: THREE.Group;
  position: THREE.Vector3;
  target: THREE.Vector3;
  heading: number;
  panicTimer: number;
}

const STAR_LABELS = [
  'HR STATUS: COMPLIANT',
  '★ SLACK POLICY REMINDER',
  '★★ MANDATORY 1-ON-1 SYNC',
  '★★★ BUILDING SECURITY DISPATCHED',
  '★★★★ IT & COMPLIANCE LOCKDOWN',
  '★★★★★ CORPORATE LEGAL STRIKE TEAM',
];

const HR_TAUNTS = [
  'Please sign this compliance form immediately!',
  'You have an overdue sensitivity module!',
  'HR would like a quick word in Room 4B!',
  'That rolling chair is not OSHA approved!',
  'Stop right there — mandatory calendar invite!',
];

export class WantedSystem {
  public heat = 0; // 0..500 -> 0..5 stars
  public stars = 0;
  public evadeProgress = 0; // 0..1 when out of sight
  public freezeTimer = 0; // Set by Scrum Lead's "Emergency Standup"
  public pursuers: PursuerAgent[] = [];
  public coworkers: AmbientCoworker[] = [];

  private catchMeter = 0;
  private sirenTimer = 0;
  private tauntTimer = 4;

  public onBusted: (() => void) | null = null;
  public onTauntLine: ((speaker: string, line: string) => void) | null = null;

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld,
    private audio: AudioManager
  ) {
    this.spawnAmbientCoworkers();
  }

  public get statusLabel(): string {
    if (this.freezeTimer > 0 && this.stars > 0) {
      return `⏸ HR FROZEN IN STANDUP (${this.freezeTimer.toFixed(1)}s)`;
    }
    return STAR_LABELS[this.stars] || STAR_LABELS[0];
  }

  private spawnAmbientCoworkers(): void {
    const spots: [number, number][] = [
      [5.5, -3.5],
      [-6.8, -2.5],
      [1.2, 2.5],
      [12.5, -2.5],
    ];
    const shirtColors = [0x64748b, 0x0284c7, 0x0d9488, 0x7c3aed, 0xd97706];

    spots.forEach(([x, z], idx) => {
      const mesh = this.createHumanoidMesh(shirtColors[idx % shirtColors.length], 0xf8fafc, false);
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);
      this.coworkers.push({
        mesh,
        position: new THREE.Vector3(x, 0, z),
        target: new THREE.Vector3(x + 3, 0, z - 2),
        heading: 0,
        panicTimer: 0,
      });
    });
  }

  private createHumanoidMesh(suitHex: number, badgeHex: number, isPursuer: boolean): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 1.15, 0.34),
      new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.6 })
    );
    body.position.y = 0.68;
    body.castShadow = true;

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xeab676, roughness: 0.6 })
    );
    head.position.y = 1.52;
    head.castShadow = true;

    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.28, 0.05),
      new THREE.MeshBasicMaterial({ color: badgeHex })
    );
    badge.position.set(0.12, 0.96, 0.19);

    g.add(body, head, badge);

    if (isPursuer) {
      const sirenDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xff3b4e })
      );
      sirenDot.position.y = 1.92;
      g.add(sirenDot);
    }
    return g;
  }

  public addHeat(_amount: number): void {
    // HR pursuit disabled for now
  }

  public setMinimumStars(_minStars: number): void {
    // HR pursuit disabled for now
  }

  public clearStars(_count = 5): void {
    this.stars = 0;
    this.heat = 0;
    this.catchMeter = 0;
    this.syncPursuerCount();
  }

  public freezePursuers(durationSec: number): void {
    this.freezeTimer = durationSec;
  }

  public applyImpulseToAgents(center: THREE.Vector3, radius: number, force: number): void {
    for (const p of this.pursuers) {
      const dx = p.position.x - center.x;
      const dz = p.position.z - center.z;
      const dist = Math.hypot(dx, dz);
      if (dist < radius) {
        const nx = dist > 0.01 ? dx / dist : 0;
        const nz = dist > 0.01 ? dz / dist : 1;
        const push = (1 - dist / radius) * force * 0.95 + 4;
        p.vel.set(nx * push, 0, nz * push);
        p.stunTimer = Math.max(p.stunTimer, 2.0);
      }
    }

    for (const c of this.coworkers) {
      if (c.position.distanceTo(center) < radius + 3) {
        c.panicTimer = 4.5;
      }
    }
  }

  private syncPursuerCount(): void {
    const desired = this.stars === 0 ? 0 : this.stars === 1 ? 1 : this.stars === 2 ? 2 : this.stars * 2 - 2;

    while (this.pursuers.length > desired) {
      const removed = this.pursuers.pop()!;
      this.scene.remove(removed.mesh);
    }

    const spawnPoints: [number, number][] = [
      [12.5, -3.8], // Outside Room 2 "RV INFORMATION" Double Doors
      [14.2, 3.5], // Corridor
      [10, 20], // Parking lot
      [-4, 20], // Front lot
      [6.2, -3.8], // Inside Room 2 East Entrance
    ];

    while (this.pursuers.length < desired) {
      const idx = this.pursuers.length;
      const [sx, sz] = spawnPoints[idx % spawnPoints.length];
      const isLegal = this.stars >= 5;
      const isSecurity = this.stars >= 3 && !isLegal;
      const suit = isLegal ? 0x090d16 : isSecurity ? 0x1e3a8a : 0x9f1239;
      const mesh = this.createHumanoidMesh(suit, 0xfef08a, true);

      const freezeRing = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.72, 24),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
      );
      freezeRing.rotation.x = -Math.PI / 2;
      freezeRing.position.y = 0.05;
      freezeRing.visible = false;
      mesh.add(freezeRing);

      mesh.position.set(sx + (Math.random() - 0.5) * 3, 0, sz + (Math.random() - 0.5) * 3);
      this.scene.add(mesh);

      this.pursuers.push({
        mesh,
        freezeRing,
        position: mesh.position.clone(),
        vel: new THREE.Vector3(),
        heading: 0,
        speed: 5.6 + this.stars * 0.55,
        stunTimer: 0.4,
        roleLabel: isLegal ? 'Corporate Legal' : isSecurity ? 'Campus Security' : 'HR Partner',
      });
    }
  }

  public update(
    dt: number,
    playerPos: THREE.Vector3,
    playerSpeed: number,
    inSafeStall: boolean
  ): void {
    // Update ambient coworkers
    for (const cw of this.coworkers) {
      if (cw.panicTimer > 0) cw.panicTimer -= dt;
      const spd = cw.panicTimer > 0 ? 5.2 : 1.7;
      if (cw.position.distanceTo(cw.target) < 0.8) {
        cw.target.set((Math.random() - 0.5) * 21, 0, (Math.random() - 0.5) * 16);
      }
      const dx = cw.target.x - cw.position.x;
      const dz = cw.target.z - cw.position.z;
      cw.heading = Math.atan2(dx, dz);
      cw.position.x += Math.sin(cw.heading) * spd * dt;
      cw.position.z += Math.cos(cw.heading) * spd * dt;
      this.physics.resolveCircleCollisions(cw.position, 0.4);
      cw.mesh.position.copy(cw.position);
      cw.mesh.rotation.y = cw.heading;
    }

    if (this.freezeTimer > 0) {
      this.freezeTimer = Math.max(0, this.freezeTimer - dt);
    }

    if (this.stars === 0) {
      this.evadeProgress = 0;
      this.catchMeter = 0;
      return;
    }

    this.sirenTimer -= dt;
    if (this.sirenTimer <= 0 && this.freezeTimer <= 0) {
      this.sirenTimer = Math.max(1.1, 3.0 - this.stars * 0.35);
      this.audio.playSirenBlip();
    }

    let closestDist = Infinity;
    let touchingUnstunned = false;

    for (const p of this.pursuers) {
      p.freezeRing.visible = this.freezeTimer > 0 || p.stunTimer > 0;

      // Apply knockback velocity decay
      if (p.vel.lengthSq() > 0.05) {
        p.position.addScaledVector(p.vel, dt);
        p.vel.multiplyScalar(Math.pow(0.06, dt));
        this.physics.resolveCircleCollisions(p.position, 0.44);
      }

      if (p.stunTimer > 0) {
        p.stunTimer -= dt;
      } else if (this.freezeTimer <= 0 && !inSafeStall) {
        const dx = playerPos.x - p.position.x;
        const dz = playerPos.z - p.position.z;
        const dist = Math.hypot(dx, dz);
        closestDist = Math.min(closestDist, dist);

        // Rammed by fast player/vehicle!
        if (dist < 1.35 && playerSpeed > 9.0) {
          const nx = dist > 0.01 ? -dx / dist : 0;
          const nz = dist > 0.01 ? -dz / dist : 1;
          p.vel.set(nx * 14, 0, nz * 14);
          p.stunTimer = 2.4;
          this.audio.playShove();
        } else {
          p.heading = Math.atan2(dx, dz);
          p.position.x += Math.sin(p.heading) * p.speed * dt;
          p.position.z += Math.cos(p.heading) * p.speed * dt;
          this.physics.resolveCircleCollisions(p.position, 0.44);

          if (dist < 1.25 && playerSpeed < 6.0) {
            touchingUnstunned = true;
          }
        }
      }

      p.mesh.position.copy(p.position);
      p.mesh.rotation.y = p.heading;
    }

    // Occasional HR megaphone taunt
    this.tauntTimer -= dt;
    if (this.tauntTimer <= 0 && closestDist < 12 && this.freezeTimer <= 0) {
      this.tauntTimer = 8.5;
      const line = HR_TAUNTS[Math.floor(Math.random() * HR_TAUNTS.length)];
      this.onTauntLine?.('HR Compliance', line);
    }

    // Evade / Safe Chai Stall cooldown
    if (inSafeStall) {
      this.evadeProgress = Math.min(1, this.evadeProgress + dt * 0.45);
      if (this.evadeProgress >= 1) {
        this.clearStars(5);
      }
    } else if (closestDist > 16.5 || this.freezeTimer > 0) {
      this.evadeProgress = Math.min(1, this.evadeProgress + dt * 0.11);
      if (this.evadeProgress >= 1) {
        this.clearStars(5);
      }
    } else {
      this.evadeProgress = Math.max(0, this.evadeProgress - dt * 0.2);
    }

    // Busted ("REPORTED TO HR") check
    if (touchingUnstunned) {
      this.catchMeter += dt;
      if (this.catchMeter >= 1.55) {
        this.catchMeter = 0;
        this.clearStars(5);
        this.onBusted?.();
      }
    } else {
      this.catchMeter = Math.max(0, this.catchMeter - dt * 1.4);
    }
  }
}
