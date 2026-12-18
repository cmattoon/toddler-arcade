/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: space-yard
 * activity: color-laser-flight
 * primary_tags: [C1]
 * secondary_tags: [A1]
 * concept: "The joystick carries the ship wherever he points it, and each color button shoots a different laser."
 * child_action: "Slide the joystick to fly. Press a colored button to shoot that color."
 * complexity_step: "Choose a direction and a color on purpose, and notice that each laser sounds and looks different."
 * not_complexity: "No lives, timers, or collision penalties. Missing a rock does nothing, and rocks never hurt the ship."
 * feedback: "A hit pops the rock into sparkles of the laser's color and plays that color's pop. A miss just sails off the screen."
 * real_world_extension: "Roll a ball at soft targets, or shine a colored flashlight and name the color."
 */

import { CABINET_COLOR_COLUMNS, CABINET_COLOR_PALETTE } from '../../core/shapes';
import {
  ArcadeGameDefinition,
  ArcadeGameInstance,
  CabinetButton,
  DeckVisualOverride,
  GameContext,
  GameInput,
  MergedColorButton,
} from '../../core/types';

type LaserAction = 'laserRed' | 'laserGreen' | 'laserBlue' | 'laserYellow';

interface Bolt {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: MergedColorButton;
  age: number;
  life: number;
}

interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  spin: number;
  spinSpeed: number;
  verts: number[];
  tint: string;
  crater: string;
  generation: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

interface PopRing {
  x: number;
  y: number;
  color: string;
  age: number;
  life: number;
  maxRadius: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
}

const LASER_ACTIONS: LaserAction[] = ['laserRed', 'laserGreen', 'laserBlue', 'laserYellow'];
const ROCK_TINTS = ['#D7C4A3', '#C5B6D6', '#A9C9C4', '#E2C2AE', '#C9D4A8'];
const ROCK_CRATERS = ['#B89A78', '#9A86B0', '#7EA8A3', '#C49680', '#A3B484'];
const BOLT_SPEED = 680;
const BOLT_LIFE = 1.15;
const FIRE_GAP = 0.2;
const SHIP_SCALE = 1.7;
const NOSE = 36 * SHIP_SCALE;

function makeVerts(radius: number): number[] {
  const verts: number[] = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    verts.push(radius * (0.7 + Math.random() * 0.38));
  }
  return verts;
}

