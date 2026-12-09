import { gsap } from "gsap";
import { h, icon, onPress } from "./dom";
import { formatNumber, t, tf, tk, type TKey } from "./i18n";
import { MODE_ICON } from "./parts";
import { ASSIST_SHAPES } from "../game/GameController";
import { COLOR_KEYS, COLOR_SET, type ModeId } from "../config/modes";

type DotState = "pending" | "done" | "error";

/**
 * In-game heads-up display: level + lives, animated score, best score, streak, the mode,
 * an optional countdown (Timed), sequence progress and a short guidance line.
 * Kept deliberately compact so the board gets the screen.
 */
export class GameHUD {
  readonly el: HTMLElement;
  readonly slot: HTMLElement;
  private readonly levelEl: HTMLElement;
  private readonly scoreEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly streakEl: HTMLElement;
  private readonly modeEl: HTMLElement;
  private readonly dotsEl: HTMLElement;
  private readonly livesEl: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly progressEl: HTMLElement;
  private readonly timerEl: HTMLElement;
  private readonly timerFill: HTMLElement;
  private readonly timerText: HTMLElement;
  private readonly pops: HTMLElement[] = [];
  private popIndex = 0;
  private readonly shownScore = { v: 0 };
  private statusKey: TKey | null = null;
  private statusTone: "neutral" | "good" | "bad" = "neutral";
  private progress: [number, number] = [0, 0];
  private maxLives = 3;
  private best = 0;
  private mode: ModeId = "classic";
  private lastTimerSec = -1;
  private readonly targetEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly srGrid: HTMLElement;
  private board = 4;
  /** Practice: the direction the player chose. */
  practiceOrder: "forward" | "reverse" | "mirror" = "forward";
  /** Screen-reader / keyboard tile buttons feed taps here. */
  onTile: ((i: number) => void) | null = null;
  /** Colour-blind assist: the colour chip also shows the colour's shape. */
  assist = false;
  /** Text currently shown by the rolling score readout. */
  private scoreText = "0";
  private readonly bloomEl: HTMLElement;

  constructor(onPause: () => void) {
    this.levelEl = h("span", { class: "hud-value" }, "1");
    this.scoreEl = h("span", { class: "hud-score-value" }, "0");
    this.bestEl = h("span", { class: "hud-mini-value" }, "—");
    this.streakEl = h("span", { class: "hud-mini-value" }, "0");
    this.modeEl = h("span", { class: "hud-mode" });
    this.dotsEl = h("div", { class: "hud-dots", "aria-hidden": "true" });
    this.livesEl = h("div", { class: "hud-lives", role: "img" });
    this.statusEl = h("span", {
      class: "hud-status-text",
      role: "status",
      "aria-live": "polite",
    });
    this.progressEl = h("span", { class: "hud-progress" });
    this.timerFill = h("i");
    this.timerText = h("span", { class: "hud-timer-text" });
    this.timerEl = h(
      "div",
      { class: "hud-timer", hidden: true },
      h("span", { class: "hud-timer-track" }, this.timerFill),
      this.timerText,
    );
    const pauseBtn = h(
      "button",
      { class: "icon-btn", type: "button", "data-i18n-label": "pause" },
      icon("pause", 20),
    );
    this.slot = h("div", { class: "grid-slot", "data-slot": "game" });
    // Accessible twin of the WebGL board: real buttons (invisible, never hit-tested by
    // touch) so screen readers and keyboards can play. Taps still go to the canvas.
    this.srGrid = h("div", {
      class: "sr-grid",
      role: "group",
      "data-i18n-label": "board",
    });
    this.slot.appendChild(this.srGrid);
    // Arrow keys move between tiles like on a real board; Enter / Space pick (native buttons).
    this.srGrid.addEventListener("keydown", (e) => this.onGridKey(e));
    this.bloomEl = h("div", { class: "hud-bloom", "aria-hidden": "true" });
    this.targetEl = h("span", { class: "hud-target", hidden: true });
    this.liveEl = h("span", {
      class: "sr-only",
      "aria-live": "polite",
      "aria-atomic": "true",
    });
    const scoreWrap = h(
      "div",
      { class: "hud-score" },
      this.scoreEl,
      h("span", { class: "hud-label", "data-i18n": "score" }),
    );
    for (let i = 0; i < 4; i++) {
      const p = h("span", { class: "score-pop" });
      this.pops.push(p);
      scoreWrap.appendChild(p);
    }

    this.el = h(
      "section",
      { class: "screen hud" },
      h(
        "header",
        { class: "hud-top" },
        h(
          "div",
          { class: "hud-stat" },
          h("span", { class: "hud-label", "data-i18n": "level" }),
          this.levelEl,
          this.livesEl,
        ),
        scoreWrap,
        h("div", { class: "hud-right" }, pauseBtn),
      ),
      h(
        "div",
        { class: "hud-sub" },
        this.modeEl,
        h(
          "span",
          { class: "hud-mini" },
          h("span", { class: "hud-mini-label", "data-i18n": "best" }),
          this.bestEl,
        ),
        h(
          "span",
          { class: "hud-mini" },
          h("span", { class: "hud-mini-label", "data-i18n": "streak" }),
          this.streakEl,
        ),
      ),
      this.timerEl,
      this.dotsEl,
      this.slot,
      h(
        "footer",
        { class: "hud-foot" },
        this.targetEl,
        this.statusEl,
        this.progressEl,
      ),
      this.liveEl,
      this.bloomEl,
    );
    onPress(pauseBtn, onPause);
  }

