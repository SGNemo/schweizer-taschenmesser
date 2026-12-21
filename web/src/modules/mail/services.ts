import startNotify from './notifyService';
import { startMailWidget } from './homeWidget';

/** The module's background work while it is on: the new-mail check (`notifyService.ts`) and the Android widget count. */
export default function start(): () => void {
  const stopNotify = startNotify();
  const stopWidget = startMailWidget();
  return () => {
    stopNotify();
    stopWidget();
  };
}
