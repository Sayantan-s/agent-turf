import { useSyncExternalStore } from "react";
import { DEFAULT_AGENT_NAME } from "@/features/config/options";
import type { AgentGender } from "@/types/gemini";

/** An agent identity that placed a call, offered back as a suggestion. */
export interface AgentProfile {
  name: string;
  gender: AgentGender;
  voice: string;
  usedAt: number;
}

const STORAGE_KEY = "pfm-playground:agents:v1";
const MAX_PROFILES = 8;
const SEED: AgentProfile[] = [{ name: DEFAULT_AGENT_NAME, gender: "female", voice: "Fola", usedAt: 0 }];

const listeners = new Set<() => void>();
let cache: AgentProfile[] | null = null;

function read(): AgentProfile[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED;
    const parsed = JSON.parse(raw) as AgentProfile[];
    return Array.isArray(parsed) ? parsed.filter((profile) => typeof profile?.name === "string") : SEED;
  } catch {
    return SEED;
  }
}

function getSnapshot(): AgentProfile[] {
  return (cache ??= read());
}

function write(next: AgentProfile[]) {
  cache = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage disabled: suggestions last for this session.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab placed a call: pick its profile up too.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cache = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

/** Most recently used first; one entry per name, whatever its casing. */
export function saveAgentProfile(profile: Omit<AgentProfile, "usedAt">) {
  const name = profile.name.trim();
  if (!name) return;
  const rest = getSnapshot().filter((entry) => !sameName(entry.name, name));
  write([{ ...profile, name, usedAt: Date.now() }, ...rest].slice(0, MAX_PROFILES));
}

export function removeAgentProfile(name: string) {
  write(getSnapshot().filter((entry) => !sameName(entry.name, name)));
}

export function useAgentProfiles(): AgentProfile[] {
  return useSyncExternalStore(subscribe, getSnapshot, () => SEED);
}
