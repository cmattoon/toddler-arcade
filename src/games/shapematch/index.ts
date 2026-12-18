/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: shape-garden / wooden-sorter-box
 * activity: color-family-sort
 * primary_tags: [B2]
 * secondary_tags: [B3, A1, E4]
 * concept: "A painted toy appears in a red, green, blue, or yellow that is not the same chip as its bin. The child sorts it into the matching color family."
 * child_action: "Press the matching colored button (Red, Green, Blue, or Yellow) for the toy overhead."
 * complexity_step: "Match by color family while ignoring shade differences, without an identical copy to compare."
 * not_complexity: "No timers, distractors, or error buzzers. Shades stay inside one hue so orange, purple, teal, and lime never appear."
 * feedback: "Matched toys hop in a sparkling arc into the painted bin, bursting with confetti ribbons, starburst rings, slot glow, and golden progress stars; other bins wiggle gently with a soft wooden knock."
 * real_world_extension: "Sort toys that are different reds, greens, blues, or yellows into four colored boxes."
 */

import { CABINET_COLOR_COLUMNS, CABINET_COLOR_PALETTE, drawCabinetShape } from '../../core/shapes';
import {
  ArcadeGameDefinition,
  ArcadeGameInstance,
  CabinetButton,
  DeckVisualOverride,
  GameContext,
  GameInput,
  MergedColorButton,
  ShapeKind,
} from '../../core/types';

type MatchAction = 'binRed' | 'binGreen' | 'binBlue' | 'binYellow';

interface PaintShade {
  face: string;
  light: string;
  dark: string;
}

/**
 * Shades that still read as one cabinet color.
 * Kept away from the boundaries toddlers mix up:
 * orange (red/yellow), purple (blue/red), teal (blue/green), lime (yellow/green).
 * None of these match the bin's own face color, so the toy is never a copy of the destination.
 */
const COLOR_FAMILY_SHADES: Record<MergedColorButton, PaintShade[]> = {
  RED: [
    { face: '#FF1744', light: '#FF8A80', dark: '#B71C1C' },
    { face: '#D50000', light: '#FF8A80', dark: '#8E0000' },
    { face: '#C62828', light: '#EF9A9A', dark: '#8E0000' },
    { face: '#B71C1C', light: '#E57373', dark: '#7F0000' },
    { face: '#E57373', light: '#FFCDD2', dark: '#C62828' },
  ],
  GREEN: [
    { face: '#00C853', light: '#B9F6CA', dark: '#1B5E20' },
    { face: '#00A152', light: '#A5D6A7', dark: '#1B5E20' },
    { face: '#2E7D32', light: '#81C784', dark: '#1B5E20' },
    { face: '#1B5E20', light: '#66BB6A', dark: '#0D3B12' },
    { face: '#81C784', light: '#C8E6C9', dark: '#2E7D32' },
  ],
  BLUE: [
    { face: '#0D47A1', light: '#64B5F6', dark: '#06224F' },
    { face: '#1565C0', light: '#90CAF9', dark: '#0D47A1' },
    { face: '#1976D2', light: '#90CAF9', dark: '#0D47A1' },
    { face: '#2962FF', light: '#82B1FF', dark: '#0D47A1' },
    { face: '#82B1FF', light: '#E3F2FD', dark: '#1565C0' },
  ],
  YELLOW: [
    { face: '#FFF176', light: '#FFFDE7', dark: '#C6A700' },
    { face: '#FFEE58', light: '#FFF9C4', dark: '#C6A700' },
    { face: '#FFEA00', light: '#FFF59D', dark: '#C6A700' },
    { face: '#FFD600', light: '#FFEE58', dark: '#C6A700' },
  ],
};

interface CelebrationSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  color: string;
  shape: ShapeKind;
  age: number;
  maxAge: number;
}

interface ConfettiRibbon {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vRot: number;
  spinPhase: number;
  spinSpeed: number;
  swaySeed: number;
  color: string;
  age: number;
  maxAge: number;
}

interface BurstRing {
  x: number;
  y: number;
  maxRadius: number;
  color: string;
  accentColor: string;
  isGrand: boolean;
  age: number;
  maxAge: number;
}

