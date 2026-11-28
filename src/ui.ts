export type FoodType = 'carrot' | 'hay' | 'strawberry';

export interface UIHooks {
  start: () => void;
  foodDragStart: (type: FoodType, x: number, y: number) => void;
  foodDragMove: (x: number, y: number) => void;
  foodDragEnd: () => void;
  toggleBow: (on: boolean) => void;
  toggleHat: (on: boolean) => void;
  getMoments: () => Record<string, number>;
}

const MOMENT_COPY: Record<string, { label: string; note: string }> = {
  Sneeze: { label: 'Sneeze', note: 'a tiny sneeze' },
  HeadTilt: { label: 'Head tilt', note: 'a curious tilt' },
  Groom: { label: 'Groom', note: 'a quick wash' },
  Hop: { label: 'Hop', note: 'a happy hop' },
};

const FOOD_ORDER: FoodType[] = ['carrot', 'hay', 'strawberry'];

function qs<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as unknown as T;
}

export class UI {
  private readonly hooks: UIHooks;
  private readonly overlay = qs<HTMLDivElement>('overlay');
  private readonly fill = qs<HTMLSpanElement>('overlay-fill');
  private readonly bar = qs<HTMLDivElement>('overlay-bar');
  private readonly stage = qs<HTMLParagraphElement>('overlay-stage');
  private readonly hud = qs<HTMLDivElement>('hud');
  private readonly menu = qs<HTMLDivElement>('menu-cluster');
  private readonly menuActions = qs<HTMLDivElement>('menu-actions');
  private readonly menuToggle = qs<HTMLButtonElement>('menu-toggle');
  private readonly heartMeter = qs<HTMLDivElement>('heart-meter');
  private readonly heartFill = qs<SVGRectElement>('heart-fill');
  private readonly heartValue = qs<HTMLElement>('heart-value');
  private readonly toast = qs<HTMLDivElement>('toast');
  private readonly tray = qs<HTMLElement>('tray');
  private readonly dressPanel = qs<HTMLElement>('dress-panel');
  private readonly momentsPanel = qs<HTMLElement>('moments-panel');
  private readonly momentsList = qs<HTMLUListElement>('moments-list');
  private readonly momentsEmpty = qs<HTMLParagraphElement>('moments-empty');
  private readonly bowButton = qs<HTMLButtonElement>('toggle-bow');
  private readonly hatButton = qs<HTMLButtonElement>('toggle-hat');
  private readonly foodButtons = new Map<FoodType, HTMLButtonElement>();
  private readonly cooldownNodes = new Map<FoodType, HTMLElement>();
  private started = false;
  private toastTimer = 0;
  private dragType: FoodType | null = null;
  private dragMoved = false;

  constructor(hooks: UIHooks) {
    this.hooks = hooks;

    qs<HTMLButtonElement>('say-hello').addEventListener('click', () => {
      if (this.started) return;
      this.started = true;
      this.hideOverlay();
      this.showHud();
      this.hooks.start();
    });

    for (const type of FOOD_ORDER) {
      const button = document.querySelector<HTMLButtonElement>(`.food-btn[data-food="${type}"]`);
      if (!button) throw new Error(`missing food button ${type}`);
      this.foodButtons.set(type, button);
      const cd = button.querySelector<HTMLElement>(`[data-cd="${type}"]`);
      if (cd) this.cooldownNodes.set(type, cd);
      button.addEventListener('pointerdown', (event) => this.beginFoodDrag(type, event));
      button.addEventListener('click', (event) => {
        if (this.dragMoved) event.preventDefault();
      });
    }

    this.menuToggle.addEventListener('click', () => {
      const open = this.menuActions.classList.contains('hidden');
      if (open) this.closeAllPanels();
      this.setMenu(open);
    });

    qs<HTMLButtonElement>('btn-food').addEventListener('click', () => {
      this.togglePanel('tray');
      this.setMenu(false);
    });
    qs<HTMLButtonElement>('btn-dress').addEventListener('click', () => {
      this.togglePanel('dress');
      this.setMenu(false);
    });
    qs<HTMLButtonElement>('btn-moments').addEventListener('click', () => {
      this.renderMoments(this.hooks.getMoments());
      this.togglePanel('moments');
      this.setMenu(false);
    });

    for (const close of document.querySelectorAll<HTMLButtonElement>('.panel-close')) {
      close.addEventListener('click', () => {
        const id = close.dataset.close;
        if (id) this.closePanel(id);
      });
    }

    this.bowButton.addEventListener('click', () => {
      const on = this.bowButton.getAttribute('aria-pressed') !== 'true';
      this.bowButton.setAttribute('aria-pressed', String(on));
      this.hooks.toggleBow(on);
    });
    this.hatButton.addEventListener('click', () => {
      const on = this.hatButton.getAttribute('aria-pressed') !== 'true';
      this.hatButton.setAttribute('aria-pressed', String(on));
      this.hooks.toggleHat(on);
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.closeAllPanels();
        this.setMenu(false);
      }
    });

