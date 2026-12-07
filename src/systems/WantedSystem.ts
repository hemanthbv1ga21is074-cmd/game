import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { AudioManager } from '../core/AudioManager';

interface ArticulatedRig {
  group: THREE.Group;
  fallPivot: THREE.Group;
  bodyRig: THREE.Group;
  head: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftThighPivot: THREE.Group;
  rightThighPivot: THREE.Group;
  leftShinPivot: THREE.Group;
  rightShinPivot: THREE.Group;
}

export interface PursuerAgent {
  mesh: THREE.Group;
  rig: ArticulatedRig;
  freezeRing: THREE.Mesh;
  position: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  speed: number;
  stunTimer: number;
  walkPhase: number;
  roleLabel: string;
}

type CoworkerState = 'walking' | 'falling' | 'down' | 'getting_up';

interface AmbientCoworker {
  name: string;
  mesh: THREE.Group;
  rig: ArticulatedRig;
  position: THREE.Vector3;
  target: THREE.Vector3;
  vel: THREE.Vector3;
  heading: number;
  panicTimer: number;
  state: CoworkerState;
  stateTimer: number;
  downDuration: number;
  fallSign: number;
  rollTarget: number;
  walkPhase: number;
  hitCooldown: number;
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

const COWORKER_QUOTES = [
  'Whoa! Watch where you are swinging!',
  'My iced latte just left the building!',
  'Is this part of the team-building offsite?!',
  'Oof! Okay, taking 3 seconds on the floor...',
  'Bro, we are on the same sprint!!',
];

function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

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
  public onCoworkerHit: ((name: string, line: string) => void) | null = null;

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
    const configs: Array<{ name: string; pos: [number, number]; shirt: number; skin: number; hair: number }> = [
      { name: 'Coworker', pos: [4.8, -3.6], shirt: 0x0284c7, skin: 0xd99b66, hair: 0x111827 },
      { name: 'Coworker', pos: [-5.8, -2.5], shirt: 0x0d9488, skin: 0xc68642, hair: 0x1c1917 },
      { name: 'Coworker', pos: [0.8, 3.2], shirt: 0x7c3aed, skin: 0xd49560, hair: 0x090d16 },
      { name: 'Coworker', pos: [-2.8, 7.6], shirt: 0xd97706, skin: 0xe0ac69, hair: 0x271c15 },
      { name: 'Coworker', pos: [12.8, -2.5], shirt: 0x475569, skin: 0xc68642, hair: 0x111827 },
      { name: 'Coworker', pos: [5.4, 8.0], shirt: 0x059669, skin: 0xd99b66, hair: 0x1c1917 },
    ];

