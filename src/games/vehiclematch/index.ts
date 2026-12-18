/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: vehicle-yard
 * activity: color-family-vehicle-sort
 * primary_tags: [B2]
 * secondary_tags: [B3, A1, E4]
 * concept: "A vehicle appears — car, truck, bus, plane, boat, fire truck, and so on — painted red, green, blue, or yellow. The same shape shows up in different colors, so the child sorts the color they see."
 * child_action: "Press the matching colored button (Red, Green, Blue, or Yellow) for the vehicle overhead."
 * complexity_step: "Sort familiar vehicles by color while ignoring the kind of vehicle, including a few white vehicles whose markings carry the color."
 * not_complexity: "No timers, distractors, or error buzzers. Markings stay one hue, so a police car is only blue and an ambulance is only red."
 * feedback: "Matched vehicles hop in a sparkling arc into the painted bin, shrink to a small icon, and stay there so every toy he has sorted is still visible; other bins wiggle gently with a soft wooden knock."
 * real_world_extension: "Sort toy cars, trucks, and planes into red, green, blue, and yellow boxes."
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
import { VEHICLES, VehicleSpec, drawVehicle, vehicleById } from './vehicles';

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
  vehicleW: number;
}

interface BinFace {
  mouthX: number;
  mouthY: number;
  mouthW: number;
  mouthH: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
}

