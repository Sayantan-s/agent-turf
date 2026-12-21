import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { TransportKind } from "@/features/call/transports/types";

/** Per-device playground settings: not part of the agent. */
export interface PrefsState {
  callerName: string;
  transport: TransportKind;
  ringback: boolean;
}

interface PrefsStore extends PrefsState {
  set: <K extends keyof PrefsState>(key: K, value: PrefsState[K]) => void;
}

export const usePrefsStore = create<PrefsStore>()(
  persist(
    (set) => ({
      callerName: "Rahul",
      transport: "webrtc",
      ringback: true,
      set: (key, value) => set({ [key]: value } as Partial<PrefsState>),
    }),
    {
      name: "agent.turf:prefs:v1",
      partialize: ({ callerName, transport, ringback }) => ({ callerName, transport, ringback }),
    },
  ),
);

export const useCallerNameError = () =>
  usePrefsStore((state) => (state.callerName.trim() ? null : "Enter the caller's name."));