  /** Prepare for a run of `mode` with `lives` lives and the mode's current best. */
  reset(mode: ModeId, lives: number, best: number): void {
    this.mode = mode;
    this.maxLives = lives;
    this.best = best;
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = 0;
    this.scoreText = "0";
    this.scoreEl.textContent = "0";
    this.levelEl.textContent = "1";
    this.streakEl.textContent = "0";
    this.bestEl.textContent = best ? formatNumber(best) : "—";
    this.bestEl.classList.remove("beaten");
    this.livesEl.replaceChildren(
      ...Array.from({ length: lives }, () => h("i", { class: "on" })),
    );
    this.livesEl.hidden = lives === 1;
    this.livesEl.classList.toggle("infinite", lives === 0);
    if (lives === 0) this.livesEl.replaceChildren(h("b", {}, "∞"));
    this.setColorTarget(null);
    this.renderModeChip();
    this.setDots(0, 0);
    this.setLives(lives);
    this.setStatus(null);
    this.setTimer(null, 1);
  }

  /** Remaining lives as small tiles; the one just lost breaks away. */
  setLives(n: number, animateLoss = false): void {
    if (this.maxLives === 0) {
      this.livesEl.setAttribute("aria-label", t("unlimitedLives"));
      return;
    }
    const pips = Array.from(this.livesEl.children) as HTMLElement[];
    pips.forEach((p, i) => {
      const on = i < n;
      const lost = animateLoss && i === n;
      p.className = on ? "on" : lost ? "lost" : "";
    });
    this.livesEl.setAttribute(
      "aria-label",
      `${t("lives")}: ${n}/${this.maxLives}`,
    );
    this.livesEl.dataset.count = String(n);
  }

  setScoreInstant(score: number): void {
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = score;
    this.scoreText = formatNumber(score);
    this.scoreEl.textContent = this.scoreText;
  }

  /**
   * Rolling score: every digit that changes rolls up (old digit out the top, new digit in
   * from below) on the spring curve; unchanged digits stay still. Tabular numerals keep
   * the width steady, so nothing jitters.
   */
  private rollScore(next: string): void {
    const prev = this.scoreText;
    if (next === prev) return;
    this.scoreText = next;
    const pad = prev.padStart(next.length, " ").slice(-next.length);
    const kids = Array.from(next, (ch, i) => {
      const old = pad[i];
      if (ch === old || !/[0-9]/.test(ch)) return h("span", { class: "d" }, ch);
      return h(
        "span",
        { class: "d roll" },
        h(
          "span",
          { class: "d-col" },
          h("i", {}, old === " " ? "\u2007" : old),
          h("i", {}, ch),
        ),
      );
    });
    this.scoreEl.replaceChildren(...kids);
    this.scoreEl.setAttribute("aria-label", next);
  }

  /** Level up: one soft radial bloom over the whole screen and a pulse on the score. */
  bloom(): void {
    for (const el of [this.bloomEl, this.scoreEl]) {
      el.classList.remove("bloom");
      void el.offsetWidth;
      el.classList.add("bloom");
    }
  }

