export type MapFailure =
  | "configuration"
  | "unsupported"
  | "initialization"
  | "authorization"
  | "network"
  | "context_lost"
  | "library";
export function mapFailureMessage(code: MapFailure) {
  switch (code) {
    case "configuration":
      return "The map is not configured correctly. Event locations are still listed below.";
    case "unsupported":
      return "This device cannot provide the WebGL 2 graphics needed for the interactive map. Enable graphics acceleration or use the event locations below.";
    case "authorization":
      return "Map access was rejected. Please contact the site administrator; event locations remain available.";
    case "network":
      return "The map could not load its resources. Check your connection or content blocker, or use the event locations below.";
    case "context_lost":
      return "The browser lost its graphics connection. Event locations remain available while the map recovers.";
    case "library":
      return "The map software could not load. Refresh when your connection is available, or use the event locations below.";
    default:
      return "The interactive map could not start. Use the event locations below or try again.";
  }
}
// Inspect only known error fields. Never log the raw error, URL or public token.
export function classifyMapFailure(value: unknown): MapFailure {
  const error = value as { status?: number; message?: string } | undefined;
  if (error?.status === 401 || error?.status === 403) return "authorization";
  const message = typeof error?.message === "string" ? error.message : "";
  if (/webgl|context.*(creat|lost)|graphics/i.test(message))
    return "unsupported";
  if (/fetch|network|load|request/i.test(message)) return "network";
  return "initialization";
}
export type MapResource = { resize(): unknown; remove(): unknown };
export function startMapSession<T extends MapResource>(options: {
  supported: () => boolean;
  create: () => T;
  onFailure: (code: MapFailure) => void;
  observe?: (resize: () => void) => () => void;
  subscribeResize: (resize: () => void) => () => void;
}) {
  let resource: T | undefined;
  let stopResize: (() => void) | undefined;
  try {
    if (!options.supported()) {
      options.onFailure("unsupported");
      return null;
    }
    resource = options.create();
    const resize = () => {
      try {
        resource?.resize();
      } catch {
        options.onFailure("initialization");
      }
    };
    // A missing/broken ResizeObserver must not make a working WebGL map look unsupported.
    try {
      stopResize = options.observe?.(resize);
    } catch {
      /* use window resize below */
    }
    if (!stopResize) stopResize = options.subscribeResize(resize);
    let disposed = false;
    return {
      map: resource,
      dispose() {
        if (disposed) return;
        disposed = true;
        stopResize?.();
        try {
          resource?.remove();
        } catch {
          /* already removed after context loss */
        }
        resource = undefined;
      },
    };
  } catch (error) {
    stopResize?.();
    resource?.remove();
    options.onFailure(classifyMapFailure(error));
    return null;
  }
}
