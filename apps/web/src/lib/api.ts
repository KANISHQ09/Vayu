import type {
  Alternative,
  AirForecast,
  AirNow,
  City,
  CommunityAdvisory,
  GroupType,
  Household,
  IndoorResult,
  Language,
  PledgeId,
  Plan,
  Source,
  Summary,
} from "./types";

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError("offline");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(body?.error?.message ?? "unavailable");
  }
  return response.json();
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });

export const api = {
  cities: () => request<City[]>("/v1/cities"),
  airNow: (city: string) => request<AirNow>(`/v1/air/now?city=${encodeURIComponent(city)}`),
  forecast: (city: string) => request<AirForecast>(`/v1/air/forecast?city=${encodeURIComponent(city)}&hours=72`),
  plan: (household: Household, language: Language) => post<Plan>("/v1/plan/today", { household, language }),
  combined: (household: Household, action_ids: string[], language: Language) =>
    post<Summary & { action_ids: string[] }>("/v1/impact/combined", { household, action_ids, language }),
  indoor: (
    household: Household,
    language: Language,
    options: { windows_open_minutes: number; sealed: boolean; purifier_on: boolean; cooking_vented: boolean },
  ) => post<IndoorResult>("/v1/indoor/advice", { household, language, ...options }),
  alternatives: (household: Household, language: Language) =>
    post<{ weights: Record<string, number>; factors_version: string; items: Alternative[] }>("/v1/alternatives", {
      household,
      language,
    }),
  community: (body: {
    city: string;
    group_type: GroupType;
    households: number;
    participation_percent: number;
    pledges: PledgeId[];
    language: Language;
  }) => post<CommunityAdvisory>("/v1/community/advisory", body),
};

export interface ChatHandlers {
  onStatus: (stage: string) => void;
  onDelta: (text: string) => void;
  onDone: (done: { mode: string; sources: Source[]; category?: string }) => void;
  onError: () => void;
}

interface ChatBody {
  household: Household;
  language: Language;
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
}

interface StreamPayload {
  stage?: string;
  text?: string;
  mode?: string;
  sources?: Source[];
  category?: string;
}

type EventHandler = (payload: StreamPayload, handlers: ChatHandlers) => void;

const EVENT_HANDLERS: Record<string, EventHandler> = {
  status: (payload, handlers) => handlers.onStatus(payload.stage ?? "thinking"),
  delta: (payload, handlers) => handlers.onDelta(payload.text ?? ""),
  done: (payload, handlers) =>
    handlers.onDone({ mode: payload.mode ?? "rules", sources: payload.sources ?? [], category: payload.category }),
  error: (_, handlers) => handlers.onError(),
};
const FINAL_EVENTS = new Set(["done", "error"]);

/** Handles one server-sent event and reports whether it ended the stream. */
function dispatchFrame(frame: string, handlers: ChatHandlers): boolean {
  const event = frame.match(/^event: (.+)$/m)?.[1];
  const data = frame.match(/^data: (.+)$/m)?.[1];
  if (!event || !data) return false;
  const payload: StreamPayload = JSON.parse(data);
  EVENT_HANDLERS[event]?.(payload, handlers);
  return FINAL_EVENTS.has(event);
}

/** Reads the stream to its end and reports whether a final event arrived. */
async function readFrames(stream: ReadableStream<Uint8Array>, handlers: ChatHandlers): Promise<boolean> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return finished;
    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const frame of frames) finished = dispatchFrame(frame, handlers) || finished;
  }
}

/** Streams one assistant reply. Every outcome except a user abort reaches a handler. */
export async function streamChat(body: ChatBody, handlers: ChatHandlers, signal?: AbortSignal) {
  try {
    const response = await fetch("/api/v1/assistant/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!response.ok || !response.body) throw new ApiError("unavailable");
    if (!(await readFrames(response.body, handlers))) handlers.onError();
  } catch (error) {
    if ((error as Error).name !== "AbortError") handlers.onError();
  }
}
