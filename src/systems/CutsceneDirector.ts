import * as THREE from 'three';

export interface CutsceneShot {
  fromPos: [number, number, number];
  toPos: [number, number, number];
  fromLook: [number, number, number];
  toLook: [number, number, number];
  duration: number;
  speaker?: string;
  line?: string;
  avatarUrl?: string;
  voicePitch?: number;
  titleCard?: { kicker: string; heading: string };
  onShotStart?: () => void;
}

export class CutsceneDirector {
  public isPlaying = false;
  private shots: CutsceneShot[] = [];
  private shotIndex = 0;
  private shotElapsed = 0;
  private onCompleteCallback: (() => void) | null = null;
  private skipBtn = document.getElementById('cutscene-skip-btn');
  private titleCardEl = document.getElementById('mission-intro-card');
  private titleKickerEl = document.getElementById('mission-intro-kicker');
  private titleHeadingEl = document.getElementById('mission-intro-heading');

  private tmpPosA = new THREE.Vector3();
  private tmpPosB = new THREE.Vector3();
  private tmpLookA = new THREE.Vector3();
  private tmpLookB = new THREE.Vector3();
  private curLook = new THREE.Vector3();

  constructor(
    private onSpeakLine: (speaker: string, line: string, avatarUrl?: string, pitch?: number, durationMs?: number) => void
  ) {
    this.skipBtn?.addEventListener('click', () => this.skip());
  }

  public play(shots: CutsceneShot[], onComplete?: () => void): void {
    if (shots.length === 0) {
      onComplete?.();
      return;
    }
    this.shots = shots;
    this.shotIndex = 0;
    this.shotElapsed = 0;
    this.isPlaying = true;
    this.onCompleteCallback = onComplete ?? null;

    document.body.classList.add('cutscene-active');
    this.skipBtn?.classList.remove('hidden');
    this.triggerShotEnter(this.shots[0]);
  }

  public skip(): void {
    if (!this.isPlaying) return;
    this.finish();
  }

  private triggerShotEnter(shot: CutsceneShot): void {
    shot.onShotStart?.();
    if (shot.titleCard && this.titleCardEl && this.titleKickerEl && this.titleHeadingEl) {
      this.titleKickerEl.textContent = shot.titleCard.kicker;
      this.titleHeadingEl.textContent = shot.titleCard.heading;
      this.titleCardEl.classList.remove('hidden');
    } else {
      this.titleCardEl?.classList.add('hidden');
    }
    if (shot.speaker && shot.line) {
      this.onSpeakLine(shot.speaker, shot.line, shot.avatarUrl, shot.voicePitch ?? 1.0, shot.duration * 1000);
    }
  }

  private finish(): void {
    this.isPlaying = false;
    this.shots = [];
    document.body.classList.remove('cutscene-active');
    this.skipBtn?.classList.add('hidden');
    this.titleCardEl?.classList.add('hidden');
    const cb = this.onCompleteCallback;
    this.onCompleteCallback = null;
    cb?.();
  }

  public update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!this.isPlaying || this.shots.length === 0) return;

    const shot = this.shots[this.shotIndex];
    this.shotElapsed += dt;
    const rawT = Math.min(1, this.shotElapsed / shot.duration);
    // Smoothstep cinematic camera ease
    const t = rawT * rawT * (3 - 2 * rawT);

    this.tmpPosA.set(...shot.fromPos);
    this.tmpPosB.set(...shot.toPos);
    camera.position.lerpVectors(this.tmpPosA, this.tmpPosB, t);

    this.tmpLookA.set(...shot.fromLook);
    this.tmpLookB.set(...shot.toLook);
    this.curLook.lerpVectors(this.tmpLookA, this.tmpLookB, t);
    camera.lookAt(this.curLook);

    if (rawT >= 1) {
      this.shotIndex++;
      this.shotElapsed = 0;
      if (this.shotIndex >= this.shots.length) {
        this.finish();
      } else {
        this.triggerShotEnter(this.shots[this.shotIndex]);
      }
    }
  }
}
