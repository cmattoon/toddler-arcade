import { MergedColorButton } from '../../core/types';

/**
 * Cartoon vehicles for Vehicle Match.
 * A shape is not tied to a color: the same car, bus, plane, boat, or fire truck
 * can be red, green, blue, or yellow. Marked vehicles are white with a large field
 * of one color (stripe, cross, cargo box) so the hue is obvious.
 * Paints stay inside one cabinet family — no orange, purple, teal, or lime.
 * Windows on solid vehicles are small and pale. Markings never introduce a second bin color
 * (a green ambulance has a green cross, a blue taxi has a blue sign).
 */

export type VehicleKind =
  | 'taxi'
  | 'bus'
  | 'pickup'
  | 'racer'
  | 'fire'
  | 'ambulance'
  | 'car'
  | 'truck'
  | 'van'
  | 'plane'
  | 'boat'
  | 'sail'
  | 'heli'
  | 'box'
  | 'police';

export interface VehicleSpec {
  id: string;
  kind: VehicleKind;
  /** Used so two similar silhouettes are less likely to appear back to back. */
  family: string;
  color: MergedColorButton;
  /** Body color, or the marking color when `marked` is set. */
  face: string;
  light: string;
  dark: string;
  marked?: boolean;
}

const GLASS = '#E1F5FE';
const WHITE_BODY = '#F7F8FA';

interface Paint {
  face: string;
  light: string;
  dark: string;
}

/**
 * A dozen paints per bin. Red, green, and blue span deep to light and a little hue
 * (crimson vs scarlet, forest vs leaf, navy vs sky) without crossing into orange,
 * purple, teal, or lime. Yellow stays bright and saturated so it stays visible on
 * the cream wall and does not turn gold or orange.
 */
const PAINTS: Record<MergedColorButton, Paint[]> = {
  RED: [
    { face: '#7C1313', light: '#C74D4D', dark: '#470B0B' },
    { face: '#911612', light: '#D05C58', dark: '#490B09' },
    { face: '#9E1A1E', light: '#CF6E71', dark: '#460B0D' },
    { face: '#B81F14', light: '#DB7D76', dark: '#5C100A' },
    { face: '#CC1414', light: '#E08585', dark: '#6F0B0B' },
    { face: '#D71D2A', light: '#E1999E', dark: '#7E1118' },
    { face: '#D32A17', light: '#E1968E', dark: '#77180D' },
    { face: '#F01919', light: '#ECA2A2', dark: '#990A0A' },
    { face: '#ED3731', light: '#EEB7B5', dark: '#A9140F' },
    { face: '#E05256', light: '#ECCACB', dark: '#AD1F23' },
    { face: '#DC6860', light: '#EBCDCB', dark: '#B03027' },
    { face: '#AC1515', light: '#D77070', dark: '#520A0A' },
  ],
  GREEN: [
    { face: '#125E1C', light: '#42B351', dark: '#0D4514' },
    { face: '#137C1A', light: '#4DC755', dark: '#0B470F' },
    { face: '#1C8738', light: '#64C47D', dark: '#0E441C' },
    { face: '#1A9E1A', light: '#6ECF6E', dark: '#0B460B' },
    { face: '#1DBF18', light: '#83DB80', dark: '#0F640C' },
    { face: '#1BB139', light: '#7BD58D', dark: '#0D591C' },
    { face: '#14E128', light: '#94E69C', dark: '#0B8317' },
    { face: '#22BF56', light: '#8ED7A6', dark: '#12682F' },
    { face: '#2CE832', light: '#AEEAB0', dark: '#119C16' },
    { face: '#4BDD63', light: '#C3E9CA', dark: '#1FA335' },
    { face: '#60D65C', light: '#CCEBCB', dark: '#2DA329' },
    { face: '#1FE04C', light: '#A1E3B0', dark: '#12872D' },
  ],
  BLUE: [
    { face: '#10256A', light: '#3D5CC2', dark: '#0B1947' },
    { face: '#0F348A', light: '#4E75D0', dark: '#081C49' },
    { face: '#1D2E9A', light: '#727DCB', dark: '#0D1445' },
    { face: '#1A5BBC', light: '#81A5D9', dark: '#0D3063' },
    { face: '#167ADF', light: '#95BDE4', dark: '#0D4782' },
    { face: '#1E55EB', light: '#A4B7EA', dark: '#0D3296' },
    { face: '#2A91DF', light: '#AACBE4', dark: '#155A8E' },
    { face: '#49A8DF', light: '#C3DBEA', dark: '#1D73A5' },
    { face: '#5687DC', light: '#CBD7EB', dark: '#2354A9' },
    { face: '#65A7E2', light: '#CBDCEC', dark: '#2475BC' },
    { face: '#4B86D2', light: '#BCCEE6', dark: '#255493' },
    { face: '#1832B4', light: '#7989D7', dark: '#0C195A' },
  ],
  YELLOW: [
    { face: '#F5D400', light: '#F0E389', dark: '#8F7C00' },
    { face: '#FFE600', light: '#F2E892', dark: '#998A00' },
    { face: '#FFD900', light: '#F2E392', dark: '#998200' },
    { face: '#FFEB0A', light: '#F3EB9B', dark: '#A39600' },
    { face: '#FFE414', light: '#F4EAA4', dark: '#AD9900' },
    { face: '#FDED0D', light: '#F2EC9C', dark: '#A29702' },
    { face: '#FAD000', light: '#F1E08E', dark: '#947B00' },
    { face: '#FFE11F', light: '#F5EBAD', dark: '#B89F00' },
    { face: '#FBE62D', light: '#F4EEB8', dark: '#BEAB04' },
    { face: '#FFDA0A', light: '#F3E69B', dark: '#A38B00' },
    { face: '#F0DC00', light: '#F0E784', dark: '#8A7E00' },
    { face: '#FFE733', light: '#F7F1BF', dark: '#CCB400' },
  ],
};

