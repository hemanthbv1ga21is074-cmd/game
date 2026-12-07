import * as THREE from 'three';
import { AudioManager } from '../core/AudioManager';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { ManagerProfile } from '../config/managers';
import { ManagerAvatar3D } from '../entities/ManagerAvatar3D';
import { RideableVehicle } from './VehicleSystem';

export interface ManagedCharacter {
  avatar: ManagerAvatar3D;
  abilityCooldown: number;
  abilityActiveTimer: number;
  ridingVehicle: RideableVehicle | null;
  aiTarget: THREE.Vector3;
  aiWaitTimer: number;
}

export class CharacterSwitcher {
  public characters: ManagedCharacter[] = [];
  public activeIndex = 0;

  // GTA V Sky-Zoom state
  public isSwitching = false;
  private switchTimer = 0;
  private switchDuration = 0.96;
  private fromPos = new THREE.Vector3();
  private toIndex = 0;
  private lastZoomBeepStep = -1;

  constructor(
    private scene: THREE.Scene,
    private physics: PhysicsWorld,
    private audio: AudioManager,
    profiles: ManagerProfile[]
  ) {
    profiles.forEach((p, idx) => {
      const avatar = new ManagerAvatar3D(p);
      avatar.setActiveHighlight(idx === 0);
      this.scene.add(avatar.root);
      this.characters.push({
        avatar,
        abilityCooldown: 0,
        abilityActiveTimer: 0,
        ridingVehicle: null,
        aiTarget: avatar.position.clone(),
        aiWaitTimer: 1.5 + idx,
      });
    });
  }

  public get active(): ManagedCharacter {
    return this.characters[this.activeIndex];
  }

  public applyUpdatedProfiles(profiles: ManagerProfile[]): void {
    profiles.forEach((p, idx) => {
      if (this.characters[idx]) {
        this.characters[idx].avatar.rebuildAppearance(p);
      }
    });
  }

  public switchTo(
    index: number,
    onFlash: () => void,
    onArriveSpeak: (profile: ManagerProfile, phrase: string) => void
  ): void {
    if (index < 0 || index >= this.characters.length) return;
    if (index === this.activeIndex || this.isSwitching) return;

    this.fromPos.copy(this.active.avatar.position);
    this.toIndex = index;
    this.isSwitching = true;
    this.switchTimer = 0;
    this.lastZoomBeepStep = -1;
    onFlash();

    // Pre-store arrival callback
    this.pendingArriveCallback = () => {
      this.characters[this.activeIndex].avatar.setActiveHighlight(false);
      this.activeIndex = this.toIndex;
      this.characters[this.activeIndex].avatar.setActiveHighlight(true);
      const prof = this.active.avatar.profile;
      const line = prof.catchphrases[Math.floor(Math.random() * prof.catchphrases.length)] || 'I am taking over!';
      onArriveSpeak(prof, line);
    };
  }

  private pendingArriveCallback: (() => void) | null = null;

  public update(dt: number, camera: THREE.PerspectiveCamera, onFlashPulse: () => void): void {
    // Cooldowns & inactive manager ambient wandering
    this.characters.forEach((ch, idx) => {
      if (ch.abilityCooldown > 0) ch.abilityCooldown = Math.max(0, ch.abilityCooldown - dt);
      if (ch.abilityActiveTimer > 0) ch.abilityActiveTimer = Math.max(0, ch.abilityActiveTimer - dt);

      if (idx !== this.activeIndex && !ch.ridingVehicle) {
        ch.aiWaitTimer -= dt;
        const dist = ch.avatar.position.distanceTo(ch.aiTarget);
        if (dist < 0.6) {
          ch.avatar.updateAnimation(dt, 0, false);
          if (ch.aiWaitTimer <= 0) {
            const [sx, sz] = ch.avatar.profile.spawnPos;
            ch.aiTarget.set(sx + (Math.random() - 0.5) * 9, 0, sz + (Math.random() - 0.5) * 9);
            ch.aiWaitTimer = 3 + Math.random() * 4;
          }
        } else {
          const dx = ch.aiTarget.x - ch.avatar.position.x;
          const dz = ch.aiTarget.z - ch.avatar.position.z;
          ch.avatar.heading = Math.atan2(dx, dz);
          const stepSpeed = 2.1;
          ch.avatar.position.x += Math.sin(ch.avatar.heading) * stepSpeed * dt;
          ch.avatar.position.z += Math.cos(ch.avatar.heading) * stepSpeed * dt;
          this.physics.resolveCircleCollisions(ch.avatar.position, 0.45);
          ch.avatar.updateAnimation(dt, stepSpeed, false);
        }
      }
    });

    // GTA V 3-step Sky-Zoom camera animation
    if (this.isSwitching) {
      this.switchTimer += dt;
      const t = Math.min(1, this.switchTimer / this.switchDuration);
      const targetPos = this.characters[this.toIndex].avatar.position;

      const stepBucket = Math.floor(t * 4);
      if (stepBucket !== this.lastZoomBeepStep && stepBucket < 4) {
        this.lastZoomBeepStep = stepBucket;
        this.audio.playSkyZoomStep(stepBucket);
        onFlashPulse();
      }

      if (t < 0.36) {
        // Ascend in 3 stepped hops above old manager
        const p = Math.floor((t / 0.36) * 3 + 1) / 3;
        const h = THREE.MathUtils.lerp(10, 44, p);
        camera.position.set(this.fromPos.x, h, this.fromPos.z + 8);
        camera.lookAt(this.fromPos.x, 0, this.fromPos.z);
      } else if (t < 0.68) {
        // High satellite pan across office roof
        const pan = (t - 0.36) / 0.32;
        const smooth = pan * pan * (3 - 2 * pan);
        const cx = THREE.MathUtils.lerp(this.fromPos.x, targetPos.x, smooth);
        const cz = THREE.MathUtils.lerp(this.fromPos.z, targetPos.z, smooth);
        camera.position.set(cx, 46, cz + 7);
        camera.lookAt(cx, 0, cz);
      } else {
        // Slam down onto newly selected manager
        const p = (t - 0.68) / 0.32;
        const stepped = Math.floor(p * 3 + 1) / 3;
        const h = THREE.MathUtils.lerp(42, 10.5, stepped);
        camera.position.set(targetPos.x, h, targetPos.z + 9.5);
        camera.lookAt(targetPos.x, 1.2, targetPos.z);
      }

      if (t >= 1) {
        this.isSwitching = false;
        if (this.pendingArriveCallback) {
          this.pendingArriveCallback();
          this.pendingArriveCallback = null;
        }
      }
    }
  }
}
