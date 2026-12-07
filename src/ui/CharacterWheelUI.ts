import { AudioManager } from '../core/AudioManager';
import { getManagerPortraitSrc, ManagerProfile } from '../config/managers';

let cachedDisplayTransitionSupport: boolean | undefined;

function canTransitionDisplay(): boolean {
  if (cachedDisplayTransitionSupport !== undefined) return cachedDisplayTransitionSupport;
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    cachedDisplayTransitionSupport = false;
    return false;
  }
  const probe = document.createElement('div');
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
  document.body.appendChild(probe);
  getComputedStyle(probe).display;
  probe.style.display = 'none';
  cachedDisplayTransitionSupport = getComputedStyle(probe).display === 'block';
  probe.remove();
  return cachedDisplayTransitionSupport;
}

export class CharacterWheelUI {
  private miniWheelEl = document.getElementById('char-wheel')!;
  private miniSlotsWrap = document.getElementById('mini-wheel-slots')!;
  private miniRotor = document.getElementById('mini-wheel-rotor') as unknown as SVGGElement;
  private openBtn = document.getElementById('btn-open-radial-wheel')!;

  private overlay = document.getElementById('radial-wheel-overlay')!;
  private stage = document.getElementById('radial-wheel-stage')!;
  private burstRing = document.getElementById('radial-burst-ring')!;
  private radialNodesWrap = document.getElementById('radial-nodes')!;
  private radialRotor = document.getElementById('radial-Pointer-rotor') as unknown as SVGGElement;
  private wedgePaths = [0, 1].map(
    (i) => document.getElementById(`wedge-path-${i}`) as unknown as SVGPathElement
  );

  private hubName = document.getElementById('radial-hub-name')!;
  private hubRole = document.getElementById('radial-hub-role')!;
  private hubZone = document.getElementById('radial-hub-zone')!;
  private hubUlt = document.getElementById('radial-hub-ult')!;
  private statSpec = document.getElementById('stat-bar-spec')!;
  private statAuth = document.getElementById('stat-bar-auth')!;
  private statSpd = document.getElementById('stat-bar-spd')!;
  private statChaos = document.getElementById('stat-bar-chaos')!;

  private profiles: ManagerProfile[] = [];
  private activeIndex = 0;
  private hoveredIndex = 0;
  private miniAngleDeg = -90;
  private radialAngleDeg = -90;

  public isOpen = false;
  private tabOpenedAt = 0;
  private openedViaTab = false;
  private liveZones: string[] = ['', ''];

  constructor(
    private audio: AudioManager,
    private onCommitSwitch: (targetIndex: number) => void,
    private onOpenRosterFromWheel?: (index: number) => void
  ) {
    this.setupEvents();
  }

  private slotTargetDeg(slotIndex: number): number {
    // Slot 0 = West (-90° / 270°), Slot 1 = East (+90°)
    return slotIndex === 0 ? 270 : 90;
  }

  private shortestAngleTo(currentDeg: number, slotIndex: number): number {
    const targetMod = this.slotTargetDeg(slotIndex);
    const curMod = ((currentDeg % 360) + 360) % 360;
    const delta = ((targetMod - curMod + 540) % 360) - 180;
    return currentDeg + delta;
  }

