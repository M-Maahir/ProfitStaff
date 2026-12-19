import type {
  CalculationDefaults,
  MarginCalculateRequest,
  MarginCalculateResponse,
} from "@/lib/types";

function isLoopbackHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";
  if (!configured) return "";
  try {
    const apiHost = new URL(configured).hostname;
    // Phone and tunnel pages cannot reach a loopback API on the developer machine.
    if (isLoopbackHost(apiHost)) return "";
  } catch {
    return configured;
  }
  return configured;
}

export async function calculateMargin(
  request: MarginCalculateRequest,
): Promise<MarginCalculateResponse> {
  const response = await fetch(`${apiBase()}/api/v1/calculate-margin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });

  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.detail) {
        detail =
          typeof body.detail === "string"
            ? body.detail
            : JSON.stringify(body.detail);
      }
    } catch {
      // ignore parse errors
    }
    throw new Error(detail);
  }

  return response.json() as Promise<MarginCalculateResponse>;
}

export async function fetchCalculationDefaults(): Promise<CalculationDefaults> {
  const response = await fetch(`${apiBase()}/api/v1/calculation-defaults`);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }
  return response.json() as Promise<CalculationDefaults>;
}
