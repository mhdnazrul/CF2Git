import { useEffect } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Card from "../components/Card";
import { useApi } from "../contexts/ApiContext";

export default function DashboardScreen({ onTabChange }: { onTabChange: (tab: "dashboard" | "settings") => void }) {
  const { stats, settings, cfStats, cfStatsLoading, cfStatsError, refreshCfStats } = useApi();

  useEffect(() => {
    if (settings?.codeforcesHandle && !cfStats && !cfStatsLoading && !cfStatsError) {
      refreshCfStats();
    }
  }, [settings?.codeforcesHandle, cfStats, cfStatsLoading, cfStatsError, refreshCfStats]);

  if (!stats) return null;

  const bestStreakDisplay = stats.bestStreak > 0
    ? `${stats.bestStreak} ${stats.bestStreak === 1 ? "Day" : "Days"}`
    : "--";
  const configured = Boolean(settings?.githubToken && settings?.githubRepo && settings?.codeforcesHandle);
  const verdictSegments = cfStats
    ? [
        { label: "AC", count: cfStats.accepted, color: "bg-verdict-accepted" },
        { label: "WA", count: cfStats.wrongAnswer, color: "bg-verdict-wrong-answer" },
        { label: "TLE", count: cfStats.timeLimitExceeded, color: "bg-verdict-time-limit" },
        { label: "RTE", count: cfStats.runtimeError, color: "bg-verdict-runtime" },
        { label: "MLE", count: cfStats.memoryLimitExceeded, color: "bg-verdict-memory-limit" },
        { label: "CE", count: cfStats.compilationError, color: "bg-verdict-compilation" },
      ]
    : [];
  const categorizedSubmissions = verdictSegments.reduce((total, segment) => total + segment.count, 0);
  const verdictBarTotal = Math.max(cfStats?.totalSubmissions ?? 0, categorizedSubmissions, 1);
  const otherSubmissions = Math.max((cfStats?.totalSubmissions ?? 0) - categorizedSubmissions, 0);
  const streakDayLabel = stats.currentStreak === 1 ? "Day" : "Days";

  return (
    <div className="flex h-full min-h-0 flex-col bg-background text-foreground">
      <Header activeTab="dashboard" onTabChange={onTabChange} ghRepoPath={settings?.githubRepo?.includes("/") ? settings.githubRepo : (settings?.githubUsername && settings?.githubRepo ? `${settings.githubUsername}/${settings.githubRepo}` : undefined)} cfHandle={settings?.codeforcesHandle} />

      <main className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-3">
        <div className="space-y-3">
          <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px] ${configured ? "border-success/30 bg-success/10 text-success" : "border-border bg-surface text-muted"}`}>
            <span className={`h-2 w-2 rounded-full ${configured ? "bg-success" : "bg-muted"}`} />
            <span>{configured ? "Ready to sync" : "Setup incomplete"}</span>
          </div>

          <Card className="space-y-4">
            <div className="flex items-center justify-between px-1">
              <div>
                <p className="text-[11px] text-muted">Current Streak</p>
                <p className="mt-0.5 font-mono text-2xl font-bold">{stats.currentStreak} {streakDayLabel}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-muted">Best Streak</p>
                <p className="mt-0.5 font-mono text-2xl font-bold">{bestStreakDisplay}</p>
              </div>
            </div>

            <div className="flex justify-between px-1">
              {stats.weeklyProgress.map((day, i) => (
                <div key={i} className="flex flex-col items-center gap-2">
                  <span className="text-[11px] font-medium text-muted">{day.day}</span>
                  <div
                    title={`${day.day}: ${day.isFuture ? "upcoming" : day.solved ? "solved" : "not solved"}`}
                    aria-label={`${day.day}: ${day.isFuture ? "upcoming" : day.solved ? "solved" : "not solved"}`}
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      day.isFuture
                        ? "border border-dashed border-border"
                        : day.solved
                          ? "bg-verdict-accepted text-white"
                          : "bg-surface-muted text-muted"
                    } ${day.isToday ? "ring-2 ring-success ring-offset-2 ring-offset-card" : ""}`}
                  >
                    {!day.isFuture && (
                      day.solved ? (
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        <span aria-hidden="true" className="text-sm leading-none">−</span>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card
            title={
              <div className="flex items-center justify-between gap-2">
                <span>Codeforces Stats</span>
                {settings?.codeforcesHandle && (
                  <span className="rounded-full bg-surface-muted px-2 py-1 text-[10px] font-medium text-muted">
                    @{settings.codeforcesHandle}
                  </span>
                )}
              </div>
            }
          >
            {cfStatsLoading && !cfStats ? (
              <div role="status" className="flex items-center justify-center gap-2 py-5 text-muted">
                <svg className="h-5 w-5 animate-spin text-primary" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="text-[11px]">Loading statistics...</span>
              </div>
            ) : cfStatsError && !cfStats ? (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-3 text-center">
                <p className="text-[11px] text-danger mb-2">{cfStatsError}</p>
                <button type="button" onClick={refreshCfStats} className="text-[11px] font-semibold text-primary hover:underline">
                  Retry
                </button>
              </div>
            ) : cfStats ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2">
                  <div className="min-w-0 rounded-lg bg-surface-muted px-2.5 py-2">
                    <p className="text-[10px] leading-4 text-muted">Rating</p>
                    <p
                      className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-semibold leading-4 tracking-tight"
                      title={`${cfStats.currentRating ?? "N/A"}${cfStats.maxRating != null ? ` (max: ${cfStats.maxRating})` : ""}`}
                    >
                      {cfStats.currentRating ?? "N/A"}{cfStats.maxRating != null ? ` (max: ${cfStats.maxRating})` : ""}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-lg bg-surface-muted px-2.5 py-2">
                    <p className="text-[10px] leading-4 text-muted">Rank</p>
                    <p
                      className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-semibold leading-4 tracking-tight text-success"
                      title={`${cfStats.currentRank ?? "N/A"}${cfStats.maxRank ? ` (max: ${cfStats.maxRank})` : ""}`}
                    >
                      {cfStats.currentRank ?? "N/A"}{cfStats.maxRank ? ` (max: ${cfStats.maxRank})` : ""}
                    </p>
                  </div>
                </div>

                <div role="img" aria-label="Submission verdict breakdown" className="flex h-2 overflow-hidden rounded-full bg-surface-muted">
                  {verdictSegments.map((segment) => segment.count > 0 && (
                    <span
                      key={segment.label}
                      title={`${segment.label}: ${segment.count}`}
                      className={segment.color}
                      style={{ width: `${(segment.count / verdictBarTotal) * 100}%` }}
                    />
                  ))}
                  {otherSubmissions > 0 && (
                    <span
                      title={`Other: ${otherSubmissions}`}
                      className="bg-verdict-other"
                      style={{ width: `${(otherSubmissions / verdictBarTotal) * 100}%` }}
                    />
                  )}
                </div>

                <div className="grid grid-cols-4 gap-x-2 gap-y-2 text-center">
                  <div><p className="text-[10px] text-muted">Total</p><p className="font-mono text-sm font-bold">{cfStats.totalSubmissions}</p></div>
                  <div><p className="text-[10px] text-muted">AC</p><p className="font-mono text-sm font-bold text-verdict-accepted">{cfStats.accepted}</p></div>
                  <div><p className="text-[10px] text-muted">WA</p><p className="font-mono text-sm font-bold text-verdict-wrong-answer">{cfStats.wrongAnswer}</p></div>
                  <div><p className="text-[10px] text-muted">TLE</p><p className="font-mono text-sm font-bold text-verdict-time-limit">{cfStats.timeLimitExceeded}</p></div>
                </div>

                <div className="grid grid-cols-3 gap-x-2 gap-y-1 border-t border-border pt-2 text-[10px]">
                  <div className="flex justify-between"><span className="text-muted">RTE</span><span className="font-bold text-verdict-runtime">{cfStats.runtimeError}</span></div>
                  <div className="flex justify-between"><span className="text-muted">MLE</span><span className="font-bold text-verdict-memory-limit">{cfStats.memoryLimitExceeded}</span></div>
                  <div className="flex justify-between"><span className="text-muted">CE</span><span className="font-bold text-verdict-compilation">{cfStats.compilationError}</span></div>
                  <div className="flex justify-between"><span className="text-muted">OLE</span><span className="font-bold text-verdict-other">{cfStats.outputLimitExceeded}</span></div>
                  <div className="flex justify-between"><span className="text-muted">PE</span><span className="font-bold text-verdict-other">{cfStats.presentationError}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Solved</span><span className="font-bold text-foreground">{cfStats.uniqueSolvedProblems}</span></div>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-2 text-[11px]">
                  <span className="text-muted">Acceptance Rate</span>
                  <span className="font-mono font-bold">{cfStats.acceptanceRate}%</span>
                </div>
              </div>
            ) : (
              <div className="py-3 text-center">
                <p className="text-[11px] text-muted">No statistics available yet.</p>
                <button type="button" onClick={refreshCfStats} className="mt-2 text-[11px] font-semibold text-primary hover:underline">
                  Load statistics
                </button>
              </div>
            )}
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  );
}
