import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import type { ApiSnapshot } from "./request";

/** A response too large for localStorage lasts for this session only. */
const forgivingStorage: StateStorage = {
  getItem: (name) => window.localStorage.getItem(name),
  setItem: (name, value) => {
    try {
      window.localStorage.setItem(name, value);
    } catch {
      window.localStorage.removeItem(name);
    }
  },
  removeItem: (name) => window.localStorage.removeItem(name),
};

interface SnapshotStore {
  snapshot: ApiSnapshot | null;
  setSnapshot: (snapshot: ApiSnapshot | null) => void;
}

/** The last API response, kept under its own key so the 2 MB cap never bloats the draft. */
export const useSnapshotStore = create<SnapshotStore>()(
  persist(
    (set) => ({
      snapshot: null,
      setSnapshot: (snapshot) => set({ snapshot }),
    }),
    {
      name: "agent.turf:api-snapshot:v1",
      storage: createJSONStorage(() => forgivingStorage),
      partialize: ({ snapshot }) => ({ snapshot }),
    },
  ),
);
