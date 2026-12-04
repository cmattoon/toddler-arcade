/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: cliffside-color-garages
 * activity: timed-color-car-to-garage-match
 * primary_tags: [B1, C3]
 * secondary_tags: [A1, E4]
 * concept:
 *   - A brightly painted car (Red, Green, Blue, or Yellow) slowly cruises left-to-right past 4 matching colored garages toward a cartoon cliff at the far right.
 *   - Pressing the matching colored button in time zooms the car into its matching garage with celebration confetti & sparkles; waiting until the cliff sends it tumbling off with a silly brass "womp womp"!
 * child_action: "Watch the colored car drive across the road and press the matching colored garage button (Red, Green, Blue, or Yellow) before it reaches the cliff!"
 * complexity_step: "Combine 1-to-1 color matching with gentle spatial anticipation (before the car reaches the end of the road)."
 * not_complexity: "No game-over screens, lost lives, or score penalties—missing simply plays a funny cartoon cliff tumble and 'womp womp' before the next car arrives."
 * feedback: "Matching opens the garage door, revs the engine, zooms the car inside, and erupts with confetti & starbursts; missing tumbles off the cliff with a splash and brass 'womp womp'."
 * real_world_extension: "Roll toy cars into colored shoebox or block 'garages' that match each car's paint color."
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

type GarageAction = 'garageRed' | 'garageGreen' | 'garageBlue' | 'garageYellow';

type CarSilhouette = 'coupe' | 'buggy' | 'pickup' | 'van';

type CarPhase = 'driving' | 'zooming' | 'cliffFall' | 'respawnPause';

interface PuffParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  age: number;
  maxAge: number;
}

interface SparkParticle {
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

interface ConfettiPiece {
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

interface CelebrationRing {
  x: number;
  y: number;
  maxR: number;
  color: string;
  isGrand: boolean;
  age: number;
  maxAge: number;
}

interface SplashDroplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  maxAge: number;
}

const CAR_STYLES: CarSilhouette[] = ['coupe', 'buggy', 'pickup', 'van'];

const CONFETTI_COLORS = [
  '#FF5252',
  '#FFD54F',
  '#42A5F5',
  '#66BB6A',
  '#AB47BC',
  '#FF7043',
  '#EC407A',
  '#26C6DA',
];

class ColorGarageMatchGame implements ArcadeGameInstance<GarageAction> {
  private audio: GameContext['audio'];
  private time = 0;
  private lastWidth = 1280;
  private lastHeight = 600;

  // Active car state
  private carColor: MergedColorButton = 'RED';
  private carStyle: CarSilhouette = 'coupe';
  private phase: CarPhase = 'driving';
  private carX = -70;
  private carY = 420;
  private carVx = 0;
  private carVy = 0;
  private carRot = 0;
  private carScale = 1;
  private wheelAngle = 0;
  private exhaustTimer = 0;

  // Zoom-into-garage interpolation state
  private zoomProgress = 0;
  private zoomStartX = 0;
  private zoomStartY = 0;
  private pauseTimer = 0;

  // Cliff fall state
  private splashedInWater = false;
  private wompBubbleTimer = 0;
  private wompBubbleX = 0;
  private wompBubbleY = 0;

