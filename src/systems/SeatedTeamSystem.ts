import * as THREE from 'three';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { WorkstationSeat } from '../world/Room2Builder';

type WorkerState = 'seated' | 'falling' | 'down' | 'getting_up' | 'walking_back';

interface SeatedWorker {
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
  nameSprite: THREE.Sprite | null;
  phase: number;
  baseRotY: number;
  reactTimer: number;
  seat: WorkstationSeat;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  state: WorkerState;
  stateTimer: number;
  downDuration: number;
  fallSign: number;
  rollTarget: number;
  walkPhase: number;
  hitCooldown: number;
  label: string;
}

const TEAM_OUTFITS = [
  0x0284c7, // Hemanth (Web)
  0xc2410c, // Harshitha (Web)
  0x0d9488, // Vidya (Web)
  0x3f6212, // Ullas (Web)
  0x4f46e5, // Dev 5
  0x374151, // Dev 6
  0x0f766e, // Dev 7
  0xbe123c, // Chaitra (Video)
  0xb45309, // Anagha (Video)
  0x1d4ed8, // Pramod (Video)
  0x6d28d9, // Prajwal (Video)
];

const SKIN_TONES = [0xd99b66, 0xc68642, 0xe0ac69, 0x8d5524, 0xd49560];
const HAIR_COLORS = [0x111827, 0x1c1917, 0x271c15, 0x090d16];

const HIT_QUOTES = [
  'Ow! My production build!',
  'Hey! Watch the ergonomic chair!',
  'Who approved that kinetic PR?!',
  'Oof—ctrl+Z! CTRL+Z!!',
  'HR is going to hear about my spine!',
  'I was literally about to hit save!',
  'Okay, okay, quick floor nap—back to work.',
];

function lerpAngle(current: number, target: number, t: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * t;
}

