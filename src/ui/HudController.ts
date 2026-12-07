import { AudioManager } from '../core/AudioManager';
import { getManagerPortraitSrc, ManagerProfile } from '../config/managers';
import { WeaponDef } from '../systems/ChaosPropsSystem';
import { CharacterWheelUI } from './CharacterWheelUI';

export class HudController {
  private titleScreen = document.getElementById('title-screen')!;
  private titleRosterGrid = document.getElementById('title-roster-grid')!;
  private titleReel = document.getElementById('title-reel')!;
  private titleReelDots = document.getElementById('title-reel-dots')!;
  private titleSlideQuote = document.getElementById('title-slide-quote')!;
  private hud = document.getElementById('hud')!;
  public wheelUI: CharacterWheelUI;
  private reelInterval = 0;
  private reelIndex = 0;

  private wantedContainer = document.getElementById('wanted-container')!;
  private starSpans = Array.from(document.querySelectorAll('#wanted-stars .star'));
  private wantedLabel = document.getElementById('wanted-label')!;
  private evadeWrap = document.getElementById('evade-bar-wrap')!;
  private evadeFill = document.getElementById('evade-bar-fill')!;

  private cashDisplay = document.getElementById('cash-display')!;
  private cashPopupFeed = document.getElementById('cash-popup-feed')!;
  private weaponIcon = document.getElementById('weapon-icon')!;
  private weaponName = document.getElementById('weapon-name')!;

  private abilityName = document.getElementById('ability-name')!;
  private abilityStatus = document.getElementById('ability-status')!;
  private abilityFill = document.getElementById('ability-bar-fill')!;

  private espressoChip = document.getElementById('espresso-buff')!;
  private vehicleChip = document.getElementById('vehicle-badge')!;
  private zoneLabel = document.getElementById('zone-label')!;

  private interactPrompt = document.getElementById('interact-prompt')!;
  private missionTitle = document.getElementById('mission-title')!;
  private missionTimer = document.getElementById('mission-timer')!;
  private missionDistBadge = document.getElementById('mission-dist-badge')!;
  private missionStepBar = document.getElementById('mission-step-bar')!;
  private missionStepFill = document.getElementById('mission-step-fill')!;
  private missionObjective = document.getElementById('mission-objective')!;
  private btnStartM1 = document.getElementById('btn-start-m1')!;

  private subtitleBox = document.getElementById('subtitle-box')!;
  private subtitleAvatar = document.getElementById('subtitle-avatar') as HTMLImageElement;
  private subtitleSpeaker = document.getElementById('subtitle-speaker')!;
  private subtitleText = document.getElementById('subtitle-text')!;

  private bigBanner = document.getElementById('big-banner')!;
  private bigBannerTitle = document.getElementById('big-banner-title')!;
  private bigBannerSub = document.getElementById('big-banner-sub')!;
  private skycamFlash = document.getElementById('skycam-flash')!;

  private subtitleTimeout = 0;
  private bannerTimeout = 0;

  constructor(
    audio: AudioManager,
    private onSelectCharacter: (idx: number) => void,
    private onClickTitleManagerCard: (idx: number) => void,
    onOpenRosterFromWheel?: (idx: number) => void
  ) {
    this.wheelUI = new CharacterWheelUI(audio, (idx) => this.onSelectCharacter(idx), onOpenRosterFromWheel);
  }

  public showInGameHud(): void {
    window.clearInterval(this.reelInterval);
    this.titleScreen.classList.add('hidden');
    this.hud.classList.remove('hidden');
  }