  private setupEvents(): void {
    this.openBtn.addEventListener('click', () => {
      if (this.isOpen) {
        this.closeWheel();
      } else {
        this.openWheel(false);
      }
    });

    // Live mouse Left/Right GTA V hemisphere tracking + subtle portrait parallax!
    this.overlay.addEventListener('pointermove', (e) => {
      if (!this.isOpen) return;
      const rect = this.stage.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      // Subtle GTA V portrait parallax inside card frame
      const px = Math.max(-8, Math.min(8, (dx / (rect.width / 2)) * -7));
      const py = Math.max(-8, Math.min(8, (dy / (rect.height / 2)) * -7));
      this.stage.style.setProperty('--parallax-x', `${px.toFixed(1)}px`);
      this.stage.style.setProperty('--parallax-y', `${py.toFixed(1)}px`);

      if (Math.abs(dx) > 36) {
        const targetSlot = dx < 0 ? 0 : Math.min(1, this.profiles.length - 1);
        this.setHoveredSlot(targetSlot, true);
      }
    });

    // Clicking outside stage cancels; clicking inside left/right hemisphere commits
    this.overlay.addEventListener('pointerdown', (e) => {
      if (!this.isOpen) return;
      const target = e.target as HTMLElement;
      if (
        target === this.overlay ||
        target.classList.contains('radial-slowmo-vignette') ||
        target.classList.contains('radial-scanlines')
      ) {
        const rect = this.stage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
        if (dist > rect.width * 0.48) {
          this.closeWheel();
        } else if (Math.abs(e.clientX - cx) > 45) {
          this.commitSelection(this.hoveredIndex);
        }
      }
    });

    window.addEventListener('keydown', (e) => {
      const dlg = document.getElementById('roster-dialog') as HTMLDialogElement | null;
      const title = document.getElementById('title-screen');
      if ((dlg && dlg.open) || (title && !title.classList.contains('hidden'))) return;

      if (e.code === 'Tab') {
        e.preventDefault();
        if (e.repeat) return;
        if (!this.isOpen) {
          this.openWheel(true);
        } else {
          this.commitSelection(this.hoveredIndex);
        }
        return;
      }

      if (!this.isOpen) return;

      if (e.code === 'Escape') {
        e.preventDefault();
        this.closeWheel();
      } else if (e.code === 'KeyP') {
        e.preventDefault();
        const idx = this.hoveredIndex;
        this.closeWheel();
        this.onOpenRosterFromWheel?.(idx);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.commitSelection(this.hoveredIndex);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.setHoveredSlot(0, true);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.setHoveredSlot(Math.min(1, this.profiles.length - 1), true);
      } else if (e.code === 'Digit1') {
        this.commitSelection(0);
      } else if (e.code === 'Digit2' && this.profiles.length > 1) {
        this.commitSelection(1);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Tab' && this.isOpen && this.openedViaTab) {
        const heldMs = performance.now() - this.tabOpenedAt;
        if (heldMs > 210) {
          this.commitSelection(this.hoveredIndex);
        } else {
          this.openedViaTab = false;
        }
      }
    });
  }

