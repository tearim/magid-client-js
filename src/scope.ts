// The lifetime of a piece of UI: everything it starts (timers, listeners, store subscriptions, child pieces) is
// registered here and undone by dispose(). Plays the role of React's effect cleanups.
export class Scope {
  private cleanups: (() => void)[] = [];
  private disposed = false;
  private parent: Scope | undefined;
  private errorHandler: ((error: unknown) => void) | undefined;

  get alive(): boolean {
    return !this.disposed;
  }

  add(cleanup: () => void): void {
    if (this.disposed) cleanup();
    else this.cleanups.push(cleanup);
  }

  // Where an exception in this scope's callbacks goes (here or in its children's): React's error boundary.
  catchErrors(handler: (error: unknown) => void): void {
    this.errorHandler = handler;
  }

  // Runs `fn`; an exception goes to the nearest handler (catchErrors) up the scopes, and is thrown on without one.
  run(fn: () => void): void {
    try {
      fn();
    } catch (error) {
      const handler = this.nearestHandler();
      if (!handler) throw error;
      handler(error);
    }
  }

  private nearestHandler(): ((error: unknown) => void) | undefined {
    return this.errorHandler ?? this.parent?.nearestHandler();
  }

  timeout(fn: () => void, ms: number): () => void {
    const id = setTimeout(() => { if (!this.disposed) this.run(fn); }, ms);
    const cancel = () => clearTimeout(id);
    this.add(cancel);
    return cancel;
  }

  interval(fn: () => void, ms: number): () => void {
    const id = setInterval(() => { if (!this.disposed) this.run(fn); }, ms);
    const cancel = () => clearInterval(id);
    this.add(cancel);
    return cancel;
  }

  listen(target: EventTarget, type: string, listener: (event: Event) => void): void {
    const guarded = (event: Event) => { if (!this.disposed) this.run(() => listener(event)); };
    target.addEventListener(type, guarded);
    this.add(() => target.removeEventListener(type, guarded));
  }

  // A scope that ends with this one, or earlier by its own dispose().
  child(): Scope {
    const child = new Scope();
    child.parent = this;
    this.add(() => child.dispose());
    return child;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const cleanups = this.cleanups.splice(0).reverse();
    for (const cleanup of cleanups) cleanup();
  }
}
