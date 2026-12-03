export interface SnowStormOptions {
  autoStart: boolean;
  excludeMobile: boolean;
  flakesMax: number;
  flakesMaxActive: number;
  animationInterval: number;
  useGPU: boolean;
  className: string | null;
  flakeBottom: number | null;
  followMouse: boolean;
  snowColor: string;
  snowCharacter: string;
  snowStick: boolean;
  targetElement: HTMLElement | string | null;
  useMeltEffect: boolean;
  useTwinkleEffect: boolean;
  usePositionFixed: boolean;
  usePixelPosition: boolean;
  freezeOnBlur: boolean;
  flakeLeftOffset: number;
  flakeRightOffset: number;
  flakeWidth: number;
  flakeHeight: number;
  vMaxX: number;
  vMaxY: number;
  zIndex: number;
}

interface Flake {
  element: HTMLDivElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  type: number;
  active: boolean;
  melting: boolean;
  meltFrame: number;
  twinkleFrame: number;
  fontSize: number;
}

const defaults: SnowStormOptions = {
  autoStart: true,
  excludeMobile: true,
  flakesMax: 128,
  flakesMaxActive: 64,
  animationInterval: 33,
  useGPU: true,
  className: null,
  flakeBottom: null,
  followMouse: true,
  snowColor: "#fff",
  snowCharacter: "•",
  snowStick: true,
  targetElement: null,
  useMeltEffect: true,
  useTwinkleEffect: false,
  usePositionFixed: false,
  usePixelPosition: false,
  freezeOnBlur: true,
  flakeLeftOffset: 0,
  flakeRightOffset: 0,
  flakeWidth: 8,
  flakeHeight: 8,
  vMaxX: 5,
  vMaxY: 4,
  zIndex: 0,
};

export class SnowStorm {
  readonly options: SnowStormOptions;
  readonly flakes: Flake[] = [];

  active = false;
  disabled = false;

  private target!: HTMLElement;
  private width = 0;
  private height = 0;
  private wind = 1;
  private windX = 0;
  private windY = 0;
  private frame = 0;
  private lastFrame = 0;
  private initialized = false;
  private fixed = false;
  private relative = false;

  private readonly maxMeltFrames = 20;
  private readonly events = new AbortController();

  constructor(options: Partial<SnowStormOptions> = {}) {
    this.options = { ...defaults, ...options };

    if (this.options.autoStart) {
      if (document.readyState === "complete") {
        this.start();
      } else {
        window.addEventListener("load", () => this.start(), {
          once: true,
        });
      }
    }
  }

  private random(max: number, min = 0): number {
    return Math.random() * max + min;
  }

  private randomWind(): void {
    this.windX = (Math.random() < 0.5 ? -1 : 1) * this.random(this.options.vMaxX, 0.2);

    this.windY = this.random(this.options.vMaxY, 0.2);

    for (const flake of this.flakes) {
      this.setVelocity(flake);
    }
  }

  private setVelocity(flake: Flake): void {
    const { vMaxX, vMaxY } = this.options;

    flake.vx = this.windX + this.random(vMaxX * 0.12, 0.1);
    flake.vy = this.windY + this.random(vMaxY * 0.12, 0.1);

    if (Math.abs(flake.vx) < 0.2) {
      flake.vx = Math.sign(flake.vx || 1) * 0.2;
    }

    flake.vy = Math.max(0.2, flake.vy);
  }

  randomizeWind(): void {
    this.randomWind();
  }

  private resize(): void {
    const { targetElement, flakeRightOffset } = this.options;

    if (
      targetElement &&
      typeof targetElement !== "string" &&
      targetElement !== document.body &&
      targetElement !== document.documentElement
    ) {
      this.width = targetElement.clientWidth - flakeRightOffset;
      this.height = this.options.flakeBottom ?? targetElement.clientHeight;
    } else {
      this.width = window.innerWidth - 16 - flakeRightOffset;
      this.height = this.options.flakeBottom ?? window.innerHeight;
    }

    this.width = Math.max(1, this.width);
    this.height = Math.max(1, this.height);
  }