const COLORS: MergedColorButton[] = ['RED', 'GREEN', 'BLUE', 'YELLOW'];

/** Every one of these silhouettes is built in all four colors. */
const SOLID_KINDS: Array<{ kind: VehicleKind; family: string }> = [
  { kind: 'car', family: 'car' },
  { kind: 'truck', family: 'truck' },
  { kind: 'van', family: 'van' },
  { kind: 'plane', family: 'plane' },
  { kind: 'pickup', family: 'pickup' },
  { kind: 'bus', family: 'bus' },
  { kind: 'boat', family: 'boat' },
  { kind: 'sail', family: 'sail' },
  { kind: 'racer', family: 'racer' },
  { kind: 'fire', family: 'fire' },
  { kind: 'taxi', family: 'taxi' },
  { kind: 'heli', family: 'heli' },
];

/** White body, one bold color. Same silhouettes as above where noted, still in every color. */
const MARKED_KINDS: Array<{ kind: VehicleKind; family: string }> = [
  { kind: 'ambulance', family: 'ambulance' },
  { kind: 'police', family: 'police' },
  { kind: 'bus', family: 'bus' },
  { kind: 'box', family: 'box' },
];

export const VEHICLES: VehicleSpec[] = COLORS.flatMap((color) => {
  const kinds = [...SOLID_KINDS, ...MARKED_KINDS];
  return kinds.map((def, index) => {
    const paint = PAINTS[color][index % PAINTS[color].length];
    const marked = MARKED_KINDS.includes(def);
    return {
      id: `${marked ? 'marked-' : ''}${def.kind}-${color.toLowerCase()}`,
      kind: def.kind,
      family: def.family,
      color,
      face: paint.face,
      light: paint.light,
      dark: paint.dark,
      marked,
    };
  });
});

export function vehicleById(id: string): VehicleSpec {
  const found = VEHICLES.find((vehicle) => vehicle.id === id);
  if (!found) {
    throw new Error(`Unknown vehicle ${id}`);
  }
  return found;
}

function paintShape(
  ctx: CanvasRenderingContext2D,
  fill: string,
  outline: string,
  whiteEdge = true
): void {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (whiteEdge) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  ctx.strokeStyle = outline;
  ctx.lineWidth = whiteEdge ? 2.3 : 4;
  ctx.stroke();
}

