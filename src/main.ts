import './style.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { InputManager } from './core/InputManager';
import { AudioManager } from './core/AudioManager';
import { PhysicsWorld } from './core/PhysicsWorld';
import { PostProcessingPipeline } from './core/PostProcessing';
import { WorldBuilder } from './world/WorldBuilder';
import { EnvironmentAtmosphere } from './world/EnvironmentAtmosphere';
import { getManagerPortraitSrc, ManagerProfile, preloadManagerMedia, RosterStore } from './config/managers';
import { VehicleSystem } from './systems/VehicleSystem';
import { CharacterSwitcher } from './systems/CharacterSwitcher';
import { ChaosPropsSystem } from './systems/ChaosPropsSystem';
import { WantedSystem } from './systems/WantedSystem';
import { MissionSystem } from './systems/MissionSystem';
import { SeatedTeamSystem } from './systems/SeatedTeamSystem';
import { CutsceneDirector } from './systems/CutsceneDirector';
import { MinimapRenderer } from './ui/MinimapRenderer';
import { HudController } from './ui/HudController';
import { RosterStudioModal } from './ui/RosterStudioModal';

class GrandTheftOfficeGame {
  private canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private postFX: PostProcessingPipeline;
  private clock = new THREE.Clock();

  private input: InputManager;
  private audio = new AudioManager();
  private physics = new PhysicsWorld();
  private world: WorldBuilder;
  private vehicles: VehicleSystem;
  private switcher: CharacterSwitcher;
  private chaos: ChaosPropsSystem;
  private wanted: WantedSystem;
  private missions: MissionSystem;
  private seatedTeam: SeatedTeamSystem;
  private cutscenes: CutsceneDirector;
  private minimap: MinimapRenderer;
  private hud: HudController;
  private rosterModal: RosterStudioModal;

  private profiles: ManagerProfile[];
  private started = false;
  private cash = 2500;
  private espressoTimer = 0;
  private lastTargetTint = '#38bdf8';
  private interaction3DTimer = 0;
  private manual3DCam = false;
  private cameraShake = 0;
  private camSmoothedPos = new THREE.Vector3(0, 14, 6);
  private camSmoothedLook = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Neutral PBR IBL reflections for crisp metals, glass & clearcoat cars
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();

    this.scene.background = new THREE.Color(0x93c5fd);
    // Linear fog starting at 65m so Rooms 1, 2, 3 & the Parking Lot have ZERO haze/washout!
    this.scene.fog = new THREE.Fog(0xcbe5ff, 65, 165);

    this.camera = new THREE.PerspectiveCamera(54, window.innerWidth / window.innerHeight, 0.2, 260);
    this.postFX = new PostProcessingPipeline(this.renderer, this.scene, this.camera);
    this.setupLighting();

    this.input = new InputManager(this.canvas);
    new EnvironmentAtmosphere(this.scene).build();
    this.world = new WorldBuilder(this.scene, this.physics);
    this.world.build();

    this.profiles = RosterStore.load();
    this.vehicles = new VehicleSystem(this.scene, this.physics);
    this.switcher = new CharacterSwitcher(this.scene, this.physics, this.audio, this.profiles);
    this.chaos = new ChaosPropsSystem(this.scene, this.physics, this.audio);
    this.wanted = new WantedSystem(this.scene, this.physics, this.audio);
    this.seatedTeam = new SeatedTeamSystem(this.scene, this.physics, this.world.allSeats);
    this.cutscenes = new CutsceneDirector((speaker, line, avatarUrl, pitch, durationMs) => {
      this.audio.speak(line, pitch ?? 1.0);
      this.hud.showSubtitle(speaker, line, avatarUrl, durationMs ?? 3800);
    });
    this.missions = new MissionSystem(
      this.scene,
      this.chaos,
      this.wanted,
      this.audio,
      this.world.serverTerminals,
      this.world.safeStallPos
    );

    this.minimap = new MinimapRenderer(document.getElementById('minimap-canvas') as HTMLCanvasElement);

    this.hud = new HudController(
      this.audio,
      (idx) => this.requestCharacterSwitch(idx),
      (idx) => {
        this.switcher.activeIndex = idx;
        this.switcher.characters.forEach((c, i) => c.avatar.setActiveHighlight(i === idx));
        this.hud.highlightWheelActive(idx);
        this.startGame();
      },
      (idx) => this.rosterModal.open(this.profiles, idx)
    );
    this.hud.renderRosterCardsAndWheel(this.profiles, this.switcher.activeIndex);

    // Preload & smart-crop raw manager images from image/ folder, then refresh 3D faces + GTA wheel
    preloadManagerMedia(this.profiles).then(() => {
      this.switcher.applyUpdatedProfiles(this.profiles);
      this.hud.renderRosterCardsAndWheel(this.profiles, this.switcher.activeIndex);
    });

