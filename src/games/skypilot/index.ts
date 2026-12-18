/**
 * Contributor Specification (per toddler-arcade-developmental-guide.md):
 *
 * world: sky
 * activity: runway-and-free-flight
 * primary_tags: [C1]
 * secondary_tags: [A1]
 * concept: "Green goes faster, red goes slower. Pulling the stick back climbs, pushing it forward dives, and left or right banks and turns. The world below is an endless runway, town, and countryside."
 * child_action: "Hold Green to roll, pull the stick down to take off, then steer, climb, and dive."
 * complexity_step: "Line the nose up with where he wants to go, and notice the ground grow when he dives and shrink when he climbs."
 * not_complexity: "No stalls, loops, traffic, or timers. A full barrel roll is allowed. Touching the ground simply returns to the runway."
 * feedback: "The six cockpit dials follow speed, tilt, height, turn, direction, and climb. The big words say when to go and when to pull back."
 * real_world_extension: "Tilt a toy plane over a table and talk about up, down, and turning."
 */

import {
  ArcadeGameDefinition,
  ArcadeGameInstance,
  CabinetButton,
  DeckVisualOverride,
  GameContext,
  GameInput,
} from '../../core/types';

type FlightAction = 'faster' | 'slower';

type BiomeId = 'field' | 'suburb' | 'city' | 'forest' | 'lake';
type SpriteKind = 'house' | 'tree' | 'tower' | 'barn' | 'cloud';

interface BiomeLook {
  skyTop: string;
  skyBottom: string;
  hill: string;
  ground: string;
}

interface Sprite {
  rz: number;
  x: number;
  y: number;
  scale: number;
  kind: SpriteKind;
  tint: number;
  alpha: number;
}

interface ViewPoint {
  fwd: number;
  right: number;
}

const V1_KNOTS = 80;
const MAX_KNOTS = 160;
const MIN_AIR_KNOTS = 25;
const CHUNK = 900;
const FOCAL = 720;
const NEAR_FWD = 46;
const EYE_ON_GROUND = 52;
const PITCH_LIMIT = 16;
const RUNWAY_HALF = 58;
const RUNWAY_END = 3200;

const BIOMES: BiomeId[] = ['field', 'suburb', 'city', 'forest', 'lake'];

const BIOME_LOOK: Record<BiomeId | 'airfield', BiomeLook> = {
  airfield: { skyTop: '#7EC8F8', skyBottom: '#E5F6FF', hill: '#9CCC65', ground: '#8BC34A' },
  field: { skyTop: '#81D4FA', skyBottom: '#E1F5FE', hill: '#AED581', ground: '#9CCC65' },
  suburb: { skyTop: '#64B5F6', skyBottom: '#E3F2FD', hill: '#81C784', ground: '#66BB6A' },
  city: { skyTop: '#5C6BC0', skyBottom: '#C5CAE9', hill: '#90A4AE', ground: '#78909C' },
  forest: { skyTop: '#4FC3F7', skyBottom: '#E0F7FA', hill: '#388E3C', ground: '#2E7D32' },
  lake: { skyTop: '#4FC3F7', skyBottom: '#E1F5FE', hill: '#80CBC4', ground: '#29B6F6' },
};

const ROOF_COLORS = ['#EF5350', '#42A5F5', '#FDD835', '#66BB6A', '#FF8A65', '#8D6E63'];

function hash01(a: number, b: number, c: number): number {
  let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1440672139);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function wrapAngle(rad: number): number {
  const tau = Math.PI * 2;
  let a = rad % tau;
  if (a > Math.PI) a -= tau;
  if (a < -Math.PI) a += tau;
  return a;
}

class SkyPilotGame implements ArcadeGameInstance<FlightAction> {
  private audio: GameContext['audio'];
  private time = 0;
  private x = 0;
  private z = 220;
  private heading = 0;
  private bank = 0;
  private pitch = 0;
  private altitude = 0;
  private speed = 0;
  private onGround = true;
  private vsFpm = 0;
  private crashTimer = 0;
  private throttleSound = 0;
  private sprites: Sprite[] = [];

  constructor(context: GameContext) {
    this.audio = context.audio;
  }

  public getDeckOverride(): DeckVisualOverride {
    return {
      colorMode: 'merged4',
      columnLabels: {
        RED: 'Slower',
        GREEN: 'Faster',
        BLUE: '',
        YELLOW: '',
      },
      shapesActive: false,
    };
  }