  private createFlake(type: number): Flake {
    const o = this.options;
    const element = document.createElement("div");

    element.textContent = o.snowCharacter;
    element.className = o.className ?? "";
    element.setAttribute("aria-hidden", "true");

    Object.assign(element.style, {
      position: this.fixed ? "fixed" : "absolute",
      width: `${o.flakeWidth}px`,
      height: `${o.flakeHeight}px`,
      color: o.snowColor,
      fontFamily: "Arial, Verdana, sans-serif",
      fontWeight: "normal",
      fontSize: `${10 + type * 2}px`,
      lineHeight: `${o.flakeHeight + 2}px`,
      textAlign: "center",
      overflow: "hidden",
      pointerEvents: "none",
      zIndex: String(o.zIndex),
      willChange: "transform",
      transform: o.useGPU ? "translate3d(0,0,0)" : "",
    });

    const flake: Flake = {
      element,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      type,
      active: true,
      melting: false,
      meltFrame: 0,
      twinkleFrame: 0,
      fontSize: 10 + type * 2,
    };

    this.recycle(flake);
    return flake;
  }

  private position(flake: Flake): void {
    const { element } = flake;
    const { flakeWidth, flakeHeight, usePixelPosition } = this.options;

    const x = flake.x - flakeWidth;
    const y = flake.y - flakeHeight;

    if (usePixelPosition || this.relative) {
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
    } else {
      element.style.right = `${100 - (flake.x / this.width) * 100}%`;
      element.style.bottom = `${100 - (flake.y / this.height) * 100}%`;
    }
  }

  private stick(flake: Flake): void {
    const { flakeBottom } = this.options;

    flake.element.style.position = "fixed";
    flake.element.style.top = "auto";
    flake.element.style.bottom = `${flakeBottom ?? 0}px`;
    flake.element.style.left = `${flake.x}px`;
    flake.element.style.right = "auto";
    flake.element.style.transform = "none";
  }

  private recycle(flake: Flake): void {
    const { flakeWidth, flakeHeight } = this.options;

    flake.x = this.random(Math.max(1, this.width - flakeWidth - 20));
    flake.y = -this.random(this.height) - flakeHeight;

    flake.active = true;
    flake.melting = false;
    flake.meltFrame = 0;
    flake.twinkleFrame = 0;

    Object.assign(flake.element.style, {
      position: this.fixed ? "fixed" : "absolute",
      bottom: "auto",
      left: "auto",
      right: "auto",
      display: "block",
      opacity: "1",
      transform: this.options.useGPU ? "translate3d(0,0,0)" : "",
    });

    this.setVelocity(flake);
    this.position(flake);
  }

  private melt(flake: Flake): void {
    if (!this.options.useMeltEffect) {
      this.recycle(flake);
      return;
    }

    if (flake.meltFrame >= this.maxMeltFrames) {
      this.recycle(flake);
      return;
    }

    const progress = flake.meltFrame / this.maxMeltFrames;

    flake.element.style.opacity = String(1 - progress);
    flake.element.style.fontSize = `${flake.fontSize * (1 - progress)}px`;

    flake.element.style.lineHeight = `${
      this.options.flakeHeight + 2 + this.options.flakeHeight * 0.75 * progress
    }px`;

    flake.meltFrame++;
  }

  private move(flake: Flake): void {
    const o = this.options;

    flake.x += flake.vx * this.wind;
    flake.y += flake.vy * (1 + flake.type * 0.2);

    if (flake.x >= this.width) {
      flake.x = 0;
    } else if (flake.x < -o.flakeLeftOffset - o.flakeWidth) {
      flake.x = this.width - o.flakeWidth - 1;
    }

    if (flake.y >= this.height + o.flakeHeight) {
      flake.active = false;

      if (o.snowStick) {
        this.stick(flake);
      } else {
        this.recycle(flake);
      }

      return;
    }

    this.position(flake);

    if (o.useMeltEffect && !flake.melting && flake.type < 3 && Math.random() > 0.998) {
      flake.melting = true;
    }

    if (o.useTwinkleEffect) {
      if (flake.twinkleFrame <= 0) {
        if (Math.random() > 0.97) {
          flake.twinkleFrame = 8;
        }
      } else {
        flake.twinkleFrame--;

        flake.element.style.opacity = flake.twinkleFrame % 2 === 0 ? "0" : "1";
      }
    }
  }

