export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** Reading localStorage can itself fail, so it is only touched when used. */
export const deviceStorage: DeviceStorage = {
  getItem: (name) => window.localStorage.getItem(name),
  setItem: (name, text) => window.localStorage.setItem(name, text),
};

/** One saved value. It is kept in memory if the device refuses to save it. */
export class DeviceSave<T> {
  #unsaved?: { value: T };

  constructor(
    private readonly storage: DeviceStorage,
    private readonly name: string,
    private readonly isValid: (saved: unknown) => saved is T,
  ) {}

  /** Gives nothing if there is no save, or it is damaged. */
  read(): T | undefined {
    if (this.#unsaved) return this.#unsaved.value;
    try {
      const saved: unknown = JSON.parse(this.storage.getItem(this.name) ?? 'null');
      return this.isValid(saved) ? saved : undefined;
    } catch {
      return undefined;
    }
  }

  write(value: T): void {
    try {
      this.storage.setItem(this.name, JSON.stringify(value));
      this.#unsaved = undefined;
    } catch {
      this.#unsaved = { value };
    }
  }
}
