import type { AlarmsService } from "../shared/types/browser";

// Keep the persisted alarm name stable so upgrades reuse existing sync schedules.
const SYNC_ALARM_NAME = "codeforces-sync";

export function startScheduler(alarms: AlarmsService, onTick: () => void): void {
  alarms
    .get(SYNC_ALARM_NAME)
    .then(async (existing) => {
      if (!existing) {
        await alarms.create(SYNC_ALARM_NAME, { periodInMinutes: 1 });
      }
    })
    .catch((error: unknown) => {
      console.error("CF2Git: Failed to initialize the sync alarm.", error);
    });

  alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SYNC_ALARM_NAME) {
      console.log("CF2Git: Running background sync interval…");
      onTick();
    }
  });
}
