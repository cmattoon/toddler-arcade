import { ArcadeGameDefinition } from '../core/types';
import { shapeSpinnerGameDefinition } from './shapespinner';
import { animalDoorsGameDefinition } from './animaldoors';
import { musicGardenGameDefinition } from './musicgarden';
import { carsHornsGameDefinition } from './carshorns';
import { shapeStackerGameDefinition } from './shapesorter';
import { stuntRampGameDefinition } from './stuntramp';
import { shapeColorMatchGameDefinition } from './shapematch';
import { vehicleMatchGameDefinition } from './vehiclematch';
import { garageMatchGameDefinition } from './garagematch';
import { trainGameDefinition } from './train';
import { conductorGameDefinition } from './conductor';
import { carWashGameDefinition } from './carwash';
import { laserPilotGameDefinition } from './laserpilot';
import { skyPilotGameDefinition } from './skypilot';

/**
 * Register all 14 games/apps available in the Toddler Arcade grid:
 * - Slot 0: Shape Spinner (focused single-icon 3D shape, color & joystick spin)
 * - Immediate cause-and-effect & button-mashing favorites
 *   (Peekaboo Doors, Music & Bubbles, Cars & Horns, Block Stacker, Stunt Ramp Garage)
 * - Matching, Trains & Vehicle Routines
 *   (Color Match, Vehicle Match, Color Garages, Choo-Choo Train, Cab Conductor, Bubble Car Wash)
 * - Laser Pilot (joystick flight, color lasers, rocks that only pop when hit)
 * - Sky Pilot (runway takeoff, cockpit view, stick to climb, dive, and turn)
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const GAME_REGISTRY: ArcadeGameDefinition<any>[] = [
  shapeSpinnerGameDefinition,
  animalDoorsGameDefinition,
  musicGardenGameDefinition,
  carsHornsGameDefinition,
  shapeStackerGameDefinition,
  stuntRampGameDefinition,
  shapeColorMatchGameDefinition,
  vehicleMatchGameDefinition,
  garageMatchGameDefinition,
  trainGameDefinition,
  conductorGameDefinition,
  carWashGameDefinition,
  laserPilotGameDefinition,
  skyPilotGameDefinition,
];
