import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { browserApi } from "../../platform/browser";
import { ChromeStorageService } from "../../browser/chrome/adapter";
import { createStore, defaultSettings } from "../../storage";
import { getWeeklyProgress } from "../../statistics";
import { extractRepoName } from "../utils/errors";
import type { AppSettings } from "../../storage";
import type { CfStats } from "../../cfstats";

interface Stats {
  currentStreak: number;
  bestStreak: number;
  weeklyProgress: { day: string; dateStr: string; solved: boolean; isFuture: boolean; isToday: boolean }[];
}

interface ApiContextType {
  settings: AppSettings | null;
  stats: Stats | null;
  cfStats: CfStats | null;
  cfStatsLoading: boolean;
  cfStatsError: string | null;
  settingsLoadError: string | null;
  reloadSettings: () => Promise<void>;
  refreshCfStats: () => Promise<void>;
  isLoading: boolean;
  connectGitHub: () => Promise<void>;
  connectCodeforces: (handle: string) => Promise<void>;
  linkRepository: (url: string, subdirectory: string) => Promise<void>;
  saveSettings: (newSettings: Partial<AppSettings>) => Promise<void>;
  resetAll: () => Promise<void>;
}

const ApiContext = createContext<ApiContextType | undefined>(undefined);

const store = createStore(new ChromeStorageService());

const SHORT_DAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function buildStats(s: AppSettings): Stats {
  const rawWeekly = getWeeklyProgress(s.solvedDays);
  return {
    currentStreak: s.currentStreak,
    bestStreak: s.bestStreak || 0,
    weeklyProgress: rawWeekly.map((d, i) => ({ ...d, day: SHORT_DAY_LABELS[i] })),
  };
}

export function ApiProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [cfStats, setCfStats] = useState<CfStats | null>(null);
  const [cfStatsLoading, setCfStatsLoading] = useState(false);
  const [cfStatsError, setCfStatsError] = useState<string | null>(null);
  const [settingsLoadError, setSettingsLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const settingsRequestIdRef = useRef(0);
  const cfStatsRequestIdRef = useRef(0);
  const currentHandleRef = useRef<string | null>(null);

  const applySettings = useCallback((nextSettings: AppSettings) => {
    const nextHandle = nextSettings.codeforcesHandle || null;
    if (currentHandleRef.current !== nextHandle) {
      currentHandleRef.current = nextHandle;
      cfStatsRequestIdRef.current += 1;
      setCfStats(null);
      setCfStatsError(null);
      setCfStatsLoading(false);
    }
    setSettings(nextSettings);
    setStats(buildStats(nextSettings));
  }, []);

  const refreshSettings = useCallback(async (showLoadError: boolean) => {
    const requestId = ++settingsRequestIdRef.current;
    try {
      const nextSettings = await store.getSettings();
      if (requestId !== settingsRequestIdRef.current) return;
      applySettings(nextSettings);
      setSettingsLoadError(null);
    } catch (error: unknown) {
      if (requestId !== settingsRequestIdRef.current) return;
      console.error("CF2Git: Failed to load extension settings.", error);
      if (showLoadError) {
        setSettingsLoadError(
          "Settings could not be loaded. Check extension storage and retry.",
        );
      }
    } finally {
      if (requestId === settingsRequestIdRef.current) setIsLoading(false);
    }
  }, [applySettings]);

  useEffect(() => {
    void refreshSettings(true);
    return () => {
      settingsRequestIdRef.current += 1;
    };
  }, [refreshSettings]);

  const reloadSettings = useCallback(async () => {
    setIsLoading(true);
    setSettingsLoadError(null);
    await refreshSettings(true);
  }, [refreshSettings]);

  useEffect(() => {
    const listener = (message: { type: string }) => {
      if (message.type === "SYNC_SUCCESS" || message.type === "TOKEN_EXPIRED" || message.type === "OAUTH_COMPLETE") {
        void refreshSettings(false);
      }
    };
    browserApi.runtime.onMessage.addListener(listener);
    return () => browserApi.runtime.onMessage.removeListener(listener);
  }, [refreshSettings]);

  const connectGitHub = async () => {
    const response = await browserApi.runtime.sendMessage({ type: "OAUTH_START" });
    if (!response || response.error) throw new Error(response?.error || "OAuth failed");
    applySettings(await store.getSettings());
  };

  const connectCodeforces = async (handle: string) => {
    if (!handle.trim()) throw new Error("Handle required");
    await store.saveSettings({ codeforcesHandle: handle.trim() });
    applySettings(await store.getSettings());
  };

  const linkRepository = async (url: string, subdirectory: string) => {
    const repo = extractRepoName(url);
    await store.saveSettings({
      githubRepo: repo,
      useSubdirectory: !!subdirectory,
      subdirectoryName: subdirectory,
    });
    applySettings(await store.getSettings());
  };

  const saveSettingsFn = async (newSettings: Partial<AppSettings>) => {
    await store.saveSettings(newSettings);
    applySettings(await store.getSettings());
  };

  const resetAll = async () => {
    settingsRequestIdRef.current += 1;
    cfStatsRequestIdRef.current += 1;
    await store.clearSettings();
    applySettings(defaultSettings);
    setSettingsLoadError(null);
    setCfStats(null);
    setCfStatsLoading(false);
    setCfStatsError(null);
  };

  const refreshCfStats = useCallback(async () => {
    const handle = settings?.codeforcesHandle;
    const requestId = ++cfStatsRequestIdRef.current;
    if (!handle) {
      setCfStats(null);
      setCfStatsError(null);
      setCfStatsLoading(false);
      return;
    }
    setCfStatsLoading(true);
    setCfStatsError(null);
    try {
      const response = await browserApi.runtime.sendMessage({
        type: "FETCH_CF_STATS",
        handle,
      });
      if (requestId !== cfStatsRequestIdRef.current) return;
      if (response?.success && response.stats) {
        setCfStats(response.stats);
      } else {
        setCfStatsError(response?.error || "Failed to fetch statistics");
      }
    } catch {
      if (requestId === cfStatsRequestIdRef.current) {
        setCfStatsError("Failed to fetch statistics");
      }
    } finally {
      if (requestId === cfStatsRequestIdRef.current) {
        setCfStatsLoading(false);
      }
    }
  }, [settings?.codeforcesHandle]);

  return (
    <ApiContext.Provider
      value={{
        settings,
        stats,
        cfStats,
        cfStatsLoading,
        cfStatsError,
        settingsLoadError,
        reloadSettings,
        refreshCfStats,
        isLoading,
        connectGitHub,
        connectCodeforces,
        linkRepository,
        saveSettings: saveSettingsFn,
        resetAll,
      }}
    >
      {children}
    </ApiContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useApi() {
  const context = useContext(ApiContext);
  if (context === undefined) {
    throw new Error("useApi must be used within an ApiProvider");
  }
  return context;
}


