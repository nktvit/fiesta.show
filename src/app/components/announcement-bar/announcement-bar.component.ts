import { Component, effect, signal } from '@angular/core';

// A thin, dismissible banner pinned to the very top of every page, above the
// per-page navigation bar. There is no global header slot (each page mounts its
// own `fixed top-0` <app-navbar>), so instead of editing ~40 pages this bar is
// `position: fixed` at the top and styles.css reserves its height — it pads the
// body down and pushes the fixed navbars below it (see `body.has-announcement`).
// Dismissal persists per announcement id, matching the `fiesta:*` localStorage
// convention; bump DISMISS_KEY to re-show a new announcement to everyone.
const DISMISS_KEY = 'fiesta:announcement:4k';

@Component({
  selector: 'app-announcement-bar',
  standalone: true,
  template: `
    @if (visible()) {
      <div
        role="region"
        aria-label="Site announcement"
        class="fixed inset-x-0 top-0 z-[60] flex h-10 items-center justify-center gap-2 px-11 text-white
               bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600
               shadow-[inset_0_-1px_0_0_rgba(0,0,0,0.15)]"
      >
        <span
          class="inline-flex shrink-0 items-center rounded-full bg-white/20 px-1.5 py-px text-[10px] font-extrabold uppercase tracking-wider"
          >4K</span
        >
        <p class="truncate text-xs font-medium sm:text-sm">
          <span class="font-semibold">Now in Ultra HD</span
          ><span class="hidden sm:inline"> — top titles stream in up to 4K, auto-tuned to your connection.</span
          ><span class="sm:hidden"> — movies now in 4K.</span>
        </p>
        <button
          type="button"
          (click)="dismiss()"
          aria-label="Dismiss announcement"
          class="absolute right-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-white/85
                 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-none
                 focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    }
  `,
})
export class AnnouncementBarComponent {
  readonly visible = signal(AnnouncementBarComponent.readVisible());

  constructor() {
    // Let styles.css reserve the bar's height (pad the body, drop the navbars).
    effect(() => {
      if (typeof document !== 'undefined') {
        document.body.classList.toggle('has-announcement', this.visible());
      }
    });
  }

  dismiss(): void {
    this.visible.set(false);
    try {
      window.localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* private mode / SSR — the banner just reappears next visit */
    }
  }

  private static readVisible(): boolean {
    try {
      return window.localStorage.getItem(DISMISS_KEY) !== '1';
    } catch {
      return true;
    }
  }
}