  /** Mistake: an 80 ms chromatic-aberration pulse on the board (skipped with reduced motion). */
  aberration(): void {
    const root = document.documentElement;
    if (root.classList.contains("reduce-motion")) return;
    root.classList.add("aberr");
    window.setTimeout(() => root.classList.remove("aberr"), 80);
  }

  private onGridKey(e: KeyboardEvent): void {
    const kids = Array.from(this.srGrid.children) as HTMLButtonElement[];
    const i = kids.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    const n = this.board;
    const r = Math.floor(i / n);
    const c = i % n;
    let j = -1;
    if (e.key === "ArrowRight") j = r * n + ((c + 1) % n);
    else if (e.key === "ArrowLeft") j = r * n + ((c + n - 1) % n);
    else if (e.key === "ArrowDown") j = ((r + 1) % n) * n + c;
    else if (e.key === "ArrowUp") j = ((r + n - 1) % n) * n + c;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = kids.length - 1;
    if (j < 0) return;
    e.preventDefault();
    kids[j]?.focus();
  }

  /** Put keyboard focus on the board (first tile) when the player starts using arrows. */
  focusBoard(): boolean {
    const first = this.srGrid.firstElementChild as HTMLButtonElement | null;
    if (!first || this.srGrid.contains(document.activeElement)) return false;
    first.focus();
    return true;
  }

  setLevel(level: number): void {
    this.levelEl.textContent = String(level);
    this.levelEl.classList.remove("bump");
    void this.levelEl.offsetWidth;
    this.levelEl.classList.add("bump");
  }

  setStreak(n: number): void {
    this.streakEl.textContent = String(n);
  }

  setScore(score: number, gained = 0): void {
    gsap.killTweensOf(this.shownScore);
    this.shownScore.v = score;
    this.rollScore(formatNumber(score));
    if (
      this.best > 0 &&
      score > this.best &&
      !this.bestEl.classList.contains("beaten")
    ) {
      this.bestEl.classList.add("beaten");
    }
    if (this.bestEl.classList.contains("beaten"))
      this.bestEl.textContent = formatNumber(score);
    if (gained > 0) {
      const p = this.pops[this.popIndex++ % this.pops.length];
      p.textContent = `+${gained}`;
      p.classList.remove("show");
      void p.offsetWidth;
      p.classList.add("show");
    }
  }

  /** Progress pills for a sequence of `total` tiles with `done` already entered. */
  setDots(total: number, done: number, error = -1): void {
    const el = this.dotsEl;
    el.classList.toggle("dense", total > 12);
    while (el.children.length < total) el.appendChild(h("i", {}));
    while (el.children.length > total) el.lastChild!.remove();
    for (let i = 0; i < total; i++) {
      const state: DotState =
        i === error ? "error" : i < done ? "done" : "pending";
      (el.children[i] as HTMLElement).className = state;
    }
    this.progress = [done, total];
    this.renderProgress();
  }

  private renderProgress(): void {
    const [done, total] = this.progress;
    const show =
      total > 0 &&
      this.statusKey !== null &&
      this.statusKey.startsWith("yourTurn");
    this.progressEl.textContent = show
      ? tf("progressText", { done, left: total - done })
      : "";
  }

  /** Countdown bar (Timed mode). `left` = seconds left, or null to hide. */
  setTimer(left: number | null, ratio: number): boolean {
    if (left === null) {
      // Called every frame: touch the DOM only when something actually changes.
      if (!this.timerEl.hidden) this.timerEl.hidden = true;
      this.lastTimerSec = -1;
      return false;
    }
    if (this.timerEl.hidden) this.timerEl.hidden = false;
    this.timerFill.style.transform = `scaleX(${Math.max(0, Math.min(1, ratio)).toFixed(3)})`;
    const low = left <= 3;
    if (low !== this.timerEl.classList.contains("low"))
      this.timerEl.classList.toggle("low", low);
    const sec = Math.ceil(left);
    const txt = `${left.toFixed(1)} s`;
    if (this.timerText.textContent !== txt) this.timerText.textContent = txt;
    const tick = sec !== this.lastTimerSec && sec <= 3 && sec > 0;
    this.lastTimerSec = sec;
    return tick;
  }