  public renderProfiles(profiles: ManagerProfile[], activeIndex: number): void {
    this.profiles = profiles;
    this.activeIndex = Math.min(activeIndex, profiles.length - 1);

    // 1. Mini bottom-right dual radial medallions (Left = -62px, Right = +62px)
    this.miniSlotsWrap.innerHTML = '';
    profiles.forEach((p, idx) => {
      const dirX = idx === 0 ? -1 : 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mini-slot-btn ${idx === this.activeIndex ? 'active' : ''}`;
      btn.style.setProperty('--slot-x', `${dirX * 62}px`);
      btn.style.setProperty('--slot-y', `0px`);
      btn.style.setProperty('--slot-tint', p.gtaTint || p.accentColor);
      btn.title = `Switch to ${p.name} (${p.title}) [${idx + 1}]`;
      btn.innerHTML = `
        <img class="mini-slot-avatar" src="${getManagerPortraitSrc(p)}" alt="${this.esc(p.name)}" />
        <span class="mini-slot-key">${idx + 1}</span>
      `;
      btn.addEventListener('click', () => {
        this.setActiveIndex(idx);
        this.onCommitSwitch(idx);
      });
      this.miniSlotsWrap.appendChild(btn);
    });

    // 2. Full-screen GTA V Animated Portrait Slice Cards (Left = -205px, Right = +205px)
    this.radialNodesWrap.innerHTML = '';
    profiles.forEach((p, idx) => {
      const dirX = idx === 0 ? -1 : 1;
      const node = document.createElement('button');
      node.type = 'button';
      node.className = `radial-node-btn ${idx === this.activeIndex ? 'is-current' : ''}`;
      node.style.setProperty('--nx', `${dirX * 204}px`);
      node.style.setProperty('--ny', `0px`);
      node.style.setProperty('--nx-pop', `${dirX * 222}px`);
      node.style.setProperty('--ny-pop', `-4px`);
      node.style.setProperty('--nrot', `${dirX * -3}deg`);
      node.style.setProperty('--node-accent', p.gtaTint || p.accentColor);
      node.innerHTML = `
        <img class="radial-portrait-img" src="${getManagerPortraitSrc(p)}" alt="${this.esc(p.name)}" />
        <div class="radial-portrait-tint"></div>
        <span class="radial-node-key">[${idx + 1}]</span>
        <span class="radial-node-tag">${idx === this.activeIndex ? 'PLAYING' : 'READY'}</span>
        <div class="radial-node-footer">
          <span class="radial-node-name">${this.esc(p.name)}</span>
          <span class="radial-node-sub">${this.esc(p.title)}</span>
        </div>
      `;
      node.addEventListener('pointerenter', () => this.setHoveredSlot(idx, true));
      node.addEventListener('click', () => this.commitSelection(idx));
      this.radialNodesWrap.appendChild(node);
    });

    this.setActiveIndex(this.activeIndex);
    this.setHoveredSlot(this.activeIndex, false);
  }

  public setActiveIndex(activeIndex: number): void {
    this.activeIndex = Math.min(activeIndex, this.profiles.length - 1);
    const activeProf = this.profiles[this.activeIndex];
    if (activeProf) {
      this.miniWheelEl.style.setProperty('--active-gta-tint', activeProf.gtaTint || activeProf.accentColor);
    }

    this.miniAngleDeg = this.shortestAngleTo(this.miniAngleDeg, this.activeIndex);
    this.miniRotor.style.transform = `rotate(${this.miniAngleDeg}deg)`;

    const miniBtns = this.miniSlotsWrap.querySelectorAll('.mini-slot-btn');
    miniBtns.forEach((el, idx) => el.classList.toggle('active', idx === this.activeIndex));

    const radialBtns = this.radialNodesWrap.querySelectorAll('.radial-node-btn');
    radialBtns.forEach((el, idx) => {
      el.classList.toggle('is-current', idx === this.activeIndex);
      const tag = el.querySelector('.radial-node-tag');
      if (tag) tag.textContent = idx === this.activeIndex ? 'PLAYING' : 'SWITCH';
    });
  }

  public updateLiveZones(zoneNames: string[]): void {
    this.liveZones = zoneNames;
    if (this.isOpen && this.liveZones[this.hoveredIndex]) {
      this.hubZone.textContent = `📍 ${this.liveZones[this.hoveredIndex]}`;
    }
  }

  private setHoveredSlot(slotIndex: number, playSound: boolean): void {
    if (slotIndex < 0 || slotIndex >= this.profiles.length) return;
    const changed = slotIndex !== this.hoveredIndex;
    this.hoveredIndex = slotIndex;

    if (changed && playSound) {
      this.audio.playWheelTick(slotIndex);
    }

    const prof = this.profiles[slotIndex];
    if (!prof) return;

    const tint = prof.gtaTint || prof.accentColor;
    this.overlay.style.setProperty('--wheel-tint', tint);

    this.radialAngleDeg = this.shortestAngleTo(this.radialAngleDeg, slotIndex);
    this.radialRotor.style.transform = `rotate(${this.radialAngleDeg}deg)`;

    this.wedgePaths.forEach((p, idx) => p?.classList.toggle('hovered', idx === slotIndex));

    const nodes = this.radialNodesWrap.querySelectorAll('.radial-node-btn');
    nodes.forEach((el, idx) => el.classList.toggle('hovered', idx === slotIndex));

    this.hubName.textContent = prof.name;
    this.hubRole.textContent = prof.title;
    this.hubZone.textContent = `📍 ${this.liveZones[slotIndex] || 'OFFICE CAMPUS'}`;
    this.hubUlt.textContent = `⚡ ${prof.ability.name}`;

    const st = prof.stats || { special: 90, authority: 90, stamina: 85, chaos: 90 };
    this.statSpec.style.scale = `${st.special / 100} 1`;
    this.statAuth.style.scale = `${st.authority / 100} 1`;
    this.statSpd.style.scale = `${st.stamina / 100} 1`;
    this.statChaos.style.scale = `${st.chaos / 100} 1`;
  }

  public openWheel(fromTabKey: boolean): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.openedViaTab = fromTabKey;
    this.tabOpenedAt = performance.now();

    this.overlay.removeAttribute('data-closing');
    this.overlay.hidden = false;

    // Default hover to the OTHER manager so a quick Tab tap/release immediately previews switching!
    const previewIdx = this.profiles.length === 2 ? 1 - this.activeIndex : this.activeIndex;
    this.setHoveredSlot(previewIdx, false);
    this.audio.playWheelOpen();
  }

  private commitSelection(slotIndex: number): void {
    this.setHoveredSlot(slotIndex, false);
    this.audio.playWheelSelect();

    this.burstRing.classList.remove('burst');
    void this.burstRing.offsetWidth;
    this.burstRing.classList.add('burst');

    this.setActiveIndex(slotIndex);
    this.closeWheel();
    this.onCommitSwitch(slotIndex);
  }

  public async closeWheel(): Promise<void> {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.openedViaTab = false;

    if (canTransitionDisplay()) {
      this.overlay.hidden = true;
      return;
    }

    this.overlay.setAttribute('data-closing', '');
    const animations = this.overlay.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => window.setTimeout(r, 400)),
      ]);
    }
    if (!this.isOpen && this.overlay.hasAttribute('data-closing')) {
      this.overlay.removeAttribute('data-closing');
      this.overlay.hidden = true;
    }
  }

  private esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
  }
}