    this.rosterModal = new RosterStudioModal(this.profiles, (updated) => {
      this.profiles = updated;
      this.switcher.applyUpdatedProfiles(updated);
      this.hud.renderRosterCardsAndWheel(updated, this.switcher.activeIndex);
      const cur = updated[this.switcher.activeIndex];
      this.hud.showSubtitle(cur.name, cur.catchphrases[0] || 'Updated and ready!', getManagerPortraitSrc(cur));
    });

    this.wireSystemCallbacks();
    this.wireDomButtons();

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.postFX.resize(window.innerWidth, window.innerHeight);
    });

    this.animate();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x1e293b, 0.72);
    this.scene.add(hemi);

    // Crisp key sunlight + subtle cool rim light for strong 3D depth & contrast
    const sun = new THREE.DirectionalLight(0xffffff, 1.65);
    sun.position.set(-28, 46, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.camera.left = -52;
    sun.shadow.camera.right = 52;
    sun.shadow.camera.top = 52;
    sun.shadow.camera.bottom = -52;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 140;
    this.scene.add(sun);

    const rimFill = new THREE.DirectionalLight(0xbae6fd, 0.45);
    rimFill.position.set(32, 24, -28);
    this.scene.add(rimFill);

    // Crisp overhead LED bounce lights inside Rooms 1, 2, and 3
    const r2LightA = new THREE.PointLight(0xffffff, 16, 22);
    r2LightA.position.set(-3, 3.3, -5);
    const r2LightB = new THREE.PointLight(0xffffff, 16, 22);
    r2LightB.position.set(3, 3.3, 5);
    const r1Light = new THREE.PointLight(0xffffff, 16, 22);
    r1Light.position.set(23, 3.3, -6.5);
    const r3Light = new THREE.PointLight(0xffffff, 16, 22);
    r3Light.position.set(23.8, 3.3, 6.5);
    this.scene.add(r2LightA, r2LightB, r1Light, r3Light);
  }

  private wireSystemCallbacks(): void {
    this.chaos.onAreaImpulse = (center, radius, force) => {
      this.wanted.applyImpulseToAgents(center, radius, force);
      this.seatedTeam.applyImpulse(center, radius, force);
    };

    this.seatedTeam.onWorkerHit = (name, quote) => {
      this.audio.playShove();
      this.hud.showSubtitle(name, quote, undefined, 2600);
    };

    this.wanted.onCoworkerHit = (name, quote) => {
      this.audio.playShove();
      this.hud.showSubtitle(name, quote, undefined, 2600);
    };

    this.chaos.onChaosEvent = (heatAmount, cashBonus, reason) => {
      this.wanted.addHeat(heatAmount);
      this.cash += cashBonus;
      if (cashBonus > 0) {
        this.hud.spawnCashPopup(cashBonus, heatAmount >= 70 ? 'PRINTER SMASHED!' : 'CHAOS');
      }
      if (heatAmount >= 70) {
        this.cameraShake = Math.max(this.cameraShake, 0.38);
        this.hud.showSubtitle('Office Dispatch', reason);
      }
    };

    this.wanted.onTauntLine = (speaker, line) => {
      this.hud.showSubtitle(speaker, line);
    };

    this.wanted.onBusted = () => {
      this.audio.playBusted();
      this.cash = Math.max(0, this.cash - 250);
      const active = this.switcher.active;
      if (active.ridingVehicle) {
        active.ridingVehicle.occupantManagerId = null;
        active.ridingVehicle.speed = 0;
        active.ridingVehicle = null;
      }
      active.avatar.position.set(12.2, 0, -3.8);
      active.avatar.syncTransform();
      this.missions.abortOnBusted();
      this.hud.showBigBanner('REPORTED TO HR', 'MANDATORY POLICY BRIEFING (-$250)', true, 3400);
    };

    this.missions.onMissionStepCue = (speaker, line) => {
      this.interaction3DTimer = Math.max(this.interaction3DTimer, 3.2);
      this.hud.showSubtitle(speaker, line, undefined, 3200);
    };

    this.missions.onRequestSwitchManager = (managerIndex) => {
      this.requestCharacterSwitch(managerIndex);
    };

    this.missions.onMissionStartCutscene = (trigger) => {
      const m1 = this.profiles[0];
      const m2 = this.profiles[1] ?? m1;
      if (trigger.id === 'm1_standup') {
        this.world.room2.setTvState('alert');
        this.seatedTeam.triggerTeamReaction(6.5);
        this.cutscenes.play([
          {
            fromPos: [-7.2, 3.1, -10.5],
            toPos: [-1.0, 2.5, -1.5],
            fromLook: [2.8, 1.9, 12.9],
            toLook: [2.8, 1.9, 12.9],
            duration: 2.8,
            titleCard: { kicker: 'MISSION 01 // WEB TEAM', heading: 'PROD DEPLOY CRISIS' },
            speaker: 'SYSTEM ALERT',
            line: '502 BAD GATEWAY! Production crashed right before the 2 PM client demo!',
            onShotStart: () => this.audio.playSirenBlip(),
          },
          {
            fromPos: [2.8, 2.2, 7.6],
            toPos: [2.8, 2.0, 10.2],
            fromLook: [2.8, 1.95, 12.9],
            toLook: [2.8, 1.95, 12.9],
            duration: 2.4,
            speaker: m1.name,
            line: 'Hold up — why did Slack just explode?! Who pushed to prod at 2 PM?!',
            avatarUrl: getManagerPortraitSrc(m1),
            voicePitch: m1.voicePitch,
          },
          {
            fromPos: [-7.6, 1.85, -6.2],
            toPos: [-4.2, 1.8, -6.4],
            fromLook: [-6.7, 1.2, -8.5],
            toLook: [-4.45, 1.2, -8.5],
            duration: 2.9,
            speaker: 'Hemanth & Harshitha',
            line: 'Boss! API gateway threw a 502 and the UI froze — our hotfix patches are ready at our desks!',
            voicePitch: 1.05,
          },
          {
            fromPos: [-3.2, 1.85, -6.2],
            toPos: [0.8, 1.8, -6.2],
            fromLook: [-2.2, 1.2, -8.5],
            toLook: [0.05, 1.2, -8.5],
            duration: 3.0,
            speaker: 'Vidya & Ullas',
            line: 'Auth tokens are rotated — but the NE corner printer flooded the LAN! Smash it to git push!',
            voicePitch: 1.12,
          },
          {
            fromPos: [2.2, 2.1, 3.6],
            toPos: [4.2, 1.85, 4.4],
            fromLook: [m2.spawnPos[0], 1.4, m2.spawnPos[1]],
            toLook: [m2.spawnPos[0], 1.4, m2.spawnPos[1]],
            duration: 2.8,
            speaker: m2.name,
            line: 'Web Lead! You fix prod with the Web Team — then switch to me and I will grab the 4K Demo Drive!',
            avatarUrl: getManagerPortraitSrc(m2),
            voicePitch: m2.voicePitch,
          },
          {
            fromPos: [-1.4, 1.55, -3.9],
            toPos: [-2.4, 1.75, -4.6],
            fromLook: [m1.spawnPos[0], 1.55, m1.spawnPos[1]],
            toLook: [m1.spawnPos[0], 1.55, m1.spawnPos[1]],
            duration: 2.4,
            speaker: m1.name,
            line: 'Alright Web Team — Hemanth, Harshitha, Vidya, Ullas — let us ship this!',
            avatarUrl: getManagerPortraitSrc(m1),
            voicePitch: m1.voicePitch,
          },
        ]);
      } else if (trigger.id === 'm2_espresso') {
        this.world.room2.setTvState('video_alert');
        this.seatedTeam.triggerTeamReaction(6.5);
        this.cutscenes.play([
          {
            fromPos: [-4.5, 2.8, 1.5],
            toPos: [1.5, 2.3, 4.2],
            fromLook: [2.8, 1.9, 12.9],
            toLook: [2.8, 1.9, 12.9],
            duration: 2.8,
            titleCard: { kicker: 'MISSION 02 // VIDEO TEAM', heading: '4K RENDER RUSH' },
            speaker: 'CLIENT LAUNCH ALERT',
            line: '4K Launch Reel is due in Room 3! All eyes are on Sachin and the Video Team!',
            onShotStart: () => this.audio.playSirenBlip(),
          },
          {
            fromPos: [-5.4, 1.85, 5.2],
            toPos: [-1.2, 1.85, 5.4],
            fromLook: [-3.85, 1.2, 8.0],
            toLook: [-1.75, 1.2, 8.0],
            duration: 2.9,
            speaker: 'Chaitra & Anagha',
            line: 'Sachin! Intro drone reel and office B-roll are exported — grab them from our desks!',
            voicePitch: 1.15,
          },
          {
            fromPos: [1.5, 1.85, 5.2],
            toPos: [6.0, 1.85, 5.4],
            fromLook: [3.15, 1.2, 8.0],
            toLook: [5.25, 1.2, 8.0],
            duration: 2.9,
            speaker: 'Pramod & Prajwal',
            line: 'Color grade and audio mix are locked! Render at the Mac Studio and push to Room 3!',
            voicePitch: 0.96,
          },
          {
            fromPos: [-1.2, 1.9, -4.4],
            toPos: [-2.8, 1.8, -5.0],
            fromLook: [m1.spawnPos[0], 1.5, m1.spawnPos[1]],
            toLook: [m1.spawnPos[0], 1.5, m1.spawnPos[1]],
            duration: 2.5,
            speaker: m1.name,
            line: 'Sachin! You collect the clips and render — I will unlock the Room 1 Glass Meeting AV link!',
            avatarUrl: getManagerPortraitSrc(m1),
            voicePitch: m1.voicePitch,
          },
          {
            fromPos: [2.4, 1.65, 4.6],
            toPos: [3.6, 1.85, 5.2],
            fromLook: [m2.spawnPos[0], 1.55, m2.spawnPos[1]],
            toLook: [m2.spawnPos[0], 1.55, m2.spawnPos[1]],
            duration: 2.5,
            speaker: m2.name,
            line: 'Chaitra, Anagha, Pramod, Prajwal — let us premiere this 4K cut in Room 3!',
            avatarUrl: getManagerPortraitSrc(m2),
            voicePitch: m2.voicePitch,
          },
        ]);
      } else {
        const prof = this.switcher.active.avatar.profile;
        this.audio.speak(trigger.introLine, prof.voicePitch);
        this.hud.showSubtitle(`${prof.name} — ${trigger.title}`, trigger.introLine, getManagerPortraitSrc(prof), 4400);
      }
    };

    this.missions.onMissionComplete = (trigger) => {
      this.cash += trigger.rewardCash;
      if (trigger.id === 'm1_standup') {
        this.world.room2.setTvState('deployed');
        this.seatedTeam.triggerTeamReaction(5.0);
        this.chaos.spawnPaperConfetti(new THREE.Vector3(-3.3, 2.2, -7.2), 34);
        const m1 = this.profiles[0];
        const m2 = this.profiles[1] ?? m1;
        this.cutscenes.play(
          [
            {
              fromPos: [2.8, 2.4, 7.5],
              toPos: [2.8, 2.0, 9.9],
              fromLook: [2.8, 1.95, 12.9],
              toLook: [2.8, 1.95, 12.9],
              duration: 2.8,
              speaker: m1.name,
              line: 'BUILD GREEN! Hemanth, Harshitha, Vidya, and Ullas saved Web Prod!',
              avatarUrl: getManagerPortraitSrc(m1),
              voicePitch: m1.voicePitch,
            },
            {
              fromPos: [2.8, 2.1, 8.8],
              toPos: [4.2, 2.0, 9.6],
              fromLook: [2.8, 1.4, 11.2],
              toLook: [2.8, 1.4, 11.2],
              duration: 2.5,
              speaker: m2.name,
              line: 'Now step into M2 or click Start M2 — Video Team is up next!',
              avatarUrl: getManagerPortraitSrc(m2),
              voicePitch: m2.voicePitch,
            },
          ],
          () => {
            this.hud.showBigBanner('MISSION PASSED!', `${trigger.title} — KPI CRED +$${trigger.rewardCash.toLocaleString()}`, false, 3800);
          }
        );
      } else if (trigger.id === 'm2_espresso') {
        this.world.room2.setTvState('video_deployed');
        this.seatedTeam.triggerTeamReaction(5.0);
        this.chaos.spawnPaperConfetti(new THREE.Vector3(23.8, 2.4, 6.5), 36);
        const m1 = this.profiles[0];
        const m2 = this.profiles[1] ?? m1;
        this.cutscenes.play(
          [
            {
              fromPos: [16.5, 2.4, 2.2],
              toPos: [19.2, 2.1, 6.5],
              fromLook: [24.0, 1.7, 12.8],
              toLook: [23.8, 1.5, 8.5],
              duration: 3.0,
              speaker: m2.name,
              line: '4K MASTER PREMIERED IN ROOM 3! Chaitra, Anagha, Pramod & Prajwal crushed it!',
              avatarUrl: getManagerPortraitSrc(m2),
              voicePitch: m2.voicePitch,
            },
            {
              fromPos: [20.5, 2.0, 4.0],
              toPos: [22.2, 2.0, 4.8],
              fromLook: [23.8, 1.4, 6.5],
              toLook: [23.8, 1.4, 6.5],
              duration: 2.4,
              speaker: m1.name,
              line: 'Web Team and Video Team both delivered — Room 3 screening is a hit!',
              avatarUrl: getManagerPortraitSrc(m1),
              voicePitch: m1.voicePitch,
            },
          ],
          () => {
            this.hud.showBigBanner('MISSION PASSED!', `${trigger.title} — KPI CRED +$${trigger.rewardCash.toLocaleString()}`, false, 3800);
          }
        );
      } else {
        this.hud.showBigBanner('MISSION PASSED!', `${trigger.title} — KPI CRED +$${trigger.rewardCash.toLocaleString()}`, false, 3800);
      }
    };

    this.missions.onMissionFailed = (reason) => {
      this.hud.showBigBanner('MISSION FAILED', reason, true, 3200);
    };
  }

  private wireDomButtons(): void {
    document.getElementById('btn-play')?.addEventListener('click', () => this.startGame());
    document.getElementById('btn-open-roster-title')?.addEventListener('click', () => {
      this.rosterModal.open(this.profiles, this.switcher.activeIndex);
    });
    document.getElementById('btn-open-roster-hud')?.addEventListener('click', () => {
      this.rosterModal.open(this.profiles, this.switcher.activeIndex);
    });

    const voiceBtn = document.getElementById('btn-voice-toggle')!;
    voiceBtn.addEventListener('click', () => {
      const on = this.audio.toggle();
      voiceBtn.textContent = on ? '🔊 Audio: ON' : '🔇 Audio: OFF';
    });

    const helpCard = document.getElementById('controls-help-card')!;
    document.getElementById('btn-help-toggle')?.addEventListener('click', () => {
      helpCard.classList.toggle('hidden');
    });

    document.getElementById('btn-start-m1')?.addEventListener('click', () => {
      if (this.missions.activeMission) {
        this.missions.cancelMission();
      } else {
        this.missions.startMission(this.missions.triggers[0]);
      }
    });

    document.getElementById('btn-start-m2')?.addEventListener('click', () => {
      if (this.missions.activeMission) {
        this.missions.cancelMission();
      }
      this.missions.startMission(this.missions.triggers[1]);
    });
  }

  private startGame(): void {
    this.started = true;
    this.hud.showInGameHud();
    this.audio.startMusicLoop();
    // Start Story Mode directly with the 6-Shot GTA V Mission 1 Intro Video!
    this.missions.startMission(this.missions.triggers[0]);
  }

  private requestCharacterSwitch(index: number): void {
    this.lastTargetTint = this.profiles[index]?.gtaTint || '#38bdf8';
    this.hud.highlightWheelActive(index);
    this.switcher.switchTo(
      index,
      () => this.hud.pulseSkycamFlash(this.lastTargetTint),
      (prof, phrase) => {
        this.hud.highlightWheelActive(this.switcher.activeIndex);
        this.audio.speak(phrase, prof.voicePitch);
        this.hud.showSubtitle(prof.name, phrase, getManagerPortraitSrc(prof));
      }
    );
  }

  private activateManagerAbility(): void {
    const ch = this.switcher.active;
    if (ch.abilityCooldown > 0) return;

    const prof = ch.avatar.profile;
    ch.abilityCooldown = prof.ability.cooldownSec;
    const pos = ch.avatar.position;

    const line = prof.catchphrases[Math.floor(Math.random() * prof.catchphrases.length)] || prof.ability.name;
    this.audio.speak(line, prof.voicePitch);
    this.hud.showSubtitle(`${prof.name} [ULTIMATE]`, `${prof.ability.name}: ${line}`, getManagerPortraitSrc(prof));

    if (prof.ability.type === 'force_push') {
      this.audio.playExplosion();
      this.cameraShake = Math.max(this.cameraShake, 0.45);
      this.chaos.triggerShockwave(pos, 8.2, 26, 90, 0x38bdf8);
      this.espressoTimer = Math.max(this.espressoTimer, 4.5);
    } else if (prof.ability.type === 'standup_freeze') {
      this.audio.playCoffeeBoost();
      this.wanted.freezePursuers(8.0);
      this.chaos.triggerShockwave(pos, 7.0, 6, 0, 0x22d3ee);
    } else if (prof.ability.type === 'budget_bribe') {
      this.audio.playMissionPassed();
      this.wanted.clearStars(2);
      this.vehicles.spawnBonusGoldenChair(pos.x + 1.4, pos.z + 0.8);
      this.chaos.spawnPaperConfetti(pos.clone().setY(1.4), 18);
    } else if (prof.ability.type === 'scope_overdrive') {
      this.audio.playCoffeeBoost();
      ch.abilityActiveTimer = 8.0;
      this.espressoTimer = Math.max(this.espressoTimer, 8.0);
    }
    this.interaction3DTimer = Math.max(this.interaction3DTimer, 3.0);
  }

  private handleGameplayInput(dt: number): string | null {
    // Global hotkeys
    if (this.input.wasPressed('KeyP')) {
      this.rosterModal.open(this.profiles, this.switcher.activeIndex);
      return null;
    }
    if (this.input.wasPressed('KeyH')) {
      document.getElementById('controls-help-card')?.classList.toggle('hidden');
    }
    if (this.input.wasPressed('KeyV')) {
      this.manual3DCam = !this.manual3DCam;
      this.hud.showSubtitle('Camera Mode', this.manual3DCam ? 'Locked 3D Third-Person View' : '2D Overhead Roam + 3D Interactions', undefined, 2000);
    }

    // Character Wheel 1..4 (Tab opens the full-screen GTA V Slow-Mo Radial Wheel via CharacterWheelUI)
    if (this.input.wasPressed('Digit1')) this.requestCharacterSwitch(0);
    if (this.input.wasPressed('Digit2')) this.requestCharacterSwitch(1);
    if (this.input.wasPressed('Digit3')) this.requestCharacterSwitch(2);
    if (this.input.wasPressed('Digit4')) this.requestCharacterSwitch(3);

    // Weapon cycle Q / E / Wheel
    if (this.input.wasPressed('KeyQ')) this.chaos.cycleWeapon(-1);
    if (this.input.wasPressed('KeyE')) this.chaos.cycleWeapon(1);
    if (this.input.wheelDelta !== 0) this.chaos.cycleWeapon(this.input.wheelDelta > 0 ? 1 : -1);

    if (this.cutscenes.isPlaying) {
      if (this.input.wasPressed('Space') || this.input.wasPressed('Escape')) {
        this.cutscenes.skip();
      }
      return null;
    }

    if (this.switcher.isSwitching) return null;

    const active = this.switcher.active;
    const avatar = active.avatar;
    const speedBoost = this.espressoTimer > 0 ? 1.55 : 1.0;
    let interactHtml: string | null = null;

    // Enter / Exit Vehicle [F]
    if (active.ridingVehicle) {
      const v = active.ridingVehicle;
      if (this.input.wasPressed('KeyF')) {
        v.occupantManagerId = null;
        active.ridingVehicle = null;
        avatar.position.set(v.position.x + Math.cos(v.heading) * 1.4, 0, v.position.z - Math.sin(v.heading) * 1.4);
        this.physics.resolveCircleCollisions(avatar.position, 0.45);
        avatar.syncTransform();
        return null;
      }

      const throttle = (this.input.isDown('KeyW') || this.input.isDown('ArrowUp') ? 1 : 0) -
        (this.input.isDown('KeyS') || this.input.isDown('ArrowDown') ? 1 : 0);
      const steer = (this.input.isDown('KeyD') || this.input.isDown('ArrowRight') ? 1 : 0) -
        (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft') ? 1 : 0);
      const handbrake = this.input.isDown('Space');

      this.vehicles.updateVehiclePhysics(v, dt, throttle, steer, handbrake, speedBoost);
      avatar.position.set(v.position.x, v.seatHeight, v.position.z);
      avatar.heading = v.heading;
      avatar.updateAnimation(dt, Math.abs(v.speed), true);

      this.chaos.applyMoverRamming(v.position, v.radius, Math.abs(v.speed));
      this.wanted.applyMoverHit(v.position, v.radius + 0.55, Math.abs(v.speed));
      this.seatedTeam.applyMoverHit(v.position, v.radius + 0.55, Math.abs(v.speed));

      if (this.input.wasPressed('KeyR')) {
        this.audio.playHorn(v.isCar);
      }

      // Allow firing stapler/paper-bomb from rolling chairs & carts!
      if (this.input.mouseDown) {
        const fwd = new THREE.Vector3(Math.sin(avatar.heading), 0, Math.cos(avatar.heading));
        const aim = this.input.getAimPoint(this.camera, avatar.position, fwd);
        this.chaos.tryFireWeapon(avatar.position, aim, active.abilityActiveTimer > 0);
      }
      return null;
    }

    // On-foot movement (camera-relative / world-aligned third-person)
    const nearestVehicle = this.vehicles.findNearestAvailable(avatar.position);
    if (nearestVehicle) {
      interactHtml = `Press <kbd>F</kbd> to hijack <strong>${nearestVehicle.name}</strong>`;
      if (this.input.wasPressed('KeyF')) {
        nearestVehicle.occupantManagerId = avatar.profile.id;
        active.ridingVehicle = nearestVehicle;
        this.audio.playHorn(nearestVehicle.isCar);
        return null;
      }
    }

    // Q/E or C/V or ArrowLeft/Right? Keep Q/E for weapons, plus allow smooth camera orbit via Right-Click Drag or [Z]/[X]
    if (this.input.isDown('KeyZ')) this.input.camYaw += 2.2 * dt;
    if (this.input.isDown('KeyC')) this.input.camYaw -= 2.2 * dt;

    const moveForward = (this.input.isDown('KeyW') || this.input.isDown('ArrowUp') ? 1 : 0) -
      (this.input.isDown('KeyS') || this.input.isDown('ArrowDown') ? 1 : 0);
    const moveRight = (this.input.isDown('KeyD') || this.input.isDown('ArrowRight') ? 1 : 0) -
      (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft') ? 1 : 0);

    const sprinting = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight');
    const baseSpeed = sprinting ? 9.4 : 6.0;
    const finalSpeed = baseSpeed * speedBoost;

    let actualSpeed = 0;
    if (moveForward !== 0 || moveRight !== 0) {
      // Match WASD orientation to the active camera: North-up (0) in 2D Overhead, or camYaw in 3D mode
      const activeYaw = this.isCurrently3D() ? this.input.camYaw : 0;
      const fwdX = -Math.sin(activeYaw);
      const fwdZ = -Math.cos(activeYaw);
      const rightX = Math.cos(activeYaw);
      const rightZ = -Math.sin(activeYaw);

      const moveX = fwdX * moveForward + rightX * moveRight;
      const moveZ = fwdZ * moveForward + rightZ * moveRight;
      const len = Math.hypot(moveX, moveZ) || 1;
      const nx = moveX / len;
      const nz = moveZ / len;

      avatar.position.x += nx * finalSpeed * dt;
      avatar.position.z += nz * finalSpeed * dt;
      avatar.position.x = THREE.MathUtils.clamp(avatar.position.x, -38.5, 38.5);
      avatar.position.z = THREE.MathUtils.clamp(avatar.position.z, -12.4, 45.0);
      this.physics.resolveCircleCollisions(avatar.position, 0.45);
      avatar.heading = Math.atan2(nx, nz);
      actualSpeed = finalSpeed;
    }

    // Aim & Fire Office Weapon on Left Click
    if (this.input.mouseDown) {
      const fwd = new THREE.Vector3(Math.sin(avatar.heading), 0, Math.cos(avatar.heading));
      const aim = this.input.getAimPoint(this.camera, avatar.position, fwd);
      avatar.heading = Math.atan2(aim.x - avatar.position.x, aim.z - avatar.position.z);
      if (this.chaos.tryFireWeapon(avatar.position, aim, active.abilityActiveTimer > 0)) {
        avatar.triggerAttackSwing();
        this.interaction3DTimer = Math.max(this.interaction3DTimer, 2.2);
      }
    }

    // Manager Special Ultimate [Space]
    if (this.input.wasPressed('Space')) {
      this.activateManagerAbility();
    }

    // Taunt Catchphrase [R]
    if (this.input.wasPressed('KeyR')) {
      const prof = avatar.profile;
      const phrase = prof.catchphrases[Math.floor(Math.random() * prof.catchphrases.length)] || 'Back to work!';
      this.audio.speak(phrase, prof.voicePitch);
      this.hud.showSubtitle(prof.name, phrase, getManagerPortraitSrc(prof));
    }

    avatar.updateAnimation(dt, actualSpeed, false);
    this.chaos.applyMoverRamming(avatar.position, 0.55, actualSpeed);
    this.wanted.applyMoverHit(avatar.position, 0.85, actualSpeed);
    this.seatedTeam.applyMoverHit(avatar.position, 0.85, actualSpeed);

    return interactHtml;
  }

  private isCurrently3D(): boolean {
    const active = this.switcher.active;
    const target = active.avatar.position;
    const nearMission = Boolean(this.missions.getNearbyTrigger(target));
    const nearWaypoint = Boolean(this.missions.currentWaypoint && target.distanceTo(this.missions.currentWaypoint) < 3.4);
    return this.manual3DCam || this.interaction3DTimer > 0 || Boolean(active.ridingVehicle) || nearMission || nearWaypoint;
  }

  private updateCamera(dt: number, elapsed: number): void {
    if (!this.started) {
      // Cinematic orbit directly showcasing photo-accurate Room 2!
      const angle = elapsed * 0.22;
      this.camera.position.set(Math.sin(angle) * 15, 13.5, Math.cos(angle) * 14);
      this.camera.lookAt(0, 1.0, 0);
      return;
    }

    if (this.cutscenes.isPlaying) {
      this.cutscenes.update(dt, this.camera);
      return;
    }

    if (this.switcher.isSwitching) {
      return; // Sky-zoom controls camera directly
    }

    const active = this.switcher.active;
    const target = active.avatar.position;
    const v = active.ridingVehicle;
    const inBuilding = target.x >= -9.5 && target.x <= 33.0 && target.z >= -13.5 && target.z <= 13.5;

    // 3D mode activates automatically during interactions (vehicles, weapons, abilities, nearby objectives) or [V] toggle;
    // otherwise smoothly stays in clean 2D-feel overhead view!
    const use3D = this.isCurrently3D();

    let desiredPos: THREE.Vector3;
    let desiredLook: THREE.Vector3;

    if (use3D) {
      const speedFactor = v ? Math.min(1, Math.abs(v.speed) / 20) : 0;
      const camDist = v && v.isCar ? 6.8 + speedFactor * 1.8 : inBuilding ? 4.3 : 5.4;
      const pitch = this.input.camPitch;
      const yaw = this.input.camYaw;

      let camX = target.x + Math.sin(yaw) * Math.cos(pitch) * camDist;
      let camY = target.y + Math.sin(pitch) * camDist + (v && v.isCar ? 1.95 : 1.75);
      let camZ = target.z + Math.cos(yaw) * Math.cos(pitch) * camDist;
      if (inBuilding) {
        camX = THREE.MathUtils.clamp(camX, -8.55, 32.1);
        camZ = THREE.MathUtils.clamp(camZ, -12.55, 12.55);
        camY = THREE.MathUtils.clamp(camY, 1.3, 3.45);
      }

      desiredPos = new THREE.Vector3(camX, camY, camZ);
      const lookAhead = v ? 3.2 : 2.2;
      desiredLook = new THREE.Vector3(
        target.x - Math.sin(yaw) * lookAhead,
        target.y + 1.48,
        target.z - Math.cos(yaw) * lookAhead
      );
    } else {
      // Clean 2D-feel Overhead GTA Roam View (easy navigation across Rooms 1, 2, 3 & outdoor lot)
      const camHeight = inBuilding ? 14.5 : 17.5;
      const camBack = inBuilding ? 4.2 : 6.2;
      desiredPos = new THREE.Vector3(target.x, camHeight, target.z + camBack);
      desiredLook = new THREE.Vector3(target.x, 0.8, target.z);
    }

    const lerpAlpha = 1 - Math.pow(0.0012, dt);
    this.camSmoothedPos.lerp(desiredPos, lerpAlpha);
    this.camSmoothedLook.lerp(desiredLook, lerpAlpha);

    this.camera.position.copy(this.camSmoothedPos);
    if (this.cameraShake > 0) {
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.4);
      const mag = this.cameraShake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.camera.position.z += (Math.random() - 0.5) * mag;
    }
    this.camera.lookAt(this.camSmoothedLook);
  }

  private animate = (): void => {
    requestAnimationFrame(this.animate);

    const rawDt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    // Bullet-time 0.18x slow motion while the GTA V Radial Character Wheel is open!
    const wheelSlowMo = this.hud.wheelUI.isOpen ? 0.18 : 1.0;
    const dt = rawDt * wheelSlowMo;

    this.physics.step(dt);
    this.world.update(elapsed, dt);
    this.vehicles.updateIdleVehicles(dt);

    let interactHtml: string | null = null;
    if (this.started && !this.hud.wheelUI.isOpen) {
      interactHtml = this.handleGameplayInput(dt);
    }

    // Feed live office zone locations of all 4 managers into the Radial Wheel Hub
    if (this.started && this.hud.wheelUI.isOpen) {
      const liveZones = this.switcher.characters.map(
        (ch) => this.world.getZoneAt(ch.avatar.position.x, ch.avatar.position.z).name
      );
      this.hud.wheelUI.updateLiveZones(liveZones);
    }

    this.switcher.update(rawDt, this.camera, () => this.hud.pulseSkycamFlash(this.lastTargetTint));

    const active = this.switcher.active;
    const playerPos = active.avatar.position;
    const currentSpeed = active.ridingVehicle ? Math.abs(active.ridingVehicle.speed) : 0;

    if (this.espressoTimer > 0) {
      this.espressoTimer = Math.max(0, this.espressoTimer - dt);
    }
    if (this.interaction3DTimer > 0) {
      this.interaction3DTimer = Math.max(0, this.interaction3DTimer - dt);
    }
    if (this.chaos.checkEspressoPickup(playerPos)) {
      this.espressoTimer = 10.0;
      this.hud.showSubtitle(active.avatar.profile.name, 'Double-shot espresso! Maximum velocity!');
    }
    const trophyCount = this.chaos.checkTrophyPickup(playerPos);
    if (trophyCount > 0) {
      this.cash += 500;
      this.hud.spawnCashPopup(500, `🏆 OFFICE TROPHY (${trophyCount}/5)`);
      this.hud.showSubtitle('Secret Found!', `Golden Office Trophy ${trophyCount} / 5 collected!`);
    }

    const currentZone = this.world.getZoneAt(playerPos.x, playerPos.z);

    this.chaos.update(dt, elapsed);
    this.seatedTeam.update(dt, elapsed);
    this.wanted.update(dt, playerPos, currentSpeed, Boolean(currentZone.isSafeZone));
    this.missions.update(dt, elapsed, playerPos, Boolean(active.ridingVehicle));

    this.updateCamera(dt, elapsed);

    if (this.started) {
      const m = this.missions.activeMission;
      const wp = this.missions.currentWaypoint;
      const stepInfo = this.missions.missionStepProgress;
      const distM = wp ? Math.round(playerPos.distanceTo(wp)) : null;
      const pct = stepInfo ? Math.min(100, ((stepInfo.step - 1) / stepInfo.total) * 100 + 12) : null;

      this.hud.updateFrameState({
        stars: this.wanted.stars,
        wantedText: this.wanted.statusLabel,
        evadeProgress: this.wanted.evadeProgress,
        cash: this.cash,
        weapon: this.chaos.currentWeapon,
        abilityTitle: active.avatar.profile.ability.name,
        abilityCooldown: active.abilityCooldown,
        abilityMaxCooldown: active.avatar.profile.ability.cooldownSec,
        espressoTimer: this.espressoTimer,
        ridingVehicleName: active.ridingVehicle?.name ?? null,
        ridingVehicleSpeedMph: Math.round(currentSpeed * 3.1),
        zoneName: currentZone.name,
        interactHtml,
        missionTitle: m ? `${m.trigger.code}: ${m.trigger.title} (STAGE ${stepInfo?.step}/${stepInfo?.total})` : 'FREE ROAM — EXPLORE ROOMS 1, 2 & 3',
        missionObjectiveHtml: m
          ? m.objectiveHtml
          : 'Walk into any floating <span class="hl-yellow">M1–M4 Mission Marker</span> or click <span class="hl-yellow">🎬 Start M1</span> top-left!',
        missionTimerSec: m && m.hasTimer ? m.timer : null,
        missionDistanceM: distM,
        missionProgressPct: pct,
        hasActiveMission: Boolean(m),
        cutsceneActive: this.cutscenes.isPlaying || this.missions.cutsceneTimer > 0,
      });

      this.minimap.render(
        playerPos,
        active.avatar.heading,
        this.world,
        this.physics,
        this.switcher,
        this.vehicles,
        this.wanted,
        this.missions,
        this.chaos,
        elapsed
      );
    }

    this.postFX.render();
    this.input.endFrame();
  };
}

new GrandTheftOfficeGame();