function fillGlass(ctx: CanvasRenderingContext2D, color: string): void {
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawShadow(ctx: CanvasRenderingContext2D, rx = 78): void {
  ctx.fillStyle = 'rgba(62, 39, 35, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 42, rx, 9, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawWheel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  angle: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = '#ECEFF1';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#546E7A';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-r * 0.32, 0);
  ctx.lineTo(r * 0.32, 0);
  ctx.moveTo(0, -r * 0.32);
  ctx.lineTo(0, r * 0.32);
  ctx.stroke();
  ctx.restore();
}

function drawHeadlight(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#90A4AE';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawSedan(
  ctx: CanvasRenderingContext2D,
  opts: {
    body: string;
    outline: string;
    window: string;
    whiteEdge?: boolean;
    stripe?: string;
    stripeText?: string;
    stripeTextColor?: string;
    roofSign?: boolean;
    signColor?: string;
    lightBar?: string;
    glow?: string;
  },
  wheelAngle: number
): void {
  drawShadow(ctx, 74);
  const whiteEdge = opts.whiteEdge !== false;

  ctx.beginPath();
  ctx.roundRect(-82, -26, 164, 40, [14, 18, 8, 8]);
  paintShape(ctx, opts.body, opts.outline, whiteEdge);

  ctx.beginPath();
  ctx.moveTo(-40, -24);
  ctx.lineTo(-24, -62);
  ctx.lineTo(36, -62);
  ctx.lineTo(54, -24);
  ctx.closePath();
  paintShape(ctx, opts.body, opts.outline, whiteEdge);

  ctx.beginPath();
  ctx.moveTo(-32, -30);
  ctx.lineTo(-20, -54);
  ctx.lineTo(2, -54);
  ctx.lineTo(2, -30);
  ctx.closePath();
  fillGlass(ctx, opts.window);

  ctx.beginPath();
  ctx.moveTo(10, -30);
  ctx.lineTo(10, -54);
  ctx.lineTo(30, -54);
  ctx.lineTo(44, -30);
  ctx.closePath();
  fillGlass(ctx, opts.window);

  if (opts.stripe) {
    ctx.fillStyle = opts.stripe;
    ctx.beginPath();
    ctx.roundRect(-74, -12, 148, 22, 6);
    ctx.fill();
    if (opts.stripeText) {
      ctx.fillStyle = opts.stripeTextColor ?? '#FFFFFF';
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(opts.stripeText, -4, -1);
    }
  }

  if (opts.roofSign) {
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.roundRect(-20, -80, 40, 16, 3);
    ctx.fill();
    ctx.fillStyle = opts.signColor ?? opts.body;
    ctx.font = '900 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI', 0, -72);
  }

  if (opts.lightBar) {
    ctx.fillStyle = opts.lightBar;
    ctx.strokeStyle = opts.outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-16, -78, 36, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = opts.glow ?? opts.lightBar ?? '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-4, -71, 3.2, 0, Math.PI * 2);
    ctx.arc(10, -71, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHeadlight(ctx, 74, -10);
  drawWheel(ctx, -48, 16, 14, wheelAngle);
  drawWheel(ctx, 48, 16, 14, wheelAngle);
}

function drawBus(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 102);
  const body = spec.marked ? WHITE_BODY : spec.face;
  ctx.beginPath();
  ctx.roundRect(-108, -58, 210, 70, 14);
  paintShape(ctx, body, spec.dark, !spec.marked);

  if (spec.marked) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(-108, -58, 210, 70, 14);
    ctx.clip();
    ctx.fillStyle = spec.face;
    ctx.fillRect(-108, -8, 210, 26);
    ctx.restore();
  } else {
    ctx.fillStyle = '#263238';
    ctx.fillRect(-98, -28, 190, 6);
    ctx.fillRect(-98, -10, 190, 6);
  }

  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.roundRect(-92 + i * 34, -50, 24, 16, 3);
    fillGlass(ctx, spec.marked ? spec.face : GLASS);
  }

  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 2.2;
  ctx.strokeRect(58, -26, 20, 28);

  drawHeadlight(ctx, 94, -4);
  drawWheel(ctx, -64, 16, 15, wheelAngle);
  drawWheel(ctx, 66, 16, 15, wheelAngle);
}

