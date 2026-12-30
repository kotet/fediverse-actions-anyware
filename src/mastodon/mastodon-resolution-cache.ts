/**
 * How many resolutions one cache remembers at once.
 *
 * Bounded because a timeline scrolled for long enough would otherwise keep every
 * post ever acted on.
 */
const MAX_REMEMBERED_RESOLUTIONS = 200;

/**
 * Remembers where things of another instance turned out to live on the home
 * instance, so acting on the same one again (undoing what was just done, most of
 * all) costs one round trip instead of two.
 *
 * Only identity is meant to be kept, never state that goes stale: where a post or
 * an account lives on the instance does not change, whether it is favourited or
 * followed does. The cache is lost whenever the background script is unloaded,
 * which costs nothing but the saved round trip.
 *
 * Resolutions still on their way are shared as well, so a click landing during
 * the one its own press started waits for that instead of asking the instance a
 * second time.
 */
export class ResolutionCache<Resolved> {
  private readonly remembered = new Map<string, Resolved>();
  private readonly inFlight = new Map<string, Promise<Resolved | null>>();

  /**
   * Answers with the resolution remembered or under way for `key`, or starts one
   * with `resolve`.
   *
   * A `null` resolution is not remembered: fetching what the instance does not
   * know yet is exactly what resolving asks it to do, so the next attempt may
   * well succeed. Throws whatever `resolve` throws.
   *
   * @param key Has to name the account acting as well as what is resolved, since
   *   each account resolves on its own instance.
   */
  async resolve(
    key: string,
    resolve: () => Promise<Resolved | null>,
  ): Promise<Resolved | null> {
    const remembered = this.remembered.get(key);
    if (remembered !== undefined) return remembered;
    const inFlight = this.inFlight.get(key);
    if (inFlight !== undefined) return await inFlight;

    const resolution = resolve();
    this.inFlight.set(key, resolution);
    try {
      const resolved = await resolution;
      if (resolved !== null) this.remember(key, resolved);
      return resolved;
    } finally {
      this.inFlight.delete(key);
    }
  }

  /** Forgets every remembered resolution, which changes nothing but latency. */
  clear(): void {
    this.remembered.clear();
  }

  private remember(key: string, resolved: Resolved): void {
    // A Map yields its keys in insertion order, so the first one is the oldest.
    if (this.remembered.size >= MAX_REMEMBERED_RESOLUTIONS) {
      const oldest = this.remembered.keys().next();
      if (!oldest.done) this.remembered.delete(oldest.value);
    }
    this.remembered.set(key, resolved);
  }
}