    // Clicking the room closes an open panel; keep clicks on UI interactive.
    document.addEventListener('pointerdown', (event) => {
      const target = event.target as HTMLElement;
      if (target.closest('.panel') || target.closest('#menu-cluster') || target.closest('#overlay')) return;
      if (this.dragType) return;
      this.closeAllPanels();
      this.setMenu(false);
    });
  }

  setProgress(value: number, stage: string): void {
    const pct = Math.max(2, Math.min(100, Math.round(value * 100)));
    this.fill.style.width = `${pct}%`;
    this.bar.setAttribute('aria-valuenow', String(pct));
    this.stage.textContent = stage;
  }

  showStart(): void {
    this.overlay.dataset.state = 'start';
  }

  hideOverlay(): void {
    this.overlay.dataset.state = 'hidden';
  }

  showHud(): void {
    this.hud.classList.remove('hidden');
    this.menu.classList.remove('hidden');
  }

  setUI(visible: boolean): void {
    this.hud.classList.toggle('hidden', !visible);
    this.menu.classList.toggle('hidden', !visible);
    if (!visible) this.closeAllPanels();
  }

  setContentment(value: number): void {
    const c = Math.max(0, Math.min(100, value));
    const pct = c / 100;
    const height = 24 * pct;
    this.heartFill.setAttribute('height', String(height));
    this.heartFill.setAttribute('y', String(24 - height));
    this.heartValue.textContent = String(Math.round(c));
    this.heartMeter.setAttribute('aria-valuenow', String(Math.round(c)));
  }

  setMenu(open: boolean): void {
    this.menuActions.classList.toggle('hidden', !open);
    this.menuToggle.setAttribute('aria-expanded', String(open));
  }

  togglePanel(name: 'tray' | 'dress' | 'moments'): void {
    const panel = name === 'tray' ? this.tray : name === 'dress' ? this.dressPanel : this.momentsPanel;
    const willOpen = panel.classList.contains('hidden');
    this.closeAllPanels();
    if (willOpen) panel.classList.remove('hidden');
  }

  closePanel(id: string): void {
    const panel = document.getElementById(id);
    panel?.classList.add('hidden');
  }

  closeAllPanels(): void {
    this.tray.classList.add('hidden');
    this.dressPanel.classList.add('hidden');
    this.momentsPanel.classList.add('hidden');
  }

  isTrayOpen(): boolean {
    return !this.tray.classList.contains('hidden');
  }

  setDressState(bow: boolean, hat: boolean): void {
    this.bowButton.setAttribute('aria-pressed', String(bow));
    this.hatButton.setAttribute('aria-pressed', String(hat));
  }

  setCooldown(type: FoodType, remaining: number): void {
    const button = this.foodButtons.get(type);
    const cd = this.cooldownNodes.get(type);
    const cooling = remaining > 0.05;
    button?.classList.toggle('cooling', cooling);
    button?.setAttribute('aria-disabled', String(cooling));
    if (cd) cd.textContent = cooling ? `${Math.ceil(remaining)}s` : '';
  }

  renderMoments(moments: Record<string, number> = {}): void {
    this.momentsList.innerHTML = '';
    let total = 0;
    for (const name of ['Sneeze', 'HeadTilt', 'Groom', 'Hop']) {
      const count = moments[name] ?? 0;
      total += count;
      if (!count) continue;
      const li = document.createElement('li');
      const copy = MOMENT_COPY[name] ?? { label: name, note: 'a little moment' };
      const label = document.createElement('span');
      const b = document.createElement('b');
      b.textContent = copy.label;
      const em = document.createElement('em');
      em.textContent = copy.note;
      label.append(b, document.createElement('br'), em);
      const badge = document.createElement('span');
      badge.className = 'count';
      badge.textContent = `×${count}`;
      li.append(label, badge);
      this.momentsList.append(li);
    }
    this.momentsEmpty.classList.toggle('hidden', total > 0);
  }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove('show'), 2600);
  }

  private beginFoodDrag(type: FoodType, event: PointerEvent): void {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const button = this.foodButtons.get(type);
    if (!button || button.classList.contains('cooling') || button.getAttribute('aria-disabled') === 'true') return;
    event.preventDefault();
    this.dragType = type;
    this.dragMoved = false;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    button.classList.add('dragging');
    button.setPointerCapture(event.pointerId);
    this.hooks.foodDragStart(type, event.clientX, event.clientY);

    const move = (e: PointerEvent): void => {
      if (!this.dragType) return;
      if (Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY) > 4) this.dragMoved = true;
      this.hooks.foodDragMove(e.clientX, e.clientY);
    };
    const up = (e: PointerEvent): void => {
      if (!this.dragType) return;
      button.classList.remove('dragging');
      this.dragType = null;
      try {
        button.releasePointerCapture(e.pointerId);
      } catch {
        /* capture may already be gone */
      }
      button.removeEventListener('pointermove', move);
      button.removeEventListener('pointerup', up);
      button.removeEventListener('pointercancel', up);
      this.hooks.foodDragEnd();
      if (!this.dragMoved) {
        this.showToast('Drag the snack to the bunny.');
      }
    };
    button.addEventListener('pointermove', move);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
  }

  private dragStartX = 0;
  private dragStartY = 0;
}

export const FOOD_LABELS: Record<FoodType, string> = {
  carrot: 'Carrot',
  hay: 'Hay',
  strawberry: 'Strawberry',
};
