"use client";
import { createContext, useContext, useEffect, useState } from "react";
import {
  createDemoState,
  demoReduce,
  demoStorageKey,
  restoreDemo,
  type DemoAction,
  type DemoState,
} from "@/lib/demo/model";
type ContextValue = {
  state: DemoState;
  act: (a: DemoAction) => void;
  reset: () => void;
  message: string;
  error: string;
  storageNotice: string;
};
const Context = createContext<ContextValue | null>(null);
export function DemoProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<DemoState | null>(null);
  const [actions, setActions] = useState<DemoAction[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [storageNotice, setStorageNotice] = useState("");
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(demoStorageKey);
      const restored = restoreDemo(raw);
      setState(restored);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.anchor === restored.anchor && Array.isArray(parsed.actions))
          setActions(parsed.actions);
      }
    } catch {
      setState(createDemoState());
      setStorageNotice(
        "Tab storage is unavailable. Demo changes last until this page closes.",
      );
    }
  }, []);
  useEffect(() => {
    if (!state) return;
    try {
      sessionStorage.setItem(
        demoStorageKey,
        JSON.stringify({ version: 1, anchor: state.anchor, actions }),
      );
    } catch {
      setStorageNotice(
        "Tab storage is unavailable. Demo changes last until this page closes.",
      );
    }
  }, [state, actions]);
  if (!state)
    return (
      <div className="page" role="status">
        Preparing your demonstration…
      </div>
    );
  const act = (action: DemoAction) => {
    setError("");
    setMessage("");
    try {
      if (actions.length >= 1000)
        throw Error("Reset the demo to start another presentation.");
      setState(demoReduce(state, action));
      setActions([...actions, action]);
      setMessage(
        {
          register:
            "Demo registration confirmed. See your Profile for upcoming activities.",
          cancel: "Demo registration cancelled. Your saved event is unchanged.",
          save: "Demo saved list updated.",
          verify:
            "Simulated attendance verified. Demo points and hours are updated.",
          advance:
            "Demo clock advanced. You can now verify registered participants.",
          perspective: "Demo perspective changed.",
          participant: "Fictional participant changed.",
        }[action.type],
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Demo action could not be completed.",
      );
    }
  };
  const reset = () => {
    setState(createDemoState());
    setActions([]);
    setError("");
    setMessage(
      "Demo reset. Original sample activities and participation history restored.",
    );
  };
  return (
    <Context.Provider
      value={{ state, act, reset, message, error, storageNotice }}
    >
      {children}
    </Context.Provider>
  );
}
export function useDemo() {
  const value = useContext(Context);
  if (!value) throw Error("Demo state provider missing.");
  return value;
}
