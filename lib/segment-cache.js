// Byte-budgeted in-RAM cache for Plex segment bytes (spec §6.5).
//
// Key format: `${room}:${epoch}:${upstreamPathWithoutToken}` — this module
// stores whatever key string it is given and never parses it, except that
// `clear(room)` matches the `${room}:` prefix.
//
// Budget: `CACHE_MB` env var (megabytes, default 256), read at construction
// time. Insertion-ordered (Map iteration order); when over budget after an
// insert, the OLDEST entries are evicted first.
//
// `getOrFetch(key, fetcher)` always returns a Promise<Buffer>:
//   - cached key      -> Promise resolving to the stored Buffer
//   - in-flight key   -> the SAME in-flight promise (de-duplication)
//   - miss            -> runs fetcher(), stores the Buffer, resolves with it
// A failed fetcher is never cached and its in-flight entry is cleared, so a
// later caller for the same key retries the fetcher.

const MB = 1024 * 1024;

export class SegmentCache {
  /**
   * @param {number} [budgetBytes] optional exact byte budget (tests); when
   *        omitted, the budget comes from the `CACHE_MB` env var (default 256 MB).
   */
  constructor(budgetBytes) {
    const envMb = Number(process.env.CACHE_MB);
    const envBudget = Number.isFinite(envMb) && envMb > 0 ? envMb * MB : 256 * MB;
    this.budgetBytes = budgetBytes === undefined ? envBudget : budgetBytes;
    /** @type {Map<string, {buf: Buffer, bytes: number}>} insertion-ordered */
    this.entries = new Map();
    /** @type {Map<string, Promise<Buffer>>} */
    this.inflight = new Map();
    this.usedBytes = 0;
  }

  /**
   * Return the cached Buffer, or a promise that will be (after one upstream
   * fetch). Concurrent callers for the same key share one in-flight promise.
   * @param {string} key
   * @param {() => (Buffer | Promise<Buffer>)} fetcher
   * @returns {Promise<Buffer>}
   */
  getOrFetch(key, fetcher) {
    const hit = this.entries.get(key);
    if (hit) return Promise.resolve(hit.buf);
    const pending = this.inflight.get(key);
    if (pending) return pending;
    const promise = Promise.resolve(fetcher()).then(
      (buf) => {
        this.inflight.delete(key);
        this.store(key, buf);
        return buf;
      },
      (err) => {
        // Failed fetches are not cached; clear the in-flight entry so later
        // callers retry the fetcher.
        this.inflight.delete(key);
        throw err;
      }
    );
    this.inflight.set(key, promise);
    return promise;
  }

  store(key, buf) {
    const bytes = buf.length;
    const prev = this.entries.get(key);
    if (prev) {
      this.usedBytes -= prev.bytes;
      this.entries.delete(key);
    }
    this.entries.set(key, { buf, bytes });
    this.usedBytes += bytes;
    while (this.usedBytes > this.budgetBytes && this.entries.size > 0) {
      const oldest = this.entries.keys().next().value;
      const evicted = this.entries.get(oldest);
      this.entries.delete(oldest);
      this.usedBytes -= evicted.bytes;
    }
  }

  /** Drop every entry (cached or in-flight) whose key starts with `${room}:`. */
  clear(room) {
    const prefix = `${room}:`;
    for (const key of [...this.entries.keys()]) {
      if (key.startsWith(prefix)) {
        this.usedBytes -= this.entries.get(key).bytes;
        this.entries.delete(key);
      }
    }
    for (const key of [...this.inflight.keys()]) {
      if (key.startsWith(prefix)) this.inflight.delete(key);
    }
  }

  /** @returns {{bytes: number, entries: number}} */
  stats() {
    return { bytes: this.usedBytes, entries: this.entries.size };
  }
}

export default SegmentCache;
