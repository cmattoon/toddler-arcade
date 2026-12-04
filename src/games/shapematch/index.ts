/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: shape-garden / wooden-sorter-box
 * activity: flexible-color-or-shape-match
 * primary_tags: [B2]
 * secondary_tags: [B1, A1, E4]
 * concept: "Each wooden puzzle block has both a painted color and a carved shape; children can match it by pressing EITHER its colored button column OR its white shape button."
 * child_action: "Press any matching colored button pair (Red, Green, Blue, Yellow) OR the matching white shape button (Square, Circle, Triangle, Diamond, Star, Heart)."
 * complexity_step: "Notice two distinct attributes (color and shape) on the same object and match using either rule without intermediate menus."
 * not_complexity: "No timers, distractors, or error buzzers."
 * feedback: "Matched blocks hop in a sparkling arc into the chosen shape cutout or painted bin, bursting with confetti ribbons, starburst rings, slot glow, and golden progress stars; non-matching slots wiggle gently with a soft wooden knock."
 * real_world_extension: "Sort real wooden blocks or household toys by either color or shape."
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
  SHAPE_BUTTON_LIST,
  SHAPE_BUTTON_META,
  ShapeButton,
  ShapeKind,
} from '../../core/types';

type MatchAction = 'binRed' | 'binGreen' | 'binBlue' | 'binYellow';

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
  shape: ShapeKind;
  isGrand: boolean;
  age: number;
  maxAge: number;
}

