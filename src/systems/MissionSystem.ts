import * as THREE from 'three';
import { ChaosPropsSystem } from './ChaosPropsSystem';
import { WantedSystem } from './WantedSystem';
import { AudioManager } from '../core/AudioManager';

export interface MissionTrigger {
  id: string;
  code: string;
  title: string;
  startPos: THREE.Vector3;
  color: number;
  rewardCash: number;
  introLine: string;
  completed: boolean;
  coronaMesh: THREE.Group;
}

interface ActiveMissionState {
  trigger: MissionTrigger;
  step: number;
  timer: number;
  hasTimer: boolean;
  objectiveHtml: string;
  waypoint: THREE.Vector3 | null;
  hackedTerminals: Set<number>;
  collectedUsbCount: number;
}

export class MissionSystem {
  public triggers: MissionTrigger[] = [];
  public activeMission: ActiveMissionState | null = null;
  public cutsceneTimer = 0;

  private waypointMesh: THREE.Group;
  private waypointLabelSprite: THREE.Sprite;
  private arrowMesh: THREE.Group;
  private terminalMarkers: THREE.Mesh[] = [];
  private usbPickups: { mesh: THREE.Group; pos: THREE.Vector3; label: string; quote: string; collected: boolean }[] = [];
  private videoClipPickups: { mesh: THREE.Group; pos: THREE.Vector3; label: string; quote: string; collected: boolean }[] = [];
  private demoDriveMesh: THREE.Group;
  private demoDrivePos = new THREE.Vector3(-10.5, 0, 17.2);
  private lastWaypointLabelText = '';

  public onMissionStartCutscene: ((trigger: MissionTrigger) => void) | null = null;
  public onMissionComplete: ((trigger: MissionTrigger) => void) | null = null;
  public onMissionFailed: ((reason: string) => void) | null = null;
  public onMissionStepCue: ((speaker: string, line: string) => void) | null = null;
  public onRequestSwitchManager: ((managerIndex: number) => void) | null = null;

