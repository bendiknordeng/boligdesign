import { create } from "zustand";

export interface SceneLoadInfo {
  homeId: string;
  name: string;
  stage: string;
  /** 0..1 */
  progress: number;
  /** True i det øyeblikket nytt hjem er valgt men 3D-scenen ennå viser forrige. */
  switching: boolean;
  /** True ved aktivt boligbytte (viser full arkitekt-lasteskjerm), false ved kald førstegangslast. */
  isSwitch: boolean;
}

interface SceneLoadState {
  loading: SceneLoadInfo | null;
  setLoading: (loading: SceneLoadInfo | null) => void;
}

export const useSceneLoad = create<SceneLoadState>((set) => ({
  loading: null,
  setLoading: (loading) => set({ loading }),
}));