function binFace(binW: number, binH: number): BinFace {
  const mouthH = Math.min(18, Math.max(11, binH * 0.06));
  const mouthW = binW * 0.56;
  const mouthY = -binH / 2 + Math.max(10, binH * 0.04);
  const panelX = -binW / 2 + 12;
  const panelY = mouthY + mouthH + Math.max(8, binH * 0.028);
  const panelW = binW - 24;
  const panelH = binH / 2 - 12 - panelY;
  return {
    mouthX: -mouthW / 2,
    mouthY,
    mouthW,
    mouthH,
    panelX,
    panelY,
    panelW,
    panelH: Math.max(12, panelH),
  };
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

class VehicleMatchGame implements ArcadeGameInstance<MatchAction> {
  private audio: GameContext['audio'];
  private time = 0;
  private lastWidth = 1280;
  private lastHeight = 600;

  private current: VehicleSpec = vehicleById('car-red');
  private collected: Record<MergedColorButton, VehicleSpec[]> = {
    RED: [],
    GREEN: [],
    BLUE: [],
    YELLOW: [],
  };
  private lastIdByColor: Record<MergedColorButton, string> = {
    RED: '',
    GREEN: '',
    BLUE: '',
    YELLOW: '',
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
    vehicleW: 200,
  };

  constructor(context: GameContext) {
    this.audio = context.audio;
    this.spawnNextVehicle();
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

  private pickVehicle(color: MergedColorButton): VehicleSpec {
    const options = VEHICLES.filter((vehicle) => vehicle.color === color);
    const previousId = this.lastIdByColor[color];
    let pool = options.filter((vehicle) => vehicle.id !== previousId);
    if (pool.length === 0) pool = options;
    const differentFamily = pool.filter((vehicle) => vehicle.family !== this.current.family);
    if (differentFamily.length > 0) pool = differentFamily;
    const choice = pool[Math.floor(Math.random() * pool.length)];
    this.lastIdByColor[color] = choice.id;
    return choice;
  }

  private spawnNextVehicle(): void {
    const prevColIdx = CABINET_COLOR_COLUMNS.indexOf(this.current.color);
    const color = CABINET_COLOR_COLUMNS[(prevColIdx + 1 + Math.floor(Math.random() * 3)) % 4];
    this.current = this.pickVehicle(color);
    this.slideProgress = 0;
    this.spawnPopTimer = 0.28;
  }

  private computeLayout(width: number, height: number): PlayfieldLayout {
    const benchY = Math.round(height * 0.82);
    const gap = Math.max(16, Math.min(32, width * 0.02));
    const sidePad = Math.max(24, width * 0.04);
    const binW = Math.min(250, (width - sidePad * 2 - gap * 3) / 4);
    const binH = Math.max(120, Math.min(binW * 1.28, benchY * 0.56));
    const vehicleW = Math.min(340, Math.max(binW, width * 0.22));
    const vehicleH = vehicleW * 0.7;
    const rowW = binW * 4 + gap * 3;
    const rowLeft = (width - rowW) / 2;

    const gapAboveBins = Math.max(24, vehicleH * 0.16);
    const groupH = vehicleH + gapAboveBins + binH;
    const wallTop = 64;
    const wallBottom = benchY - 16;
    const groupTop = wallTop + Math.max(0, (wallBottom - wallTop - groupH) / 2);
    const toyY = groupTop + vehicleH / 2;
    const binCenterY = groupTop + vehicleH + gapAboveBins + binH / 2;

    return {
      benchY,
      gap,
      binW,
      binH,
      rowLeft,
      binCenterY,
      toyX: width / 2,
      toyY,
      vehicleW,
    };
  }

  private getActivePosition(): { x: number; y: number } {
    const startX = this.layout.toyX;
    const startY = this.layout.toyY;
    const targetPt = this.colorTargets.get(this.current.color) ?? { x: startX, y: startY };

    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const arcLift = Math.sin(t * Math.PI) * 62;
    return {
      x: startX + (targetPt.x - startX) * ease,
      y: startY + (targetPt.y - startY) * ease - arcLift,
    };
  }

  private tryColorInput(col: MergedColorButton): void {
    if (col === this.current.color) {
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

    const colorIdx = CABINET_COLOR_COLUMNS.indexOf(this.current.color);
    this.audio.playShapeSparkle(colorIdx);

    const startX = this.layout.toyX;
    const startY = this.layout.toyY;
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
        color: i % 2 === 0 ? this.current.face : '#FFD54F',
        shape: 'star',
        age: 0,
        maxAge: 0.55,
      });
    }
  }

  private triggerLandingCelebration(): void {
    this.collected[this.current.color].push(this.current);

    const isGrand = this.sortedCount > 0 && this.sortedCount % 5 === 0;
    this.starShelfPopTimer = isGrand ? 0.9 : 0.5;

    this.audio.playStageComplete(isGrand);
    if (isGrand) {
      this.audio.playStationCelebration();
    }

    const pal = CABINET_COLOR_PALETTE[this.current.color];
    const pt = this.colorTargets.get(this.current.color);
    const tx = pt?.x ?? Math.round(this.lastWidth * 0.5);
    const ty = (pt?.y ?? Math.round(this.lastHeight * 0.5)) - 18;
    this.colorCelebrate[this.current.color] = 0.95;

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
    const sparkColors = [this.current.face, pal.face, this.current.light, '#FFD54F', '#FFFFFF'];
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
        const pos = this.getActivePosition();
        this.sparks.push({
          x: pos.x + (Math.random() - 0.5) * 20,
          y: pos.y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 45,
          vy: -25 - Math.random() * 35,
          size: 7 + Math.random() * 4,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          color: Math.random() > 0.4 ? '#FFD54F' : this.current.face,
          shape: 'star',
          age: 0,
          maxAge: 0.38,
        });
      }

      if (this.slideProgress >= 1) {
        this.triggerLandingCelebration();
        this.spawnNextVehicle();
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

  private drawParkedVehicles(
    ctx: CanvasRenderingContext2D,
    col: MergedColorButton,
    panelX: number,
    panelY: number,
    panelW: number,
    panelH: number
  ): void {
    const parked = this.collected[col];
    if (parked.length === 0) return;

    const pad = 8;
    const innerW = panelW - pad * 2;
    const innerH = panelH - pad * 2;
    if (innerW < 12 || innerH < 12) return;

    const count = parked.length;
    const gap = Math.max(4, Math.min(8, innerW * 0.03));
    const aspect = 0.72;
    let cols = 1;
    let iconW = 0;
    for (let c = 1; c <= count; c++) {
      const rowsForCols = Math.ceil(count / c);
      const cellW = (innerW - gap * (c - 1)) / c;
      const cellH = (innerH - gap * (rowsForCols - 1)) / rowsForCols;
      const w = Math.min(cellW, cellH / aspect);
      if (w > iconW) {
        iconW = w;
        cols = c;
      }
    }
    iconW = Math.min(iconW, Math.min(72, innerW * 0.42));
    const iconH = iconW * aspect;
    const rows = Math.ceil(count / cols);
    const gridW = cols * iconW + (cols - 1) * gap;
    const gridH = rows * iconH + (rows - 1) * gap;
    const originX = panelX + pad + (innerW - gridW) / 2 + iconW / 2;
    const originY = panelY + pad + (innerH - gridH) / 2 + iconH / 2;
    const celebrate = this.colorCelebrate[col];

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(panelX + 4, panelY + 4, panelW - 8, panelH - 8, 10);
    ctx.clip();

    parked.forEach((spec, i) => {
      const colI = i % cols;
      const rowI = Math.floor(i / cols);
      const isNewest = celebrate > 0 && i === parked.length - 1;
      const pop = isNewest ? 0.35 + 0.65 * Math.sin(Math.min(1, (0.95 - celebrate) / 0.95) * Math.PI * 0.5) : 1;
      ctx.save();
      ctx.translate(originX + colI * (iconW + gap), originY + rowI * (iconH + gap));
      ctx.scale(pop, pop);
      drawVehicle(ctx, spec, iconW * 0.92);
      ctx.restore();
    });

    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    this.layout = this.computeLayout(width, height);
    const { benchY, gap, binW, binH, rowLeft, binCenterY, vehicleW } = this.layout;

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
      const isTargetInFlight = this.slideProgress > 0 && this.current.color === col;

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

      const face = binFace(binW, binH);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.roundRect(face.mouthX, face.mouthY, face.mouthW, face.mouthH, Math.min(10, face.mouthH / 2));
      ctx.fill();
      ctx.fillStyle = pal.light;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.roundRect(
        face.mouthX + 5,
        face.mouthY + 3,
        face.mouthW - 10,
        Math.max(4, face.mouthH * 0.32),
        4
      );
      ctx.fill();
      ctx.globalAlpha = 1;

      const tray = ctx.createLinearGradient(0, face.panelY, 0, face.panelY + face.panelH);
      tray.addColorStop(0, '#F7F6F4');
      tray.addColorStop(1, '#D4D2CE');
      ctx.fillStyle = tray;
      ctx.strokeStyle = 'rgba(62, 39, 35, 0.28)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(face.panelX, face.panelY, face.panelW, face.panelH, 14);
      ctx.fill();
      ctx.stroke();

      this.drawParkedVehicles(ctx, col, face.panelX, face.panelY, face.panelW, face.panelH);

      ctx.restore();
    });

    const pos = this.getActivePosition();
    const t = Math.min(1, this.slideProgress);
    const ease = t * t * (3 - 2 * t);
    const spawnBounce =
      this.spawnPopTimer > 0
        ? 0.78 + 0.22 * (1 - this.spawnPopTimer / 0.28) + Math.sin((this.spawnPopTimer / 0.28) * Math.PI) * 0.14
        : 1;
    const flightScale =
      this.slideProgress > 0 ? (1 + Math.sin(t * Math.PI) * 0.1) * (1 - ease * 0.78) : spawnBounce;
    const flightTilt = this.slideProgress > 0 ? Math.sin(t * Math.PI) * 0.12 : 0;
    const hoverBob = Math.sin(this.time * 4) * 4 * (1 - ease);
    const wheelSpin = this.time * (this.slideProgress > 0 ? 16 : 5);

    ctx.save();
    ctx.translate(pos.x, pos.y + hoverBob);
    ctx.rotate(flightTilt);
    drawVehicle(ctx, this.current, vehicleW * flightScale, wheelSpin);
    ctx.restore();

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

export const vehicleMatchGameDefinition: ArcadeGameDefinition<MatchAction> = {
  id: 'vehicle-match',
  title: 'Vehicle Match',
  subtitle: 'Sort each vehicle by its color!',
  accentColor: '#FDD835',
  developmental: {
    parentCategory: 'Matching & Sorting',
    primaryTags: ['B2'],
    secondaryTags: ['B3', 'A1', 'E4'],
  },
  controls: [
    { action: 'binRed', button: 'RED', label: 'Match Red', icon: 'car' },
    { action: 'binGreen', button: 'GREEN', label: 'Match Green', icon: 'car' },
    { action: 'binBlue', button: 'BLUE', label: 'Match Blue', icon: 'car' },
    { action: 'binYellow', button: 'YELLOW', label: 'Match Yellow', icon: 'car' },
  ],
  renderCover(ctx, width, height, timeSec, selected) {
    ctx.fillStyle = '#FFF8E1';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#A1887F';
    ctx.fillRect(0, height * 0.82, width, height * 0.18);

    const cols: MergedColorButton[] = ['RED', 'GREEN', 'BLUE', 'YELLOW'];
    const gap = width * 0.025;
    const binW = width * 0.18;
    const binH = height * 0.32;
    const rowW = binW * 4 + gap * 3;
    const left = (width - rowW) / 2;
    const top = height * 0.46;
    cols.forEach((c, idx) => {
      ctx.fillStyle = CABINET_COLOR_PALETTE[c].face;
      ctx.beginPath();
      ctx.roundRect(left + idx * (binW + gap), top, binW, binH, 8);
      ctx.fill();
    });

    const bob = selected ? Math.sin(timeSec * 5) * 3 : 0;
    ctx.save();
    ctx.translate(width * 0.5, height * 0.26 + bob);
    drawVehicle(ctx, vehicleById('fire-green'), Math.min(width * 0.46, 120), timeSec * 4);
    ctx.restore();
  },
  create(context) {
    return new VehicleMatchGame(context);
  },
};