const CONFETTI_PALETTE = [
  '#FF5252',
  '#FFD54F',
  '#42A5F5',
  '#66BB6A',
  '#AB47BC',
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
  private currentShapeBtn: ShapeButton = 'X6'; // Heart
  private slideProgress = 0;
  private trailTimer = 0;
  private spawnPopTimer = 0;
  private matchedVia: 'color' | 'shape' = 'color';
  private sortedCount = 0;
  private starShelfPopTimer = 0;

  private shapeWiggle: Record<ShapeButton, number> = {
    X1: 0,
    X2: 0,
    X3: 0,
    X4: 0,
    X5: 0,
    X6: 0,
  };
  private colorWiggle: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };

  /** Celebratory bounce & color-fill timer on whichever shape cutout or bin was just matched! */
  private shapeCelebrate: Record<ShapeButton, { timer: number; fillHex: string }> = {
    X1: { timer: 0, fillHex: '#FFD54F' },
    X2: { timer: 0, fillHex: '#FFD54F' },
    X3: { timer: 0, fillHex: '#FFD54F' },
    X4: { timer: 0, fillHex: '#FFD54F' },
    X5: { timer: 0, fillHex: '#FFD54F' },
    X6: { timer: 0, fillHex: '#FFD54F' },
  };
  private colorCelebrate: Record<MergedColorButton, { timer: number; shape: ShapeKind }> = {
    RED: { timer: 0, shape: 'star' },
    GREEN: { timer: 0, shape: 'star' },
    BLUE: { timer: 0, shape: 'star' },
    YELLOW: { timer: 0, shape: 'star' },
  };

  private sparks: CelebrationSpark[] = [];
  private confetti: ConfettiRibbon[] = [];
  private burstRings: BurstRing[] = [];

  private shapeTargets = new Map<ShapeButton, { x: number; y: number }>();
  private colorTargets = new Map<MergedColorButton, { x: number; y: number }>();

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
      shapesActive: true,
      selectedShape:
        this.slideProgress > 0 && this.matchedVia === 'shape' ? this.currentShapeBtn : null,
    };
  }

  public getFlashingButtons(): CabinetButton[] {
    return [];
  }

  public onPointerDown(x: number, y: number): void {
    if (this.slideProgress > 0) return;

    for (const [sBtn, pt] of this.shapeTargets.entries()) {
      if (Math.hypot(x - pt.x, y - pt.y) <= 46) {
        this.tryShapeInput(sBtn);
        return;
      }
    }

    for (const [col, pt] of this.colorTargets.entries()) {
      if (Math.abs(x - pt.x) <= 52 && Math.abs(y - pt.y) <= 70) {
        this.tryColorInput(col);
        return;
      }
    }
  }

  private spawnNextBlock(): void {
    const prevColIdx = CABINET_COLOR_COLUMNS.indexOf(this.currentColor);
    const prevShapeIdx = SHAPE_BUTTON_LIST.indexOf(this.currentShapeBtn);

    this.currentColor =
      CABINET_COLOR_COLUMNS[(prevColIdx + 1 + Math.floor(Math.random() * 3)) % 4];
    this.currentShapeBtn =
      SHAPE_BUTTON_LIST[(prevShapeIdx + 1 + Math.floor(Math.random() * 5)) % 6];
    this.slideProgress = 0;
    this.spawnPopTimer = 0.28;
  }

  private getActiveBlockPosition(width: number, height: number): { x: number; y: number } {
    const benchY = Math.round(height * 0.82);
    const sorterY = Math.round(benchY * 0.62);
    const startX = Math.round(width * 0.66);
    const startY = Math.round(benchY * 0.22);
    const fallbackTarget = { x: startX, y: sorterY };
    const targetPt =
      this.matchedVia === 'shape'
        ? (this.shapeTargets.get(this.currentShapeBtn) ?? fallbackTarget)
        : (this.colorTargets.get(this.currentColor) ?? fallbackTarget);

    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const arcLift = Math.sin(t * Math.PI) * 62;
    return {
      x: startX + (targetPt.x - startX) * ease,
      y: startY + (targetPt.y - startY) * ease - arcLift,
    };
  }

  private tryShapeInput(sBtn: ShapeButton): void {
    if (sBtn === this.currentShapeBtn) {
      this.matchedVia = 'shape';
      this.beginMatchFlight();
    } else {
      this.shapeWiggle[sBtn] = 0.42;
      this.audio.playGentleWoodKnock();
    }
  }

  private tryColorInput(col: MergedColorButton): void {
    if (col === this.currentColor) {
      this.matchedVia = 'color';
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

    // Immediate musical sparkle when pressing the matching button!
    const shapeIdx = SHAPE_BUTTON_LIST.indexOf(this.currentShapeBtn);
    this.audio.playShapeSparkle(shapeIdx);

    // Launch puff of sparkles from the starting puzzle block position
    const startX = Math.round(this.lastWidth * 0.66);
    const startY = Math.round(this.lastHeight * 0.82 * 0.22);
    const pal = CABINET_COLOR_PALETTE[this.currentColor];
    const shape = SHAPE_BUTTON_META[this.currentShapeBtn].shape;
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
        color: i % 2 === 0 ? pal.face : '#FFD54F',
        shape: i % 2 === 0 ? shape : 'star',
        age: 0,
        maxAge: 0.55,
      });
    }
  }

  /**
   * Fires the full slot-landing celebration when the matched block drops into its slot or bin!
   */
  private triggerLandingCelebration(): void {
    const isGrand = this.sortedCount > 0 && this.sortedCount % 5 === 0;
    this.starShelfPopTimer = isGrand ? 0.9 : 0.5;

    // Musical reward: crisp chime on every match, full celebratory arpeggio + fanfare every 5th match!
    this.audio.playStageComplete(isGrand);
    if (isGrand) {
      this.audio.playStationCelebration();
    }

    const pal = CABINET_COLOR_PALETTE[this.currentColor];
    const shape = SHAPE_BUTTON_META[this.currentShapeBtn].shape;

    let tx = Math.round(this.lastWidth * 0.5);
    let ty = Math.round(this.lastHeight * 0.5);

    if (this.matchedVia === 'shape') {
      const pt = this.shapeTargets.get(this.currentShapeBtn);
      if (pt) {
        tx = pt.x;
        ty = pt.y;
      }
      this.shapeCelebrate[this.currentShapeBtn] = { timer: 0.95, fillHex: pal.face };
    } else {
      const pt = this.colorTargets.get(this.currentColor);
      if (pt) {
        tx = pt.x;
        ty = pt.y - 18;
      }
      this.colorCelebrate[this.currentColor] = { timer: 0.95, shape };
    }

    // 1. Expanding starburst shockwave ring + rising emblem at the matched target!
    this.burstRings.push({
      x: tx,
      y: ty,
      maxRadius: isGrand ? 145 : 108,
      color: pal.face,
      accentColor: '#FFD54F',
      shape,
      isGrand,
      age: 0,
      maxAge: isGrand ? 0.9 : 0.72,
    });

    // 2. Fountain of shape & star sparkles around the slot/bin
    const sparkCount = isGrand ? 22 : 15;
    const sparkColors = [pal.face, pal.light, '#FFD54F', '#FFFFFF'];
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
        shape: i % 3 === 0 ? 'star' : shape,
        age: 0,
        maxAge: 0.78 + Math.random() * 0.3,
      });
    }

    // 3. Cheerful Confetti Ribbons! (Local fountain on every match + full playroom shower every 5th match!)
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

    for (const sBtn of SHAPE_BUTTON_LIST) {
      if (this.shapeWiggle[sBtn] > 0) {
        this.shapeWiggle[sBtn] = Math.max(0, this.shapeWiggle[sBtn] - dt);
      }
      if (this.shapeCelebrate[sBtn].timer > 0) {
        this.shapeCelebrate[sBtn].timer = Math.max(0, this.shapeCelebrate[sBtn].timer - dt);
      }
    }
    for (const col of CABINET_COLOR_COLUMNS) {
      if (this.colorWiggle[col] > 0) {
        this.colorWiggle[col] = Math.max(0, this.colorWiggle[col] - dt);
      }
      if (this.colorCelebrate[col].timer > 0) {
        this.colorCelebrate[col].timer = Math.max(0, this.colorCelebrate[col].timer - dt);
      }
    }

    // Update sparkles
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

    // Update fluttering confetti ribbons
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

    // Update expanding starburst rings
    for (let i = this.burstRings.length - 1; i >= 0; i--) {
      const r = this.burstRings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.burstRings.splice(i, 1);
      }
    }

    // Animate matched block hopping into its slot/bin + trailing sparkles
    if (this.slideProgress > 0) {
      this.slideProgress += dt * 2.45;
      this.trailTimer += dt;
      if (this.trailTimer >= 0.045 && this.slideProgress < 0.95) {
        this.trailTimer = 0;
        const pos = this.getActiveBlockPosition(this.lastWidth, this.lastHeight);
        const pal = CABINET_COLOR_PALETTE[this.currentColor];
        this.sparks.push({
          x: pos.x + (Math.random() - 0.5) * 20,
          y: pos.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 35,
          size: 7 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          color: Math.random() > 0.4 ? '#FFD54F' : pal.face,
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

    // 1. Match by SHAPE (any of the 6 White Shape Buttons X1..X6)
    for (const sBtn of SHAPE_BUTTON_LIST) {
      if (input.justPressedButton(sBtn)) {
        this.tryShapeInput(sBtn);
        return;
      }
    }

    // 2. Match by COLOR (any of the 4 Merged Color Columns: Red, Green, Blue, Yellow)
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
    const benchY = Math.round(height * 0.82);

    // Warm sunlit playroom background & wooden workbench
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

    this.shapeTargets.clear();
    this.colorTargets.clear();

    const sorterY = Math.round(benchY * 0.62);

    // 1. Top-Left 5-Star Celebration Shelf
    this.drawStarProgressShelf(ctx, 18, 14);

    // 2. Left: 2x3 Wooden Shape Sorter Lid (mirrors X1..X6 layout)
    const leftCx = Math.round(width * 0.27);
    ctx.fillStyle = '#EFEBE9';
    ctx.strokeStyle = '#8D6E63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(leftCx - 170, sorterY - 116, 340, 232, 24);
    ctx.fill();
    ctx.stroke();

    for (const sBtn of SHAPE_BUTTON_LIST) {
      const meta = SHAPE_BUTTON_META[sBtn];
      const wig = this.shapeWiggle[sBtn] > 0 ? Math.sin(this.time * 38) * 6 : 0;
      const cel = this.shapeCelebrate[sBtn];
      const isTargetInFlight =
        this.slideProgress > 0 && this.matchedVia === 'shape' && this.currentShapeBtn === sBtn;

      const sx = leftCx + (meta.col - 1) * 102 + wig;
      const sy = sorterY + (meta.row === 0 ? -52 : 52);
      this.shapeTargets.set(sBtn, { x: sx, y: sy });

      const celBounce =
        cel.timer > 0 ? 1 + Math.sin(Math.min(1, (0.95 - cel.timer) * 3.5) * Math.PI) * 0.14 : 1;

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(celBounce, celBounce);

      // Golden celebration halo when targeted or freshly matched!
      if (isTargetInFlight || cel.timer > 0) {
        ctx.save();
        ctx.globalAlpha = isTargetInFlight ? 0.75 : Math.min(1, cel.timer * 1.3);
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, 45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = cel.timer > 0 ? '#FFF8E1' : '#FFFFFF';
      ctx.strokeStyle = cel.timer > 0 ? '#FFB300' : '#BCAAA4';
      ctx.lineWidth = cel.timer > 0 ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 39, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawCabinetShape(ctx, 0, 0, 24, meta.shape, {
        fill: cel.timer > 0 ? cel.fillHex : '#D7CCC8',
        stroke: '#3E2723',
        lineWidth: 3.2,
      });

      ctx.restore();
    }

    // 3. Right: 4 Painted Color Bins (mirrors R, G, B, Y columns)
    const rightStart = Math.round(width * 0.56);
    const spacing = Math.min(124, (width - rightStart - 56) / 3.2);
    CABINET_COLOR_COLUMNS.forEach((col, idx) => {
      const pal = CABINET_COLOR_PALETTE[col];
      const wig = this.colorWiggle[col] > 0 ? Math.sin(this.time * 38) * 6 : 0;
      const cel = this.colorCelebrate[col];
      const isTargetInFlight =
        this.slideProgress > 0 && this.matchedVia === 'color' && this.currentColor === col;

      const bx = rightStart + idx * spacing + wig;
      const by = sorterY + 28;
      this.colorTargets.set(col, { x: bx, y: by });

      const hop = cel.timer > 0 ? -Math.sin(Math.min(1, (0.95 - cel.timer) * 3.2) * Math.PI) * 12 : 0;
      const squish = cel.timer > 0 ? Math.sin(Math.min(1, (0.95 - cel.timer) * 3.2) * Math.PI) * 0.08 : 0;

      ctx.save();
      ctx.translate(bx, by + hop);
      ctx.scale(1 + squish, 1 - squish * 0.6);

      if (isTargetInFlight || cel.timer > 0) {
        ctx.save();
        ctx.globalAlpha = isTargetInFlight ? 0.75 : Math.min(1, cel.timer * 1.3);
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.roundRect(-52, -73, 104, 146, 24);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = pal.face;
      ctx.strokeStyle = pal.dark;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(-46, -67, 92, 134, 20);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = cel.timer > 0 ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-33, -51, 66, 30, 12);
      ctx.fill();

      // Cheerful shape emblem glowing on the front of the bin right after matching!
      if (cel.timer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, cel.timer * 1.4);
        drawCabinetShape(ctx, 0, 22, 22, cel.shape, {
          fill: '#FFFFFF',
          stroke: pal.dark,
          lineWidth: 2.5,
        });
        ctx.restore();
      }

      ctx.restore();
    });

    // 4. Overhead Active Puzzle Block (hops in a sparkling arc into matched shape OR color slot!)
    const pos = this.getActiveBlockPosition(width, height);
    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const spawnBounce =
      this.spawnPopTimer > 0
        ? 0.78 + 0.22 * (1 - this.spawnPopTimer / 0.28) + Math.sin((this.spawnPopTimer / 0.28) * Math.PI) * 0.14
        : 1;
    const flightScale =
      this.slideProgress > 0
        ? (1 + Math.sin(t * Math.PI) * 0.14) * (1 - ease * 0.38)
        : spawnBounce;
    const flightTilt = this.slideProgress > 0 ? Math.sin(t * Math.PI) * 0.18 : 0;
    const hoverBob = Math.sin(this.time * 4) * 4 * (1 - ease);

    const pal = CABINET_COLOR_PALETTE[this.currentColor];
    const shape = SHAPE_BUTTON_META[this.currentShapeBtn].shape;

    ctx.save();
    ctx.translate(pos.x, pos.y + hoverBob);
    ctx.rotate(flightTilt);
    ctx.scale(flightScale, flightScale);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = pal.face;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-56, -56, 112, 112, 22);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    drawCabinetShape(ctx, 0, 0, 35, shape, {
      fill: '#FFFFFF',
      stroke: pal.dark,
      lineWidth: 3.5,
    });
    ctx.restore();

    // 5. Expanding Starburst Rings & Rising Celebration Emblem!
    for (const r of this.burstRings) {
      const p = Math.min(1, r.age / r.maxAge);
      const easeOut = 1 - Math.pow(1 - p, 2.2);
      const alpha = Math.pow(1 - p, 1.25);
      const curR = 24 + (r.maxRadius - 24) * easeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Outer golden dashed starburst ring
      ctx.strokeStyle = r.accentColor;
      ctx.lineWidth = (r.isGrand ? 7 : 5) * (1 - p * 0.5);
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner colored glow ring
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, curR * 0.72, 0, Math.PI * 2);
      ctx.stroke();

      // Rising celebratory golden star / matched shape badge above the slot!
      const riseY = r.y - 24 - easeOut * (r.isGrand ? 95 : 68);
      const badgeScale = 0.8 + Math.sin(Math.min(1, p * 2.2) * Math.PI * 0.5) * 0.45;
      ctx.translate(r.x, riseY);
      ctx.scale(badgeScale, badgeScale);
      drawCabinetShape(ctx, 0, 0, r.isGrand ? 26 : 20, r.isGrand ? 'star' : r.shape, {
        fill: '#FFD54F',
        stroke: '#FFFFFF',
        lineWidth: 3,
      });

      ctx.restore();
    }

    // 6. Shape & Star Sparkles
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

    // 7. Fluttering 3D-Spinning Confetti Ribbons!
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

  private drawStarProgressShelf(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    // Shows 1..5 stars filling up toward every 5-match grand confetti shower!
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

    // Total matched count pill on right side of shelf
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
  title: 'Shape & Color Match',
  subtitle: 'Match blocks by shape OR painted color!',
  accentColor: '#AB47BC',
  developmental: {
    parentCategory: 'Matching & Sorting',
    primaryTags: ['B2'],
    secondaryTags: ['B1', 'A1', 'E4'],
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

    ctx.fillStyle = '#EFEBE9';
    ctx.strokeStyle = '#8D6E63';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(width * 0.08, height * 0.34, width * 0.4, height * 0.44, 12);
    ctx.fill();
    ctx.stroke();

    const coverShapes: ShapeKind[] = ['square', 'circle', 'triangle', 'diamond', 'star', 'heart'];
    coverShapes.forEach((sh, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      drawCabinetShape(
        ctx,
        width * 0.16 + col * width * 0.12,
        height * 0.46 + row * height * 0.2,
        9,
        sh,
        { fill: '#D7CCC8', stroke: '#3E2723', lineWidth: 2 }
      );
    });

    const cols: MergedColorButton[] = ['RED', 'GREEN', 'BLUE', 'YELLOW'];
    cols.forEach((c, idx) => {
      ctx.fillStyle = CABINET_COLOR_PALETTE[c].face;
      ctx.beginPath();
      ctx.roundRect(width * 0.54 + idx * width * 0.1, height * 0.5, width * 0.085, height * 0.3, 6);
      ctx.fill();
    });

    const bob = selected ? Math.sin(timeSec * 5) * 4 : 0;
    const bx = width * 0.72;
    const by = height * 0.26 + bob;
    ctx.fillStyle = '#FFCA28';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(bx - 22, by - 22, 44, 44, 10);
    ctx.fill();
    ctx.stroke();
    drawCabinetShape(ctx, bx, by, 13, 'heart', {
      fill: '#FFFFFF',
      stroke: '#F9A825',
      lineWidth: 2,
    });
  },
  create(context) {
    return new ShapeColorMatchGame(context);
  },
};