    configs.forEach((cfg, idx) => {
      const rig = this.createHumanoidRig(cfg.shirt, 0xf8fafc, cfg.skin, cfg.hair, false);
      rig.group.position.set(cfg.pos[0], 0, cfg.pos[1]);
      this.scene.add(rig.group);
      this.coworkers.push({
        name: cfg.name,
        mesh: rig.group,
        rig,
        position: new THREE.Vector3(cfg.pos[0], 0, cfg.pos[1]),
        target: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          0,
          (Math.random() - 0.5) * 18
        ),
        vel: new THREE.Vector3(),
        heading: idx * 1.1,
        panicTimer: 0,
        state: 'walking',
        stateTimer: 0,
        downDuration: 2.2,
        fallSign: -1,
        rollTarget: 0,
        walkPhase: idx * 0.85,
        hitCooldown: 0,
      });
    });
  }

  private createHumanoidRig(
    suitHex: number,
    badgeHex: number,
    skinHex: number,
    hairHex: number,
    isPursuer: boolean
  ): ArticulatedRig {
    const g = new THREE.Group();
    const fallPivot = new THREE.Group();
    fallPivot.position.set(0, 0.16, 0);
    g.add(fallPivot);

    const bodyRig = new THREE.Group();
    bodyRig.position.set(0, 0.54, 0); // 0.54 + 0.16 = 0.70 standing hip height
    fallPivot.add(bodyRig);

    const pantsMat = new THREE.MeshStandardMaterial({ color: isPursuer ? 0x0f172a : 0x1e293b, roughness: 0.72 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.42 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.58 });
    const skinMat = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.52 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.85 });

    const buildLeg = (lx: number): { thighPivot: THREE.Group; shinPivot: THREE.Group } => {
      const thighPivot = new THREE.Group();
      thighPivot.position.set(lx, 0, 0);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.16, 4, 8), pantsMat);
      thigh.position.set(0, -0.14, 0);
      thigh.castShadow = true;
      thighPivot.add(thigh);

      const shinPivot = new THREE.Group();
      shinPivot.position.set(0, -0.28, 0);
      thighPivot.add(shinPivot);

      const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.24, 4, 8), pantsMat);
      shin.position.set(0, -0.18, 0);
      shin.castShadow = true;
      shinPivot.add(shin);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.22), shoeMat);
      shoe.position.set(0, -0.37, 0.04);
      shoe.castShadow = true;
      shinPivot.add(shoe);

      bodyRig.add(thighPivot);
      return { thighPivot, shinPivot };
    };

    const leftLeg = buildLeg(-0.11);
    const rightLeg = buildLeg(0.11);

    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.19, 0.06, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
    );
    belt.scale.set(1.08, 1, 0.74);
    belt.position.set(0, 0.05, 0);
    bodyRig.add(belt);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.185, 0.52, 12),
      shirtMat
    );
    torso.scale.set(1.1, 1, 0.72);
    torso.position.set(0, 0.34, 0);
    torso.castShadow = true;
    bodyRig.add(torso);

    // Office lanyard / badge
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.15, 0.025),
      new THREE.MeshBasicMaterial({ color: badgeHex })
    );
    badge.position.set(0.11, 0.37, 0.16);
    bodyRig.add(badge);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
    neck.position.set(0, 0.62, 0);
    bodyRig.add(neck);

    const buildArm = (ax: number): THREE.Group => {
      const armPivot = new THREE.Group();
      armPivot.position.set(ax, 0.55, 0);

      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.22, 4, 8), shirtMat);
      sleeve.position.set(0, -0.14, 0);
      sleeve.castShadow = true;
      armPivot.add(sleeve);

      const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.16, 4, 8), skinMat);
      forearm.position.set(0, -0.31, 0);
      armPivot.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
      hand.position.set(0, -0.43, 0);
      armPivot.add(hand);

      bodyRig.add(armPivot);
      return armPivot;
    };

    const leftArmPivot = buildArm(-0.28);
    const rightArmPivot = buildArm(0.28);

    const head = new THREE.Group();
    head.position.set(0, 0.79, 0);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 14, 12), skinMat);
    skull.scale.set(0.95, 1.06, 0.96);
    skull.castShadow = true;
    head.add(skull);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.194, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat
    );
    hair.position.set(0, 0.03, -0.01);
    head.add(hair);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    for (const ex of [-0.062, 0.062]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(ex, 0.02, 0.168);
      head.add(eye);
    }

    bodyRig.add(head);

    if (isPursuer) {
      const sirenDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xff3b4e })
      );
      sirenDot.position.y = 1.12;
      bodyRig.add(sirenDot);
    }

    return {
      group: g,
      fallPivot,
      bodyRig,
      head,
      leftArmPivot,
      rightArmPivot,
      leftThighPivot: leftLeg.thighPivot,
      rightThighPivot: rightLeg.thighPivot,
      leftShinPivot: leftLeg.shinPivot,
      rightShinPivot: rightLeg.shinPivot,
    };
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

  private knockDownCoworker(cw: AmbientCoworker, fromX: number, fromZ: number, pushSpeed: number): void {
    if (cw.hitCooldown > 0) return;

    const dx = cw.position.x - fromX;
    const dz = cw.position.z - fromZ;
    const dist = Math.hypot(dx, dz);
    const nx = dist > 0.01 ? dx / dist : Math.sin(cw.heading + Math.PI);
    const nz = dist > 0.01 ? dz / dist : Math.cos(cw.heading + Math.PI);

    const fwdX = Math.sin(cw.heading);
    const fwdZ = Math.cos(cw.heading);
    const dot = nx * fwdX + nz * fwdZ;

    cw.fallSign = dot >= 0 ? 1 : -1;
    cw.rollTarget = (Math.random() - 0.5) * 0.35;
    cw.vel.set(nx * pushSpeed, 0, nz * pushSpeed);
    cw.state = 'falling';
    cw.stateTimer = 0;
    cw.downDuration = 2.0 + Math.random() * 1.1;
    cw.panicTimer = 4.5;
    cw.hitCooldown = 0.75;

    const line = COWORKER_QUOTES[Math.floor(Math.random() * COWORKER_QUOTES.length)];
    this.onCoworkerHit?.(cw.name, line);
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
      const dist = Math.hypot(c.position.x - center.x, c.position.z - center.z);
      if (dist < radius) {
        const push = (1 - dist / radius) * force * 0.7 + 3.0;
        this.knockDownCoworker(c, center.x, center.z, Math.min(9.0, push));
      } else if (dist < radius + 4.0) {
        c.panicTimer = Math.max(c.panicTimer, 4.5);
      }
    }
  }

  public applyMoverHit(moverPos: THREE.Vector3, hitRadius: number, moverSpeed: number): void {
    if (moverSpeed < 4.5) return;
    for (const c of this.coworkers) {
      if (c.state === 'down' || c.state === 'falling') continue;
      const dist = Math.hypot(c.position.x - moverPos.x, c.position.z - moverPos.z);
      if (dist < hitRadius) {
        this.knockDownCoworker(c, moverPos.x, moverPos.z, Math.min(8.5, moverSpeed * 0.65 + 2.5));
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
      const rig = this.createHumanoidRig(suit, 0xfef08a, 0xd99b66, 0x111827, true);

      const freezeRing = new THREE.Mesh(
        new THREE.RingGeometry(0.55, 0.72, 24),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide })
      );
      freezeRing.rotation.x = -Math.PI / 2;
      freezeRing.position.y = 0.05;
      freezeRing.visible = false;
      rig.group.add(freezeRing);

      rig.group.position.set(sx + (Math.random() - 0.5) * 3, 0, sz + (Math.random() - 0.5) * 3);
      this.scene.add(rig.group);

      this.pursuers.push({
        mesh: rig.group,
        rig,
        freezeRing,
        position: rig.group.position.clone(),
        vel: new THREE.Vector3(),
        heading: 0,
        speed: 5.6 + this.stars * 0.55,
        stunTimer: 0.4,
        walkPhase: idx * 0.6,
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
    const smooth = Math.min(1, dt * 10);

    // Update ambient coworkers
    for (const cw of this.coworkers) {
      if (cw.panicTimer > 0) cw.panicTimer = Math.max(0, cw.panicTimer - dt);
      if (cw.hitCooldown > 0) cw.hitCooldown = Math.max(0, cw.hitCooldown - dt);
      cw.stateTimer += dt;

      let targetFallX = 0;
      let targetFallZ = 0;
      let targetPelvisY = 0.54;
      let targetLThigh = 0;
      let targetRThigh = 0;
      let targetLShin = 0;
      let targetRShin = 0;
      let targetLArm = 0;
      let targetRArm = 0;

      if (cw.state === 'walking') {
        const spd = cw.panicTimer > 0 ? 4.8 : 1.75;
        if (cw.position.distanceTo(cw.target) < 0.85 || cw.stateTimer > 8.5) {
          cw.target.set((Math.random() - 0.5) * 14.5, 0, (Math.random() - 0.5) * 20);
          cw.stateTimer = 0;
        }
        const dx = cw.target.x - cw.position.x;
        const dz = cw.target.z - cw.position.z;
        const desiredHeading = Math.atan2(dx, dz);
        cw.heading = lerpAngle(cw.heading, desiredHeading, Math.min(1, dt * 7));
        cw.position.x += Math.sin(cw.heading) * spd * dt;
        cw.position.z += Math.cos(cw.heading) * spd * dt;
        this.physics.resolveCircleCollisions(cw.position, 0.36);

        cw.walkPhase += dt * spd * 4.5;
        const stride = Math.sin(cw.walkPhase) * (cw.panicTimer > 0 ? 0.72 : 0.48);
        targetPelvisY = 0.54 + Math.abs(Math.sin(cw.walkPhase)) * 0.03;
        targetLThigh = stride;
        targetRThigh = -stride;
        targetLShin = Math.max(0, -stride * 0.75);
        targetRShin = Math.max(0, stride * 0.75);
        if (cw.panicTimer > 0) {
          targetLArm = -2.3 + Math.sin(cw.walkPhase * 1.4) * 0.35;
          targetRArm = -2.3 - Math.sin(cw.walkPhase * 1.4) * 0.35;
        } else {
          targetLArm = -stride * 0.65;
          targetRArm = stride * 0.65;
        }
      } else if (cw.state === 'falling') {
        cw.position.addScaledVector(cw.vel, dt);
        cw.vel.multiplyScalar(Math.max(0, 1 - dt * 5.2));
        this.physics.resolveCircleCollisions(cw.position, 0.36);

        targetFallX = cw.fallSign * 1.48;
        targetFallZ = cw.rollTarget;
        targetPelvisY = 0.44;
        targetLThigh = -0.15;
        targetRThigh = 0.15;
        targetLShin = 0.18;
        targetRShin = 0.12;
        targetLArm = -2.35;
        targetRArm = -2.1;

        if (cw.stateTimer >= 0.36) {
          cw.state = 'down';
          cw.stateTimer = 0;
        }
      } else if (cw.state === 'down') {
        cw.position.addScaledVector(cw.vel, dt);
        cw.vel.multiplyScalar(Math.max(0, 1 - dt * 7.0));
        this.physics.resolveCircleCollisions(cw.position, 0.36);

        targetFallX = cw.fallSign * 1.48;
        targetFallZ = cw.rollTarget;
        targetPelvisY = 0.44;
        targetLThigh = -0.12;
        targetRThigh = 0.18;
        targetLShin = 0.15;
        targetRShin = 0.22;
        targetLArm = -2.4 + Math.sin(cw.stateTimer * 5) * 0.08;
        targetRArm = -1.9 + Math.cos(cw.stateTimer * 4) * 0.08;

        if (cw.stateTimer >= cw.downDuration) {
          cw.state = 'getting_up';
          cw.stateTimer = 0;
        }
      } else if (cw.state === 'getting_up') {
        targetFallX = 0;
        targetFallZ = 0;
        targetPelvisY = 0.54;
        targetLArm = -0.4;
        targetRArm = -0.4;

        if (cw.stateTimer >= 0.55) {
          cw.state = 'walking';
          cw.stateTimer = 0;
          cw.target.set((Math.random() - 0.5) * 14.5, 0, (Math.random() - 0.5) * 20);
        }
      }

      cw.mesh.position.copy(cw.position);
      cw.mesh.rotation.y = cw.heading;
      cw.rig.fallPivot.rotation.x += (targetFallX - cw.rig.fallPivot.rotation.x) * smooth;
      cw.rig.fallPivot.rotation.z += (targetFallZ - cw.rig.fallPivot.rotation.z) * smooth;
      cw.rig.bodyRig.position.y += (targetPelvisY - cw.rig.bodyRig.position.y) * smooth;
      cw.rig.leftThighPivot.rotation.x += (targetLThigh - cw.rig.leftThighPivot.rotation.x) * smooth;
      cw.rig.rightThighPivot.rotation.x += (targetRThigh - cw.rig.rightThighPivot.rotation.x) * smooth;
      cw.rig.leftShinPivot.rotation.x += (targetLShin - cw.rig.leftShinPivot.rotation.x) * smooth;
      cw.rig.rightShinPivot.rotation.x += (targetRShin - cw.rig.rightShinPivot.rotation.x) * smooth;
      cw.rig.leftArmPivot.rotation.x += (targetLArm - cw.rig.leftArmPivot.rotation.x) * smooth;
      cw.rig.rightArmPivot.rotation.x += (targetRArm - cw.rig.rightArmPivot.rotation.x) * smooth;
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
        p.rig.fallPivot.rotation.x += (-1.45 - p.rig.fallPivot.rotation.x) * smooth;
      } else {
        p.rig.fallPivot.rotation.x += (0 - p.rig.fallPivot.rotation.x) * smooth;
        if (this.freezeTimer <= 0 && !inSafeStall) {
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

            p.walkPhase += dt * p.speed * 3.5;
            const stride = Math.sin(p.walkPhase) * 0.6;
            p.rig.leftThighPivot.rotation.x = stride;
            p.rig.rightThighPivot.rotation.x = -stride;
            p.rig.leftArmPivot.rotation.x = -stride * 0.7;
            p.rig.rightArmPivot.rotation.x = stride * 0.7;

            if (dist < 1.25 && playerSpeed < 6.0) {
              touchingUnstunned = true;
            }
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