  constructor(
    private scene: THREE.Scene,
    private chaos: ChaosPropsSystem,
    private wanted: WantedSystem,
    private audio: AudioManager,
    private serverTerminals: THREE.Vector3[],
    private safeStallPos: THREE.Vector3
  ) {
    this.waypointMesh = this.createCoronaMesh(0xf5b942, 1.55, true);
    this.waypointMesh.visible = false;
    this.scene.add(this.waypointMesh);

    this.waypointLabelSprite = this.createFloatingLabel('TARGET', '#facc15');
    this.waypointLabelSprite.position.set(0, 2.75, 0);
    this.waypointMesh.add(this.waypointLabelSprite);

    // Floating 3D directional compass arrow around player pointing to active objective
    this.arrowMesh = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.55, 8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 1.25;
    this.arrowMesh.add(cone);
    this.arrowMesh.visible = false;
    this.scene.add(this.arrowMesh);

    for (const term of this.serverTerminals) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.8, 18, 1, true),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
      );
      m.position.set(term.x, 0.9, term.z);
      m.visible = false;
      this.scene.add(m);
      this.terminalMarkers.push(m);
    }

    // 4 Glowing Web Team Hotfix Commits right at Hemanth, Harshitha, Vidya, and Ullas's desks!
    const usbCoords: { x: number; z: number; label: string; quote: string }[] = [
      { x: -6.7, z: -7.1, label: "Hemanth's API Patch", quote: 'Hemanth: API gateway fix is ready — grab it!' },
      { x: -4.45, z: -7.1, label: "Harshitha's UI Fix", quote: 'Harshitha: React state bug patched!' },
      { x: -2.2, z: -7.1, label: "Vidya's Auth Token", quote: 'Vidya: OAuth token rotated & signed!' },
      { x: 0.05, z: -7.1, label: "Ullas's Build Key", quote: 'Ullas: Build key compiled — watch out, the NE printer jammed!' },
    ];
    for (const u of usbCoords) {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.52, 0.14),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 0.9,
          metalness: 0.4,
        })
      );
      stick.position.y = 0.85;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.68, 24),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      g.add(stick, ring);
      g.position.set(u.x, 0, u.z);
      g.visible = false;
      this.scene.add(g);
      this.usbPickups.push({ mesh: g, pos: new THREE.Vector3(u.x, 0, u.z), label: u.label, quote: u.quote, collected: false });
    }

    // Glowing Amber Client Demo Drive for Sachin's Stage 4 run
    this.demoDriveMesh = new THREE.Group();
    const driveBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.32, 0.62),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.95,
        metalness: 0.5,
      })
    );
    driveBox.position.y = 0.85;
    const driveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.82, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    driveRing.rotation.x = -Math.PI / 2;
    driveRing.position.y = 0.04;
    this.demoDriveMesh.add(driveBox, driveRing);
    this.demoDriveMesh.position.copy(this.demoDrivePos);
    this.demoDriveMesh.visible = false;
    this.scene.add(this.demoDriveMesh);

    // 4 Glowing Video Team Clips at Chaitra, Anagha, Pramod, and Prajwal's desks for Mission 2!
    const clipCoords: { x: number; z: number; label: string; quote: string }[] = [
      { x: -3.85, z: 6.2, label: "Chaitra's Intro Reel", quote: 'Chaitra: Opening drone shot exported!' },
      { x: -1.75, z: 6.2, label: "Anagha's B-Roll", quote: 'Anagha: Office B-roll synced!' },
      { x: 3.15, z: 6.2, label: "Pramod's Color Grade", quote: 'Pramod: GTA LUT color grade applied!' },
      { x: 5.25, z: 6.2, label: "Prajwal's Audio Mix", quote: 'Prajwal: Mastering complete — render at the Mac Studio!' },
    ];
    for (const c of clipCoords) {
      const g = new THREE.Group();
      const reel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.24, 0.12, 16),
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.9,
        })
      );
      reel.rotation.x = Math.PI / 2;
      reel.position.y = 0.85;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.48, 0.66, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      g.add(reel, ring);
      g.position.set(c.x, 0, c.z);
      g.visible = false;
      this.scene.add(g);
      this.videoClipPickups.push({ mesh: g, pos: new THREE.Vector3(c.x, 0, c.z), label: c.label, quote: c.quote, collected: false });
    }

    this.setupMissionCoronas();
  }

  private createFloatingLabel(text: string, accentHex: string): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = 104;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.5, 0.54, 1);
    this.drawFloatingLabel(sprite, text, accentHex);
    return sprite;
  }

  private drawFloatingLabel(sprite: THREE.Sprite, text: string, accentHex: string): void {
    const mat = sprite.material as THREE.SpriteMaterial;
    const canvas = (mat.map?.image as HTMLCanvasElement) || document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(8, 12, 22, 0.9)';
    ctx.beginPath();
    ctx.roundRect(12, 10, canvas.width - 24, canvas.height - 20, 22);
    ctx.fill();
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 25px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 56);

    if (mat.map) mat.map.needsUpdate = true;
  }

  private createCoronaMesh(color: number, radius = 1.35, tallBeam = false): THREE.Group {
    const g = new THREE.Group();
    const h = tallBeam ? 6.5 : 2.2;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * (tallBeam ? 0.55 : 1), radius, h, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: tallBeam ? 0.24 : 0.34,
        side: THREE.DoubleSide,
      })
    );
    cyl.position.y = h / 2;

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.78, radius, 28),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;

    g.add(cyl, ring);
    return g;
  }

  private setupMissionCoronas(): void {
    const defs: Omit<MissionTrigger, 'completed' | 'coronaMesh'>[] = [
      {
        id: 'm1_standup',
        code: 'M1',
        title: 'Web Team: Prod Deploy Crisis',
        startPos: new THREE.Vector3(1.5, 0, -5.5),
        color: 0x38bdf8,
        rewardCash: 2500,
        introLine: 'WEB PROD IS DOWN! Collect all 4 hotfix commits, smash the jammed LAN printer, push at the Mac Studio, and hand off to Sachin!',
      },
      {
        id: 'm2_espresso',
        code: 'M2',
        title: 'Video Team: 4K Render Rush',
        startPos: new THREE.Vector3(1.5, 0, 4.2),
        color: 0xf59e0b,
        rewardCash: 3000,
        introLine: 'Sachin needs the 4K launch reel in Room 3! Collect 4 clips from Chaitra, Anagha, Pramod & Prajwal, render at the Mac Studio, unlock Room 1 AV, and screen in Room 3!',
      },
      {
        id: 'm3_prod',
        code: 'M3',
        title: 'Unreviewed Push to Prod',
        startPos: new THREE.Vector3(-0.5, 0, 0.5),
        color: 0x4ade80,
        rewardCash: 2000,
        introLine: 'Hack all 3 Room 2 terminals and escape out the East RV Information doors!',
      },
      {
        id: 'm4_printers',
        code: 'M4',
        title: 'Operation PC Load Letter',
        startPos: new THREE.Vector3(5.8, 0, 1.5),
        color: 0xf87171,
        rewardCash: 2500,
        introLine: 'Every printer in Room 2 jammed! Demolish all 5 printers and clear your HR stars!',
      },
    ];

    for (const d of defs) {
      const coronaMesh = this.createCoronaMesh(d.color, 1.3);
      coronaMesh.position.copy(d.startPos);
      const hex = `#${d.color.toString(16).padStart(6, '0')}`;
      const label = this.createFloatingLabel(`${d.code}: ${d.title.split(':')[0]}`, hex);
      label.position.set(0, 2.35, 0);
      coronaMesh.add(label);
      this.scene.add(coronaMesh);
      this.triggers.push({ ...d, completed: false, coronaMesh });
    }
  }

  public get currentWaypoint(): THREE.Vector3 | null {
    return this.activeMission?.waypoint ?? null;
  }

  public get missionStepProgress(): { step: number; total: number; label: string } | null {
    if (!this.activeMission) return null;
    const id = this.activeMission.trigger.id;
    const total = id === 'm1_standup' || id === 'm2_espresso' ? 5 : 2;
    return {
      step: this.activeMission.step,
      total,
      label: this.getWaypointLabelText(),
    };
  }

  public cancelMission(): void {
    if (!this.activeMission) return;
    this.cleanupActive();
    this.onMissionStepCue?.('Free Roam', 'Mission paused — walk into any M1–M4 marker to start a mission!');
  }

  private getWaypointLabelText(): string {
    const m = this.activeMission;
    if (!m) return '';
    if (m.trigger.id === 'm1_standup') {
      if (m.step === 1) {
        const nextUsb = this.usbPickups.find((u) => !u.collected);
        return nextUsb ? `GRAB: ${nextUsb.label.toUpperCase()}` : 'HOTFIX READY';
      }
      if (m.step === 2) return 'SMASH PRINTER [CLICK / SPACE]';
      if (m.step === 3) return 'PUSH HOTFIX HERE (STEP IN)';
      if (m.step === 4) return 'GRAB 4K DEMO DRIVE';
      return 'DELIVER TO SOUTH 65" TV';
    }
    if (m.trigger.id === 'm2_espresso') {
      if (m.step === 1) {
        const nextClip = this.videoClipPickups.find((c) => !c.collected);
        return nextClip ? `GRAB: ${nextClip.label.toUpperCase()}` : 'CLIPS READY';
      }
      if (m.step === 2) return 'RENDER AT MAC STUDIO';
      if (m.step === 3) return 'UNLOCK ROOM 1 GLASS AV';
      if (m.step === 4) return 'GRAB MASTER AT SOUTH TV';
      return 'SCREEN IN ROOM 3 LOUNGE';
    }
    if (m.trigger.id === 'm3_prod') {
      return m.step === 1 ? 'HACK TERMINAL (WALK IN)' : 'ESCAPE OUT RV DOORS';
    }
    return 'SMASH PRINTER [CLICK / SPACE]';
  }

  public startMission(trigger: MissionTrigger): void {
    if (this.activeMission) return;
    for (const t of this.triggers) t.coronaMesh.visible = false;

    this.onMissionStartCutscene?.(trigger);

    if (trigger.id === 'm1_standup') {
      this.chaos.resetAllPrinters();
      this.usbPickups.forEach((u) => {
        u.collected = false;
        u.mesh.visible = true;
      });
      this.demoDriveMesh.visible = false;
      this.activeMission = {
        trigger,
        step: 1,
        timer: 135,
        hasTimer: true,
        objectiveHtml: 'Stage 1/5: Collect <span class="hl-yellow">Hemanth\'s API Patch (0 / 4)</span> from the Web Team row!',
        waypoint: this.usbPickups[0].pos.clone(),
        hackedTerminals: new Set(),
        collectedUsbCount: 0,
      };
    } else if (trigger.id === 'm2_espresso') {
      this.videoClipPickups.forEach((c) => {
        c.collected = false;
        c.mesh.visible = true;
      });
      this.activeMission = {
        trigger,
        step: 1,
        timer: 145,
        hasTimer: true,
        objectiveHtml: 'Stage 1/5 (Sachin): Grab <span class="hl-yellow">Chaitra\'s Intro Reel (0 / 4)</span> from the Video Team desks!',
        waypoint: this.videoClipPickups[0].pos.clone(),
        hackedTerminals: new Set(),
        collectedUsbCount: 0,
      };
      this.onRequestSwitchManager?.(1); // Switch to Sachin for Video Team Level 2!
    } else if (trigger.id === 'm3_prod') {
      this.activeMission = {
        trigger,
        step: 1,
        timer: 75,
        hasTimer: true,
        objectiveHtml: 'Deploy straight to main on <span class="hl-yellow">0 / 3 Prod Server Terminals</span>!',
        waypoint: this.serverTerminals[0].clone(),
        hackedTerminals: new Set(),
        collectedUsbCount: 0,
      };
      this.terminalMarkers.forEach((m) => (m.visible = true));
    } else {
      this.chaos.resetAllPrinters();
      this.activeMission = {
        trigger,
        step: 1,
        timer: 0,
        hasTimer: false,
        objectiveHtml: 'Smash all <span class="hl-yellow">5 Cursed Office Printers</span> (0 / 5 destroyed)!',
        waypoint: this.chaos.printers[0].position.clone(),
        hackedTerminals: new Set(),
        collectedUsbCount: 0,
      };
    }
  }

  public abortOnBusted(): void {
    if (!this.activeMission) return;
    this.cleanupActive();
    this.onMissionFailed?.('MISSION FAILED — HR confiscated your badge!');
  }

  private cleanupActive(): void {
    this.activeMission = null;
    this.waypointMesh.visible = false;
    this.arrowMesh.visible = false;
    this.terminalMarkers.forEach((m) => (m.visible = false));
    this.usbPickups.forEach((u) => (u.mesh.visible = false));
    this.videoClipPickups.forEach((c) => (c.mesh.visible = false));
    this.demoDriveMesh.visible = false;
    for (const t of this.triggers) t.coronaMesh.visible = true;
  }

  private completeMission(): void {
    if (!this.activeMission) return;
    const { trigger } = this.activeMission;
    trigger.completed = true;
    this.cleanupActive();
    this.wanted.clearStars(5);
    this.audio.playMissionPassed();
    this.onMissionComplete?.(trigger);
  }

  public getNearbyTrigger(playerPos: THREE.Vector3): MissionTrigger | null {
    if (this.activeMission) return null;
    for (const t of this.triggers) {
      if (t.startPos.distanceTo(playerPos) < 2.1) {
        return t;
      }
    }
    return null;
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3, isRidingVehicle: boolean): void {
    if (this.cutsceneTimer > 0) {
      this.cutsceneTimer = Math.max(0, this.cutsceneTimer - dt);
    }

    // Pulse coronas
    const pulse = 1 + Math.sin(elapsed * 4.5) * 0.08;
    for (const t of this.triggers) {
      t.coronaMesh.scale.set(pulse, 1, pulse);
    }

    if (!this.activeMission) {
      const hit = this.getNearbyTrigger(playerPos);
      if (hit) {
        this.startMission(hit);
      }
      return;
    }

    const m = this.activeMission;
    if (m.hasTimer) {
      m.timer -= dt;
      if (m.timer <= 0) {
        this.cleanupActive();
        this.audio.playBusted();
        this.onMissionFailed?.('MISSION FAILED — Out of SLA time!');
        return;
      }
    }

    // Mission 1: Extended 5-Stage GTA Mission — Web Team Prod Deploy Crisis + Sachin Demo Handoff!
    if (m.trigger.id === 'm1_standup') {
      for (const u of this.usbPickups) {
        if (!u.collected) {
          u.mesh.children[0].rotation.y = elapsed * 2.5;
          u.mesh.children[0].position.y = 0.85 + Math.sin(elapsed * 4) * 0.12;
        }
      }
      if (this.demoDriveMesh.visible) {
        this.demoDriveMesh.children[0].rotation.y = elapsed * 2.8;
        this.demoDriveMesh.children[0].position.y = 0.85 + Math.sin(elapsed * 4.5) * 0.12;
      }

      // STAGE 1: Collect 4 Hotfix Commits from Hemanth, Harshitha, Vidya, Ullas
      if (m.step === 1) {
        for (const u of this.usbPickups) {
          if (!u.collected && playerPos.distanceTo(u.pos) < 1.85) {
            u.collected = true;
            u.mesh.visible = false;
            m.collectedUsbCount++;
            this.audio.playCoffeeBoost();
            this.onMissionStepCue?.('Web Team', u.quote);
          }
        }
        const nextUsb = this.usbPickups.find((u) => !u.collected);
        if (nextUsb) {
          m.waypoint = nextUsb.pos.clone();
          m.objectiveHtml = `Stage 1/5: Grab <span class="hl-yellow">${nextUsb.label}</span> (${m.collectedUsbCount} / 4 Web Commits)`;
        } else {
          m.step = 2;
          const nePrinter = this.chaos.printers[0];
          m.waypoint = nePrinter.position.clone();
          m.objectiveHtml = 'Stage 2/5: Network jammed! <span class="hl-yellow">Smash the NE Corner Printer [Click / Space]</span> to clear LAN!';
          this.onMissionStepCue?.('Web Lead', 'The NE printer flooded the local switch! Smash it so git push goes through!');
        }
      }
      // STAGE 2: Smash the Jammed NE Corner Printer blocking git push
      else if (m.step === 2) {
        const nePrinter = this.chaos.printers[0];
        if (nePrinter.destroyed) {
          m.step = 3;
          m.waypoint = new THREE.Vector3(-5.8, 0, -1.8);
          m.objectiveHtml = 'Stage 3/5: LAN clear! Walk onto the <span class="hl-yellow">Central Mac Studio Marker</span> to push live!';
          this.onMissionStepCue?.('Web Lead', 'Printer neutralized! Walk to the glowing marker in the West Aisle to deploy!');
        } else {
          const distToPrinter = playerPos.distanceTo(nePrinter.position);
          if (distToPrinter < 3.6) {
            m.objectiveHtml = 'Stage 2/5: <span class="hl-yellow">LEFT-CLICK</span> or press <span class="hl-yellow">SPACE</span> right now to smash the NE Printer!';
          }
        }
      }
      // STAGE 3: Push Hotfix Live at Central Mac Studio -> GTA V Switch to Sachin!
      else if (m.step === 3 && m.waypoint && playerPos.distanceTo(m.waypoint) < 2.2) {
        this.audio.playMissionPassed();
        m.step = 4;
        this.demoDriveMesh.visible = true;
        m.waypoint = this.demoDrivePos.clone();
        m.objectiveHtml = 'Stage 4/5 (Sachin): Exit <span class="hl-yellow">East RV Doors → Parking Lot</span> to grab the 4K Demo Drive!';
        this.onMissionStepCue?.('Sachin (Video Team)', 'Hotfix is live! Exit East through the RV Doors into the Parking Lot for the Demo Drive!');
        this.onRequestSwitchManager?.(1); // GTA V Sky-Zoom Switch to Sachin!
      }
      // STAGE 4: Sachin picks up Client Demo Drive in Outdoor Parking Lot
      else if (m.step === 4) {
        if (playerPos.x < 9.2 && playerPos.z < 12.5) {
          m.objectiveHtml = 'Stage 4/5 (Sachin): Exit East via the <span class="hl-yellow">RV INFORMATION Doors</span>, then head South to the Parking Lot Sedan!';
        } else {
          m.objectiveHtml = 'Stage 4/5 (Sachin): Walk into the glowing <span class="hl-yellow">4K Demo Drive</span> by the Parking Lot Sedan!';
        }
        if (playerPos.distanceTo(this.demoDrivePos) < 2.5) {
          this.demoDriveMesh.visible = false;
          this.audio.playCoffeeBoost();
          m.step = 5;
          m.waypoint = new THREE.Vector3(2.8, 0, 11.2);
          m.objectiveHtml = 'Stage 5/5 (Sachin): Bring the Demo Drive back through the <span class="hl-yellow">RV Doors → South 65" TV</span>!';
          this.onMissionStepCue?.('Sachin', 'Got the Demo Drive! Head back into Room 2 to the South 65" TV!');
        }
      }
      // STAGE 5: Deliver Demo Drive to Room 2 South 65" TV -> Victory Outro Cutscene!
      else if (m.step === 5 && m.waypoint && playerPos.distanceTo(m.waypoint) < 2.6) {
        this.completeMission();
        return;
      }
    }

    // Mission 2: Level 2 — Video Team 4K Render Rush (Sachin + Chaitra, Anagha, Pramod, Prajwal -> Room 1 AV -> Room 3!)
    if (m.trigger.id === 'm2_espresso') {
      for (const c of this.videoClipPickups) {
        if (!c.collected) {
          c.mesh.children[0].rotation.y = elapsed * 2.5;
          c.mesh.children[0].position.y = 0.85 + Math.sin(elapsed * 4) * 0.12;
        }
      }
      if (m.step === 1) {
        for (const c of this.videoClipPickups) {
          if (!c.collected && playerPos.distanceTo(c.pos) < 1.85) {
            c.collected = true;
            c.mesh.visible = false;
            m.collectedUsbCount++;
            this.audio.playCoffeeBoost();
            this.onMissionStepCue?.('Video Team', c.quote);
          }
        }
        const nextClip = this.videoClipPickups.find((c) => !c.collected);
        if (nextClip) {
          m.waypoint = nextClip.pos.clone();
          m.objectiveHtml = `Stage 1/5 (Sachin): Grab <span class="hl-yellow">${nextClip.label}</span> (${m.collectedUsbCount} / 4 Video Clips)`;
        } else {
          m.step = 2;
          m.waypoint = new THREE.Vector3(-5.8, 0, -1.8);
          m.objectiveHtml = 'Stage 2/5 (Sachin): All 4 clips ready! Render at the <span class="hl-yellow">Central Mac Studio Desk</span>!';
          this.onMissionStepCue?.('Sachin', 'All 4 Video Team clips collected! Heading to the Mac Studio to export!');
        }
      } else if (m.step === 2 && m.waypoint && playerPos.distanceTo(m.waypoint) < 2.2) {
        m.step = 3;
        this.audio.playMissionPassed();
        m.waypoint = new THREE.Vector3(25.8, 0, -4.3); // Room 1 Glass Small Meeting Room!
        m.objectiveHtml = 'Stage 3/5 (Web Lead): Cross RV Corridor → <span class="hl-yellow">Room 1 Glass Meeting Room</span> to unlock AV link!';
        this.onMissionStepCue?.('Web Lead', 'Switching to me! Unlocking the Room 1 Glass Meeting Room AV link for Sachin!');
        this.onRequestSwitchManager?.(0);
      } else if (m.step === 3 && m.waypoint) {
        if (playerPos.x < 14.5) {
          m.objectiveHtml = 'Stage 3/5 (Web Lead): Exit <span class="hl-yellow">East RV Doors → Enter Room 1</span> (Glass Meeting Room on right)!';
        } else {
          m.objectiveHtml = 'Stage 3/5 (Web Lead): Step inside the <span class="hl-yellow">Glass Small Meeting Room</span> to unlock AV!';
        }
        if (playerPos.distanceTo(m.waypoint) < 2.4) {
          m.step = 4;
          this.audio.playCoffeeBoost();
          m.waypoint = new THREE.Vector3(2.8, 0, 11.2);
          m.objectiveHtml = 'Stage 4/5 (Sachin): AV synced! Grab the 4K Master at <span class="hl-yellow">Room 2 South 65" TV</span>!';
          this.onMissionStepCue?.('Sachin', 'AV link is green! Grabbing the 4K Master from Room 2 South TV!');
          this.onRequestSwitchManager?.(1);
        }
      } else if (m.step === 4 && m.waypoint && playerPos.distanceTo(m.waypoint) < 2.6) {
        m.step = 5;
        this.audio.playCoffeeBoost();
        m.waypoint = new THREE.Vector3(18.2, 0, 6.5); // Room 3 Big 4-Seat Executive Lounge!
        m.objectiveHtml = 'Stage 5/5 (Sachin): Exit <span class="hl-yellow">East RV Doors → Room 3 Big 4-Seat Lounge</span> for final screening!';
        this.onMissionStepCue?.('Sachin', 'Got the 4K Master! Bringing it into Room 3 Big Lounge right now!');
      } else if (m.step === 5 && m.waypoint && playerPos.distanceTo(m.waypoint) < 2.6) {
        this.completeMission();
        return;
      }
    }

    // Mission 3: Unreviewed Push to Prod
    if (m.trigger.id === 'm3_prod') {
      if (m.step === 1) {
        this.serverTerminals.forEach((termPos, idx) => {
          if (!m.hackedTerminals.has(idx) && playerPos.distanceTo(termPos) < 2.0) {
            m.hackedTerminals.add(idx);
            this.terminalMarkers[idx].visible = false;
            this.audio.playCoffeeBoost();
            this.wanted.setMinimumStars(Math.min(3, m.hackedTerminals.size + 1));
          }
        });
        const count = m.hackedTerminals.size;
        if (count < 3) {
          const nextIdx = [0, 1, 2].find((i) => !m.hackedTerminals.has(i)) ?? 0;
          m.waypoint = this.serverTerminals[nextIdx].clone();
          m.objectiveHtml = `Deploy straight to main on <span class="hl-yellow">${count} / 3 Prod Server Terminals</span>!`;
        } else {
          m.step = 2;
          m.waypoint = new THREE.Vector3(13.5, 0, 16);
          m.objectiveHtml = 'Code is live in Prod! Escape through the <span class="hl-yellow">RV Doors to the Parking Lot</span>!';
        }
      } else if (m.step === 2 && m.waypoint && playerPos.distanceTo(m.waypoint) < 3.5) {
        this.completeMission();
        return;
      }
    }

    // Mission 4: Operation PC Load Letter
    if (m.trigger.id === 'm4_printers') {
      if (m.step === 1) {
        const alive = this.chaos.printers.filter((p) => !p.destroyed);
        const smashed = 5 - alive.length;
        if (alive.length > 0) {
          m.waypoint = alive[0].position.clone();
          m.objectiveHtml = `Smash all <span class="hl-yellow">5 Cursed Office Printers</span> (${smashed} / 5 destroyed)!`;
        } else {
          this.completeMission();
          return;
        }
      }
    }

    // Update active waypoint beacon, dynamic label + distance, & floating 3D directional arrow
    if (m.waypoint) {
      this.waypointMesh.visible = true;
      this.waypointMesh.position.copy(m.waypoint);
      this.waypointMesh.scale.set(pulse, 1, pulse);

      const dx = m.waypoint.x - playerPos.x;
      const dz = m.waypoint.z - playerPos.z;
      const distMeters = Math.round(Math.hypot(dx, dz));
      const labelText = `${this.getWaypointLabelText()} [${distMeters}m]`;
      if (labelText !== this.lastWaypointLabelText) {
        this.lastWaypointLabelText = labelText;
        this.drawFloatingLabel(this.waypointLabelSprite, labelText, '#facc15');
      }

      if (distMeters > 2) {
        this.arrowMesh.visible = true;
        this.arrowMesh.position.set(playerPos.x, 0.35, playerPos.z);
        this.arrowMesh.rotation.y = Math.atan2(dx, dz);
      } else {
        this.arrowMesh.visible = false;
      }
    } else {
      this.waypointMesh.visible = false;
      this.arrowMesh.visible = false;
    }
  }
}