  public getFlashingButtons(): CabinetButton[] {
    if (this.crashTimer > 0) return [];
    if (this.onGround && this.speed < V1_KNOTS) return ['GREEN'];
    return [];
  }

  public destroy(): void {
    this.audio.stopAllLoops();
  }

  private resetFlight(): void {
    this.x = 0;
    this.z = 220;
    this.heading = 0;
    this.bank = 0;
    this.pitch = 0;
    this.altitude = 0;
    this.speed = 0;
    this.onGround = true;
    this.vsFpm = 0;
    this.crashTimer = 0;
  }

  private beginCrash(): void {
    if (this.crashTimer > 0) return;
    this.crashTimer = 1.15;
    this.vsFpm = 0;
    this.audio.playPlaneBump();
  }

  private besideWater(wx: number, wz: number): boolean {
    const shore = 80;
    return (
      this.biomeAt(wx + shore, wz) === 'lake' ||
      this.biomeAt(wx - shore, wz) === 'lake' ||
      this.biomeAt(wx, wz + shore) === 'lake' ||
      this.biomeAt(wx, wz - shore) === 'lake'
    );
  }

  private biomeAt(wx: number, wz: number): BiomeId | 'airfield' {
    if (wz > -500 && wz < 2800 && Math.abs(wx) < 820) return 'airfield';
    const ix = Math.floor(wx / 2400);
    const iz = Math.floor(wz / 2400);
    const index = Math.abs((ix * 3 + iz * 5) % BIOMES.length);
    return BIOMES[index];
  }

  private viewOf(wx: number, wz: number): ViewPoint {
    const dx = wx - this.x;
    const dz = wz - this.z;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    return {
      fwd: dx * s + dz * c,
      right: dx * c - dz * s,
    };
  }

  private project(
    wx: number,
    wz: number,
    eye: number,
    horizon: number,
    width: number
  ): { x: number; y: number; scale: number; rz: number } | null {
    const view = this.viewOf(wx, wz);
    if (view.fwd < NEAR_FWD) return null;
    const scale = FOCAL / view.fwd;
    return {
      x: width / 2 + view.right * scale,
      y: horizon + eye * scale,
      scale,
      rz: view.fwd,
    };
  }

  public update(dt: number, input: GameInput<FlightAction>): void {
    this.time += dt;
    this.throttleSound = Math.max(0, this.throttleSound - dt);

    if (this.crashTimer > 0) {
      this.crashTimer -= dt;
      if (this.crashTimer <= 0) this.resetFlight();
      return;
    }

    const stickX = Math.abs(input.axisX) > 0.12 ? input.axisX : 0;
    const stickY = Math.abs(input.axisY) > 0.12 ? input.axisY : 0;
    const faster = input.isDown('faster');
    const slower = input.isDown('slower');

    if (faster) {
      this.speed = Math.min(MAX_KNOTS, this.speed + 34 * dt);
      if (this.throttleSound <= 0) {
        this.audio.playPlaneThrottle(true);
        this.throttleSound = 0.42;
      }
    }
    if (slower) {
      const floor = this.onGround ? 0 : MIN_AIR_KNOTS;
      this.speed = Math.max(floor, this.speed - 48 * dt);
      if (this.throttleSound <= 0) {
        this.audio.playPlaneThrottle(false);
        this.throttleSound = 0.42;
      }
    }

    // Stick back (positive Y) noses up. Stick forward noses down. Pitch stays shallow.
    const pitchTarget = stickY * (this.onGround ? 12 : PITCH_LIMIT);
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 4);

    if (this.onGround) {
      this.altitude = 0;
      this.vsFpm = 0;
      this.bank += (stickX * 0.28 - this.bank) * Math.min(1, dt * 5);
      if (this.speed >= V1_KNOTS && stickY > 0.28) {
        this.onGround = false;
        this.altitude = 4;
      }
    } else {
      if (Math.abs(stickX) > 0.12) {
        this.bank += stickX * 2.15 * dt;
      } else {
        const level = wrapAngle(this.bank);
        this.bank = level + (0 - level) * Math.min(1, dt * 1.5);
      }
      this.heading += Math.sin(this.bank) * 0.85 * dt;

      const prevAlt = this.altitude;
      let climb = this.pitch * 4.2 * dt;
      if (this.altitude > 2600 && climb > 0) {
        climb *= Math.max(0, (3400 - this.altitude) / 800);
      }
      this.altitude = Math.max(0, this.altitude + climb);
      this.vsFpm = dt > 0 ? ((this.altitude - prevAlt) / dt) * 60 : 0;
      if (this.altitude <= 0) this.beginCrash();
    }