function drawPickup(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 86);
  ctx.beginPath();
  ctx.roundRect(-96, -16, 108, 30, 6);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(4, 14);
  ctx.lineTo(4, -22);
  ctx.lineTo(22, -52);
  ctx.lineTo(78, -52);
  ctx.lineTo(86, -22);
  ctx.lineTo(86, 14);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(24, -24);
  ctx.lineTo(32, -44);
  ctx.lineTo(70, -44);
  ctx.lineTo(74, -24);
  ctx.closePath();
  fillGlass(ctx, GLASS);

  drawHeadlight(ctx, 78, -4);
  drawWheel(ctx, -62, 16, 14, wheelAngle);
  drawWheel(ctx, 52, 16, 14, wheelAngle);
}

function drawRacer(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 88);

  ctx.beginPath();
  ctx.moveTo(-84, 12);
  ctx.lineTo(-84, -8);
  ctx.quadraticCurveTo(-20, -28, 48, -24);
  ctx.lineTo(90, -8);
  ctx.lineTo(90, 12);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(-4, -18);
  ctx.lineTo(8, -42);
  ctx.lineTo(40, -42);
  ctx.lineTo(52, -18);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(4, -22);
  ctx.lineTo(14, -36);
  ctx.lineTo(34, -36);
  ctx.lineTo(42, -22);
  ctx.closePath();
  fillGlass(ctx, GLASS);

  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-70, -8);
  ctx.lineTo(-70, -34);
  ctx.moveTo(-52, -8);
  ctx.lineTo(-52, -34);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-88, -42, 50, 10, 3);
  paintShape(ctx, spec.face, spec.dark);

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(-24, -6, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.dark;
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', -24, -5);

  drawHeadlight(ctx, 82, -2);
  drawWheel(ctx, -52, 12, 16, wheelAngle);
  drawWheel(ctx, 54, 12, 13, wheelAngle);
}

function drawFire(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 100);
  ctx.beginPath();
  ctx.roundRect(-104, -40, 132, 52, 8);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(22, 12);
  ctx.lineTo(22, -36);
  ctx.lineTo(42, -60);
  ctx.lineTo(90, -60);
  ctx.lineTo(90, 12);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(40, -30);
  ctx.lineTo(50, -52);
  ctx.lineTo(78, -52);
  ctx.lineTo(78, -30);
  ctx.closePath();
  fillGlass(ctx, GLASS);

  ctx.beginPath();
  ctx.roundRect(-96, -66, 112, 18, 3);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const x = -82 + i * 20;
    ctx.moveTo(x, -66);
    ctx.lineTo(x, -48);
  }
  ctx.stroke();

  drawHeadlight(ctx, 82, -6);
  drawWheel(ctx, -72, 16, 14, wheelAngle);
  drawWheel(ctx, -22, 16, 14, wheelAngle);
  drawWheel(ctx, 58, 16, 14, wheelAngle);
}

function drawCross(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  arm: number,
  thick: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x - thick / 2, y - arm / 2, thick, arm, 3);
  ctx.roundRect(x - arm / 2, y - thick / 2, arm, thick, 3);
  ctx.fill();
}

function drawAmbulance(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 92);
  ctx.beginPath();
  ctx.roundRect(-100, -58, 196, 74, 14);
  paintShape(ctx, WHITE_BODY, spec.dark, false);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-100, -58, 196, 74, 14);
  ctx.clip();
  ctx.fillStyle = spec.face;
  ctx.fillRect(-100, -6, 196, 28);
  ctx.restore();

  drawCross(ctx, -28, -30, 40, 14, spec.face);

  ctx.fillStyle = spec.face;
  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, -74, 40, 14, 4);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(48, -28);
  ctx.lineTo(62, -48);
  ctx.lineTo(84, -48);
  ctx.lineTo(84, -28);
  ctx.closePath();
  fillGlass(ctx, '#ECEFF1');

  drawHeadlight(ctx, 88, -8);
  drawWheel(ctx, -62, 18, 14, wheelAngle);
  drawWheel(ctx, 62, 18, 14, wheelAngle);
}