function drawShip(ctx: CanvasRenderingContext2D, angle: number, thrusting: boolean, time: number): void {
  ctx.save();
  ctx.rotate(angle);

  if (thrusting) {
    const flicker = 0.75 + Math.sin(time * 40) * 0.25;
    ctx.fillStyle = `rgba(255, 213, 79, ${0.85 * flicker})`;
    ctx.beginPath();
    ctx.moveTo(-18, -6);
    ctx.lineTo(-34 - flicker * 10, 0);
    ctx.lineTo(-18, 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 112, 67, ${0.7 * flicker})`;
    ctx.beginPath();
    ctx.moveTo(-18, -3);
    ctx.lineTo(-26 - flicker * 6, 0);
    ctx.lineTo(-18, 3);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#F7F4EF';
  ctx.strokeStyle = '#1A237E';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(36, 0);
  ctx.quadraticCurveTo(10, -18, -16, -12);
  ctx.lineTo(-24, -22);
  ctx.lineTo(-14, -7);
  ctx.lineTo(-14, 7);
  ctx.lineTo(-24, 22);
  ctx.lineTo(-16, 12);
  ctx.quadraticCurveTo(10, 18, 36, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#81D4FA';
  ctx.strokeStyle = '#1565C0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(8, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawRock(ctx: CanvasRenderingContext2D, rock: Rock): void {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.spin);
  ctx.beginPath();
  rock.verts.forEach((r, i) => {
    const a = (i / rock.verts.length) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = rock.tint;
  ctx.strokeStyle = '#4E342E';
  ctx.lineWidth = 3;
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = rock.crater;
  ctx.beginPath();
  ctx.ellipse(-rock.radius * 0.15, -rock.radius * 0.08, rock.radius * 0.22, rock.radius * 0.16, 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(rock.radius * 0.22, rock.radius * 0.18, rock.radius * 0.12, rock.radius * 0.1, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBolt(ctx: CanvasRenderingContext2D, bolt: Bolt): void {
  const pal = CABINET_COLOR_PALETTE[bolt.color];
  const angle = Math.atan2(bolt.vy, bolt.vx);
  ctx.save();
  ctx.translate(bolt.x, bolt.y);
  ctx.rotate(angle);
  ctx.fillStyle = pal.face;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;

  if (bolt.color === 'RED') {
    ctx.beginPath();
    ctx.roundRect(-14, -7, 28, 14, 7);
    ctx.fill();
    ctx.stroke();
  } else if (bolt.color === 'GREEN') {
    ctx.beginPath();
    ctx.roundRect(-30, -3.5, 40, 7, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(8, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (bolt.color === 'BLUE') {
    ctx.fillStyle = pal.glow;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.face;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 12 : 4.5;
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

class LaserPilotGame implements ArcadeGameInstance<LaserAction> {
  private audio: GameContext['audio'];
  private time = 0;
  private ready = false;
  private fieldW = 1280;
  private fieldH = 720;

  private shipX = 640;
  private shipY = 420;
  private vx = 0;
  private vy = 0;
  private angle = -Math.PI / 2;
  private thrusting = false;

  private cooldown: Record<MergedColorButton, number> = {
    RED: 0,
    GREEN: 0,
    BLUE: 0,
    YELLOW: 0,
  };
  private muzzle: { color: MergedColorButton; age: number } | null = null;

  private bolts: Bolt[] = [];
  private rocks: Rock[] = [];
  private sparks: Spark[] = [];
  private rings: PopRing[] = [];
  private stars: StarDot[] = [];
  private restockTimer = 2.2;

  constructor(context: GameContext) {
    this.audio = context.audio;
    for (let i = 0; i < 70; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() < 0.15 ? 2.4 : 1.1 + Math.random(),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public getDeckOverride(): DeckVisualOverride {
    return {
      colorMode: 'merged4',
      columnLabels: {
        RED: 'Red Laser',
        GREEN: 'Green Laser',
        BLUE: 'Blue Laser',
        YELLOW: 'Yellow Laser',
      },
      shapesActive: false,
    };
  }

  public getFlashingButtons(): CabinetButton[] {
    return [];
  }

  public destroy(): void {
    this.audio.stopAllLoops();
  }

  private wrapCoord(value: number, span: number): number {
    if (span <= 0) return value;
    return ((value % span) + span) % span;
  }

  private wrapCopies(x: number, y: number, reach: number): Array<{ x: number; y: number }> {
    const copies = [{ x, y }];
    const shiftX = x < reach ? this.fieldW : x > this.fieldW - reach ? -this.fieldW : 0;
    const shiftY = y < reach ? this.fieldH : y > this.fieldH - reach ? -this.fieldH : 0;
    if (shiftX !== 0) copies.push({ x: x + shiftX, y });
    if (shiftY !== 0) copies.push({ x, y: y + shiftY });
    if (shiftX !== 0 && shiftY !== 0) copies.push({ x: x + shiftX, y: y + shiftY });
    return copies;
  }

  private spawnRock(x: number, y: number, generation: number, vx: number, vy: number): Rock {
    const radius = generation === 0 ? 62 : generation === 1 ? 40 : 26;
    const tintIndex = Math.floor(Math.random() * ROCK_TINTS.length);
    return {
      x,
      y,
      vx,
      vy,
      radius,
      spin: Math.random() * Math.PI * 2,
      spinSpeed: (Math.random() - 0.5) * 1.4,
      verts: makeVerts(radius),
      tint: ROCK_TINTS[tintIndex],
      crater: ROCK_CRATERS[tintIndex],
      generation,
    };
  }

  private ensureField(width: number, height: number): void {
    this.fieldW = width;
    this.fieldH = height;
    if (this.ready) return;
    this.shipX = width * 0.5;
    this.shipY = height * 0.62;
    this.rocks = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const dist = Math.min(width, height) * 0.34;
      const speed = 22 + Math.random() * 26;
      const drift = a + Math.PI / 2;
      this.rocks.push(
        this.spawnRock(
          this.shipX + Math.cos(a) * dist,
          this.shipY + Math.sin(a) * dist,
          0,
          Math.cos(drift) * speed,
          Math.sin(drift) * speed
        )
      );
    }
    this.ready = true;
  }

  private fire(color: MergedColorButton): void {
    this.bolts.push({
      x: this.shipX + Math.cos(this.angle) * NOSE,
      y: this.shipY + Math.sin(this.angle) * NOSE,
      vx: Math.cos(this.angle) * BOLT_SPEED + this.vx * 0.25,
      vy: Math.sin(this.angle) * BOLT_SPEED + this.vy * 0.25,
      color,
      age: 0,
      life: BOLT_LIFE,
    });
    this.muzzle = { color, age: 0 };
    this.cooldown[color] = FIRE_GAP;
    this.audio.playColorLaser(CABINET_COLOR_COLUMNS.indexOf(color));
  }

  private burst(x: number, y: number, color: MergedColorButton, power: number): void {
    const pal = CABINET_COLOR_PALETTE[color];
    const count = 10 + Math.floor(power * 6);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 180 * power;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        size: 4 + Math.random() * 5,
        color: i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? pal.face : pal.light,
        age: 0,
        life: 0.45 + Math.random() * 0.35,
      });
    }
    this.rings.push({
      x,
      y,
      color: pal.face,
      age: 0,
      life: 0.45,
      maxRadius: 28 + power * 36,
    });
  }

  public update(dt: number, input: GameInput<LaserAction>): void {
    this.time += dt;
    if (!this.ready) return;

    const stickX = Math.abs(input.axisX) > 0.12 ? input.axisX : 0;
    const stickY = Math.abs(input.axisY) > 0.12 ? input.axisY : 0;
    const accel = 1500;
    this.vx += stickX * accel * dt;
    this.vy += stickY * accel * dt;
    const speed = Math.hypot(this.vx, this.vy);
    const maxSpeed = 390;
    if (speed > maxSpeed) {
      this.vx = (this.vx / speed) * maxSpeed;
      this.vy = (this.vy / speed) * maxSpeed;
    }
    const damp = Math.pow(0.045, dt);
    this.vx *= damp;
    this.vy *= damp;
    this.thrusting = speed > 40;

    this.shipX = this.wrapCoord(this.shipX + this.vx * dt, this.fieldW);
    this.shipY = this.wrapCoord(this.shipY + this.vy * dt, this.fieldH);

    if (speed > 36) {
      const target = Math.atan2(this.vy, this.vx);
      let delta = target - this.angle;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.angle += delta * Math.min(1, dt * 9);
    }

    CABINET_COLOR_COLUMNS.forEach((color, idx) => {
      this.cooldown[color] = Math.max(0, this.cooldown[color] - dt);
      const action = LASER_ACTIONS[idx];
      const wantsShot = input.justPressed(action) || (input.isDown(action) && this.cooldown[color] <= 0);
      if (wantsShot) this.fire(color);
    });

    if (this.muzzle) {
      this.muzzle.age += dt;
      if (this.muzzle.age > 0.12) this.muzzle = null;
    }

    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i];
      bolt.age += dt;
      bolt.x = this.wrapCoord(bolt.x + bolt.vx * dt, this.fieldW);
      bolt.y = this.wrapCoord(bolt.y + bolt.vy * dt, this.fieldH);
      if (bolt.age >= bolt.life) this.bolts.splice(i, 1);
    }

    const hitBolts = new Set<Bolt>();
    const hitRocks = new Set<Rock>();
    const children: Rock[] = [];
    for (const bolt of this.bolts) {
      if (hitBolts.has(bolt)) continue;
      for (const rock of this.rocks) {
        if (hitRocks.has(rock)) continue;
        const dx = bolt.x - rock.x;
        const dy = bolt.y - rock.y;
        if (dx * dx + dy * dy <= (rock.radius + 10) * (rock.radius + 10)) {
          hitBolts.add(bolt);
          hitRocks.add(rock);
          this.burst(rock.x, rock.y, bolt.color, rock.generation === 0 ? 1.3 : rock.generation === 1 ? 1 : 0.75);
          this.audio.playRockPop(CABINET_COLOR_COLUMNS.indexOf(bolt.color));
          if (rock.generation < 2 && this.rocks.length + children.length < 14) {
            const kick = 70 + rock.generation * 20;
            for (const side of [-1, 1]) {
              const base = Math.atan2(rock.vy, rock.vx) + side * 0.8;
              children.push(
                this.spawnRock(
                  rock.x + Math.cos(base) * 12,
                  rock.y + Math.sin(base) * 12,
                  rock.generation + 1,
                  Math.cos(base) * kick,
                  Math.sin(base) * kick
                )
              );
            }
          }
          break;
        }
      }
    }
    if (hitBolts.size > 0) this.bolts = this.bolts.filter((bolt) => !hitBolts.has(bolt));
    if (hitRocks.size > 0) this.rocks = this.rocks.filter((rock) => !hitRocks.has(rock));
    this.rocks.push(...children);

    for (const rock of this.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.spin += rock.spinSpeed * dt;
      const pad = rock.radius;
      if (rock.x < -pad) rock.x = this.fieldW + pad;
      else if (rock.x > this.fieldW + pad) rock.x = -pad;
      if (rock.y < -pad) rock.y = this.fieldH + pad;
      else if (rock.y > this.fieldH + pad) rock.y = -pad;
    }

    this.restockTimer -= dt;
    if (this.restockTimer <= 0) {
      this.restockTimer = 3.4;
      if (this.rocks.length < 4) {
        const edge = Math.floor(Math.random() * 4);
        const x = edge === 0 ? -20 : edge === 1 ? this.fieldW + 20 : Math.random() * this.fieldW;
        const y = edge === 2 ? -20 : edge === 3 ? this.fieldH + 20 : Math.random() * this.fieldH;
        const speed = 24 + Math.random() * 20;
        const a = Math.atan2(this.fieldH / 2 - y, this.fieldW / 2 - x);
        this.rocks.push(this.spawnRock(x, y, 0, Math.cos(a) * speed, Math.sin(a) * speed));
      }
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.age += dt;
      if (spark.age >= spark.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= Math.pow(0.2, dt);
      spark.vy *= Math.pow(0.2, dt);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].age += dt;
      if (this.rings[i].age >= this.rings[i].life) this.rings.splice(i, 1);
    }
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.ensureField(width, height);

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1E2A4A');
    sky.addColorStop(1, '#3A4E86');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const planetX = width * 0.82;
    const planetY = height * 0.18;
    const planetR = Math.min(width, height) * 0.11;
    ctx.fillStyle = '#7E57C2';
    ctx.beginPath();
    ctx.arc(planetX, planetY, planetR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.ellipse(planetX - planetR * 0.1, planetY - planetR * 0.15, planetR * 0.7, planetR * 0.22, -0.4, 0, Math.PI * 2);
    ctx.fill();

    for (const star of this.stars) {
      const twinkle = 0.45 + Math.sin(this.time * 2.2 + star.phase) * 0.55;
      ctx.globalAlpha = Math.max(0.25, twinkle);
      ctx.fillStyle = '#FFF8E1';
      ctx.beginPath();
      ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const rock of this.rocks) drawRock(ctx, rock);

    for (const bolt of this.bolts) {
      for (const copy of this.wrapCopies(bolt.x, bolt.y, 36)) {
        drawBolt(ctx, { ...bolt, x: copy.x, y: copy.y });
      }
    }

    for (const ring of this.rings) {
      const p = ring.age / ring.life;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 4 * (1 - p);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 10 + ring.maxRadius * p, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const spark of this.sparks) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - spark.age / spark.life);
      ctx.fillStyle = spark.color;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size * (1 - spark.age / spark.life * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const flying = this.thrusting;
    const reach = NOSE + 12;
    for (const copy of this.wrapCopies(this.shipX, this.shipY, reach)) {
      if (this.muzzle) {
        const pal = CABINET_COLOR_PALETTE[this.muzzle.color];
        ctx.save();
        ctx.globalAlpha = 1 - this.muzzle.age / 0.12;
        ctx.fillStyle = pal.light;
        ctx.beginPath();
        ctx.arc(
          copy.x + Math.cos(this.angle) * NOSE,
          copy.y + Math.sin(this.angle) * NOSE,
          16,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(copy.x, copy.y);
      ctx.scale(SHIP_SCALE, SHIP_SCALE);
      drawShip(ctx, this.angle, flying, this.time);
      ctx.restore();
    }
  }
}

export const laserPilotGameDefinition: ArcadeGameDefinition<LaserAction> = {
  id: 'laser-pilot',
  title: 'Laser Pilot',
  subtitle: 'Fly around and pop rocks with color lasers!',
  accentColor: '#5C6BC0',
  developmental: {
    parentCategory: 'Motion & Space',
    primaryTags: ['C1'],
    secondaryTags: ['A1'],
  },
  controls: [
    { action: 'laserRed', button: 'RED', label: 'Red Laser', icon: 'star' },
    { action: 'laserGreen', button: 'GREEN', label: 'Green Laser', icon: 'star' },
    { action: 'laserBlue', button: 'BLUE', label: 'Blue Laser', icon: 'star' },
    { action: 'laserYellow', button: 'YELLOW', label: 'Yellow Laser', icon: 'star' },
  ],
  renderCover(ctx, width, height, timeSec) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1E2A4A');
    sky.addColorStop(1, '#3A4E86');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FFF8E1';
    for (let i = 0; i < 16; i++) {
      const x = ((i * 97) % 100) / 100 * width;
      const y = ((i * 53) % 100) / 100 * height;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 2 : 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const rock = {
      x: width * 0.72,
      y: height * 0.42,
      vx: 0,
      vy: 0,
      radius: Math.min(width, height) * 0.16,
      spin: timeSec * 0.4,
      spinSpeed: 0,
      verts: [1, 0.78, 0.95, 0.72, 1.05, 0.8, 0.9, 0.76].map((n) => n * Math.min(width, height) * 0.16),
      tint: '#D7C4A3',
      crater: '#B89A78',
      generation: 0,
    };
    drawRock(ctx, rock);

    ctx.strokeStyle = '#EF5350';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(width * 0.38, height * 0.62);
    ctx.lineTo(width * 0.62, height * 0.48);
    ctx.stroke();

    ctx.save();
    ctx.translate(width * 0.32, height * 0.66);
    ctx.scale(0.7, 0.7);
    drawShip(ctx, -0.55, true, timeSec);
    ctx.restore();
  },
  create(context) {
    return new LaserPilotGame(context);
  },
};
