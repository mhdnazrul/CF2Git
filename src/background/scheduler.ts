import type { AlarmsService } from "../shared/types/browser";

export function startScheduler(alarms: AlarmsService, onTick: () => void): void {
  alarms
    .get("codeforces-sync")
    .then(async (existing) => {
      if (!existing) {
        await alarms.create("codeforces-sync", { periodInMinutes: 1 });
      }
    })
    .catch((error: unknown) => {
      console.error("CF2Git: Failed to initialize the sync alarm.", error);
    });

  alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "codeforces-sync") {
      console.log("CF2Git: Running background sync interval…");
      onTick();
    }
  });
}