  // Garage animations (door open 0..1, wrong-match wiggle, celebration bounce)
  private doorOpen: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };
  private garageWiggle: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };
  private garageCelebrate: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };

  // Progress & particles
  private parkedCount = 0;
  private starShelfPop = 0;
  private puffs: PuffParticle[] = [];
  private sparks: SparkParticle[] = [];
  private confetti: ConfettiPiece[] = [];
  private rings: CelebrationRing[] = [];
  private droplets: SplashDroplet[] = [];

  private garageCenters = new Map<MergedColorButton, { x: number; bayY: number; roofY: number }>();

  constructor(context: GameContext) {
    this.audio = context.audio;
    this.spawnNextCar(true);
  }

  public getDeckOverride(): DeckVisualOverride {
    return {
      colorMode: 'merged4',
      columnLabels: {
        RED: 'Red Garage',
        GREEN: 'Green Garage',
        BLUE: 'Blue Garage',
        YELLOW: 'Yellow Garage',
      },
      shapesActive: false,
      selectedShape: null,
    };
  }

  public getFlashingButtons(): CabinetButton[] {
    // Gently flash the matching garage's button when the car nears the cliff!
    const cliffX = this.getLayout(this.lastWidth, this.lastHeight).cliffEdgeX;
    if (this.phase === 'driving' && this.carX > cliffX - 210) {
      return [this.carColor];
    }
    return [];
  }

  private getLayout(width: number, height: number) {
    const cliffEdgeX = Math.round(width * 0.84);
    const roadTopY = Math.round(height * 0.69);
    const roadBottomY = Math.round(height * 0.86);
    const roadDriveY = Math.round((roadTopY + roadBottomY) * 0.52);
    const waterTopY = Math.round(height * 0.89);

    const garageStartX = Math.round(width * 0.17);
    const garageEndX = Math.round(width * 0.69);
    const garageSpacing = (garageEndX - garageStartX) / 3;
    const garageBaseY = roadTopY + 2;

    return {
      cliffEdgeX,
      roadTopY,
      roadBottomY,
      roadDriveY,
      waterTopY,
      garageStartX,
      garageSpacing,
      garageBaseY,
    };
  }

  public onPointerDown(x: number, y: number, width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    if (this.phase !== 'driving') return;

    // Tapping any of the 4 garages attempts to match that garage!
    for (const [col, g] of this.garageCenters.entries()) {
      if (Math.abs(x - g.x) <= 68 && y >= g.roofY - 24 && y <= g.bayY + 46) {
        this.tryGarageMatch(col);
        return;
      }
    }

    // Tapping the driving car itself honks its horn cheerfully
    if (Math.abs(x - this.carX) <= 66 && Math.abs(y - this.carY) <= 48) {
      this.audio.playCarHorn(1.05);
      this.emitExhaustPuff(true);
    }
  }

  private spawnNextCar(first = false): void {
    const prevIdx = CABINET_COLOR_COLUMNS.indexOf(this.carColor);
    const nextColorIdx = first
      ? 0 // Start with a classic bright RED car!
      : (prevIdx + 1 + Math.floor(Math.random() * 3)) % 4;

    this.carColor = CABINET_COLOR_COLUMNS[nextColorIdx];
    this.carStyle = CAR_STYLES[Math.floor(Math.random() * CAR_STYLES.length)];

    const { roadDriveY } = this.getLayout(this.lastWidth, this.lastHeight);
    this.phase = 'driving';
    this.carX = -68;
    this.carY = roadDriveY;
    this.carVx = 0;
    this.carVy = 0;
    this.carRot = 0;
    this.carScale = 1;
    this.zoomProgress = 0;
    this.splashedInWater = false;

    if (!first) {
      this.audio.playCarHorn(0.95 + nextColorIdx * 0.08);
    }
  }

  private tryGarageMatch(chosenColor: MergedColorButton): void {
    if (this.phase !== 'driving') return;

    if (chosenColor === this.carColor) {
      // Matched in time! Open garage door & zoom the car right inside!
      this.phase = 'zooming';
      this.zoomProgress = 0;
      this.zoomStartX = this.carX;
      this.zoomStartY = this.carY;
      this.audio.playGarageZoomIn();

      // Burst turbo exhaust rings behind the car as it takes off!
      for (let i = 0; i < 6; i++) {
        this.puffs.push({
          x: this.carX - 44 - i * 6,
          y: this.carY - 10 + (Math.random() - 0.5) * 12,
          vx: -90 - Math.random() * 80,
          vy: -20 + (Math.random() - 0.5) * 40,
          r: 10 + Math.random() * 7,
          color: 'rgba(255, 255, 255, 0.88)',
          age: 0,
          maxAge: 0.48,
        });
      }
    } else {
      // Friendly gentle door wiggle on wrong-colored garage (car keeps cruising calmly)
      this.garageWiggle[chosenColor] = 0.42;
      this.audio.playGentleWoodKnock();
    }
  }

  private completeGaragePark(): void {
    this.parkedCount += 1;
    const isGrand = this.parkedCount % 5 === 0;
    this.starShelfPop = isGrand ? 0.9 : 0.55;
    this.garageCelebrate[this.carColor] = 1.05;

    this.audio.playStageComplete(isGrand);
    if (isGrand) {
      this.audio.playStationCelebration();
    }

    const pal = CABINET_COLOR_PALETTE[this.carColor];
    const g = this.garageCenters.get(this.carColor);
    const gx = g ? g.x : this.carX;
    const gy = g ? g.bayY - 26 : this.carY - 30;

    // 1. Expanding starburst shockwave ring
    this.rings.push({
      x: gx,
      y: gy,
      maxR: isGrand ? 150 : 112,
      color: pal.face,
      isGrand,
      age: 0,
      maxAge: isGrand ? 0.92 : 0.74,
    });

    // 2. Fountain of colorful stars & shapes
    const sparkShapes: ShapeKind[] = ['star', 'heart', 'diamond', 'circle'];
    const sparkCount = isGrand ? 22 : 15;
    for (let i = 0; i < sparkCount; i++) {
      const a = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = 130 + Math.random() * 170;
      this.sparks.push({
        x: gx + (Math.random() - 0.5) * 24,
        y: gy + (Math.random() - 0.5) * 18,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 120,
        size: 9 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: i % 2 === 0 ? '#FFD54F' : pal.face,
        shape: sparkShapes[i % sparkShapes.length],
        age: 0,
        maxAge: 0.8 + Math.random() * 0.3,
      });
    }

    // 3. Fluttering 3D-spinning confetti ribbons!
    const confettiCount = isGrand ? 32 : 22;
    for (let i = 0; i < confettiCount; i++) {
      const ang = -Math.PI / 2 + (Math.random() - 0.5) * 1.85;
      const spd = 185 + Math.random() * 230;
      this.confetti.push({
        x: gx + (Math.random() - 0.5) * 36,
        y: gy - 12,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        w: 12 + Math.random() * 6,
        h: 7 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 8,
        spinPhase: Math.random() * Math.PI * 2,
        spinSpeed: 6 + Math.random() * 6,
        swaySeed: Math.random() * Math.PI * 2,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        age: 0,
        maxAge: 1.55 + Math.random() * 0.6,
      });
    }

    if (isGrand) {
      for (let i = 0; i < 55; i++) {
        this.confetti.push({
          x: Math.random() * this.lastWidth,
          y: -15 - Math.random() * 120,
          vx: (Math.random() - 0.5) * 120,
          vy: 95 + Math.random() * 130,
          w: 14 + Math.random() * 7,
          h: 8 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 6,
          spinPhase: Math.random() * Math.PI * 2,
          spinSpeed: 5 + Math.random() * 6,
          swaySeed: Math.random() * Math.PI * 2,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          age: 0,
          maxAge: 2.4 + Math.random() * 0.8,
        });
      }
    }

    this.phase = 'respawnPause';
    this.pauseTimer = 0.62;
  }

  private triggerCliffFall(cliffEdgeX: number): void {
    this.phase = 'cliffFall';
    this.carVx = Math.max(155, this.lastWidth * 0.13);
    this.carVy = -45; // Tiny comical cartoon hop off the lip of the cliff!
    this.splashedInWater = false;
    this.wompBubbleTimer = 1.65;
    this.wompBubbleX = Math.min(this.lastWidth - 88, cliffEdgeX + 86);
    this.wompBubbleY = this.carY - 36;

    this.audio.playWompWomp();

    // Puff of tan cliff dust right at the ledge
    for (let i = 0; i < 9; i++) {
      this.puffs.push({
        x: cliffEdgeX + (Math.random() - 0.5) * 18,
        y: this.carY + (Math.random() - 0.5) * 10,
        vx: -40 + Math.random() * 85,
        vy: -35 - Math.random() * 55,
        r: 9 + Math.random() * 8,
        color: 'rgba(215, 204, 200, 0.85)',
        age: 0,
        maxAge: 0.65 + Math.random() * 0.25,
      });
    }
  }

  private emitExhaustPuff(big = false): void {
    this.puffs.push({
      x: this.carX - 46,
      y: this.carY - 9,
      vx: -35 - Math.random() * 25,
      vy: -18 - Math.random() * 18,
      r: big ? 10 : 6.5,
      color: 'rgba(245, 248, 250, 0.72)',
      age: 0,
      maxAge: 0.55,
    });
  }

  public update(dt: number, input: GameInput<GarageAction>): void {
    this.time += dt;
    const layout = this.getLayout(this.lastWidth, this.lastHeight);

    // Ensure garage centers exist even before first render
    CABINET_COLOR_COLUMNS.forEach((col, idx) => {
      const gx = layout.garageStartX + idx * layout.garageSpacing;
      this.garageCenters.set(col, {
        x: gx,
        bayY: layout.garageBaseY - 4,
        roofY: layout.garageBaseY - 122,
      });
    });

    if (this.starShelfPop > 0) {
      this.starShelfPop = Math.max(0, this.starShelfPop - dt);
    }
    if (this.wompBubbleTimer > 0) {
      this.wompBubbleTimer = Math.max(0, this.wompBubbleTimer - dt);
    }

    // Update garage doors, wiggles & celebration bounces
    for (const col of CABINET_COLOR_COLUMNS) {
      if (this.garageWiggle[col] > 0) {
        this.garageWiggle[col] = Math.max(0, this.garageWiggle[col] - dt);
      }
      if (this.garageCelebrate[col] > 0) {
        this.garageCelebrate[col] = Math.max(0, this.garageCelebrate[col] - dt);
      }

      const wantOpen =
        (this.phase === 'zooming' && this.carColor === col) ||
        (this.garageCelebrate[col] > 0.35 && this.carColor === col)
          ? 1
          : 0;
      this.doorOpen[col] += (wantOpen - this.doorOpen[col]) * Math.min(1, dt * 11);
    }

    // Phase state machine
    if (this.phase === 'driving') {
      this.carY = layout.roadDriveY;

      // 1. Check 4 Colored Garage Buttons (RED, GREEN, BLUE, YELLOW)
      const actions: Array<{ act: GarageAction; col: MergedColorButton }> = [
        { act: 'garageRed', col: 'RED' },
        { act: 'garageGreen', col: 'GREEN' },
        { act: 'garageBlue', col: 'BLUE' },
        { act: 'garageYellow', col: 'YELLOW' },
      ];
      for (const item of actions) {
        if (input.justPressed(item.act)) {
          this.tryGarageMatch(item.col);
          break;
        }
      }

      // Friendly horn beep if pressing OK or nudging UP
      if (input.justPressedButton('OK') || input.dirJustPressed.UP) {
        this.audio.playCarHorn(1.05);
        this.emitExhaustPuff(true);
      }

      if (this.phase === 'driving') {
        // Calm, unhurried cruise (~10 seconds across screen); nudging stick RIGHT speeds up slightly!
        const baseCruiseSpeed = (layout.cliffEdgeX + 68) / 9.8;
        const nudgeFactor = input.axisX > 0.25 ? 1 + input.axisX * 0.95 : 1;
        const speed = baseCruiseSpeed * nudgeFactor;

        this.carX += speed * dt;
        this.wheelAngle += (speed / 18) * dt;

        this.exhaustTimer -= dt;
        if (this.exhaustTimer <= 0) {
          this.exhaustTimer = 0.34;
          this.emitExhaustPuff(false);
        }

        // Did the car reach the cliff edge at the far right without matching?
        if (this.carX >= layout.cliffEdgeX) {
          this.triggerCliffFall(layout.cliffEdgeX);
        }
      }
    } else if (this.phase === 'zooming') {
      this.zoomProgress += dt * 2.15;
      const t = Math.min(1, this.zoomProgress);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      const g = this.garageCenters.get(this.carColor);
      const targetX = g ? g.x : this.zoomStartX;
      const targetY = g ? g.bayY - 6 : layout.garageBaseY - 10;

      // Smooth quadratic curve from road up into the matching garage bay
      const ctrlX = this.zoomStartX + (targetX - this.zoomStartX) * 0.65;
      const ctrlY = Math.max(targetY, this.zoomStartY - 18);
      const omt = 1 - ease;
      const nextX = omt * omt * this.zoomStartX + 2 * omt * ease * ctrlX + ease * ease * targetX;
      const nextY = omt * omt * this.zoomStartY + 2 * omt * ease * ctrlY + ease * ease * targetY;

      const dx = nextX - this.carX;
      const dy = nextY - this.carY;
      if (Math.hypot(dx, dy) > 0.5) {
        this.carRot = Math.max(-0.45, Math.min(0.25, dy * 0.025));
      }

      this.carX = nextX;
      this.carY = nextY;
      this.carScale = 1 - ease * 0.34;
      this.wheelAngle += 22 * dt;

      if (Math.random() < 0.55) {
        this.puffs.push({
          x: this.carX - 30 * this.carScale,
          y: this.carY - 6,
          vx: (Math.random() - 0.5) * 40,
          vy: 15 + Math.random() * 25,
          r: 6 + Math.random() * 5,
          color: 'rgba(255, 255, 255, 0.78)',
          age: 0,
          maxAge: 0.32,
        });
      }

      if (this.zoomProgress >= 1) {
        this.completeGaragePark();
      }
    } else if (this.phase === 'cliffFall') {
      // Cartoon gravity tumble off the right-hand cliff!
      this.carVy += 690 * dt;
      this.carX += this.carVx * dt;
      this.carY += this.carVy * dt;
      this.carVx *= Math.pow(0.55, dt);
      this.carRot = Math.min(1.35, this.carRot + 2.35 * dt);
      this.wheelAngle += 16 * dt;

      if (!this.splashedInWater && this.carY >= layout.waterTopY + 12) {
        this.splashedInWater = true;
        // Big comical water splash droplets!
        for (let i = 0; i < 16; i++) {
          const ang = -Math.PI * (0.15 + 0.7 * (i / 15));
          const spd = 110 + Math.random() * 165;
          this.droplets.push({
            x: Math.min(this.lastWidth - 22, this.carX),
            y: layout.waterTopY + 6,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 45,
            r: 5 + Math.random() * 5,
            age: 0,
            maxAge: 0.7 + Math.random() * 0.25,
          });
        }
      }

      if (this.wompBubbleTimer <= 0 && this.carY > this.lastHeight + 90) {
        this.spawnNextCar(false);
      }
    } else if (this.phase === 'respawnPause') {
      this.pauseTimer -= dt;
      if (this.pauseTimer <= 0) {
        this.spawnNextCar(false);
      }
    }

    // Update particle systems
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.puffs.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 16 * dt;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.maxAge) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy += 380 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.vRot * dt;
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.vx *= Math.pow(0.28, dt);
      c.vy = Math.min(215, c.vy + 310 * dt);
      c.x += (c.vx + Math.sin(this.time * 5.5 + c.swaySeed) * 38) * dt;
      c.y += c.vy * dt;
      c.rot += c.vRot * dt;
      c.spinPhase += c.spinSpeed * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.rings.splice(i, 1);
      }
    }

    for (let i = this.droplets.length - 1; i >= 0; i--) {
      const d = this.droplets[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.droplets.splice(i, 1);
        continue;
      }
      d.vy += 460 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    const layout = this.getLayout(width, height);
    const {
      cliffEdgeX,
      roadTopY,
      roadBottomY,
      waterTopY,
      garageStartX,
      garageSpacing,
      garageBaseY,
    } = layout;

    // 1. Sunny Coastal Sky & Clouds
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#64B5F6');
    sky.addColorStop(0.55, '#E1F5FE');
    sky.addColorStop(1, '#FFF9C4');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    this.drawCloud(ctx, ((width * 0.18 + this.time * 9) % (width + 180)) - 90, height * 0.15, 0.9);
    this.drawCloud(ctx, ((width * 0.68 + this.time * 6) % (width + 180)) - 90, height * 0.12, 0.78);

    // Distant rolling hills (tapering down before the cliff)
    ctx.fillStyle = '#AED581';
    ctx.beginPath();
    ctx.moveTo(0, roadTopY);
    ctx.quadraticCurveTo(cliffEdgeX * 0.28, roadTopY - 90, cliffEdgeX * 0.62, roadTopY - 46);
    ctx.quadraticCurveTo(cliffEdgeX * 0.85, roadTopY - 72, cliffEdgeX - 18, roadTopY);
    ctx.closePath();
    ctx.fill();

    // 2. Canyon Ocean / Water Below the Cliff (on the far right)
    ctx.fillStyle = '#29B6F6';
    ctx.fillRect(cliffEdgeX - 24, waterTopY, width - (cliffEdgeX - 24), height - waterTopY);

    // Animated whitecap wave crests in the water
    ctx.fillStyle = '#81D4FA';
    for (let wx = cliffEdgeX - 10; wx < width + 20; wx += 34) {
      const waveY = waterTopY + Math.sin(this.time * 4 + wx * 0.08) * 3.5;
      ctx.beginPath();
      ctx.arc(wx, waveY, 14, Math.PI, 0);
      ctx.fill();
    }

    // 3. Grassy Plateau, Layered Sandstone Cliff Wall & Asphalt Highway
    // Grass verge behind road
    ctx.fillStyle = '#7CB342';
    ctx.fillRect(0, roadTopY - 22, cliffEdgeX - 4, 26);

    // Layered rocky cliff face dropping off cleanly at cliffEdgeX!
    const rockGrad = ctx.createLinearGradient(cliffEdgeX - 40, roadTopY, cliffEdgeX + 20, height);
    rockGrad.addColorStop(0, '#8D6E63');
    rockGrad.addColorStop(0.5, '#6D4C41');
    rockGrad.addColorStop(1, '#4E342E');
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(0, roadBottomY - 4);
    ctx.lineTo(cliffEdgeX + 6, roadTopY);
    ctx.lineTo(cliffEdgeX + 14, roadTopY + 34);
    ctx.lineTo(cliffEdgeX + 4, roadBottomY + 26);
    ctx.lineTo(cliffEdgeX + 16, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Sandstone cliff strata highlights
    ctx.fillStyle = 'rgba(255, 224, 178, 0.22)';
    ctx.fillRect(0, roadBottomY + 12, cliffEdgeX + 4, 10);
    ctx.fillRect(0, roadBottomY + 38, cliffEdgeX + 8, 8);

    // Asphalt Highway ending right at cliffEdgeX
    ctx.fillStyle = '#37474F';
    ctx.beginPath();
    ctx.moveTo(0, roadTopY);
    ctx.lineTo(cliffEdgeX + 4, roadTopY);
    ctx.lineTo(cliffEdgeX + 2, roadBottomY);
    ctx.lineTo(0, roadBottomY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ECEFF1';
    ctx.fillRect(0, roadTopY, cliffEdgeX + 2, 4);
    ctx.fillRect(0, roadBottomY - 4, cliffEdgeX, 4);

    // Dashed yellow center road markings
    ctx.fillStyle = '#FFD54F';
    const centerLineY = Math.round((roadTopY + roadBottomY) * 0.5) - 2;
    for (let rx = 20; rx < cliffEdgeX - 28; rx += 62) {
      ctx.fillRect(rx, centerLineY, 32, 4);
    }

    // Cute Cliff-Edge Warning Sign right before the drop-off!
    this.drawCliffSign(ctx, cliffEdgeX - 18, roadTopY - 4);

    // 4. Draw the 4 Colored Garages + Curved Driveways!
    this.garageCenters.clear();
    CABINET_COLOR_COLUMNS.forEach((col, idx) => {
      const gx = Math.round(garageStartX + idx * garageSpacing);
      this.garageCenters.set(col, {
        x: gx,
        bayY: garageBaseY - 4,
        roofY: garageBaseY - 122,
      });
      this.drawColoredGarage(ctx, gx, garageBaseY, roadTopY, col);
    });

    // 5. Dust & Exhaust Puffs
    for (const p of this.puffs) {
      const alpha = Math.max(0, 1 - p.age / p.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Active Car (unless currently hidden inside garage during respawnPause)
    if (this.phase !== 'respawnPause') {
      this.drawCar(ctx);
    }

    // 7. Re-draw Garage Roof Lintels over zooming car so it tucks cleanly inside the open bay!
    if (this.phase === 'zooming' && this.zoomProgress > 0.55) {
      const g = this.garageCenters.get(this.carColor);
      if (g) {
        this.drawGarageRoofOverhang(ctx, g.x, garageBaseY, this.carColor);
      }
    }

    // 8. Foreground Water Strip & Splash Droplets (masks car cleanly as it splashes in!)
    if (this.phase === 'cliffFall' && this.splashedInWater) {
      ctx.fillStyle = '#0288D1';
      ctx.fillRect(cliffEdgeX + 8, waterTopY + 8, width - (cliffEdgeX + 8), height - waterTopY);
    }
    for (const d of this.droplets) {
      const alpha = Math.max(0, 1 - d.age / d.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#E1F5FE';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Playful "Womp Womp" Cartoon Brass Cloud Bubble when a car goes off the cliff!
    if (this.wompBubbleTimer > 0) {
      this.drawWompWompBubble(ctx);
    }

    // 10. Celebration Starburst Rings, Sparkles & Confetti!
    this.drawCelebrationEffects(ctx);

    // 11. Top-Left 5-Star Parked Car Shelf
    this.drawStarShelf(ctx, 18, 14);
  }

  private drawCloud(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.arc(22, -6, 27, 0, Math.PI * 2);
    ctx.arc(46, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCliffSign(ctx: CanvasRenderingContext2D, sx: number, baseY: number): void {
    const urgent = this.phase === 'driving' && this.carX > sx - 200;
    const wobble = urgent ? Math.sin(this.time * 22) * 0.14 : 0;

    ctx.save();
    ctx.translate(sx, baseY);
    ctx.rotate(wobble);

    // Sign post
    ctx.fillStyle = '#546E7A';
    ctx.fillRect(-3, -46, 6, 46);

    // Yellow warning diamond
    ctx.translate(0, -56);
    ctx.fillStyle = '#FFD54F';
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(18, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(-18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bold exclamation mark
    ctx.fillStyle = '#263238';
    ctx.fillRect(-2.5, -9, 5, 11);
    ctx.beginPath();
    ctx.arc(0, 7, 2.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawColoredGarage(
    ctx: CanvasRenderingContext2D,
    gx: number,
    baseY: number,
    roadTopY: number,
    col: MergedColorButton
  ): void {
    const pal = CABINET_COLOR_PALETTE[col];
    const wig = this.garageWiggle[col] > 0 ? Math.sin(this.time * 40) * 6 : 0;
    const cel = this.garageCelebrate[col];
    const openAmt = this.doorOpen[col];
    const hop = cel > 0 ? -Math.sin(Math.min(1, (1.05 - cel) * 3.2) * Math.PI) * 10 : 0;
    const scaleBoost = cel > 0 ? 1 + Math.sin(Math.min(1, (1.05 - cel) * 3.2) * Math.PI) * 0.06 : 1;

    // Paved driveway apron connecting main road into garage bay
    ctx.fillStyle = '#546E7A';
    ctx.beginPath();
    ctx.moveTo(gx - 42, baseY - 2);
    ctx.lineTo(gx + 42, baseY - 2);
    ctx.lineTo(gx + 54, roadTopY + 16);
    ctx.lineTo(gx - 54, roadTopY + 16);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(gx + wig, baseY + hop);
    ctx.scale(scaleBoost, scaleBoost);

    const w = 114;
    const wallH = 88;
    const roofPeakH = 124;

    // Golden highlight aura when zooming in or celebrating!
    if ((this.phase === 'zooming' && this.carColor === col) || cel > 0) {
      ctx.save();
      ctx.globalAlpha = this.phase === 'zooming' ? 0.85 : Math.min(1, cel * 1.2);
      ctx.strokeStyle = '#FFD54F';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(-w / 2 - 8, -roofPeakH - 6, w + 16, roofPeakH + 10, 18);
      ctx.stroke();
      ctx.restore();
    }

    // Garage painted walls
    ctx.fillStyle = pal.face;
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -wallH, w, wallH, [8, 8, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // Dark cozy interior bay behind the roll-up door
    const bayW = 78;
    const bayH = 62;
    ctx.fillStyle = openAmt > 0.2 ? '#263238' : '#1C252C';
    ctx.fillRect(-bayW / 2, -bayH, bayW, bayH);

    // Warm interior ceiling glow when door rolls open!
    if (openAmt > 0.05) {
      const glow = ctx.createLinearGradient(0, -bayH, 0, 0);
      glow.addColorStop(0, `rgba(255, 241, 118, ${(0.55 * openAmt).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(255, 241, 118, 0.05)');
      ctx.fillStyle = glow;
      ctx.fillRect(-bayW / 2, -bayH, bayW, bayH);
    }

    // Mechanical Roll-Up Garage Door (slides upward as openAmt -> 1)
    const closedDoorH = bayH * (1 - openAmt * 0.86);
    if (closedDoorH > 3) {
      ctx.fillStyle = '#ECEFF1';
      ctx.fillRect(-bayW / 2, -bayH, bayW, closedDoorH);

      // Horizontal garage door slats
      ctx.strokeStyle = '#B0BEC5';
      ctx.lineWidth = 2;
      for (let sy = -bayH + 14; sy < -bayH + closedDoorH - 4; sy += 14) {
        ctx.beginPath();
        ctx.moveTo(-bayW / 2 + 2, sy);
        ctx.lineTo(bayW / 2 - 2, sy);
        ctx.stroke();
      }

      // Colored handle bar near bottom of door
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.roundRect(-14, -bayH + closedDoorH - 8, 28, 5, 2.5);
      ctx.fill();
    }

    // White Bay Door Frame
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.strokeRect(-bayW / 2, -bayH, bayW, bayH);

    // Pitched Roof + Color Gable Emblem
    this.drawGarageRoofLocal(ctx, w, wallH, roofPeakH, pal, cel > 0);

    ctx.restore();
  }

  private drawGarageRoofOverhang(
    ctx: CanvasRenderingContext2D,
    gx: number,
    baseY: number,
    col: MergedColorButton
  ): void {
    const pal = CABINET_COLOR_PALETTE[col];
    ctx.save();
    ctx.translate(gx, baseY);
    const w = 114;
    const wallH = 88;
    const roofPeakH = 124;

    // Top lintel strip above bay opening so zooming car passes cleanly underneath
    ctx.fillStyle = pal.face;
    ctx.fillRect(-w / 2 + 2, -wallH, w - 4, 24);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-41, -62);
    ctx.lineTo(41, -62);
    ctx.stroke();

    this.drawGarageRoofLocal(ctx, w, wallH, roofPeakH, pal, false);
    ctx.restore();
  }

  private drawGarageRoofLocal(
    ctx: CanvasRenderingContext2D,
    w: number,
    wallH: number,
    roofPeakH: number,
    pal: { face: string; light: string; dark: string },
    celebrating: boolean
  ): void {
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 9, -wallH + 4);
    ctx.lineTo(0, -roofPeakH);
    ctx.lineTo(w / 2 + 9, -wallH + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Round color badge on the gable
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, -wallH - 13, 15, 0, Math.PI * 2);
    ctx.fill();

    drawCabinetShape(ctx, 0, -wallH - 13, 10.5, celebrating ? 'star' : 'circle', {
      fill: celebrating ? '#FFD54F' : pal.face,
      stroke: pal.dark,
      lineWidth: 1.8,
    });
  }

  private drawCar(ctx: CanvasRenderingContext2D): void {
    const pal = CABINET_COLOR_PALETTE[this.carColor];
    const driveBounce =
      this.phase === 'driving' ? Math.sin(this.time * 14) * 1.6 : 0;

    ctx.save();
    ctx.translate(this.carX, this.carY + driveBounce);
    ctx.rotate(this.carRot);
    ctx.scale(this.carScale, this.carScale);

    // Road shadow (only while over road/ground)
    if (this.phase !== 'cliffFall') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 52, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bold Solid-Color Car Body
    ctx.fillStyle = pal.face;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (this.carStyle === 'coupe') {
      ctx.moveTo(-52, -8);
      ctx.lineTo(-52, -26);
      ctx.lineTo(-26, -30);
      ctx.quadraticCurveTo(-12, -52, 14, -50);
      ctx.lineTo(30, -28);
      ctx.quadraticCurveTo(52, -25, 54, -12);
      ctx.lineTo(54, -8);
      ctx.closePath();
    } else if (this.carStyle === 'buggy') {
      ctx.moveTo(-48, -8);
      ctx.quadraticCurveTo(-50, -32, -28, -34);
      ctx.quadraticCurveTo(0, -68, 26, -34);
      ctx.quadraticCurveTo(50, -30, 50, -8);
      ctx.closePath();
    } else if (this.carStyle === 'pickup') {
      ctx.moveTo(-54, -10);
      ctx.lineTo(-54, -36);
      ctx.lineTo(-16, -36);
      ctx.lineTo(-16, -56);
      ctx.lineTo(22, -56);
      ctx.lineTo(30, -34);
      ctx.lineTo(54, -32);
      ctx.lineTo(54, -10);
      ctx.closePath();
    } else {
      ctx.roundRect(-50, -56, 100, 48, [14, 18, 6, 6]);
    }
    ctx.fill();
    ctx.stroke();

    // Crisp darker lower rocker trim so Yellow & Green cars pop sharply
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Cheerful sky-blue windows
    ctx.fillStyle = '#E1F5FE';
    ctx.beginPath();
    if (this.carStyle === 'coupe') {
      ctx.moveTo(-18, -29);
      ctx.quadraticCurveTo(-6, -45, 12, -44);
      ctx.lineTo(24, -29);
      ctx.closePath();
    } else if (this.carStyle === 'buggy') {
      ctx.arc(-1, -33, 19, Math.PI * 1.08, Math.PI * 1.92);
      ctx.closePath();
    } else if (this.carStyle === 'pickup') {
      ctx.roundRect(-10, -51, 32, 18, [4, 8, 3, 3]);
    } else {
      ctx.roundRect(-40, -49, 36, 18, 5);
      ctx.roundRect(2, -49, 38, 18, [5, 10, 5, 5]);
    }
    ctx.fill();

    // Warm glowing headlight beam
    ctx.fillStyle = '#FFF59D';
    ctx.beginPath();
    ctx.arc(51, -20, 5, 0, Math.PI * 2);
    ctx.fill();

    if (this.phase === 'zooming') {
      // Speed streaks behind zooming car!
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-58, -36);
      ctx.lineTo(-86, -36);
      ctx.moveTo(-62, -22);
      ctx.lineTo(-96, -22);
      ctx.stroke();
    }

    // Two spinning wheels
    for (const wx of [-31, 31]) {
      ctx.save();
      ctx.translate(wx, -9);
      ctx.rotate(this.wheelAngle);

      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ECEFF1';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#546E7A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(5, 0);
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 5);
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
  }

  private drawWompWompBubble(ctx: CanvasRenderingContext2D): void {
    const progress = 1 - this.wompBubbleTimer / 1.65;
    const alpha = progress < 0.75 ? 1 : Math.max(0, (1 - progress) / 0.25);
    const by = this.wompBubbleY - progress * 48;
    const bx = this.wompBubbleX + Math.sin(progress * 10) * 6;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(bx, by);

    // Puffy cartoon brass-note cloud
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = '#8D6E63';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-62, -22, 124, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5D4037';
    ctx.font = '900 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Womp womp!', 0, 1);

    ctx.restore();
  }

  private drawCelebrationEffects(ctx: CanvasRenderingContext2D): void {
    // 1. Expanding starburst shockwave rings + rising star badge
    for (const r of this.rings) {
      const p = Math.min(1, r.age / r.maxAge);
      const easeOut = 1 - Math.pow(1 - p, 2.2);
      const alpha = Math.pow(1 - p, 1.25);
      const curR = 24 + (r.maxR - 24) * easeOut;

      ctx.save();
      ctx.globalAlpha = alpha;

      ctx.strokeStyle = '#FFD54F';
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

      const riseY = r.y - 36 - easeOut * (r.isGrand ? 90 : 64);
      drawCabinetShape(ctx, r.x, riseY, r.isGrand ? 25 : 19, 'star', {
        fill: '#FFD54F',
        stroke: '#FFFFFF',
        lineWidth: 3,
      });

      ctx.restore();
    }

    // 2. Shape & Star Sparkles
    for (const s of this.sparks) {
      const alpha = Math.max(0, 1 - s.age / s.maxAge);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      drawCabinetShape(ctx, 0, 0, s.size, s.shape, {
        fill: s.color,
        stroke: '#FFFFFF',
        lineWidth: 1.8,
      });
      ctx.restore();
    }

    // 3. Fluttering 3D-Spinning Confetti Ribbons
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

  private drawStarShelf(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const litStars =
      this.parkedCount === 0
        ? 0
        : this.parkedCount % 5 === 0 && this.starShelfPop > 0
          ? 5
          : this.parkedCount % 5;

    const shelfScale =
      this.starShelfPop > 0
        ? 1 + Math.sin(Math.min(1, this.starShelfPop * 2) * Math.PI) * 0.08
        : 1;

    const w = 198;
    const h = 42;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(shelfScale, shelfScale);
    ctx.translate(-w / 2, -h / 2);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = litStars === 5 ? '#FFB300' : '#CFD8DC';
    ctx.lineWidth = litStars === 5 ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 21);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 5; i++) {
      const sx = 24 + i * 28;
      const sy = h / 2;
      const isLit = i < litStars;
      const isNewest = isLit && i === litStars - 1 && this.starShelfPop > 0;
      drawCabinetShape(ctx, sx, sy, isNewest ? 12.5 : 10.5, 'star', {
        fill: isLit ? '#FFD54F' : '#ECEFF1',
        stroke: isLit ? '#F57F17' : '#B0BEC5',
        lineWidth: 1.8,
      });
    }

    ctx.fillStyle = '#37474F';
    ctx.font = '900 15px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.parkedCount}`, w - 21, h / 2 + 0.5);

    ctx.restore();
  }

  public destroy(): void {
    this.audio.stopAllLoops();
  }
}

export const garageMatchGameDefinition: ArcadeGameDefinition<GarageAction> = {
  id: 'garage-match',
  title: 'Color Garages',
  subtitle: 'Park each car in its matching garage before the cliff!',
  accentColor: '#EF5350',
  developmental: {
    parentCategory: 'Color Match & Timing',
    primaryTags: ['B1', 'C3'],
    secondaryTags: ['A1', 'E4'],
  },
  controls: [
    { action: 'garageRed', button: 'RED', label: 'Red Garage', icon: 'car' },
    { action: 'garageGreen', button: 'GREEN', label: 'Green Garage', icon: 'car' },
    { action: 'garageBlue', button: 'BLUE', label: 'Blue Garage', icon: 'car' },
    { action: 'garageYellow', button: 'YELLOW', label: 'Yellow Garage', icon: 'car' },
  ],
  renderCover(ctx, width, height, timeSec, selected) {
    const cliffX = width * 0.82;
    const roadY = height * 0.68;

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#64B5F6');
    sky.addColorStop(1, '#E1F5FE');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Water on right
    ctx.fillStyle = '#29B6F6';
    ctx.fillRect(cliffX - 6, height * 0.84, width - cliffX + 6, height * 0.16);

    // Rocky cliff & road
    ctx.fillStyle = '#795548';
    ctx.fillRect(0, roadY + 12, cliffX, height - roadY);
    ctx.fillStyle = '#37474F';
    ctx.fillRect(0, roadY, cliffX, 18);

    // 4 mini colored garages
    CABINET_COLOR_COLUMNS.forEach((col, i) => {
      const pal = CABINET_COLOR_PALETTE[col];
      const gx = width * 0.14 + i * width * 0.17;
      ctx.fillStyle = pal.face;
      ctx.fillRect(gx - 13, roadY - 22, 26, 22);
      ctx.fillStyle = pal.dark;
      ctx.beginPath();
      ctx.moveTo(gx - 16, roadY - 22);
      ctx.lineTo(gx, roadY - 33);
      ctx.lineTo(gx + 16, roadY - 22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = i === 0 && selected ? '#263238' : '#ECEFF1';
      ctx.fillRect(gx - 8, roadY - 15, 16, 15);
    });

    // Little red car cruising toward the garages
    const carX = selected ? width * (0.18 + ((timeSec * 0.18) % 0.52)) : width * 0.36;
    ctx.fillStyle = '#EF5350';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(carX - 15, roadY - 6, 30, 12, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(carX - 8, roadY + 7, 4, 0, Math.PI * 2);
    ctx.arc(carX + 8, roadY + 7, 4, 0, Math.PI * 2);
    ctx.fill();
  },
  create(context) {
    return new ColorGarageMatchGame(context);
  },
};