function drawTruck(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 92);
  ctx.beginPath();
  ctx.roundRect(-100, -46, 118, 58, 8);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(12, 12);
  ctx.lineTo(12, -28);
  ctx.lineTo(30, -54);
  ctx.lineTo(84, -54);
  ctx.lineTo(90, -24);
  ctx.lineTo(90, 12);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(32, -26);
  ctx.lineTo(40, -46);
  ctx.lineTo(74, -46);
  ctx.lineTo(78, -26);
  ctx.closePath();
  fillGlass(ctx, GLASS);

  drawHeadlight(ctx, 82, -4);
  drawWheel(ctx, -64, 16, 15, wheelAngle);
  drawWheel(ctx, 54, 16, 15, wheelAngle);
}

function drawVan(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 86);
  ctx.beginPath();
  ctx.moveTo(-90, 14);
  ctx.lineTo(-90, -40);
  ctx.quadraticCurveTo(-90, -66, -62, -66);
  ctx.lineTo(46, -66);
  ctx.lineTo(72, -34);
  ctx.lineTo(88, -34);
  ctx.lineTo(88, 14);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.roundRect(-72, -54, 30, 22, 4);
  fillGlass(ctx, GLASS);
  ctx.beginPath();
  ctx.roundRect(-34, -54, 30, 22, 4);
  fillGlass(ctx, GLASS);

  ctx.beginPath();
  ctx.moveTo(18, -54);
  ctx.lineTo(42, -54);
  ctx.lineTo(58, -36);
  ctx.lineTo(18, -36);
  ctx.closePath();
  fillGlass(ctx, GLASS);

  drawHeadlight(ctx, 80, -10);
  drawWheel(ctx, -58, 16, 14, wheelAngle);
  drawWheel(ctx, 56, 16, 14, wheelAngle);
}

function drawPlane(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 84);

  ctx.beginPath();
  ctx.roundRect(-78, -22, 156, 34, 16);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(-62, -18);
  ctx.lineTo(-98, -58);
  ctx.lineTo(-70, -58);
  ctx.lineTo(-40, -18);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(-86, -8);
  ctx.lineTo(-104, -20);
  ctx.lineTo(-72, -20);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.ellipse(0, -4, 52, 15, -0.45, 0, Math.PI * 2);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.ellipse(46, -16, 16, 10, 0, 0, Math.PI * 2);
  fillGlass(ctx, GLASS);

  ctx.save();
  ctx.translate(76, -10);
  ctx.rotate(wheelAngle);
  ctx.strokeStyle = '#455A64';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(0, 16);
  ctx.moveTo(-11, 0);
  ctx.lineTo(11, 0);
  ctx.stroke();
  ctx.restore();

  drawWheel(ctx, -16, 14, 8, wheelAngle);
  drawWheel(ctx, 30, 14, 8, wheelAngle);
}

function drawBoat(ctx: CanvasRenderingContext2D, spec: VehicleSpec): void {
  drawShadow(ctx, 80);
  ctx.beginPath();
  ctx.moveTo(-92, 4);
  ctx.lineTo(-74, 22);
  ctx.quadraticCurveTo(20, 30, 78, 8);
  ctx.lineTo(98, -6);
  ctx.lineTo(64, -18);
  ctx.lineTo(-80, -18);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.roundRect(-18, -50, 56, 34, 8);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.roundRect(-4, -42, 32, 16, 3);
  fillGlass(ctx, GLASS);
}

function drawSail(ctx: CanvasRenderingContext2D, spec: VehicleSpec): void {
  drawShadow(ctx, 70);
  ctx.beginPath();
  ctx.moveTo(-78, 2);
  ctx.quadraticCurveTo(-20, 30, 72, 4);
  ctx.lineTo(58, -12);
  ctx.lineTo(-64, -12);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.strokeStyle = '#455A64';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -10);
  ctx.lineTo(-4, -82);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -76);
  ctx.lineTo(0, -16);
  ctx.lineTo(52, -16);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);
}