  private animate = (time: number): void => {
    if (!this.active || this.disabled) return;

    if (time - this.lastFrame >= this.options.animationInterval) {
      this.lastFrame = time;

      let active = 0;

      for (const flake of this.flakes) {
        if (flake.active) {
          this.move(flake);

          if (flake.active) active++;
        }

        if (flake.melting) {
          this.melt(flake);
        }
      }

      // Maintain the requested number of falling flakes.
      let inactive = this.options.flakesMaxActive - active;

      if (inactive > 0) {
        for (const flake of this.flakes) {
          if (flake.active || flake.melting) continue;

          this.recycle(flake);

          if (--inactive === 0) break;
        }
      }
    }

    this.frame = requestAnimationFrame(this.animate);
  };

  private mouseMove = (event: MouseEvent): void => {
    if (!this.options.followMouse) return;

    const midpoint = this.width / 2;

    this.wind =
      event.clientX < midpoint
        ? -2 + (event.clientX / midpoint) * 2
        : ((event.clientX - midpoint) / midpoint) * 2;
  };

  private onScroll(): void {
    if (!this.options.snowStick) return;

    for (const flake of this.flakes) {
      if (!flake.active) {
        this.stick(flake);
      }
    }
  }

  private bindEvents(): void {
    const signal = this.events.signal;

    window.addEventListener("resize", () => this.resize(), { signal });
    window.addEventListener("scroll", () => this.onScroll(), { signal });

    if (this.options.followMouse) {
      window.addEventListener("mousemove", this.mouseMove, { signal });
    }

    if (this.options.freezeOnBlur) {
      window.addEventListener("blur", () => this.freeze(), { signal });
      window.addEventListener("focus", () => this.resume(), { signal });
    }
  }

  start(): void {
    if (this.initialized) {
      this.resume();
      return;
    }

    const target = this.options.targetElement;

    this.target =
      typeof target === "string" ? document.getElementById(target)! : (target ?? document.body);

    this.relative = getComputedStyle(this.target).position === "relative";

    this.fixed = this.options.usePositionFixed;

    this.options.usePixelPosition ||=
      this.target !== document.body && this.target !== document.documentElement;

    this.resize();
    this.randomWind();

    const fragment = document.createDocumentFragment();

    for (let i = 0; i < this.options.flakesMax; i++) {
      const flake = this.createFlake(Math.floor(this.random(6)));

      if (i >= this.options.flakesMaxActive) {
        flake.active = false;
      }

      this.flakes.push(flake);
      fragment.appendChild(flake.element);
    }

    this.target.appendChild(fragment);

    this.bindEvents();
    this.initialized = true;
    this.active = true;
    this.disabled = false;

    this.frame = requestAnimationFrame(this.animate);
  }

  stop(): void {
    this.freeze();
    this.events.abort();

    for (const flake of this.flakes) {
      flake.element.remove();
    }

    this.flakes.length = 0;
    this.initialized = false;
    this.active = false;
  }

  freeze(): void {
    this.disabled = true;
    cancelAnimationFrame(this.frame);
  }

  resume(): void {
    if (!this.initialized || !this.disabled) return;

    this.disabled = false;
    this.lastFrame = 0;
    this.frame = requestAnimationFrame(this.animate);
  }

  show(): void {
    for (const flake of this.flakes) {
      flake.element.style.display = "block";
    }
  }

  toggleSnow(): void {
    if (!this.initialized) {
      this.start();
      return;
    }

    this.active = !this.active;

    if (this.active) {
      this.show();
      this.resume();
    } else {
      this.freeze();

      for (const flake of this.flakes) {
        flake.element.style.display = "none";
      }
    }
  }
}

export const snowStorm = new SnowStorm();
