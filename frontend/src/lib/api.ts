import type {
  CalculationDefaults,
  MarginCalculateRequest,
  MarginCalculateResponse,
} from "@/lib/types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8000";

export async function calculateMargin(
  request: MarginCalculateRequest,
): Promise<MarginCalculateResponse> {
  const response = await fetch(`${API_BASE}/api/v1/calculate-margin`, {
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
  const response = await fetch(`${API_BASE}/api/v1/calculation-defaults`);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status})`);
  }
  return response.json() as Promise<CalculationDefaults>;
}
