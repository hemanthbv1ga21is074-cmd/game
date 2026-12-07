import * as THREE from 'three';
import { WorkstationSeat } from '../world/Room2Builder';

interface SeatedWorker {
  group: THREE.Group;
  head: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  phase: number;
  baseRotY: number;
  reactTimer: number;
  seat: WorkstationSeat;
}

const TEAM_OUTFITS = [
  0x0284c7, // Hemanth (Web)
  0xc2410c, // Harshitha (Web)
  0x0d9488, // Vidya (Web)
  0x3f6212, // Ullas (Web)
  0x4f46e5, // Dev 9
  0x374151, // Dev 10
  0x0f766e, // Dev 11
  0xbe123c, // Chaitra (Video)
  0xb45309, // Anagha (Video)
  0x1d4ed8, // Pramod (Video)
  0x6d28d9, // Prajwal (Video)
];

const SKIN_TONES = [0xd99b66, 0xc68642, 0xe0ac69, 0x8d5524, 0xd49560];
const HAIR_COLORS = [0x111827, 0x1c1917, 0x271c15, 0x090d16];

export class SeatedTeamSystem {
  public workers: SeatedWorker[] = [];

  constructor(private scene: THREE.Scene, seats: WorkstationSeat[]) {
    const selectedSeats = seats.slice(0, 11);
    selectedSeats.forEach((seat, idx) => {
      const g = new THREE.Group();
      const shirtColor = TEAM_OUTFITS[idx % TEAM_OUTFITS.length];
      const skinColor = SKIN_TONES[idx % SKIN_TONES.length];
      const hairColor = HAIR_COLORS[idx % HAIR_COLORS.length];

      // Seated legs (rounded capsule thighs + shins + shoes cleanly under desk)
      const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.45 });
      for (const lx of [-0.11, 0.11]) {
        const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 4, 8), legMat);
        thigh.rotation.x = Math.PI / 2;
        thigh.position.set(lx, 0.54, 0.14);
        const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.32, 4, 8), legMat);
        shin.position.set(lx, 0.25, 0.28);
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.22), shoeMat);
        shoe.position.set(lx, 0.04, 0.31);
        g.add(thigh, shin, shoe);
      }

      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.19, 0.56, 12),
        new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 })
      );
      torso.scale.set(1.1, 1, 0.72);
      torso.position.set(0, 0.84, 0);
      torso.castShadow = true;
      g.add(torso);

      const armGeo = new THREE.CapsuleGeometry(0.065, 0.32, 4, 8);
      const armMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.6 });
      const leftArm = new THREE.Mesh(armGeo, armMat);
      leftArm.position.set(-0.29, 0.86, 0.14);
      leftArm.rotation.x = -1.1;

      const rightArm = new THREE.Mesh(armGeo, armMat);
      rightArm.position.set(0.29, 0.86, 0.14);
      rightArm.rotation.x = -1.1;
      g.add(leftArm, rightArm);

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.19, 14, 12),
        new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.52 })
      );
      head.scale.set(0.95, 1.06, 0.96);
      head.position.set(0, 1.32, 0);
      head.castShadow = true;

      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.198, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
        new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.85 })
      );
      hair.position.set(0, 0.03, -0.01);
      head.add(hair);
      g.add(head);

      // Overhead Nameplate for named Web & Video team members
      if (seat.occupantName && (seat.team === 'web' || seat.team === 'video')) {
        const sprite = this.createMemberTag(seat.occupantName, seat.team);
        sprite.position.set(0, 1.98, 0);
        g.add(sprite);
      }

      g.position.set(seat.x, 0, seat.z);
      g.rotation.y = seat.rotY;
      this.scene.add(g);

      this.workers.push({
        group: g,
        head,
        leftArm,
        rightArm,
        phase: idx * 1.15,
        baseRotY: seat.rotY,
        reactTimer: 0,
        seat,
      });
    });
  }

  private createMemberTag(name: string, team: 'web' | 'video'): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 72;
    const ctx = canvas.getContext('2d')!;
    const accent = team === 'web' ? '#38bdf8' : '#f59e0b';

    ctx.fillStyle = 'rgba(9, 13, 22, 0.86)';
    ctx.beginPath();
    ctx.roundRect(8, 6, 240, 60, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 25px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 35);

    ctx.fillStyle = accent;
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText(team === 'web' ? 'WEB TEAM' : 'VIDEO TEAM', 128, 56);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    sprite.scale.set(1.65, 0.46, 1);
    return sprite;
  }

  public triggerTeamReaction(durationSec = 3.5): void {
    for (const w of this.workers) {
      w.reactTimer = durationSec;
    }
  }

  public update(dt: number, elapsed: number): void {
    for (const w of this.workers) {
      if (w.reactTimer > 0) {
        w.reactTimer = Math.max(0, w.reactTimer - dt);
        w.leftArm.rotation.x = -2.2 + Math.sin(elapsed * 12 + w.phase) * 0.45;
        w.rightArm.rotation.x = -2.2 - Math.sin(elapsed * 12 + w.phase) * 0.45;
        w.head.rotation.y = Math.sin(elapsed * 6 + w.phase) * 0.45;
      } else {
        w.leftArm.rotation.x = -1.15 + Math.sin(elapsed * 10 + w.phase) * 0.12;
        w.rightArm.rotation.x = -1.15 + Math.cos(elapsed * 11 + w.phase) * 0.12;
        w.head.rotation.y = Math.sin(elapsed * 0.8 + w.phase) * 0.14;
      }
    }
  }
}
