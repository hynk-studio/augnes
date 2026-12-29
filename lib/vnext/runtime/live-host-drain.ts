import { LiveNativeHostRunServiceErrorV01 } from "./live-native-host-run-error";

// A request can be reading its body when a drain starts and ends. Reopening
// always creates a new admission epoch. No request or ticket is serialized.
export type LiveAdmissionV01 = { check(): void; checkCoordinated?: () => void; finish(): void };

function refused(): never {
  throw new LiveNativeHostRunServiceErrorV01("live_host_draining", 503);
}

export class LiveHostDrainV01 {
  #open: object | null = {};
  #drain?: object;
  #requests = new Set<LiveAdmissionV01>();
  #handoffs = new WeakSet<LiveAdmissionV01>();
  #controllers = 0;
  #uncertain = false;

  constructor(
    private readonly current: () => boolean,
    private readonly external?: () => string | null,
  ) {}

  accepting() {
    return !!this.#open && !this.#uncertain && this.current();
  }

  // Capture before the first await. Only work-producing actions call check.
  // Reads and control operations keep their original authorization checks.
  request(): LiveAdmissionV01 {
    const epoch = this.current() ? this.#open : null;
    const revision = this.external?.();
    const check = () => {
      if (!this.#requests.has(ticket) || epoch !== this.#open || !this.accepting() ||
          revision === null || (this.external && revision !== this.external())) refused();
    };
    const ticket: LiveAdmissionV01 = {
      check,
      checkCoordinated: this.external && check,
      finish: () => { this.#requests.delete(ticket); },
    };
    this.#requests.add(ticket);
    return ticket;
  }

  async admit<T>(action: (ticket: LiveAdmissionV01) => Promise<T>): Promise<T> {
    const ticket = this.request();
    try {
      ticket.check();
      this.#handoffs.add(ticket);
      return await action(ticket);
    } finally {
      this.#handoffs.delete(ticket);
      ticket.finish();
    }
  }

  // Repository owners hold their original request through the post-commit
  // handoff. No new admission can take the place of a committed request.
  checkHandoff(ticket?: LiveAdmissionV01) {
    if (!ticket || !this.#handoffs.delete(ticket) || !this.#requests.has(ticket) || !this.current()) refused();
  }

  trackController() {
    this.#controllers++;
    return (uncertain: boolean) => {
      if (uncertain) this.#uncertain = true;
      this.#controllers--;
    };
  }

  begin() {
    if (!this.#open || !this.current()) refused();
    this.#open = null;
    const key = this.#drain = {};
    const valid = () => this.#drain === key && this.current();
    const inspect = () => ({
      status: !valid() || this.#uncertain ? "hold" as const :
        this.#controllers || this.#requests.size ? "draining" as const : "drained" as const,
      requests: this.#requests.size,
      controllers: this.#controllers,
    });
    return Object.freeze({
      inspect,
      abort: () => {
        if (!valid() || this.#uncertain) refused();
        this.#drain = undefined;
        this.#open = {};
      },
      // Seal only local admission. Never stop a service or change a pin here.
      seal: () => {
        if (inspect().status !== "drained") refused();
        this.#drain = undefined;
      },
    });
  }

  close() {
    this.#open = null;
    this.#drain = undefined;
  }
}
