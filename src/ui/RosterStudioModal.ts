import {
  AbilityType,
  cropFileToAvatarDataUrl,
  getManagerPortraitSrc,
  ManagerProfile,
  preloadManagerMedia,
  RosterStore,
} from '../config/managers';

export class RosterStudioModal {
  private dialog: HTMLDialogElement;
  private tabsContainer: HTMLElement;
  private photoPreview: HTMLImageElement;
  private photoInput: HTMLInputElement;
  private nameInput: HTMLInputElement;
  private titleInput: HTMLInputElement;
  private suitInput: HTMLInputElement;
  private accentInput: HTMLInputElement;
  private abilitySelect: HTMLSelectElement;
  private abilityNameInput: HTMLInputElement;
  private catchphrasesInput: HTMLTextAreaElement;
  private importInput: HTMLInputElement;

  private workingProfiles: ManagerProfile[] = [];
  private selectedIndex = 0;

  constructor(
    initialProfiles: ManagerProfile[],
    private onSaveProfiles: (updated: ManagerProfile[]) => void
  ) {
    this.workingProfiles = structuredClone(initialProfiles);

    this.dialog = document.getElementById('roster-dialog') as HTMLDialogElement;
    this.tabsContainer = document.getElementById('roster-tabs')!;
    this.photoPreview = document.getElementById('roster-photo-preview') as HTMLImageElement;
    this.photoInput = document.getElementById('roster-photo-input') as HTMLInputElement;
    this.nameInput = document.getElementById('input-mgr-name') as HTMLInputElement;
    this.titleInput = document.getElementById('input-mgr-title') as HTMLInputElement;
    this.suitInput = document.getElementById('input-mgr-suit') as HTMLInputElement;
    this.accentInput = document.getElementById('input-mgr-accent') as HTMLInputElement;
    this.abilitySelect = document.getElementById('select-mgr-ability') as HTMLSelectElement;
    this.abilityNameInput = document.getElementById('input-mgr-ability-name') as HTMLInputElement;
    this.catchphrasesInput = document.getElementById('input-mgr-catchphrases') as HTMLTextAreaElement;
    this.importInput = document.getElementById('input-import-roster') as HTMLInputElement;

    this.setupListeners();
  }