function drawHeli(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 78);

  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.lineTo(-96, -18);
  ctx.lineTo(-96, -6);
  ctx.lineTo(-16, 8);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.moveTo(-96, -12);
  ctx.lineTo(-112, -36);
  ctx.lineTo(-78, -12);
  ctx.closePath();
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.ellipse(16, 2, 50, 26, 0, 0, Math.PI * 2);
  paintShape(ctx, spec.face, spec.dark);

  ctx.beginPath();
  ctx.ellipse(36, -2, 16, 12, 0, 0, Math.PI * 2);
  fillGlass(ctx, GLASS);

  ctx.strokeStyle = '#455A64';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, 24);
  ctx.lineTo(44, 24);
  ctx.moveTo(-2, 18);
  ctx.lineTo(-2, 24);
  ctx.moveTo(30, 18);
  ctx.lineTo(30, 24);
  ctx.stroke();

  ctx.save();
  ctx.translate(12, -32);
  ctx.rotate(wheelAngle);
  ctx.strokeStyle = '#455A64';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(-58, 0);
  ctx.lineTo(58, 0);
  ctx.moveTo(0, -6);
  ctx.lineTo(0, 6);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = spec.dark;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(12, -24);
  ctx.lineTo(12, -32);
  ctx.stroke();
}

function drawBox(ctx: CanvasRenderingContext2D, spec: VehicleSpec, wheelAngle: number): void {
  drawShadow(ctx, 96);
  ctx.beginPath();
  ctx.roundRect(-108, -68, 128, 80, 8);
  paintShape(ctx, spec.face, spec.dark);

  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-108, -28);
  ctx.lineTo(20, -28);
  ctx.moveTo(-44, -68);
  ctx.lineTo(-44, 12);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(16, 12);
  ctx.lineTo(16, -36);
  ctx.lineTo(34, -56);
  ctx.lineTo(86, -56);
  ctx.lineTo(92, -30);
  ctx.lineTo(92, 12);
  ctx.closePath();
  paintShape(ctx, WHITE_BODY, spec.dark, false);

  ctx.beginPath();
  ctx.moveTo(34, -32);
  ctx.lineTo(42, -48);
  ctx.lineTo(76, -48);
  ctx.lineTo(80, -32);
  ctx.closePath();
  fillGlass(ctx, '#ECEFF1');

  drawHeadlight(ctx, 84, -8);
  drawWheel(ctx, -70, 16, 15, wheelAngle);
  drawWheel(ctx, 58, 16, 15, wheelAngle);
}

export function drawVehicle(
  ctx: CanvasRenderingContext2D,
  spec: VehicleSpec,
  width: number,
  wheelAngle = 0
): void {
  const scale = width / 220;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.translate(0, 14);

  switch (spec.kind) {
    case 'taxi':
      drawSedan(
        ctx,
        {
          body: spec.face,
          outline: spec.dark,
          window: GLASS,
          roofSign: true,
          signColor: spec.light,
        },
        wheelAngle
      );
      break;
    case 'bus':
      drawBus(ctx, spec, wheelAngle);
      break;
    case 'pickup':
      drawPickup(ctx, spec, wheelAngle);
      break;
    case 'racer':
      drawRacer(ctx, spec, wheelAngle);
      break;
    case 'fire':
      drawFire(ctx, spec, wheelAngle);
      break;
    case 'ambulance':
      drawAmbulance(ctx, spec, wheelAngle);
      break;
    case 'car':
      drawSedan(ctx, { body: spec.face, outline: spec.dark, window: GLASS }, wheelAngle);
      break;
    case 'truck':
      drawTruck(ctx, spec, wheelAngle);
      break;
    case 'van':
      drawVan(ctx, spec, wheelAngle);
      break;
    case 'plane':
      drawPlane(ctx, spec, wheelAngle);
      break;
    case 'boat':
      drawBoat(ctx, spec);
      break;
    case 'sail':
      drawSail(ctx, spec);
      break;
    case 'heli':
      drawHeli(ctx, spec, wheelAngle);
      break;
    case 'box':
      drawBox(ctx, spec, wheelAngle);
      break;
    case 'police':
      drawSedan(
        ctx,
        {
          body: WHITE_BODY,
          outline: spec.dark,
          window: spec.face,
          whiteEdge: false,
          stripe: spec.face,
          stripeText: 'POLICE',
          stripeTextColor: '#FFFFFF',
          lightBar: spec.face,
          glow: spec.light,
        },
        wheelAngle
      );
      break;
    default: {
      const never: never = spec.kind;
      throw new Error(`Unhandled vehicle ${never}`);
    }
  }

  ctx.restore();
}