export class SeatedTeamSystem {
  public workers: SeatedWorker[] = [];
  public onWorkerHit: ((name: string, quote: string) => void) | null = null;

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld,
    seats: WorkstationSeat[]
  ) {
    seats.forEach((seat, idx) => {
      const shirtColor = TEAM_OUTFITS[idx % TEAM_OUTFITS.length];
      const skinColor = SKIN_TONES[idx % SKIN_TONES.length];
      const hairColor = HAIR_COLORS[idx % HAIR_COLORS.length];

      const g = new THREE.Group();
      const fallPivot = new THREE.Group();
      fallPivot.position.set(0, 0.16, 0);
      g.add(fallPivot);

      const bodyRig = new THREE.Group();
      const seatedHeight = seat.seatHeight ?? 0.47;
      bodyRig.position.set(0, seatedHeight - 0.16, 0);
      fallPivot.add(bodyRig);

      const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.42 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.58 });
      const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.52 });
      const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 });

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

      // Belt / waist detail
      const belt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.185, 0.19, 0.06, 12),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 })
      );
      belt.scale.set(1.08, 1, 0.74);
      belt.position.set(0, 0.05, 0);
      bodyRig.add(belt);

      // Torso
      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.185, 0.52, 12),
        shirtMat
      );
      torso.scale.set(1.1, 1, 0.72);
      torso.position.set(0, 0.34, 0);
      torso.castShadow = true;
      bodyRig.add(torso);

      // Neck & collar accent
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
      neck.position.set(0, 0.62, 0);
      bodyRig.add(neck);

      // Articulated arms with hands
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

      // Head group with hair, eyes & optional glasses/headphones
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

      if (idx % 3 === 0) {
        const glasses = new THREE.Mesh(
          new THREE.BoxGeometry(0.22, 0.045, 0.03),
          new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.25, metalness: 0.5 })
        );
        glasses.position.set(0, 0.025, 0.175);
        head.add(glasses);
      } else if (idx % 3 === 1) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(0.195, 0.018, 6, 16, Math.PI),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.4 })
        );
        band.position.set(0, 0.02, 0);
        head.add(band);
      }

      bodyRig.add(head);

      // Initial seated pose
      leftLeg.thighPivot.rotation.x = -1.42;
      rightLeg.thighPivot.rotation.x = -1.42;
      leftLeg.shinPivot.rotation.x = 1.42;
      rightLeg.shinPivot.rotation.x = 1.42;
      leftArmPivot.rotation.x = -1.15;
      rightArmPivot.rotation.x = -1.15;

      let nameSprite: THREE.Sprite | null = null;
      if (seat.occupantName && (seat.team === 'web' || seat.team === 'video')) {
        nameSprite = this.createMemberTag(seat.occupantName, seat.team);
        nameSprite.position.set(0, (seat.seatHeight ?? 0.47) + 1.51, 0);
        g.add(nameSprite);
      }

      g.position.set(seat.x, 0, seat.z);
      g.rotation.y = seat.rotY;
      this.scene.add(g);

      this.workers.push({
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
        nameSprite,
        phase: idx * 1.15,
        baseRotY: seat.rotY,
        reactTimer: 0,
        seat,
        pos: new THREE.Vector3(seat.x, 0, seat.z),
        vel: new THREE.Vector3(),
        state: 'seated',
        stateTimer: 0,
        downDuration: 2.5,
        fallSign: -1,
        rollTarget: 0,
        walkPhase: idx * 0.7,
        hitCooldown: 0,
        label: seat.occupantName || 'Office Staff',
      });
    });
  }

  private createMemberTag(name: string, team: 'web' | 'video'): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d')!;
    const accent = team === 'web' ? '#38bdf8' : '#f59e0b';
    const sub = team === 'web' ? 'WEB TEAM' : 'VIDEO TEAM';

    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
    ctx.beginPath();
    ctx.roundRect(8, 6, 240, 60, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 35);

    ctx.fillStyle = accent;
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText(sub, 128, 56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
    );
    sprite.scale.set(1.65, 0.46, 1);
    return sprite;
  }

  public triggerTeamReaction(durationSec = 3.5): void {
    for (const w of this.workers) {
      w.reactTimer = Math.max(w.reactTimer, durationSec);
    }
  }

  private knockDownWorker(w: SeatedWorker, fromX: number, fromZ: number, pushSpeed: number): void {
    if (w.hitCooldown > 0) return;

    const dx = w.pos.x - fromX;
    const dz = w.pos.z - fromZ;
    const dist = Math.hypot(dx, dz);
    const nx = dist > 0.01 ? dx / dist : Math.sin(w.baseRotY + Math.PI);
    const nz = dist > 0.01 ? dz / dist : Math.cos(w.baseRotY + Math.PI);

    // Determine whether push pushes them backward or forward relative to facing
    const fwdX = Math.sin(w.group.rotation.y);
    const fwdZ = Math.cos(w.group.rotation.y);
    const dot = nx * fwdX + nz * fwdZ;

    w.fallSign = dot >= 0 ? 1 : -1;
    w.rollTarget = (Math.random() - 0.5) * 0.35;
    w.vel.set(nx * pushSpeed, 0, nz * pushSpeed);
    w.state = 'falling';
    w.stateTimer = 0;
    w.downDuration = 2.0 + Math.random() * 1.2;
    w.reactTimer = 4.2;
    w.hitCooldown = 0.75;

    const quote = HIT_QUOTES[Math.floor(Math.random() * HIT_QUOTES.length)];
    this.onWorkerHit?.(w.label, quote);
  }

  public applyImpulse(center: THREE.Vector3, radius: number, force: number): void {
    for (const w of this.workers) {
      const dist = Math.hypot(w.pos.x - center.x, w.pos.z - center.z);
      if (dist < radius) {
        const strength = (1 - dist / radius) * force * 0.65 + 2.8;
        this.knockDownWorker(w, center.x, center.z, Math.min(8.5, strength));
      } else if (dist < radius + 4.5) {
        w.reactTimer = Math.max(w.reactTimer, 2.5);
      }
    }
  }

  public applyMoverHit(moverPos: THREE.Vector3, hitRadius: number, moverSpeed: number): void {
    if (moverSpeed < 4.5) return;
    for (const w of this.workers) {
      if (w.state === 'down' || w.state === 'falling') continue;
      const dist = Math.hypot(w.pos.x - moverPos.x, w.pos.z - moverPos.z);
      if (dist < hitRadius) {
        this.knockDownWorker(w, moverPos.x, moverPos.z, Math.min(8.0, moverSpeed * 0.6 + 2.2));
      }
    }
  }

  public update(dt: number, elapsed: number): void {
    const smooth = Math.min(1, dt * 10);

    for (const w of this.workers) {
      if (w.reactTimer > 0) w.reactTimer = Math.max(0, w.reactTimer - dt);
      if (w.hitCooldown > 0) w.hitCooldown = Math.max(0, w.hitCooldown - dt);
      w.stateTimer += dt;

      const seatedHeight = w.seat.seatHeight ?? 0.47;
      let targetFallX = 0;
      let targetFallZ = 0;
      let targetPelvisY = seatedHeight - 0.16;
      let targetLThigh = -1.42;
      let targetRThigh = -1.42;
      let targetLShin = 1.42;
      let targetRShin = 1.42;
      let targetLArm = -1.15;
      let targetRArm = -1.15;
      let targetHeadY = 0;
      let targetSpriteY = seatedHeight + 1.51;

      if (w.state === 'seated') {
        w.pos.lerp(new THREE.Vector3(w.seat.x, 0, w.seat.z), smooth);
        w.group.rotation.y = lerpAngle(w.group.rotation.y, w.baseRotY, smooth);
        if (w.reactTimer > 0) {
          targetLArm = -2.25 + Math.sin(elapsed * 12 + w.phase) * 0.45;
          targetRArm = -2.25 - Math.sin(elapsed * 12 + w.phase) * 0.45;
          targetHeadY = Math.sin(elapsed * 6 + w.phase) * 0.45;
        } else if (w.seat.team === 'exec' || w.seat.team === 'meeting') {
          targetLArm = -0.92 + Math.sin(elapsed * 2.2 + w.phase) * 0.14;
          targetRArm = -0.92 + Math.cos(elapsed * 1.9 + w.phase) * 0.14;
          targetHeadY = Math.sin(elapsed * 1.1 + w.phase) * 0.28;
        } else {
          targetLArm = -1.15 + Math.sin(elapsed * 10 + w.phase) * 0.12;
          targetRArm = -1.15 + Math.cos(elapsed * 11 + w.phase) * 0.12;
          targetHeadY = Math.sin(elapsed * 0.8 + w.phase) * 0.14;
        }
      } else if (w.state === 'falling') {
        w.pos.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(Math.max(0, 1 - dt * 5.2));
        this.physics.resolveCircleCollisions(w.pos, 0.34);

        targetFallX = w.fallSign * 1.48;
        targetFallZ = w.rollTarget;
        targetPelvisY = 0.44;
        targetLThigh = -0.15;
        targetRThigh = 0.15;
        targetLShin = 0.18;
        targetRShin = 0.12;
        targetLArm = -2.35;
        targetRArm = -2.1;
        targetSpriteY = 1.15;

        if (w.stateTimer >= 0.36) {
          w.state = 'down';
          w.stateTimer = 0;
        }
      } else if (w.state === 'down') {
        w.pos.addScaledVector(w.vel, dt);
        w.vel.multiplyScalar(Math.max(0, 1 - dt * 7.0));
        this.physics.resolveCircleCollisions(w.pos, 0.34);

        targetFallX = w.fallSign * 1.48;
        targetFallZ = w.rollTarget;
        targetPelvisY = 0.44;
        targetLThigh = -0.12;
        targetRThigh = 0.18;
        targetLShin = 0.15;
        targetRShin = 0.22;
        targetLArm = -2.4 + Math.sin(elapsed * 5 + w.phase) * 0.08;
        targetRArm = -1.9 + Math.cos(elapsed * 4 + w.phase) * 0.08;
        targetHeadY = Math.sin(elapsed * 3.5 + w.phase) * 0.25;
        targetSpriteY = 1.1;

        if (w.stateTimer >= w.downDuration) {
          w.state = 'getting_up';
          w.stateTimer = 0;
        }
      } else if (w.state === 'getting_up') {
        targetFallX = 0;
        targetFallZ = 0;
        targetPelvisY = 0.54; // 0.54 + 0.16 = 0.70 standing
        targetLThigh = 0;
        targetRThigh = 0;
        targetLShin = 0;
        targetRShin = 0;
        targetLArm = -0.4;
        targetRArm = -0.4;
        targetSpriteY = 2.02;

        if (w.stateTimer >= 0.55) {
          w.state = 'walking_back';
          w.stateTimer = 0;
        }
      } else if (w.state === 'walking_back') {
        const dx = w.seat.x - w.pos.x;
        const dz = w.seat.z - w.pos.z;
        const dist = Math.hypot(dx, dz);
        const snapRadius = w.seat.approachRadius ?? 0.36;

        if (dist < snapRadius || w.stateTimer > 4.5) {
          w.state = 'seated';
          w.stateTimer = 0;
        } else {
          const walkHeading = Math.atan2(dx, dz);
          w.group.rotation.y = lerpAngle(w.group.rotation.y, walkHeading, Math.min(1, dt * 8));
          const walkSpeed = 2.25;
          w.pos.x += (dx / dist) * walkSpeed * dt;
          w.pos.z += (dz / dist) * walkSpeed * dt;
          this.physics.resolveCircleCollisions(w.pos, 0.3);

          w.walkPhase += dt * 10;
          const stride = Math.sin(w.walkPhase) * 0.58;
          targetPelvisY = 0.54 + Math.abs(Math.sin(w.walkPhase)) * 0.025;
          targetLThigh = stride;
          targetRThigh = -stride;
          targetLShin = Math.max(0, -stride * 0.7);
          targetRShin = Math.max(0, stride * 0.7);
          targetLArm = -stride * 0.7;
          targetRArm = stride * 0.7;
          targetSpriteY = 2.02;
        }
      }

      w.group.position.copy(w.pos);
      w.fallPivot.rotation.x += (targetFallX - w.fallPivot.rotation.x) * smooth;
      w.fallPivot.rotation.z += (targetFallZ - w.fallPivot.rotation.z) * smooth;
      w.bodyRig.position.y += (targetPelvisY - w.bodyRig.position.y) * smooth;

      w.leftThighPivot.rotation.x += (targetLThigh - w.leftThighPivot.rotation.x) * smooth;
      w.rightThighPivot.rotation.x += (targetRThigh - w.rightThighPivot.rotation.x) * smooth;
      w.leftShinPivot.rotation.x += (targetLShin - w.leftShinPivot.rotation.x) * smooth;
      w.rightShinPivot.rotation.x += (targetRShin - w.rightShinPivot.rotation.x) * smooth;

      w.leftArmPivot.rotation.x += (targetLArm - w.leftArmPivot.rotation.x) * smooth;
      w.rightArmPivot.rotation.x += (targetRArm - w.rightArmPivot.rotation.x) * smooth;
      w.head.rotation.y += (targetHeadY - w.head.rotation.y) * smooth;

      if (w.nameSprite) {
        w.nameSprite.position.y += (targetSpriteY - w.nameSprite.position.y) * smooth;
      }
    }
  }
}