  public renderRosterCardsAndWheel(profiles: ManagerProfile[], activeIndex: number): void {
    // 1. Title screen compact manager cards
    this.titleRosterGrid.innerHTML = '';
    profiles.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'title-mgr-card';
      card.innerHTML = `
        <img class="title-mgr-avatar" src="${getManagerPortraitSrc(p)}" alt="${this.esc(p.name)}" />
        <div>
          <div class="title-mgr-name">${this.esc(p.name)}</div>
          <div class="title-mgr-role">${this.esc(p.title)}</div>
          <div class="title-mgr-ult">⚡ ${this.esc(p.ability.name)}</div>
        </div>
      `;
      card.addEventListener('click', () => this.onClickTitleManagerCard(idx));
      this.titleRosterGrid.appendChild(card);
    });

    // 2. GTA V Ken Burns Video-Style Showcase Reel
    this.renderTitleReel(profiles);

    // 3. Animated Mini Compass Wheel + Slow-Mo Radial Selector Wheel
    this.wheelUI.renderProfiles(profiles, activeIndex);
  }

  private renderTitleReel(profiles: ManagerProfile[]): void {
    this.titleReel.innerHTML = '';
    this.titleReelDots.innerHTML = '';
    if (profiles.length === 0) return;

    profiles.forEach((p, idx) => {
      const slide = document.createElement('div');
      slide.className = `title-reel-slide ${idx === this.reelIndex ? 'active' : ''}`;
      slide.style.setProperty('--slide-tint', p.gtaTint || p.accentColor);
      slide.innerHTML = `
        <img class="title-reel-img" src="${getManagerPortraitSrc(p)}" alt="${this.esc(p.name)}" />
        <div class="title-reel-vignette"></div>
        <div class="title-reel-caption">
          <span class="title-reel-role">${this.esc(p.title)}</span>
          <span class="title-reel-name">${this.esc(p.name)}</span>
        </div>
      `;
      this.titleReel.appendChild(slide);

      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `title-reel-dot ${idx === this.reelIndex ? 'active' : ''}`;
      dot.ariaLabel = `Show ${p.name}`;
      dot.addEventListener('click', () => this.setReelSlide(profiles, idx));
      this.titleReelDots.appendChild(dot);
    });

    this.setReelSlide(profiles, this.reelIndex % profiles.length);
    window.clearInterval(this.reelInterval);
    this.reelInterval = window.setInterval(() => {
      if (this.titleScreen.classList.contains('hidden')) return;
      this.setReelSlide(profiles, (this.reelIndex + 1) % profiles.length);
    }, 5200);
  }

  private setReelSlide(profiles: ManagerProfile[], idx: number): void {
    this.reelIndex = idx;
    const slides = this.titleReel.querySelectorAll('.title-reel-slide');
    const dots = this.titleReelDots.querySelectorAll('.title-reel-dot');
    slides.forEach((s, i) => s.classList.toggle('active', i === idx));
    dots.forEach((d, i) => d.classList.toggle('active', i === idx));
    const p = profiles[idx];
    if (p) {
      this.titleSlideQuote.textContent = `"${p.catchphrases[0] || p.title}"`;
    }
  }

  public highlightWheelActive(activeIndex: number): void {
    this.wheelUI.setActiveIndex(activeIndex);
  }

  public pulseSkycamFlash(tintHex = '#38bdf8'): void {
    this.skycamFlash.style.background = `radial-gradient(circle, ${tintHex}66 0%, rgba(10, 18, 34, 0.78) 100%)`;
    this.skycamFlash.classList.add('active');
    window.setTimeout(() => {
      this.skycamFlash.classList.remove('active');
    }, 150);
  }

  public showSubtitle(speaker: string, text: string, avatarUrl?: string, durationMs = 3800): void {
    this.subtitleSpeaker.textContent = speaker;
    this.subtitleText.textContent = `"${text}"`;
    if (avatarUrl) {
      this.subtitleAvatar.src = avatarUrl;
      this.subtitleAvatar.classList.remove('hidden');
    } else {
      this.subtitleAvatar.classList.add('hidden');
    }
    this.subtitleBox.classList.remove('hidden');
    window.clearTimeout(this.subtitleTimeout);
    this.subtitleTimeout = window.setTimeout(() => {
      this.subtitleBox.classList.add('hidden');
    }, durationMs);
  }

  public spawnCashPopup(amount: number, label: string): void {
    const el = document.createElement('div');
    el.className = 'cash-pop-item';
    el.textContent = amount > 0 ? `+$${amount.toLocaleString()} ${label}` : label;
    this.cashPopupFeed.appendChild(el);
    window.setTimeout(() => el.remove(), 1550);
  }

  public showBigBanner(title: string, subtitle: string, isBusted = false, durationMs = 3200): void {
    this.bigBannerTitle.textContent = title;
    this.bigBannerSub.textContent = subtitle;
    this.bigBanner.classList.toggle('busted', isBusted);
    this.bigBanner.classList.remove('hidden');
    window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => {
      this.bigBanner.classList.add('hidden');
    }, durationMs);
  }

  public updateFrameState(params: {
    stars: number;
    wantedText: string;
    evadeProgress: number;
    cash: number;
    weapon: WeaponDef;
    abilityTitle: string;
    abilityCooldown: number;
    abilityMaxCooldown: number;
    espressoTimer: number;
    ridingVehicleName: string | null;
    ridingVehicleSpeedMph: number;
    zoneName: string;
    interactHtml: string | null;
    missionTitle: string;
    missionObjectiveHtml: string;
    missionTimerSec: number | null;
    missionDistanceM: number | null;
    missionProgressPct: number | null;
    hasActiveMission: boolean;
    cutsceneActive: boolean;
  }): void {
    // Wanted Stars
    this.starSpans.forEach((s, idx) => {
      s.classList.toggle('active', idx < params.stars);
    });
    this.wantedContainer.classList.toggle('alert-flash', params.stars > 0);
    this.wantedLabel.textContent = params.wantedText;

    if (params.stars > 0 && params.evadeProgress > 0.02) {
      this.evadeWrap.classList.remove('hidden');
      this.evadeFill.style.width = `${Math.round(params.evadeProgress * 100)}%`;
    } else {
      this.evadeWrap.classList.add('hidden');
    }

    // Cash & Weapon
    this.cashDisplay.textContent = `$${params.cash.toLocaleString()}`;
    this.weaponIcon.textContent = params.weapon.icon;
    this.weaponName.textContent = params.weapon.name;

    // Manager Special Ability
    this.abilityName.textContent = params.abilityTitle;
    if (params.abilityCooldown <= 0.05) {
      this.abilityStatus.textContent = 'READY [SPACE]';
      this.abilityStatus.className = 'ability-ready';
      this.abilityFill.style.width = '100%';
    } else {
      this.abilityStatus.textContent = `${params.abilityCooldown.toFixed(1)}s`;
      this.abilityStatus.className = '';
      const pct = Math.max(0, 1 - params.abilityCooldown / params.abilityMaxCooldown) * 100;
      this.abilityFill.style.width = `${pct}%`;
    }

    // Status Chips
    if (params.espressoTimer > 0) {
      this.espressoChip.classList.remove('hidden');
      this.espressoChip.textContent = `☕ DOUBLE ESPRESSO 2X (${params.espressoTimer.toFixed(1)}s)`;
    } else {
      this.espressoChip.classList.add('hidden');
    }

    if (params.ridingVehicleName) {
      this.vehicleChip.classList.remove('hidden');
      this.vehicleChip.innerHTML = `🛞 <strong>${this.esc(params.ridingVehicleName)}</strong> &bull; <span class="hl-yellow">${params.ridingVehicleSpeedMph} MPH</span> &bull; <kbd>F</kbd> Exit &bull; <kbd>Space</kbd> Drift`;
    } else {
      this.vehicleChip.classList.add('hidden');
    }

    this.zoneLabel.textContent = params.zoneName;

    if (params.interactHtml) {
      this.interactPrompt.innerHTML = params.interactHtml;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    // Mission Box + Step Progress + Live Distance
    this.missionTitle.textContent = params.missionTitle;
    this.missionObjective.innerHTML = params.missionObjectiveHtml;
    this.btnStartM1.textContent = params.hasActiveMission ? '✕ Exit Mission' : '🎬 Start M1';

    if (params.missionDistanceM !== null) {
      this.missionDistBadge.textContent = `${params.missionDistanceM}m`;
      this.missionDistBadge.classList.remove('hidden');
    } else {
      this.missionDistBadge.classList.add('hidden');
    }

    if (params.missionProgressPct !== null) {
      this.missionStepBar.classList.remove('hidden');
      this.missionStepFill.style.width = `${Math.round(params.missionProgressPct)}%`;
    } else {
      this.missionStepBar.classList.add('hidden');
    }

    if (params.missionTimerSec !== null) {
      const m = Math.floor(params.missionTimerSec / 60);
      const s = Math.max(0, Math.floor(params.missionTimerSec % 60));
      this.missionTimer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      this.missionTimer.classList.remove('hidden');
    } else {
      this.missionTimer.classList.add('hidden');
    }

    document.body.classList.toggle('cutscene-active', params.cutsceneActive);
  }

  private esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
  }
}