  private setupListeners(): void {
    // Fallback for browsers without native <dialog closedby="any"> support (per modern-web-guidance)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent, dlg: HTMLDialogElement) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      this.dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, this.dialog);
      });
      this.dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, this.dialog)) {
          this.dialog.close();
        }
      });
    }

    // Reset dialog.returnValue on close so stale values never leak across sessions
    this.dialog.addEventListener('close', () => {
      this.dialog.returnValue = '';
    });

    document.getElementById('btn-close-roster')?.addEventListener('click', () => {
      this.dialog.close();
    });

    this.photoInput.addEventListener('change', async () => {
      const file = this.photoInput.files?.[0];
      if (!file) return;
      const cropped = await cropFileToAvatarDataUrl(file);
      this.workingProfiles[this.selectedIndex].photoDataUrl = cropped;
      this.refreshFormAndTabs();
      this.photoInput.value = '';
    });

    // Drag & drop photo onto preview area
    const dropZone = document.querySelector('.photo-uploader-row') as HTMLElement | null;
    dropZone?.addEventListener('dragover', (e) => {
      e.preventDefault();
    });
    dropZone?.addEventListener('drop', async (e) => {
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file && file.type.startsWith('image/')) {
        const cropped = await cropFileToAvatarDataUrl(file);
        this.workingProfiles[this.selectedIndex].photoDataUrl = cropped;
        this.refreshFormAndTabs();
      }
    });

    document.getElementById('btn-clear-photo')?.addEventListener('click', () => {
      delete this.workingProfiles[this.selectedIndex].photoDataUrl;
      this.refreshFormAndTabs();
    });

    // Live color updates preview avatar immediately
    this.suitInput.addEventListener('input', () => {
      this.pullCurrentFieldsIntoWorkingSlot();
      this.photoPreview.src = getManagerPortraitSrc(this.workingProfiles[this.selectedIndex]);
    });
    this.accentInput.addEventListener('input', () => {
      this.pullCurrentFieldsIntoWorkingSlot();
      this.photoPreview.src = getManagerPortraitSrc(this.workingProfiles[this.selectedIndex]);
    });

    document.getElementById('btn-save-roster')?.addEventListener('click', () => {
      this.pullCurrentFieldsIntoWorkingSlot();
      RosterStore.save(this.workingProfiles);
      this.onSaveProfiles(structuredClone(this.workingProfiles));
      this.refreshFormAndTabs();
      this.dialog.close();
    });

    document.getElementById('btn-reset-roster')?.addEventListener('click', async () => {
      const fresh = RosterStore.reset();
      await preloadManagerMedia(fresh);
      this.workingProfiles = fresh;
      this.onSaveProfiles(structuredClone(this.workingProfiles));
      this.refreshFormAndTabs();
    });

    document.getElementById('btn-export-roster')?.addEventListener('click', () => {
      this.pullCurrentFieldsIntoWorkingSlot();
      const blob = new Blob([JSON.stringify(this.workingProfiles, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'gta-office-managers.json';
      a.click();
      URL.revokeObjectURL(url);
    });

    this.importInput.addEventListener('change', async () => {
      const file = this.importInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as ManagerProfile[];
        if (Array.isArray(parsed) && parsed.length >= 1) {
          this.workingProfiles = parsed;
          RosterStore.save(this.workingProfiles);
          this.onSaveProfiles(structuredClone(this.workingProfiles));
          this.refreshFormAndTabs();
        }
      } catch {
        // Ignore malformed JSON imports
      }
      this.importInput.value = '';
    });
  }

  private pullCurrentFieldsIntoWorkingSlot(): void {
    const slot = this.workingProfiles[this.selectedIndex];
    if (!slot) return;
    slot.name = this.nameInput.value.trim() || slot.name;
    slot.title = this.titleInput.value.trim() || slot.title;
    slot.suitColor = this.suitInput.value;
    slot.accentColor = this.accentInput.value;
    slot.ability.type = this.abilitySelect.value as AbilityType;
    slot.ability.name = this.abilityNameInput.value.trim() || slot.ability.name;
    const lines = this.catchphrasesInput.value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 0) {
      slot.catchphrases = lines;
    }
  }

  private refreshFormAndTabs(): void {
    this.tabsContainer.innerHTML = '';
    this.workingProfiles.forEach((prof, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `roster-tab-btn ${idx === this.selectedIndex ? 'active' : ''}`;
      btn.innerHTML = `
        <img class="roster-tab-avatar" src="${getManagerPortraitSrc(prof)}" alt="" />
        <div>
          <span class="roster-tab-name">${this.escapeHtml(prof.name)}</span>
          <span class="roster-tab-role">${this.escapeHtml(prof.title)}</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.pullCurrentFieldsIntoWorkingSlot();
        this.selectedIndex = idx;
        this.refreshFormAndTabs();
      });
      this.tabsContainer.appendChild(btn);
    });

    const cur = this.workingProfiles[this.selectedIndex];
    this.photoPreview.src = getManagerPortraitSrc(cur);
    this.nameInput.value = cur.name;
    this.titleInput.value = cur.title;
    this.suitInput.value = cur.suitColor;
    this.accentInput.value = cur.accentColor;
    this.abilitySelect.value = cur.ability.type;
    this.abilityNameInput.value = cur.ability.name;
    this.catchphrasesInput.value = cur.catchphrases.join('\n');
  }

  private escapeHtml(str: string): string {
    return str.replace(/[&<>"']/g, (ch) => {
      const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
      return map[ch] || ch;
    });
  }

  public open(profiles: ManagerProfile[], startIndex = 0): void {
    this.workingProfiles = structuredClone(profiles);
    this.selectedIndex = startIndex;
    this.refreshFormAndTabs();
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
  }
}
