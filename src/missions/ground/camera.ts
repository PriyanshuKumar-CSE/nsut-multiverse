import { SCREEN } from '../../core/screen';

/** A place on the ground, in metres. `y` is up. */
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Where a place is on the screen. `size` is how many pixels a metre is there, and `far` is how many metres away it is. */
export interface OnScreen {
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly far: number;
}

/** Turns places on the ground into places on the screen, so near things are big and far things are small. */
export class Camera {
  readonly #from: Place;
  readonly #across: { x: number; z: number };
  readonly #ahead: { x: number; z: number };
  readonly #down: { sin: number; cos: number };
  readonly #zoom: number;

  constructor(from: Place, to: Place, angle: number) {
    const [x, z] = [to.x - from.x, to.z - from.z];
    const flat = Math.hypot(x, z);
    const down = Math.atan2(from.y - to.y, flat);
    this.#from = from;
    this.#ahead = { x: x / flat, z: z / flat };
    this.#across = { x: -z / flat, z: x / flat };
    this.#down = { sin: Math.sin(down), cos: Math.cos(down) };
    this.#zoom = SCREEN.height / 2 / Math.tan((angle * Math.PI) / 360);
  }

  see({ x, y, z }: Place): OnScreen {
    const [right, up, ahead] = [
      (x - this.#from.x) * this.#across.x + (z - this.#from.z) * this.#across.z,
      y - this.#from.y,
      (x - this.#from.x) * this.#ahead.x + (z - this.#from.z) * this.#ahead.z,
    ];
    const far = ahead * this.#down.cos - up * this.#down.sin;
    const size = this.#zoom / Math.max(far, 0.05);
    return { x: SCREEN.width / 2 + right * size, y: SCREEN.height / 2 - (up * this.#down.cos + ahead * this.#down.sin) * size, size, far };
  }

  /** Where the sky meets the ground. */
  get horizon(): number {
    return SCREEN.height / 2 - (this.#down.sin / this.#down.cos) * this.#zoom;
  }

  /** Which way it looks, in full turns times 2π. */
  get heading(): number {
    return Math.atan2(this.#ahead.x, -this.#ahead.z);
  }

  get zoom(): number {
    return this.#zoom;
  }
}
