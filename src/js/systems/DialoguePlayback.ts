/** Owns delayed work for a single dialogue run and ignores callbacks from older runs. */
export class DialoguePlayback {
  private revision = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  public get current(): number {
    return this.revision;
  }

  public reset(): number {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    return ++this.revision;
  }

  public after(revision: number, delay: number, callback: () => void): () => void {
    if (revision !== this.revision) return () => {};
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (revision === this.revision) callback();
    }, delay);
    this.timers.add(timer);
    return () => {
      clearTimeout(timer);
      this.timers.delete(timer);
    };
  }
}