    const feetPerSec = this.speed * 1.68781;
    this.x += Math.sin(this.heading) * feetPerSec * dt;
    this.z += Math.cos(this.heading) * feetPerSec * dt;
  }

  private pushSprite(
    kind: SpriteKind,
    wx: number,
    wz: number,
    eye: number,
    horizon: number,
    width: number,
    tint: number,
    lift = 0
  ): void {
    const view = this.viewOf(wx, wz);
    if (view.fwd < NEAR_FWD || view.fwd > 4600) return;
    const scale = FOCAL / view.fwd;
    const alpha = kind === 'cloud' ? Math.min(1, Math.max(0, (view.fwd - 100) / 240)) : 1;
    if (alpha <= 0.02) return;
    this.sprites.push({
      rz: view.fwd,
      x: width / 2 + view.right * scale,
      y: horizon + (eye - lift) * scale,
      scale,
      kind,
      tint,
      alpha,
    });
  }

  private collectSprites(eye: number, horizon: number, width: number): void {
    this.sprites.length = 0;
    const ix0 = Math.floor(this.x / CHUNK) - 2;
    const iz0 = Math.floor(this.z / CHUNK) - 2;
    for (let ix = ix0; ix <= ix0 + 5; ix++) {
      for (let iz = iz0; iz <= iz0 + 5; iz++) {
        for (let n = 0; n < 6; n++) {
          const wx = (ix + hash01(ix, iz, n)) * CHUNK;
          const wz = (iz + hash01(ix, iz, n + 17)) * CHUNK;
          if (Math.abs(wx) < RUNWAY_HALF + 30 && wz > -80 && wz < RUNWAY_END) continue;
          const roll = hash01(ix, iz, n + 40);
          const biome = this.biomeAt(wx, wz);
          if (biome === 'lake' || this.besideWater(wx, wz)) continue;
          let kind: SpriteKind = 'tree';
          if (biome === 'city') kind = roll > 0.35 ? 'tower' : 'house';
          else if (biome === 'suburb') kind = roll > 0.45 ? 'house' : 'tree';
          else if (biome === 'forest') kind = 'tree';
          else kind = roll > 0.55 ? 'barn' : roll > 0.25 ? 'tree' : 'house';
          this.pushSprite(kind, wx, wz, eye, horizon, width, hash01(ix, iz, n + 3));
        }
        const cloudX = (ix + hash01(ix, iz, 90)) * CHUNK + Math.sin(this.time * 0.15 + ix) * 40;
        const cloudZ = (iz + hash01(ix, iz, 91)) * CHUNK;
        const cloudAlt = 650 + hash01(ix, iz, 92) * 2300;
        this.pushSprite('cloud', cloudX, cloudZ, eye, horizon, width, hash01(ix, iz, 93), cloudAlt);
      }
    }

    const landmarks: Array<{ x: number; z: number; kind: SpriteKind; tint: number }> = [
      { x: 460, z: 980, kind: 'tower', tint: 0.15 },
      { x: -260, z: 860, kind: 'barn', tint: 0.55 },
      { x: 300, z: 1400, kind: 'house', tint: 0.8 },
      { x: -340, z: 1700, kind: 'house', tint: 0.3 },
    ];
    for (const mark of landmarks) {
      this.pushSprite(mark.kind, mark.x, mark.z, eye, horizon, width, mark.tint);
    }

    this.sprites.sort((a, b) => b.rz - a.rz);
  }

  private screenOf(
    point: ViewPoint,
    eye: number,
    horizon: number,
    width: number
  ): { x: number; y: number } {
    const scale = FOCAL / point.fwd;
    return {
      x: width / 2 + point.right * scale,
      y: horizon + eye * scale,
    };
  }

  private clipToNear(points: ViewPoint[]): ViewPoint[] {
    const kept: ViewPoint[] = [];
    for (let i = 0; i < points.length; i++) {
      const start = points[i];
      const end = points[(i + 1) % points.length];
      const startIn = start.fwd >= NEAR_FWD;
      const endIn = end.fwd >= NEAR_FWD;
      if (startIn) kept.push(start);
      if (startIn !== endIn) {
        const t = (NEAR_FWD - start.fwd) / (end.fwd - start.fwd);
        kept.push({
          fwd: NEAR_FWD,
          right: start.right + (end.right - start.right) * t,
        });
      }
    }
    return kept;
  }

  private drawBiomeGround(
    ctx: CanvasRenderingContext2D,
    width: number,
    horizon: number,
    eye: number
  ): void {
    const cell = 2400;
    const reach = 15000;
    const ix0 = Math.floor((this.x - reach) / cell);
    const ix1 = Math.floor((this.x + reach) / cell);
    const iz0 = Math.floor((this.z - reach) / cell);
    const iz1 = Math.floor((this.z + reach) / cell);
    const tiles: Array<{ ix: number; iz: number; fwd: number }> = [];
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const view = this.viewOf((ix + 0.5) * cell, (iz + 0.5) * cell);
        if (view.fwd < -cell || view.fwd > reach || Math.abs(view.right) > reach) continue;
        tiles.push({ ix, iz, fwd: view.fwd });
      }
    }
    tiles.sort((a, b) => b.fwd - a.fwd);
    for (const tile of tiles) {
      const x0 = tile.ix * cell;
      const z0 = tile.iz * cell;
      const visible = this.clipToNear([
        this.viewOf(x0, z0),
        this.viewOf(x0 + cell, z0),
        this.viewOf(x0 + cell, z0 + cell),
        this.viewOf(x0, z0 + cell),
      ]);
      if (visible.length < 3) continue;
      ctx.fillStyle = BIOME_LOOK[this.biomeAt(x0 + cell / 2, z0 + cell / 2)].ground;
      ctx.beginPath();
      visible.forEach((point, index) => {
        const screen = this.screenOf(point, eye, horizon, width);
        if (index === 0) ctx.moveTo(screen.x, screen.y);
        else ctx.lineTo(screen.x, screen.y);
      });
      ctx.closePath();
      ctx.fill();
    }
  }

  private drawGroundGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    horizon: number,
    eye: number
  ): void {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 2;
    const spacing = 320;
    const along = this.x * Math.sin(this.heading) + this.z * Math.cos(this.heading);
    const start = Math.floor(along / spacing) * spacing;
    const s = Math.sin(this.heading);
    const c = Math.cos(this.heading);
    for (let i = 1; i <= 14; i++) {
      const ahead = start + i * spacing - along;
      if (ahead < NEAR_FWD) continue;
      const cx = this.x + s * ahead;
      const cz = this.z + c * ahead;
      const left = this.project(cx - c * 4000, cz + s * 4000, eye, horizon, width);
      const right = this.project(cx + c * 4000, cz - s * 4000, eye, horizon, width);
      if (!left || !right) continue;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();
    }
  }

  private drawRunway(
    ctx: CanvasRenderingContext2D,
    width: number,
    horizon: number,
    eye: number
  ): void {
    const step = 280;
    const start = Math.max(0, this.z + NEAR_FWD);
    for (let z1 = start; z1 < RUNWAY_END; z1 += step) {
      const z2 = Math.min(RUNWAY_END, z1 + step);
      const corners = [
        this.project(-RUNWAY_HALF, z1, eye, horizon, width),
        this.project(RUNWAY_HALF, z1, eye, horizon, width),
        this.project(RUNWAY_HALF, z2, eye, horizon, width),
        this.project(-RUNWAY_HALF, z2, eye, horizon, width),
      ];
      if (corners.some((corner) => !corner)) continue;
      ctx.fillStyle = '#607D8B';
      ctx.beginPath();
      corners.forEach((corner, index) => {
        if (!corner) return;
        if (index === 0) ctx.moveTo(corner.x, corner.y);
        else ctx.lineTo(corner.x, corner.y);
      });
      ctx.closePath();
      ctx.fill();

      const dash = this.project(0, (z1 + z2) / 2, eye, horizon, width);
      if (dash && Math.floor(z1 / step) % 2 === 0) {
        const dw = Math.max(2, Math.min(18, 8 * dash.scale));
        const dh = Math.max(4, Math.min(90, 64 * dash.scale));
        ctx.fillStyle = '#FFFDE7';
        ctx.fillRect(dash.x - dw / 2, dash.y - dh, dw, dh);
      }
    }
  }

  private drawSprite(ctx: CanvasRenderingContext2D, sprite: Sprite): void {
    const w = 42 * sprite.scale;
    const h = (sprite.kind === 'tower' ? 78 : sprite.kind === 'tree' ? 54 : 46) * sprite.scale;
    if (h < 3 || h > 260 || w > 320) return;
    ctx.save();
    ctx.globalAlpha = sprite.alpha;
    ctx.translate(sprite.x, sprite.y);

    if (sprite.kind === 'cloud') {
      const puff = 150 * sprite.scale;
      ctx.fillStyle = `rgba(255, 255, 255, ${0.92 * sprite.alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, -puff * 0.35, puff, puff * 0.42, 0, 0, Math.PI * 2);
      ctx.ellipse(-puff * 0.7, -puff * 0.15, puff * 0.72, puff * 0.36, 0, 0, Math.PI * 2);
      ctx.ellipse(puff * 0.65, -puff * 0.12, puff * 0.66, puff * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (sprite.kind === 'tree') {
      ctx.fillStyle = '#6D4C41';
      ctx.fillRect(-w * 0.08, -h * 0.45, w * 0.16, h * 0.45);
      ctx.fillStyle = sprite.tint > 0.5 ? '#43A047' : '#2E7D32';
      ctx.beginPath();
      ctx.arc(0, -h * 0.62, w * 0.55, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const roof = ROOF_COLORS[Math.floor(sprite.tint * ROOF_COLORS.length) % ROOF_COLORS.length];
      ctx.fillStyle = sprite.kind === 'tower' ? '#CFD8DC' : '#FFF8E1';
      ctx.strokeStyle = '#3E2723';
      ctx.lineWidth = Math.max(1.5, 2.5 * Math.min(2, sprite.scale));
      ctx.beginPath();
      ctx.rect(-w / 2, -h, w, h);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = roof;
      ctx.beginPath();
      if (sprite.kind === 'tower') {
        ctx.fillRect(-w / 2, -h - h * 0.08, w, h * 0.1);
      } else {
        ctx.moveTo(-w * 0.62, -h);
        ctx.lineTo(0, -h - h * 0.48);
        ctx.lineTo(w * 0.62, -h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#81D4FA';
      const win = Math.max(2, w * 0.16);
      ctx.fillRect(-w * 0.22, -h * 0.62, win, win);
      ctx.fillRect(w * 0.06, -h * 0.62, win, win);
    }
    ctx.restore();
  }

  private drawGaugeFace(ctx: CanvasRenderingContext2D, r: number): void {
    ctx.fillStyle = '#1A2332';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ECEFF1';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawNeedle(ctx: CanvasRenderingContext2D, angle: number, length: number, color: string): void {
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(length, 3.5);
    ctx.lineTo(length, -3.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSixPack(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const r = Math.max(34, Math.min(52, width / 18));
    const gap = r * 0.42;
    const total = r * 12 + gap * 5;
    const y = height - r - 22;
    const panelTop = y - r - 16;
    ctx.fillStyle = 'rgba(18, 24, 38, 0.82)';
    ctx.beginPath();
    ctx.roundRect(width / 2 - total / 2 - 18, panelTop, total + 36, r * 2 + 46, 18);
    ctx.fill();

    const labels = ['SPEED', 'HORIZON', 'ALT', 'TURN', 'HEADING', 'CLIMB'];
    labels.forEach((label, index) => {
      const cx = width / 2 - total / 2 + r + index * (r * 2 + gap);
      ctx.save();
      ctx.translate(cx, y);
      this.drawGaugeFace(ctx, r);

      if (index === 0) {
        const start = 0.75 * Math.PI;
        const sweep = 1.55 * Math.PI;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, start, start + sweep);
        ctx.stroke();
        const v1 = start + (V1_KNOTS / MAX_KNOTS) * sweep;
        ctx.strokeStyle = '#69F0AE';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(Math.cos(v1) * r * 0.5, Math.sin(v1) * r * 0.5);
        ctx.lineTo(Math.cos(v1) * r * 0.72, Math.sin(v1) * r * 0.72);
        ctx.stroke();
        ctx.fillStyle = '#69F0AE';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('V1', Math.cos(v1) * r * 0.36, Math.sin(v1) * r * 0.36 + 3);
        this.drawNeedle(ctx, start + (this.speed / MAX_KNOTS) * sweep, r * 0.58, '#FFFFFF');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.fillText(`${Math.round(this.speed)}`, 0, r * 0.38);
      } else if (index === 1) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.clip();
        ctx.rotate(-this.bank);
        ctx.translate(0, this.pitch * 1.5);
        ctx.fillStyle = '#4FC3F7';
        ctx.fillRect(-r * 2, -r * 3, r * 4, r * 3);
        ctx.fillStyle = '#8D6E63';
        ctx.fillRect(-r * 2, 0, r * 4, r * 3);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(r, 0);
        ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.45, 0);
        ctx.lineTo(-r * 0.16, 0);
        ctx.moveTo(r * 0.16, 0);
        ctx.lineTo(r * 0.45, 0);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, r * 0.16);
        ctx.stroke();
      } else if (index === 2) {
        const shown = this.onGround ? 0 : this.altitude;
        const ang = -Math.PI / 2 + ((shown % 1000) / 1000) * Math.PI * 2;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        this.drawNeedle(ctx, ang, r * 0.55, '#FFFFFF');
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(shown)}`, 0, r * 0.4);
      } else if (index === 3) {
        const tilt = Math.max(-0.7, Math.min(0.7, Math.sin(this.bank) * 0.75));
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, r * 0.35);
        ctx.lineTo(r * 0.5, r * 0.35);
        ctx.stroke();
        ctx.save();
        ctx.rotate(tilt);
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.46, 0);
        ctx.lineTo(r * 0.46, 0);
        ctx.lineTo(r * 0.2, r * 0.16);
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r * 0.22);
        ctx.stroke();
        ctx.restore();
      } else if (index === 4) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
        ctx.clip();
        ctx.rotate(-this.heading);
        const marks: Array<[string, number]> = [
          ['N', -Math.PI / 2],
          ['E', 0],
          ['S', Math.PI / 2],
          ['W', Math.PI],
        ];
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const [letter, ang] of marks) {
          ctx.fillText(letter, Math.cos(ang) * r * 0.48, Math.sin(ang) * r * 0.48);
        }
        ctx.restore();
        ctx.fillStyle = '#FFD54F';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.72);
        ctx.lineTo(6, -r * 0.52);
        ctx.lineTo(-6, -r * 0.52);
        ctx.closePath();
        ctx.fill();
      } else {
        const clamped = Math.max(-3000, Math.min(3000, this.vsFpm));
        const ang = -clamped / 3000 * (Math.PI * 0.7);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.62, -Math.PI * 0.85, -Math.PI * 0.15);
        ctx.stroke();
        this.drawNeedle(ctx, -Math.PI / 2 + ang, r * 0.55, '#FFFFFF');
      }

      ctx.restore();
      ctx.fillStyle = '#ECEFF1';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, y + r + 12);
    });
  }

  private drawPrompt(ctx: CanvasRenderingContext2D, width: number): void {
    if (!this.onGround || this.crashTimer > 0) return;
    const takeoff = this.speed >= V1_KNOTS;
    const text = takeoff ? 'Pull down!' : 'Push Green!';
    const pulse = 1 + Math.sin(this.time * 5) * 0.04;
    ctx.save();
    ctx.translate(width / 2, 78);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(20, 28, 48, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-170, -36, 340, 72, 20);
    ctx.fill();
    ctx.fillStyle = takeoff ? '#FFD54F' : '#66BB6A';
    ctx.beginPath();
    ctx.arc(-108, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    if (takeoff) {
      ctx.strokeStyle = '#1A2332';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-108, -8);
      ctx.lineTo(-108, 10);
      ctx.lineTo(-116, 2);
      ctx.moveTo(-108, 10);
      ctx.lineTo(-100, 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 24, 2);
    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const look = BIOME_LOOK[this.biomeAt(this.x, this.z)];
    const horizon = height * 0.44;
    const eye = EYE_ON_GROUND + Math.max(0, this.altitude);
    const pitchPx = this.pitch * 8;

    ctx.save();
    ctx.translate(width / 2, horizon);
    ctx.rotate(-this.bank);
    ctx.translate(0, pitchPx);
    ctx.translate(-width / 2, -horizon);

    const sky = ctx.createLinearGradient(0, -height, 0, horizon);
    sky.addColorStop(0, look.skyTop);
    sky.addColorStop(1, look.skyBottom);
    ctx.fillStyle = sky;
    ctx.fillRect(-width, -height * 2, width * 3, horizon + height * 2);

    const sunDelta = wrapAngle(0.22 - this.heading);
    if (Math.abs(sunDelta) < 1.15) {
      const sunX = width / 2 + Math.tan(sunDelta) * FOCAL * 0.9;
      ctx.fillStyle = '#FFE082';
      ctx.beginPath();
      ctx.arc(sunX, horizon - 130, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = look.hill;
    ctx.beginPath();
    ctx.moveTo(-width, horizon);
    for (let sx = -width; sx <= width * 2; sx += 36) {
      const hump = 22 + Math.sin(sx * 0.008 + this.heading * 3 + this.z * 0.00035) * 16;
      ctx.lineTo(sx, horizon - hump);
    }
    ctx.lineTo(width * 2, horizon + 40);
    ctx.lineTo(-width, horizon + 40);
    ctx.fill();

    ctx.fillStyle = look.ground;
    ctx.fillRect(-width, horizon, width * 3, height * 3);
    this.drawBiomeGround(ctx, width, horizon, eye);
    this.drawGroundGrid(ctx, width, horizon, eye);
    this.drawRunway(ctx, width, horizon, eye);
    this.collectSprites(eye, horizon, width);
    for (const sprite of this.sprites) this.drawSprite(ctx, sprite);
    ctx.restore();

    ctx.fillStyle = '#546E7A';
    ctx.beginPath();
    ctx.moveTo(width / 2 - 48, height - 150);
    ctx.lineTo(width / 2 + 48, height - 150);
    ctx.lineTo(width / 2 + 16, height - 196);
    ctx.lineTo(width / 2 - 16, height - 196);
    ctx.closePath();
    ctx.fill();

    this.drawPrompt(ctx, width);
    this.drawSixPack(ctx, width, height);

    if (this.crashTimer > 0) {
      const alpha = Math.min(0.72, this.crashTimer * 1.4);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#1A237E';
      ctx.font = '800 42px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Back to the runway!', width / 2, height * 0.38);
    }
  }
}

export const skyPilotGameDefinition: ArcadeGameDefinition<FlightAction> = {
  id: 'sky-pilot',
  title: 'Sky Pilot',
  subtitle: 'Take off and fly over towns and farms!',
  accentColor: '#1E88E5',
  developmental: {
    parentCategory: 'Motion & Space',
    primaryTags: ['C1'],
    secondaryTags: ['A1'],
  },
  controls: [
    { action: 'slower', button: 'RED', label: 'Slower', icon: 'brake' },
    { action: 'faster', button: 'GREEN', label: 'Faster', icon: 'engine' },
  ],
  renderCover(ctx, width, height, timeSec) {
    const horizon = height * 0.52;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#64B5F6');
    sky.addColorStop(1, '#E3F2FD');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);
    ctx.fillStyle = '#FFE082';
    ctx.beginPath();
    ctx.arc(width * 0.78, height * 0.18, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const cloudX = (timeSec * 18) % (width + 40) - 20;
    ctx.beginPath();
    ctx.ellipse(cloudX, height * 0.22, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7CB342';
    ctx.fillRect(0, horizon, width, height - horizon);
    ctx.fillStyle = '#607D8B';
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - 18, height);
    ctx.lineTo(width * 0.5 + 18, height);
    ctx.lineTo(width * 0.5 + 4, horizon);
    ctx.lineTo(width * 0.5 - 4, horizon);
    ctx.fill();
    ctx.fillStyle = '#FFF8E1';
    ctx.fillRect(width * 0.22, horizon - 28, 26, 28);
    ctx.fillStyle = '#EF5350';
    ctx.beginPath();
    ctx.moveTo(width * 0.2, horizon - 28);
    ctx.lineTo(width * 0.35, horizon - 28);
    ctx.lineTo(width * 0.35, horizon - 40);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(width, horizon);
    ctx.stroke();
  },
  create(context) {
    return new SkyPilotGame(context);
  },
};
