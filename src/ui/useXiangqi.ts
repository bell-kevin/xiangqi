import { useSyncExternalStore } from 'react';
import { Controller } from './controller';

let controller: Controller | null = null;

/** The single game controller for the page, created on first use. */
export const getController = (): Controller => {
  controller ??= new Controller();
  return controller;
};

/** Subscribes a component to the game; returns the current snapshot and the controller's actions. */
export function useXiangqi() {
  const ctl = getController();
  const snapshot = useSyncExternalStore(ctl.subscribe, ctl.getSnapshot);
  return { ...snapshot, ctl };
}