  /** Mode-aware guidance line. */
  setStatus(
    key: TKey | null,
    tone: "neutral" | "good" | "bad" = "neutral",
  ): void {
    if (key === "watch" && this.mode === "visual") key = "watchVisual";
    const order = this.mode === "practice" ? this.practiceOrder : this.mode;
    if (key === "watch" && order === "reverse") key = "watchReverse";
    if (key === "yourTurn" && order === "reverse") key = "yourTurnReverse";
    if (key === "yourTurn" && order === "mirror") key = "yourTurnMirror";
    if (key === "watch" && order === "mirror") key = "watchMirror";
    if (key === "yourTurn" && this.mode === "visual") key = "yourTurnVisual";
    if (key === "watch" && this.mode === "color") key = "watchColor";
    if (key === "yourTurn" && this.mode === "color") key = "yourTurnColor";
    this.statusKey = key;
    this.statusTone = tone;
    this.statusEl.textContent = key ? t(key) : "";
    this.statusEl.dataset.tone = tone;
    this.statusEl.dataset.key = key ?? "";
    this.statusEl.classList.remove("flash");
    void this.statusEl.offsetWidth;
    if (key) this.statusEl.classList.add("flash");
    this.renderProgress();
  }

  /** Colour mode: show which colour has to be entered (null hides it). */
  setColorTarget(idx: number | null): void {
    if (idx === null) {
      this.targetEl.hidden = true;
      return;
    }
    const name = t(`color_${COLOR_KEYS[idx]}` as TKey);
    const hex = `#${COLOR_SET[idx].toString(16).padStart(6, "0")}`;
    this.targetEl.hidden = false;
    this.targetEl.replaceChildren(
      ...[
        h("i", { style: `background:${hex};box-shadow:0 0 12px ${hex}` }),
        this.assist
          ? h(
              "b",
              { class: "hud-target-shape", "aria-hidden": "true" },
              ASSIST_SHAPES[idx],
            )
          : null,
        h("span", {}, tf("onlyColor", { color: name })),
      ].filter((x): x is HTMLElement => x !== null),
    );
    this.announce(tf("onlyColor", { color: name }));
  }

  /** Board size (tiles per side): rebuilds the accessible tile buttons. */
  setBoard(n: number): void {
    this.board = n;
    this.srGrid.style.setProperty("--n", String(n));
    const kids: HTMLElement[] = [];
    for (let i = 0; i < n * n; i++) {
      const b = h("button", {
        type: "button",
        tabindex: "-1",
        "aria-label": tf("tileLabel", {
          r: Math.floor(i / n) + 1,
          c: (i % n) + 1,
        }),
      });
      onPress(b, () => this.onTile?.(i));
      kids.push(b);
    }
    this.srGrid.replaceChildren(...kids);
    this.renderModeChip();
  }

  /** Enable the accessible tile buttons while the player may answer. */
  setInputEnabled(on: boolean): void {
    for (const b of Array.from(this.srGrid.children) as HTMLButtonElement[]) {
      b.tabIndex = on ? 0 : -1;
      b.setAttribute("aria-disabled", String(!on));
    }
  }

  /** Polite screen-reader announcement (e.g. each tile of the sequence while it is shown). */
  announce(text: string): void {
    this.liveEl.textContent = text;
  }

  tileName(i: number): string {
    return tf("tileLabel", {
      r: Math.floor(i / this.board) + 1,
      c: (i % this.board) + 1,
    });
  }

  private renderModeChip(): void {
    const name = tk(
      this.mode === "daily" ? "modeShort_daily" : `mode_${this.mode}`,
    );
    const label =
      this.mode === "grow" || this.mode === "practice"
        ? `${name} · ${this.board}×${this.board}`
        : name;
    this.modeEl.replaceChildren(
      icon(MODE_ICON[this.mode], 14),
      h("span", {}, label),
    );
  }

  /** Re-translate dynamic text after a language switch. */
  refreshLang(): void {
    if (this.statusKey) this.statusEl.textContent = t(this.statusKey);
    this.statusEl.dataset.tone = this.statusTone;
    this.renderModeChip();
    this.setBoard(this.board);
    this.renderProgress();
  }

  enter(): void {
    this.el.classList.add("active");
  }

  leave(): void {
    this.el.classList.remove("active");
  }
}