interface PlayfieldLayout {
  benchY: number;
  gap: number;
  binW: number;
  binH: number;
  rowLeft: number;
  binCenterY: number;
  toyX: number;
  toyY: number;
  toySize: number;
}

const CONFETTI_PALETTE = [
  '#FF5252',
  '#FFD54F',
  '#42A5F5',
  '#66BB6A',
  '#FF7043',
  '#EC407A',
  '#26C6DA',
];

class ShapeColorMatchGame implements ArcadeGameInstance<MatchAction> {
  private audio: GameContext['audio'];
  private time = 0;
  private lastWidth = 1280;
  private lastHeight = 600;

  private currentColor: MergedColorButton = 'YELLOW';
  private currentShade: PaintShade = COLOR_FAMILY_SHADES.YELLOW[0];
  private lastShadeIndex: Record<MergedColorButton, number> = {
    RED: -1,
    GREEN: -1,
    BLUE: -1,
    YELLOW: -1,
  };

  private slideProgress = 0;
  private trailTimer = 0;
  private spawnPopTimer = 0;
  private sortedCount = 0;
  private starShelfPopTimer = 0;

  private colorWiggle: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };

  private colorCelebrate: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };

  private sparks: CelebrationSpark[] = [];
  private confetti: ConfettiRibbon[] = [];
  private burstRings: BurstRing[] = [];

  private colorTargets = new Map<MergedColorButton, { x: number; y: number }>();
  private layout: PlayfieldLayout = {
    benchY: 492,
    gap: 24,
    binW: 180,
    binH: 220,
    rowLeft: 200,
    binCenterY: 300,
    toyX: 640,
    toyY: 130,
    toySize: 112,
  };

  constructor(context: GameContext) {
    this.audio = context.audio;
    this.spawnNextBlock();
  }

  public getDeckOverride(): DeckVisualOverride {
    return {
      colorMode: 'merged4',
      columnLabels: {
        RED: 'Match Red',
        GREEN: 'Match Green',
        BLUE: 'Match Blue',
        YELLOW: 'Match Yellow',
      },
      shapesActive: false,
    };
  }

  public getFlashingButtons(): CabinetButton[] {
    return [];
  }

  public onPointerDown(x: number, y: number): void {
    if (this.slideProgress > 0) return;

    const halfW = this.layout.binW / 2 + 12;
    const halfH = this.layout.binH / 2 + 12;
    for (const [col, pt] of this.colorTargets.entries()) {
      if (Math.abs(x - pt.x) <= halfW && Math.abs(y - pt.y) <= halfH) {
        this.tryColorInput(col);
        return;
      }
    }
  }

  private pickShade(color: MergedColorButton): PaintShade {
    const options = COLOR_FAMILY_SHADES[color];
    const previous = this.lastShadeIndex[color];
    let index = Math.floor(Math.random() * options.length);
    if (options.length > 1 && index === previous) {
      index = (index + 1 + Math.floor(Math.random() * (options.length - 1))) % options.length;
    }
    this.lastShadeIndex[color] = index;
    return options[index];
  }

  private spawnNextBlock(): void {
    const prevColIdx = CABINET_COLOR_COLUMNS.indexOf(this.currentColor);
    this.currentColor =
      CABINET_COLOR_COLUMNS[(prevColIdx + 1 + Math.floor(Math.random() * 3)) % 4];
    this.currentShade = this.pickShade(this.currentColor);
    this.slideProgress = 0;
    this.spawnPopTimer = 0.28;
  }

  private computeLayout(width: number, height: number): PlayfieldLayout {
    const benchY = Math.round(height * 0.82);
    const gap = Math.max(16, Math.min(32, width * 0.02));
    const sidePad = Math.max(24, width * 0.04);
    const binW = Math.min(250, (width - sidePad * 2 - gap * 3) / 4);
    const binH = Math.max(120, Math.min(binW * 1.28, benchY * 0.56));
    const toySize = Math.min(136, Math.max(92, binW * 0.62));
    const rowW = binW * 4 + gap * 3;
    const rowLeft = (width - rowW) / 2;

    const gapAboveBins = Math.max(28, toySize * 0.38);
    const groupH = toySize + gapAboveBins + binH;
    const wallTop = 64;
    const wallBottom = benchY - 16;
    const groupTop = wallTop + Math.max(0, (wallBottom - wallTop - groupH) / 2);
    const toyY = groupTop + toySize / 2;
    const binCenterY = groupTop + toySize + gapAboveBins + binH / 2;

    return {
      benchY,
      gap,
      binW,
      binH,
      rowLeft,
      binCenterY,
      toyX: width / 2,
      toyY,
      toySize,
    };
  }

  private getActiveBlockPosition(): { x: number; y: number } {
    const startX = this.layout.toyX;
    const startY = this.layout.toyY;
    const targetPt = this.colorTargets.get(this.currentColor) ?? { x: startX, y: startY };

    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const arcLift = Math.sin(t * Math.PI) * 62;
    return {
      x: startX + (targetPt.x - startX) * ease,
      y: startY + (targetPt.y - startY) * ease - arcLift,
    };
  }

  private tryColorInput(col: MergedColorButton): void {
    if (col === this.currentColor) {
      this.beginMatchFlight();
    } else {
      this.colorWiggle[col] = 0.42;
      this.audio.playGentleWoodKnock();
    }
  }

  private beginMatchFlight(): void {
    this.slideProgress = 0.01;
    this.trailTimer = 0;
    this.sortedCount += 1;

    const colorIdx = CABINET_COLOR_COLUMNS.indexOf(this.currentColor);
    this.audio.playShapeSparkle(colorIdx);

    const startX = this.layout.toyX;
    const startY = this.layout.toyY;
    const shade = this.currentShade;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 85 + Math.random() * 90;
      this.sparks.push({
        x: startX,
        y: startY,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 9 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        color: i % 2 === 0 ? shade.face : '#FFD54F',
        shape: 'star',
        age: 0,
        maxAge: 0.55,
      });
    }
  }

  private triggerLandingCelebration(): void {
    const isGrand = this.sortedCount > 0 && this.sortedCount % 5 === 0;
    this.starShelfPopTimer = isGrand ? 0.9 : 0.5;

    this.audio.playStageComplete(isGrand);
    if (isGrand) {
      this.audio.playStationCelebration();
    }

    const pal = CABINET_COLOR_PALETTE[this.currentColor];
    const shade = this.currentShade;
    const pt = this.colorTargets.get(this.currentColor);
    const tx = pt?.x ?? Math.round(this.lastWidth * 0.5);
    const ty = (pt?.y ?? Math.round(this.lastHeight * 0.5)) - 18;
    this.colorCelebrate[this.currentColor] = 0.95;

    this.burstRings.push({
      x: tx,
      y: ty,
      maxRadius: isGrand ? Math.max(150, this.layout.binW) : Math.max(112, this.layout.binW * 0.72),
      color: pal.face,
      accentColor: '#FFD54F',
      isGrand,
      age: 0,
      maxAge: isGrand ? 0.9 : 0.72,
    });

    const sparkCount = isGrand ? 22 : 15;
    const sparkColors = [shade.face, pal.face, shade.light, '#FFD54F', '#FFFFFF'];
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const spd = 135 + Math.random() * 165;
      this.sparks.push({
        x: tx + (Math.random() - 0.5) * 18,
        y: ty + (Math.random() - 0.5) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 115,
        size: 9 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: sparkColors[i % sparkColors.length],
        shape: 'star',
        age: 0,
        maxAge: 0.78 + Math.random() * 0.3,
      });
    }

    const localConfetti = isGrand ? 30 : 20;
    for (let i = 0; i < localConfetti; i++) {
      const spreadAngle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 180 + Math.random() * 230;
      this.confetti.push({
        x: tx + (Math.random() - 0.5) * 32,
        y: ty + (Math.random() - 0.5) * 16,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 60,
        w: 12 + Math.random() * 6,
        h: 7 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        spinPhase: Math.random() * Math.PI * 2,
        spinSpeed: 6 + Math.random() * 6,
        swaySeed: Math.random() * Math.PI * 2,
        color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
        age: 0,
        maxAge: 1.5 + Math.random() * 0.6,
      });
    }

    if (isGrand) {
      for (let i = 0; i < 55; i++) {
        this.confetti.push({
          x: Math.random() * this.lastWidth,
          y: -15 - Math.random() * 120,
          vx: (Math.random() - 0.5) * 120,
          vy: 95 + Math.random() * 125,
          w: 14 + Math.random() * 7,
          h: 8 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          spinPhase: Math.random() * Math.PI * 2,
          spinSpeed: 5 + Math.random() * 6,
          swaySeed: Math.random() * Math.PI * 2,
          color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
          age: 0,
          maxAge: 2.4 + Math.random() * 0.9,
        });
      }
    }
  }

  public update(dt: number, input: GameInput<MatchAction>): void {
    this.time += dt;

    if (this.spawnPopTimer > 0) {
      this.spawnPopTimer = Math.max(0, this.spawnPopTimer - dt);
    }
    if (this.starShelfPopTimer > 0) {
      this.starShelfPopTimer = Math.max(0, this.starShelfPopTimer - dt);
    }

    for (const col of CABINET_COLOR_COLUMNS) {
      if (this.colorWiggle[col] > 0) {
        this.colorWiggle[col] = Math.max(0, this.colorWiggle[col] - dt);
      }
      if (this.colorCelebrate[col] > 0) {
        this.colorCelebrate[col] = Math.max(0, this.colorCelebrate[col] - dt);
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }
      sp.vy += 380 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.rot += sp.vRot * dt;
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vx *= Math.pow(0.28, dt);
      c.vy = Math.min(210, c.vy + 310 * dt);
      c.x += (c.vx + Math.sin(this.time * 5.5 + c.swaySeed) * 38) * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      c.spinPhase += c.spinSpeed * dt;
    }

    for (let i = this.burstRings.length - 1; i >= 0; i--) {
      const r = this.burstRings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.burstRings.splice(i, 1);
      }
    }

    if (this.slideProgress > 0) {
      this.slideProgress += dt * 2.45;
      this.trailTimer += dt;
      if (this.trailTimer >= 0.045 && this.slideProgress < 0.95) {
        this.trailTimer = 0;
        const pos = this.getActiveBlockPosition();
        this.sparks.push({
          x: pos.x + (Math.random() - 0.5) * 20,
          y: pos.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 35,
          size: 7 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          color: Math.random() > 0.4 ? '#FFD54F' : this.currentShade.face,
          shape: 'star',
          age: 0,
          maxAge: 0.38,
        });
      }

      if (this.slideProgress >= 1) {
        this.triggerLandingCelebration();
        this.spawnNextBlock();
      }
      return;
    }

    const acts: MatchAction[] = ['binRed', 'binGreen', 'binBlue', 'binYellow'];
    for (let i = 0; i < acts.length; i++) {
      if (input.justPressed(acts[i])) {
        this.tryColorInput(CABINET_COLOR_COLUMNS[i]);
        return;
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    this.layout = this.computeLayout(width, height);
    const { benchY, gap, binW, binH, rowLeft, binCenterY, toySize } = this.layout;

    const wall = ctx.createLinearGradient(0, 0, 0, benchY);
    wall.addColorStop(0, '#FFFDF7');
    wall.addColorStop(1, '#FFE0B2');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, benchY);

    ctx.fillStyle = '#D7CCC8';
    ctx.fillRect(0, benchY - 8, width, 10);
    const wood = ctx.createLinearGradient(0, benchY, 0, height);
    wood.addColorStop(0, '#BCAAA4');
    wood.addColorStop(1, '#8D6E63');
    ctx.fillStyle = wood;
    ctx.fillRect(0, benchY, width, height - benchY);

    this.colorTargets.clear();
    this.drawStarProgressShelf(ctx, 18, 14);

    CABINET_COLOR_COLUMNS.forEach((col, idx) => {
      const pal = CABINET_COLOR_PALETTE[col];
      const wig = this.colorWiggle[col] > 0 ? Math.sin(this.time * 38) * 7 : 0;
      const celebrate = this.colorCelebrate[col];
      const isTargetInFlight = this.slideProgress > 0 && this.currentColor === col;

      const bx = rowLeft + binW / 2 + idx * (binW + gap) + wig;
      const by = binCenterY;
      this.colorTargets.set(col, { x: bx, y: by });

      const hop = celebrate > 0 ? -Math.sin(Math.min(1, (0.95 - celebrate) * 3.2) * Math.PI) * 14 : 0;
      const squish = celebrate > 0 ? Math.sin(Math.min(1, (0.95 - celebrate) * 3.2) * Math.PI) * 0.06 : 0;
      const radius = Math.min(32, binW * 0.16);

      ctx.save();
      ctx.translate(bx, by + hop);
      ctx.scale(1 + squish, 1 - squish * 0.55);

      if (isTargetInFlight || celebrate > 0) {
        ctx.save();
        ctx.globalAlpha = isTargetInFlight ? 0.8 : Math.min(1, celebrate * 1.3);
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.roundRect(-binW / 2 - 8, -binH / 2 - 8, binW + 16, binH + 16, radius + 6);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = pal.face;
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(-binW / 2, -binH / 2, binW, binH, radius);
      ctx.fill();
      ctx.stroke();

      const gloss = ctx.createLinearGradient(0, -binH / 2, 0, binH / 2);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
      gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0)');
      gloss.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
      ctx.fillStyle = gloss;
      ctx.beginPath();
      ctx.roundRect(-binW / 2, -binH / 2, binW, binH, radius);
      ctx.fill();

      const mouthW = binW * 0.72;
      const mouthH = Math.min(36, binH * 0.16);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.beginPath();
      ctx.roundRect(-mouthW / 2, -binH * 0.28, mouthW, mouthH, Math.min(14, mouthH / 2));
      ctx.fill();
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.roundRect(-mouthW / 2 + 6, -binH * 0.28 + 5, mouthW - 12, Math.max(6, mouthH * 0.28), 6);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.restore();
    });

    const pos = this.getActiveBlockPosition();
    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const spawnBounce =
      this.spawnPopTimer > 0
        ? 0.78 + 0.22 * (1 - this.spawnPopTimer / 0.28) + Math.sin((this.spawnPopTimer / 0.28) * Math.PI) * 0.14
        : 1;
    const flightScale =
      this.slideProgress > 0 ? (1 + Math.sin(t * Math.PI) * 0.14) * (1 - ease * 0.55) : spawnBounce;
    const flightTilt = this.slideProgress > 0 ? Math.sin(t * Math.PI) * 0.18 : 0;
    const hoverBob = Math.sin(this.time * 4) * 4 * (1 - ease);
    this.drawToy(ctx, pos.x, pos.y + hoverBob, toySize * flightScale, flightTilt, this.currentShade);

    for (const r of this.burstRings) {
      const p = Math.min(1, r.age / r.maxAge);
      const easeOut = 1 - Math.pow(1 - p, 2.2);
      const alpha = Math.pow(1 - p, 1.25);
      const curR = 24 + (r.maxRadius - 24) * easeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      ctx.strokeStyle = r.accentColor;
      ctx.lineWidth = (r.isGrand ? 7 : 5) * (1 - p * 0.5);
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      const riseY = r.y - 24 - easeOut * (r.isGrand ? 95 : 68);
      const badgeScale = 0.8 + Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5) * 0.45;
      ctx.translate(r.x, riseY);
      ctx.scale(badgeScale, badgeScale);
      drawCabinetShape(ctx, 0, 0, r.isGrand ? 26 : 20, 'star', {
        fill: '#FFD54F',
        stroke: '#FFFFFF',
        lineWidth: 3,
      });

      ctx.restore();
    }

    for (const sp of this.sparks) {
      const alpha = Math.max(0, 1 - sp.age / sp.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot);
      drawCabinetShape(ctx, 0, 0, sp.size, sp.shape, {
        fill: sp.color,
        stroke: '#FFFFFF',
        lineWidth: 1.8,
      });
      ctx.restore();
    }

    for (const c of this.confetti) {
      const life = 1 - c.age / c.maxAge;
      const alpha = Math.min(1, life * 2.2);
      const flipH = Math.max(0.22, Math.abs(Math.cos(c.spinPhase))) * c.h;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.roundRect(-c.w / 2, -flipH / 2, c.w, flipH, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawToy(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    size: number,
    tilt: number,
    shade: PaintShade
  ): void {
    const half = size / 2;
    const radius = size * 0.2;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    ctx.shadowColor = 'rgba(62, 39, 35, 0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = shade.face;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(4, size * 0.045);
    ctx.beginPath();
    ctx.roundRect(-half, -half, size, size, radius);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.strokeStyle = shade.dark;
    ctx.globalAlpha = 0.38;
    ctx.lineWidth = Math.max(4, size * 0.05);
    const inset = size * 0.08;
    ctx.beginPath();
    ctx.roundRect(-half + inset, -half + inset, size - inset * 2, size - inset * 2, radius * 0.75);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = shade.light;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(-size * 0.12, -size * 0.16, size * 0.2, size * 0.12, -0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawStarProgressShelf(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const litStars =
      this.sortedCount === 0
        ? 0
        : this.sortedCount % 5 === 0 && this.starShelfPopTimer > 0
          ? 5
          : this.sortedCount % 5;

    const shelfScale =
      this.starShelfPopTimer > 0
        ? 1 + Math.sin(Math.min(1, this.starShelfPopTimer * 2) * Math.PI) * 0.08
        : 1;

    const w = 198;
    const h = 42;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(shelfScale, shelfScale);
    ctx.translate(-w / 2, -h / 2);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = litStars === 5 ? '#FFB300' : '#D7CCC8';
    ctx.lineWidth = litStars === 5 ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 21);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 5; i++) {
      const sx = 24 + i * 28;
      const sy = h / 2;
      const isLit = i < litStars;
      const isNewest = isLit && i === litStars - 1 && this.starShelfPopTimer > 0;
      const r = isNewest ? 12.5 : 10.5;

      drawCabinetShape(ctx, sx, sy, r, 'star', {
        fill: isLit ? '#FFD54F' : '#ECEFF1',
        stroke: isLit ? '#F57F17' : '#B0BEC5',
        lineWidth: 1.8,
      });
    }

    ctx.fillStyle = '#5D4037';
    ctx.font = '900 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.sortedCount}`, w - 21, h / 2 + 0.5);

    ctx.restore();
  }

  public destroy(): void {
    this.audio.stopAllLoops();
  }
}

export const shapeColorMatchGameDefinition: ArcadeGameDefinition<MatchAction> = {
  id: 'shape-match',
  title: 'Color Match',
  subtitle: 'Sort each toy into its color!',
  accentColor: '#EF5350',
  developmental: {
    parentCategory: 'Matching & Sorting',
    primaryTags: ['B2'],
    secondaryTags: ['B3', 'A1', 'E4'],
  },
  controls: [
    { action: 'binRed', button: 'RED', label: 'Match Red', icon: 'block' },
    { action: 'binGreen', button: 'GREEN', label: 'Match Green', icon: 'block' },
    { action: 'binBlue', button: 'BLUE', label: 'Match Blue', icon: 'block' },
    { action: 'binYellow', button: 'YELLOW', label: 'Match Yellow', icon: 'block' },
  ],
  renderCover(ctx, width, height, timeSec, selected) {
    ctx.fillStyle = '#FFF8E1';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(0, height * 0.82, width, height * 0.18);

    const cols: MergedColorButton[] = ['RED', 'GREEN', 'BLUE', 'YELLOW'];
    const gap = width * 0.025;
    const binW = width * 0.18;
    const binH = height * 0.34;
    const rowW = binW * 4 + gap * 3;
    const left = (width - rowW) / 2;
    const top = height * 0.42;
    cols.forEach((c, idx) => {
      ctx.fillStyle = CABINET_COLOR_PALETTE[c].face;
      ctx.beginPath();
      ctx.roundRect(left + idx * (binW + gap), top, binW, binH, 8);
      ctx.fill();
    });

    const bob = selected ? Math.sin(timeSec * 5) * 3 : 0;
    const bx = width * 0.5;
    const by = height * 0.24 + bob;
    ctx.fillStyle = '#C62828';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx - 16, by - 16, 32, 32, 8);
    ctx.fill();
    ctx.stroke();
  },
  create(context) {
    return new ShapeColorMatchGame(context);
  },
};
