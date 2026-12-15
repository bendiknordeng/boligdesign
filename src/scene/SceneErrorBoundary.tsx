import { Component, type ReactNode } from "react";
import { create } from "zustand";

/** Feil fra scenen (vises som banner; nullstilles ved neste hot reload). */
export const useSceneError = create<{ error: string | null }>(() => ({ error: null }));

/** Nullstilles automatisk når `resetKey` endres (dvs. ved neste hot reload av data/props). */
export class SceneErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  componentDidUpdate(prev: { resetKey: string }) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) {
      useSceneError.setState({ error: null });
      this.setState({ failed: false });
    }
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.error("[boligdesign] Feil i scenen:", error);
    useSceneError.setState({ error: `${error.message}\n${(error.stack ?? "").split("\n").slice(1, 4).join("\n")}` });
  }
  componentDidMount() {
    useSceneError.setState({ error: null });
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
