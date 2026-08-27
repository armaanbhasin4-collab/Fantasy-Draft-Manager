"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Edit3,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Undo2,
  Wifi,
  WifiOff
} from "lucide-react";
import { fallbackPlayers } from "@/src/lib/fallback-data";
import {
  buildRosters,
  createInitialDraftState,
  editPick,
  getAvailablePlayers,
  getCurrentOverallPick,
  getNextUserPick,
  getPicksUntilUserTurn,
  getPositionRunSignals,
  getTeamOnClock,
  getUserPicks,
  hydrateDraftState,
  isUserOnTheClock,
  markPlayerDrafted,
  resetDraft,
  undoLastPick
} from "@/src/lib/draft";
import { calculatePlayerAnalytics, calculatePositionScarcity, getConsensusRank } from "@/src/lib/analytics";
import {
  buildTopRecommendationExplanation,
  calculateRecommendations
} from "@/src/lib/recommendations";
import { normalizeSettings, getDraftRounds, getStarterSlots, getTotalDraftPicks } from "@/src/lib/settings";
import { runMonteCarloDraft } from "@/src/lib/simulation";
import { buildDraftPositionPlans } from "@/src/lib/strategy";
import { buildTeamStrengths } from "@/src/lib/team-strength";
import { searchPlayers } from "@/src/lib/search";
import { POSITIONS, type DataRefreshResult, type DataSourceStatus, type DraftPick, type DraftState, type Player, type Position, type SimulationResult } from "@/src/lib/types";
import { USER_SLOT, USER_TEAM_NAME, getFantasyTeamLabel, getFantasyTeamName } from "@/src/lib/league";

const STORAGE_KEY = "2026-fantasy-draft-assistant-state";
const FILTERS = ["ALL", "QB", "RB", "WR", "TE", "DST", "K"] as const;

type Filter = (typeof FILTERS)[number];
type Tab = "live" | "board" | "positions" | "settings" | "data";

const initialStatuses: DataSourceStatus[] = [
  { name: "Local fallback", state: "connected", detail: "Bundled board loaded." },
  { name: "FantasyPros", state: "unavailable", detail: "Add FANTASYPROS_API_KEY and refresh." },
  { name: "nflverse 2025 stats", state: "unavailable", detail: "Refresh Data will attempt the free dataset." },
  { name: "ADP CSV", state: "unavailable", detail: "Place imports at data/imports/adp.csv." }
];

export function FantasyDraftAssistant() {
  const [players, setPlayers] = useState<Player[]>(fallbackPlayers);
  const [draftState, setDraftState] = useState<DraftState>(() => createInitialDraftState());
  const [statuses, setStatuses] = useState<DataSourceStatus[]>(initialStatuses);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [activeTab, setActiveTab] = useState<Tab>("live");
  const [selectedPick, setSelectedPick] = useState<number | undefined>();
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [simResult, setSimResult] = useState<SimulationResult | undefined>();
  const [simRuns, setSimRuns] = useState(200);
  const [isSimulating, setIsSimulating] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [message, setMessage] = useState("Manual mode ready.");
  const storageReadyRef = useRef(false);
  const forecastRunRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          setDraftState(hydrateDraftState(JSON.parse(saved)));
        } catch {
          setMessage("Saved local draft state could not be read; using a clean draft room.");
        }
      }
      storageReadyRef.current = true;
    });

    fetch("/api/players")
      .then((response) => response.json())
      .then((result: DataRefreshResult) => {
        setPlayers(result.players.length ? result.players : fallbackPlayers);
        setStatuses(result.statuses);
        setWarnings(result.warnings);
        setDraftState((current) => ({ ...current, dataLastRefreshed: result.refreshedAt }));
      })
      .catch(() => {
        setWarnings(["Player API unavailable; using bundled fallback board."]);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!storageReadyRef.current) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(draftState));
  }, [draftState]);

  useEffect(() => {
    if (!draftState.userSlot) return;
    const runId = forecastRunRef.current + 1;
    forecastRunRef.current = runId;
    const timer = window.setTimeout(() => {
      const result = runMonteCarloDraft(players, draftState, { iterations: simRuns });
      if (forecastRunRef.current === runId) {
        setSimResult(result);
        setIsSimulating(false);
      }
    }, 25);

    return () => {
      window.clearTimeout(timer);
    };
  }, [players, draftState, simRuns]);

  const availablePlayers = useMemo(() => getAvailablePlayers(players, draftState), [players, draftState]);
  const draftedIds = useMemo(() => new Set(draftState.picks.map((pick) => pick.playerId)), [draftState.picks]);
  const searchPool = useMemo(() => {
    if (!selectedPick) return availablePlayers;
    const current = draftState.picks.find((pick) => pick.overall === selectedPick)?.playerId;
    return players.filter((player) => !draftedIds.has(player.id) || player.id === current);
  }, [availablePlayers, draftedIds, draftState.picks, players, selectedPick]);
  const searchResults = useMemo(() => searchPlayers(searchPool, query, 10), [query, searchPool]);
  const recommendations = useMemo(
    () => calculateRecommendations(players, draftState, { filter, limit: 24 }),
    [players, draftState, filter]
  );
  const topExplanation = useMemo(() => buildTopRecommendationExplanation(recommendations), [recommendations]);
  const rosters = useMemo(() => buildRosters(players, draftState), [players, draftState]);
  const teamStrengths = useMemo(() => buildTeamStrengths(players, draftState), [players, draftState]);
  const plans = useMemo(() => buildDraftPositionPlans(players, draftState.settings), [players, draftState.settings]);
  const runSignals = useMemo(() => getPositionRunSignals(players, draftState), [players, draftState]);
  const nextPick = getNextUserPick(draftState);
  const currentPick = getCurrentOverallPick(draftState);
  const teamOnClock = getTeamOnClock(draftState);
  const picksUntil = getPicksUntilUserTurn(draftState);
  const onClock = isUserOnTheClock(draftState);
  const totalPicks = getTotalDraftPicks(draftState.settings);

  function toggleCompare(playerId: string) {
    setCompareIds((current) => {
      if (current.includes(playerId)) return current.filter((id) => id !== playerId);
      if (current.length >= 4) return current;
      return [...current, playerId];
    });
  }

  function toggleWishlist(playerId: string) {
    setDraftState((current) => {
      const exists = current.wishlistIds.includes(playerId);
      return {
        ...current,
        wishlistIds: exists ? current.wishlistIds.filter((id) => id !== playerId) : [...current.wishlistIds, playerId]
      };
    });
  }

  function draftPlayer(player: Player) {
    try {
      setDraftState((current) => (selectedPick ? editPick(current, selectedPick, player.id, players) : markPlayerDrafted(current, player.id, "manual", players)));
      setMessage(selectedPick ? `Pick #${selectedPick} updated to ${player.name}.` : `${player.name} marked drafted.`);
      setSelectedPick(undefined);
      setQuery("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update the draft.");
    }
  }

  function undoPick() {
    setDraftState((current) => undoLastPick(current));
    setSelectedPick(undefined);
    setMessage("Last pick undone.");
  }

  function resetAll() {
    if (!window.confirm("Reset the entire draft board?")) return;
    setDraftState((current) => resetDraft(current));
    setSelectedPick(undefined);
    setQuery("");
    setSimResult(undefined);
    setMessage("Draft board reset.");
  }

  async function refreshData() {
    setIsRefreshing(true);
    setMessage("Refreshing data sources...");
    try {
      const response = await fetch("/api/refresh-data", { method: "POST" });
      const result = (await response.json()) as DataRefreshResult;
      setPlayers(result.players.length ? result.players : fallbackPlayers);
      setStatuses(result.statuses);
      setWarnings(result.warnings);
      setDraftState((current) => ({ ...current, dataLastRefreshed: result.refreshedAt }));
      setMessage(result.warnings.length ? "Refresh completed with fallback warnings." : "Data refreshed.");
    } catch {
      setWarnings((current) => ["Refresh failed; current cached/local board remains active.", ...current]);
      setMessage("Refresh failed; draft room remains usable.");
    } finally {
      setIsRefreshing(false);
    }
  }

  async function syncEspn() {
    setIsSyncing(true);
    setMessage("Attempting ESPN sync...");
    try {
      const response = await fetch("/api/espn/sync", { method: "POST" });
      const result = (await response.json()) as { connected: boolean; picks: DraftPick[]; warning?: string };
      setDraftState((current) => ({ ...current, espnConnected: result.connected }));
      if (result.warning) {
        const warning = result.warning;
        setWarnings((current) => [warning, ...current.slice(0, 4)]);
      }
      setMessage(result.connected ? "ESPN Sync: Connected. Manual mode remains available." : "ESPN Sync: Disconnected.");
    } catch {
      setDraftState((current) => ({ ...current, espnConnected: false }));
      setMessage("ESPN Sync: Disconnected.");
    } finally {
      setIsSyncing(false);
    }
  }

  function runSimulations() {
    setIsSimulating(true);
    const runId = forecastRunRef.current + 1;
    forecastRunRef.current = runId;
    window.setTimeout(() => {
      const result = runMonteCarloDraft(players, draftState, { iterations: simRuns });
      if (forecastRunRef.current === runId) {
        setSimResult(result);
        setIsSimulating(false);
        setMessage(`Simulations completed at ${formatTime(result.generatedAt)}.`);
      }
    }, 25);
  }

  function updateSetting<K extends keyof DraftState["settings"]>(key: K, value: DraftState["settings"][K]) {
    setDraftState((current) => {
      const nextSettings = normalizeSettings({ ...current.settings, [key]: value });
      return {
        ...current,
        settings: nextSettings,
        userSlot: USER_SLOT
      };
    });
  }

  return (
    <main className="min-h-screen bg-[#f3f6fb] text-[#172026]">
      <section className="border-b border-[#c8d3e0] bg-[#071b3a] text-white">
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4 px-4 py-4 lg:px-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <h1 className="text-2xl font-semibold sm:text-3xl">RJ4GA ATHENS</h1>
              <p className="mt-1 text-sm text-blue-100">2026 Draft Command Center · Full PPR · 60-second clock · local manual-first operation</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge label="Manual Mode" state={draftState.manualMode ? "connected" : "disconnected"} />
              <StatusBadge label="ESPN Sync" state={draftState.espnConnected ? "connected" : "disconnected"} />
              <button
                onClick={() => setDraftState((current) => ({ ...current, manualMode: !current.manualMode }))}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-blue-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-blue-50"
              >
                {draftState.manualMode ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
                Manual
              </button>
              <button
                onClick={refreshData}
                disabled={isRefreshing}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-[#c1121f] px-3 text-sm font-medium text-white hover:bg-[#a30d18] disabled:opacity-60"
              >
                <RefreshCw size={16} className={isRefreshing ? "animate-spin" : ""} />
                Refresh Data
              </button>
              <select
                value={simRuns}
                onChange={(event) => setSimRuns(Number(event.target.value))}
                className="h-10 rounded-md border border-blue-200 bg-white px-2 text-sm font-medium text-slate-800"
                title="Simulation depth"
              >
                <option value={50}>50 FAST</option>
                <option value={200}>200 STANDARD</option>
                <option value={500}>500 DEEP</option>
              </select>
              <button
                onClick={runSimulations}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-blue-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-blue-50"
              >
                <Play size={16} />
                Run Simulations
              </button>
              <button
                onClick={syncEspn}
                disabled={isSyncing}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-blue-200 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-blue-50 disabled:opacity-60"
              >
                {draftState.espnConnected ? <Wifi size={16} /> : <WifiOff size={16} />}
                ESPN Sync
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex flex-wrap gap-2">
              {(["live", "board", "positions", "settings", "data"] as Tab[]).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`h-9 rounded-md px-3 font-medium capitalize ${
                    activeTab === tab ? "bg-white text-[#071b3a]" : "bg-blue-900 text-blue-100 hover:bg-blue-800"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="text-blue-100">
              Data last refreshed: <span className="font-medium text-white">{formatDateTime(draftState.dataLastRefreshed)}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1500px] gap-4 px-4 py-4 lg:px-6">
        <div className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
          {message}
        </div>

        {activeTab === "live" && (
          <LiveDraftView
            players={players}
            draftState={draftState}
            query={query}
            setQuery={setQuery}
            searchResults={searchResults}
            selectedPick={selectedPick}
            setSelectedPick={setSelectedPick}
            draftPlayer={draftPlayer}
            undoPick={undoPick}
            resetAll={resetAll}
            filter={filter}
            setFilter={setFilter}
            recommendations={recommendations}
            rosters={rosters}
            teamStrengths={teamStrengths}
            compareIds={compareIds}
            toggleCompare={toggleCompare}
            clearCompare={() => setCompareIds([])}
            wishlistIds={draftState.wishlistIds}
            toggleWishlist={toggleWishlist}
            topExplanation={topExplanation}
            runSignals={runSignals}
            simResult={simResult}
            isSimulating={isSimulating}
            simRuns={simRuns}
            currentPick={currentPick}
            teamOnClock={teamOnClock}
            nextPick={nextPick}
            picksUntil={picksUntil}
            onClock={onClock}
            totalPicks={totalPicks}
          />
        )}

        {activeTab === "board" && (
          <BoardView
            players={players}
            draftState={draftState}
            rosters={rosters}
            teamStrengths={teamStrengths}
            selectedPick={selectedPick}
            onSelectPick={(overall) => {
              setSelectedPick(overall);
              setActiveTab("live");
              setMessage(`Editing pick #${overall}.`);
            }}
          />
        )}

        {activeTab === "positions" && <DraftPositionsView plans={plans} draftState={draftState} />}

        {activeTab === "settings" && <SettingsView draftState={draftState} updateSetting={updateSetting} />}

        {activeTab === "data" && <DataView statuses={statuses} warnings={warnings} simResult={simResult} />}
      </div>
    </main>
  );
}

function LiveDraftView({
  players,
  draftState,
  query,
  setQuery,
  searchResults,
  selectedPick,
  setSelectedPick,
  draftPlayer,
  undoPick,
  resetAll,
  filter,
  setFilter,
  recommendations,
  rosters,
  teamStrengths,
  compareIds,
  toggleCompare,
  clearCompare,
  wishlistIds,
  toggleWishlist,
  topExplanation,
  runSignals,
  simResult,
  isSimulating,
  simRuns,
  currentPick,
  teamOnClock,
  nextPick,
  picksUntil,
  onClock,
  totalPicks
}: {
  players: Player[];
  draftState: DraftState;
  query: string;
  setQuery: (value: string) => void;
  searchResults: Player[];
  selectedPick?: number;
  setSelectedPick: (value: number | undefined) => void;
  draftPlayer: (player: Player) => void;
  undoPick: () => void;
  resetAll: () => void;
  filter: Filter;
  setFilter: (value: Filter) => void;
  recommendations: ReturnType<typeof calculateRecommendations>;
  rosters: ReturnType<typeof buildRosters>;
  teamStrengths: ReturnType<typeof buildTeamStrengths>;
  compareIds: string[];
  toggleCompare: (playerId: string) => void;
  clearCompare: () => void;
  wishlistIds: string[];
  toggleWishlist: (playerId: string) => void;
  topExplanation: string;
  runSignals: ReturnType<typeof getPositionRunSignals>;
  simResult?: SimulationResult;
  isSimulating: boolean;
  simRuns: number;
  currentPick: number;
  teamOnClock?: number;
  nextPick?: number;
  picksUntil?: number;
  onClock: boolean;
  totalPicks: number;
}) {
  const currentRound = Math.min(getDraftRounds(draftState.settings), Math.max(1, Math.ceil(Math.min(currentPick, totalPicks) / draftState.settings.teamCount)));
  const lastPick = draftState.picks.at(-1);
  const lastPlayer = lastPick ? players.find((player) => player.id === lastPick.playerId) : undefined;
  const lastPickLabel = lastPick
    ? `#${lastPick.overall} ${lastPlayer?.name ?? "Unknown"} — ${getFantasyTeamName(lastPick.teamSlot)}`
    : "None";

  return (
    <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
      <div className="grid gap-4">
        <MyRosterPanel draftState={draftState} rosters={rosters} teamStrengths={teamStrengths} />
        <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Manual Draft Entry</h2>
              <p className="text-xs text-slate-500">
                {selectedPick ? `Editing pick #${selectedPick}` : `${getFantasyTeamName(teamOnClock)} is on the clock at #${currentPick} of ${totalPicks}`}
              </p>
            </div>
            {selectedPick && (
              <button
                onClick={() => setSelectedPick(undefined)}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-50"
              >
                <Edit3 size={15} />
                Done
              </button>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 text-slate-400" size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search player, team, or position"
              className="h-11 w-full rounded-md border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900"
              autoComplete="off"
            />
          </div>
          <div className="mt-3 grid max-h-[360px] gap-2 overflow-y-auto pr-1 scrollbar-thin">
            {searchResults.map((player) => (
              <button
                key={player.id}
                onClick={() => draftPlayer(player)}
                className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-left hover:border-blue-300 hover:bg-blue-50"
              >
                <span>
                  <span className="block text-sm font-semibold text-slate-950">{player.name}</span>
                  <span className="block text-xs text-slate-600">
                    {player.position} · {player.team} · CRK #{formatRank(getConsensusRank(player))}
                  </span>
                </span>
                <span className="rounded-md bg-white px-2 py-1 text-xs font-semibold text-slate-700">
                  {selectedPick ? "Replace" : "Draft"}
                </span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button
              onClick={undoPick}
              disabled={draftState.picks.length === 0}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-300 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <Undo2 size={16} />
              Undo Last Pick
            </button>
            <button
              onClick={resetAll}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-red-200 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <RotateCcw size={16} />
              Reset Draft
            </button>
          </div>
        </section>
      </div>

      <div className="grid gap-4">
        <section className={`rounded-md border p-4 shadow-sm ${onClock ? "border-[#c1121f] bg-red-50" : "border-slate-200 bg-white"}`}>
          <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Metric label="Round" value={String(currentRound)} />
            <Metric label="Overall Pick" value={`#${currentPick}`} />
            <Metric label="Team On Clock" value={teamOnClock ? getFantasyTeamName(teamOnClock) : "Draft Complete"} />
            <Metric label="My Next Pick" value={nextPick ? `#${nextPick}` : "Draft Complete"} />
            <Metric label="Picks Until Mine" value={picksUntil === undefined ? "N/A" : String(picksUntil)} />
            <Metric label="Clock" value={onClock ? "YOU'RE ON THE CLOCK" : "Watching board"} tone={onClock ? "red" : "slate"} />
          </div>
          <div className="mt-3 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">
            <span className="font-bold uppercase text-slate-500">Last Pick:</span>{" "}
            <span className="font-semibold text-slate-950">{lastPickLabel}</span>
          </div>
        </section>

        <DraftIntelligencePanel
          players={players}
          draftState={draftState}
          recommendations={recommendations}
          runSignals={runSignals}
          simResult={simResult}
          picksUntil={picksUntil}
        />

        <ForecastPanel
          players={players}
          simResult={simResult}
          isSimulating={isSimulating}
          simRuns={simRuns}
          wishlistIds={wishlistIds}
          picksUntil={picksUntil}
        />

        <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-950">Top Recommendations</h2>
              <p className="mt-1 max-w-4xl text-sm text-slate-700">{topExplanation}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {compareIds.length >= 2 && (
                <button
                  onClick={clearCompare}
                  className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Clear Selection
                </button>
              )}
              {FILTERS.map((item) => (
                <button
                  key={item}
                  onClick={() => setFilter(item)}
                  className={`h-9 rounded-md px-3 text-sm font-semibold ${
                    filter === item ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {formatPosition(item)}
                </button>
              ))}
            </div>
          </div>

          {compareIds.length >= 2 && (
            <PlayerComparePanel
              players={players.filter((player) => compareIds.includes(player.id))}
              recommendations={recommendations}
              simResult={simResult}
            />
          )}

          {runSignals.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {runSignals.map((signal) => (
                <span
                  key={signal.position}
                  className="inline-flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-900"
                >
                  <AlertTriangle size={15} />
                  {signal.label}: {signal.recommendation === "react" ? "scarcity rising" : "value may open elsewhere"}
                </span>
              ))}
            </div>
          )}

          <TopFiveCards recommendations={recommendations.slice(0, 5)} players={players} draftState={draftState} simResult={simResult} wishlistIds={wishlistIds} toggleWishlist={toggleWishlist} />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[1500px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
                  <th className="py-2 pr-3">✓</th>
                  <th className="py-2 pr-3">CRK</th>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3">POS</th>
                  <th className="py-2 pr-3">TEAM</th>
                  <th className="py-2 pr-3">BYE</th>
                  <th className="py-2 pr-3">PPG</th>
                  <th className="py-2 pr-3">17G</th>
                  <th className="py-2 pr-3">2025</th>
                  <th className="py-2 pr-3">2YR</th>
                  <th className="py-2 pr-3">VOR</th>
                  <th className="py-2 pr-3">TIER</th>
                  <th className="py-2 pr-3">FIT</th>
                  <th className="py-2 pr-3">VAL</th>
                  <th className="py-2 pr-3">SCAR</th>
                  <th className="py-2 pr-3" title="Estimated probability this player is still available at your next selection.">AVAIL%</th>
                  <th className="py-2 pr-3">RISK</th>
                  <th className="py-2 pr-3">TREND</th>
                  <th className="py-2 pr-3">★</th>
                  <th className="py-2">Reasons</th>
                </tr>
              </thead>
              <tbody>
                {recommendations.slice(0, 14).map((recommendation) => {
                  const forecast = simResult?.playerForecasts[recommendation.player.id];
                  const analytics = calculatePlayerAnalytics(recommendation.player, players, draftState);
                  const availableNext = forecast?.availableNextPick ?? recommendation.chanceAvailableNextPick;
                  const takenBefore = forecast?.takenBeforeNextPick ?? recommendation.takenBeforeNextPick;
                  const label = recommendationLabel(recommendation.fitScore, availableNext, recommendation.draftValue);
                  return (
                  <tr
                    key={recommendation.player.id}
                    className={`border-b border-slate-100 align-top ${compareIds.includes(recommendation.player.id) ? "bg-blue-50" : ""}`}
                  >
                    <td className="py-3 pr-3">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(recommendation.player.id)}
                        onChange={() => toggleCompare(recommendation.player.id)}
                        disabled={!compareIds.includes(recommendation.player.id) && compareIds.length >= 4}
                        aria-label={`Compare ${recommendation.player.name}`}
                      />
                    </td>
                    <td className="py-3 pr-3 font-semibold text-slate-900">#{formatRank(getConsensusRank(recommendation.player))}</td>
                    <td className="py-3 pr-3">
                      <span className="font-semibold text-slate-950">{recommendation.player.name}</span>
                      <span className={`mt-1 inline-flex rounded px-2 py-0.5 text-[11px] font-bold ${label.includes("DRAFT") ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>{label}</span>
                    </td>
                    <td className="py-3 pr-3">{formatPosition(recommendation.player.position)}</td>
                    <td className="py-3 pr-3">{recommendation.player.team}</td>
                    <td className="py-3 pr-3">{recommendation.player.bye ?? "N/A"}</td>
                    <td className="py-3 pr-3">{formatNumber(recommendation.projectedPpg)}</td>
                    <td className="py-3 pr-3">{formatNumber(analytics.estimated17GamePoints, 0)}</td>
                    <td className="py-3 pr-3">{formatNumber(recommendation.player.historical?.fantasyPointsPerGame)}</td>
                    <td className="py-3 pr-3">{formatNumber(analytics.twoYearAvgPpg)}</td>
                    <td className="py-3 pr-3">{formatSigned(recommendation.vor)}</td>
                    <td className="py-3 pr-3">{recommendation.player.consensusTier ?? recommendation.player.tier ?? "N/A"}</td>
                    <td className="py-3 pr-3">
                      <span className="inline-flex min-w-12 justify-center rounded-md bg-[#0b4ea2] px-2 py-1 font-semibold text-white">
                        {recommendation.fitScore}
                      </span>
                    </td>
                    <td className="py-3 pr-3">{formatSigned(recommendation.draftValue, 0)}</td>
                    <td className="py-3 pr-3">
                      <span className={recommendation.scarcityScore >= 75 ? "font-semibold text-red-700" : "text-slate-800"}>
                        {recommendation.scarcityScore} {recommendation.scarcityLabel}
                      </span>
                    </td>
                    <td className="py-3 pr-3">
                      <span className={availableNext < 0.25 ? "font-semibold text-red-700" : "font-semibold text-blue-800"}>
                        {formatPercent(availableNext)}
                      </span>
                      <span className="block max-w-52 text-xs text-slate-500">
                        Gone {formatPercent(takenBefore)} · {forecast?.averagePick ? `Avg #${forecast.averagePick.toFixed(1)}` : "estimate"}
                      </span>
                    </td>
                    <td className="py-3 pr-3">{recommendation.riskScore}</td>
                    <td className="py-3 pr-3">{recommendation.trend}</td>
                    <td className="py-3 pr-3">
                      <button
                        onClick={() => toggleWishlist(recommendation.player.id)}
                        className={`rounded-md px-2 py-1 text-xs font-bold ${
                          wishlistIds.includes(recommendation.player.id) ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {wishlistIds.includes(recommendation.player.id) ? "★" : "☆"}
                      </button>
                    </td>
                    <td className="py-3 text-xs text-slate-600">{recommendation.reasons.join(" · ")}</td>
                  </tr>
                );
                })}
              </tbody>
            </table>
          </div>

          {(simResult || isSimulating) && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <BarChart3 size={16} />
              {isSimulating ? `REFRESHING ${simRuns} SIMULATIONS...` : `Simulations: ${simResult?.iterations.toLocaleString()} · seed ${simResult?.seed} · last generated ${formatTime(simResult?.generatedAt)}`}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function TopFiveCards({
  recommendations,
  players,
  draftState,
  simResult,
  wishlistIds,
  toggleWishlist
}: {
  recommendations: ReturnType<typeof calculateRecommendations>;
  players: Player[];
  draftState: DraftState;
  simResult?: SimulationResult;
  wishlistIds: string[];
  toggleWishlist: (playerId: string) => void;
}) {
  return (
    <div className="mt-4 grid gap-3 xl:grid-cols-5">
      {recommendations.map((recommendation, index) => {
        const forecast = simResult?.playerForecasts[recommendation.player.id];
        const analytics = calculatePlayerAnalytics(recommendation.player, players, draftState);
        const availableNext = forecast?.availableNextPick ?? recommendation.chanceAvailableNextPick;
        const label = recommendationLabel(recommendation.fitScore, availableNext, recommendation.draftValue);
        return (
          <article key={recommendation.player.id} className="rounded-md border border-slate-200 bg-slate-50 p-3 shadow-sm">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className={`rounded-md px-2 py-1 text-[11px] font-bold ${label === "DRAFT NOW" ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>
                {label}
              </span>
              <span className="text-2xl font-black text-slate-950">{recommendation.fitScore}</span>
            </div>
            <div className="text-xs font-bold uppercase text-slate-500">#{index + 1}</div>
            <h3 className="mt-1 text-base font-bold text-slate-950">{recommendation.player.name}</h3>
            <p className="text-xs font-semibold text-slate-600">
              {formatPosition(recommendation.player.position)} · {recommendation.player.team} · Bye {recommendation.player.bye ?? "N/A"}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1 text-xs text-slate-700">
              <span>CRK <b>#{formatRank(getConsensusRank(recommendation.player))}</b></span>
              <span>PPG <b>{formatNumber(recommendation.projectedPpg)}</b></span>
              <span>17G <b>{formatNumber(analytics.estimated17GamePoints, 0)}</b></span>
              <span>VOR <b>{formatSigned(recommendation.vor)}</b></span>
              <span>VAL <b>{formatSigned(recommendation.draftValue, 0)}</b></span>
              <span>AVAIL <b>{formatPercent(availableNext)}</b></span>
              <span>SCAR <b>{recommendation.scarcityScore}</b></span>
              <span>Tier <b>{recommendation.player.consensusTier ?? "N/A"}</b></span>
              <span>Wait <b>{recommendation.costOfWaitingPpg !== undefined ? `-${recommendation.costOfWaitingPpg.toFixed(1)}` : "N/A"}</b></span>
              <span>2025 <b>{formatNumber(recommendation.player.historical?.fantasyPointsPerGame)}</b></span>
              <span>2YR <b>{formatNumber(analytics.twoYearAvgPpg)}</b></span>
              <span>Risk <b>{recommendation.riskScore}</b></span>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-700">{recommendation.trend}</p>
            <ul className="mt-2 grid gap-1 text-xs text-slate-600">
              <li>Consensus #{formatRank(getConsensusRank(recommendation.player))}</li>
              <li>{formatSigned(recommendation.draftValue, 0)} draft value</li>
              <li>{formatPercent(availableNext)} available next pick</li>
              <li>Wait cost {recommendation.costOfWaitingPpg !== undefined ? `${recommendation.costOfWaitingPpg.toFixed(1)} PPG` : "N/A"}</li>
            </ul>
            <button
              onClick={() => toggleWishlist(recommendation.player.id)}
              className={`mt-3 h-8 w-full rounded-md text-xs font-bold ${
                wishlistIds.includes(recommendation.player.id) ? "bg-red-100 text-red-800" : "bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {wishlistIds.includes(recommendation.player.id) ? "WISHLISTED" : "+ WISHLIST"}
            </button>
          </article>
        );
      })}
    </div>
  );
}

function DraftIntelligencePanel({
  players,
  draftState,
  recommendations,
  runSignals,
  simResult,
  picksUntil
}: {
  players: Player[];
  draftState: DraftState;
  recommendations: ReturnType<typeof calculateRecommendations>;
  runSignals: ReturnType<typeof getPositionRunSignals>;
  simResult?: SimulationResult;
  picksUntil?: number;
}) {
  const scarcityReports = POSITIONS.map((position) => calculatePositionScarcity(players, draftState, position));
  const currentPick = getCurrentOverallPick(draftState);
  const actionablePressure = scarcityReports.filter((report) => {
    if (report.position === "K" || report.position === "DST") return currentPick >= draftState.settings.teamCount * 11;
    if (report.position === "QB") return currentPick >= draftState.settings.teamCount * 3 || recommendations[0]?.player.position === "QB";
    return true;
  });
  const pressure = (actionablePressure.length ? actionablePressure : scarcityReports).slice().sort((a, b) => b.scarcityScore - a.scarcityScore)[0];
  const tierAlert = scarcityReports.slice().sort((a, b) => b.tierDrop - a.tierDrop)[0];
  const bestValue = recommendations.slice().sort((a, b) => b.draftValue - a.draftValue)[0];
  const top = recommendations[0];
  const topPositionReport = scarcityReports.find((report) => report.position === top?.player.position) ?? pressure;
  const safeAlternative = recommendations.find((item) => item.player.position !== top?.player.position && item.player.position !== "K" && item.player.position !== "DST");
  const avoidPosition = getAvoidPosition(recommendations, draftState);
  const coach = buildCoachText(top, safeAlternative, pressure, tierAlert, simResult, draftState);
  const buildPath = buildLiveBuildPath(recommendations, draftState, simResult);

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-slate-950">Draft Intelligence</h2>
        <p className="text-sm font-medium text-slate-700">{coach}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        <IntelTile label="Position Pressure" value={`${formatPosition(pressure?.position)}: ${pressure?.label ?? "N/A"}`} urgent={(pressure?.scarcityScore ?? 0) >= 50} />
        <IntelTile label="Tier Alert" value={tierAlert ? `${formatPosition(tierAlert.position)} drop ${tierAlert.tierDrop.toFixed(1)} PPG` : "N/A"} urgent={(tierAlert?.tierDrop ?? 0) >= 2.5} />
        <IntelTile label="Recent Run" value={runSignals[0] ? `${runSignals[0].label} active` : "No major run"} urgent={Boolean(runSignals[0])} />
        <IntelTile label="Best Value" value={bestValue ? `${bestValue.player.name} ${formatSigned(bestValue.draftValue, 0)}` : "N/A"} />
        <IntelTile label="Next Pick" value={simResult?.nextPick ? `#${simResult.nextPick} (${picksUntil ?? "N/A"} away)` : "N/A"} urgent={picksUntil === 0} />
        <IntelTile label="Bye Watch" value={buildByeWatch(players, draftState, recommendations)} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <MiniForecastList
          title="Best Position This Pick"
          rows={[
            { label: "Best Position", value: formatPosition(top?.player.position) },
            {
              label: "Why",
              value: topPositionReport ? `${topPositionReport.teamsWithNeed} teams need ${formatPosition(topPositionReport.position)} · depth ${topPositionReport.depthIndex}` : "N/A"
            }
          ]}
        />
        <MiniForecastList
          title="Safe Alternative"
          rows={[
            { label: safeAlternative?.player.name ?? "N/A", value: safeAlternative ? `${formatPosition(safeAlternative.player.position)} · Fit ${safeAlternative.fitScore}` : "N/A" },
            { label: "Position To Avoid", value: avoidPosition }
          ]}
        />
        <MiniForecastList
          title="Robust Build From Here"
          rows={[
            { label: buildPath.path, value: buildPath.sample },
            { label: "Basis", value: "Live board + simulation confidence" }
          ]}
        />
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-left text-xs uppercase text-slate-500">
              <th className="py-2 pr-3">Position</th>
              <th className="py-2 pr-3">Left</th>
              <th className="py-2 pr-3">Depth</th>
              <th className="py-2 pr-3">Need</th>
              <th className="py-2 pr-3">Tier Left</th>
              <th className="py-2 pr-3">Drop</th>
              <th className="py-2 pr-3">Scarcity</th>
            </tr>
          </thead>
          <tbody>
            {scarcityReports.map((report) => (
              <tr key={report.position} className="border-b border-slate-100">
                <td className="py-2 pr-3 font-bold text-slate-950">{formatPosition(report.position)}</td>
                <td className="py-2 pr-3">{report.totalRemaining}</td>
                <td className="py-2 pr-3">{report.depthIndex}</td>
                <td className="py-2 pr-3">{report.teamsWithNeed}</td>
                <td className="py-2 pr-3">{report.currentTierRemaining}</td>
                <td className="py-2 pr-3">{formatNumber(report.tierDrop)}</td>
                <td className={`py-2 pr-3 font-semibold ${report.scarcityScore >= 50 ? "text-red-700" : "text-blue-800"}`}>
                  {report.scarcityScore} {report.label}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function ForecastPanel({
  players,
  simResult,
  isSimulating,
  simRuns,
  wishlistIds,
  picksUntil
}: {
  players: Player[];
  simResult?: SimulationResult;
  isSimulating: boolean;
  simRuns: number;
  wishlistIds: string[];
  picksUntil?: number;
}) {
  const playerById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const wishlistRows = wishlistIds.reduce<
    Array<{ player: Player; forecast: SimulationResult["playerForecasts"][string] | undefined }>
  >((rows, id) => {
    const player = playerById.get(id);
    if (!player) return rows;
    rows.push({ player, forecast: simResult?.playerForecasts[id] });
    return rows;
  }, []);
  const disappearingWishlist = wishlistRows
    .slice()
    .sort((a, b) => (b.forecast?.takenBeforeNextPick ?? 0) - (a.forecast?.takenBeforeNextPick ?? 0))[0];

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-950">Live Monte Carlo Forecast</h2>
        <span className={`rounded-md px-2 py-1 text-xs font-bold ${isSimulating ? "bg-red-100 text-red-800" : "bg-blue-100 text-blue-800"}`}>
          {isSimulating ? `REFRESHING ${simRuns} SIMULATIONS...` : simResult ? `${simResult.iterations} RUNS READY` : "SELECT SLOT TO FORECAST"}
        </span>
      </div>
      <div className="grid gap-3 xl:grid-cols-4">
        <MiniForecastList
          title="Most Likely Gone Before Your Next Pick"
          rows={(simResult?.likelyGoneBeforeNextPick ?? []).slice(0, 5).map((entry) => ({
            label: playerById.get(entry.playerId)?.name ?? entry.playerId,
            value: formatPercent(entry.probability)
          }))}
        />
        <MiniForecastList
          title="Likely To Make It Back"
          rows={(simResult?.likelyMakeItBack ?? []).slice(0, 5).map((entry) => ({
            label: playerById.get(entry.playerId)?.name ?? entry.playerId,
            value: formatPercent(entry.probability)
          }))}
        />
        <MiniForecastList
          title="Expected Before Your Next Pick"
          rows={POSITIONS.map((position) => ({
            label: position,
            value: `${formatNumber(simResult?.positionForecasts[position]?.expectedBeforeNextPick)} · 3+ ${formatPercent(simResult?.positionForecasts[position]?.probabilityThreePlusBeforeNextPick)}`
          }))}
        />
        <MiniForecastList
          title="Tier Survival"
          rows={(simResult?.tierSurvival ?? []).slice(0, 6).map((tier) => ({
            label: `${tier.position} Tier ${tier.tier}`,
            value: `${tier.label} · gone ${formatPercent(tier.probabilityTierGone)}`
          }))}
        />
      </div>
      <div className="mt-3">
        <MiniForecastList
          title="Expected Best Option At Your Next Pick"
          rows={POSITIONS.filter((position) => position !== "K" && position !== "DST").map((position) => {
            const option = simResult?.expectedBestAtNextPick[position];
            const player = option?.playerId ? playerById.get(option.playerId) : undefined;
            return {
              label: `${position}${player ? ` · ${player.name}` : ""}`,
              value: option?.projectedPpg !== undefined ? `${option.projectedPpg.toFixed(1)} PPG · ${formatSigned(option.vor)} VOR` : "N/A"
            };
          })}
        />
      </div>
      {simResult?.futureUserPicks.length ? (
        <div className="mt-3 rounded-md bg-slate-50 p-3 text-xs text-slate-600">
          Future availability checkpoints: {simResult.futureUserPicks.map((pick) => `#${pick}`).join(" · ")}
        </div>
      ) : null}
      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <MiniForecastList
          title="Wishlist Survival"
          rows={wishlistRows.map(({ player, forecast }) => ({
            label: player.name,
            value: `${formatPercent(forecast?.availableNextPick)} back · ${formatPercent(forecast?.takenBeforeNextPick)} gone`
          }))}
        />
        <MiniForecastList
          title="Plan My Next Pick"
          rows={[
            {
              label: "Best Target Now",
              value: simResult?.likelyGoneBeforeNextPick[0] ? (playerById.get(simResult.likelyGoneBeforeNextPick[0].playerId)?.name ?? "N/A") : "N/A"
            },
            {
              label: "Safest Target To Wait On",
              value: simResult?.likelyMakeItBack[0] ? (playerById.get(simResult.likelyMakeItBack[0].playerId)?.name ?? "N/A") : "N/A"
            },
            {
              label: "Wishlist Player Most Likely Gone",
              value: disappearingWishlist?.player.name ?? "N/A"
            }
          ]}
        />
        <MiniForecastList
          title="Highest-Priority Position"
          rows={[
            {
              label: "Run Forecast",
              value:
                [...POSITIONS]
                  .sort(
                    (a, b) =>
                      (simResult?.positionForecasts[b]?.expectedBeforeNextPick ?? 0) -
                      (simResult?.positionForecasts[a]?.expectedBeforeNextPick ?? 0)
                  )[0] ?? "N/A"
            },
            {
              label: "Picks Until My Turn",
              value: picksUntil === undefined ? "N/A" : String(picksUntil)
            }
          ]}
        />
      </div>
    </section>
  );
}

function PlayerComparePanel({
  players,
  recommendations,
  simResult
}: {
  players: Player[];
  recommendations: ReturnType<typeof calculateRecommendations>;
  simResult?: SimulationResult;
}) {
  const recommendationById = new Map(recommendations.map((recommendation) => [recommendation.player.id, recommendation]));
  const rows = players.slice(0, 4).map((player) => {
    const recommendation = recommendationById.get(player.id);
    return {
      player,
      recommendation,
      analytics: recommendation ? undefined : null,
      forecast: simResult?.playerForecasts[player.id]
    };
  });
  const bestNow = rows.slice().sort((a, b) => (b.recommendation?.fitScore ?? 0) - (a.recommendation?.fitScore ?? 0))[0]?.player.name;
  const bestProjection = rows.slice().sort((a, b) => (b.recommendation?.projectedPpg ?? 0) - (a.recommendation?.projectedPpg ?? 0))[0]?.player.name;
  const safestWait = rows.slice().sort((a, b) => (b.forecast?.availableNextPick ?? b.recommendation?.chanceAvailableNextPick ?? 0) - (a.forecast?.availableNextPick ?? a.recommendation?.chanceAvailableNextPick ?? 0))[0]?.player.name;
  const mostUrgent = rows.slice().sort((a, b) => (b.forecast?.takenBeforeNextPick ?? b.recommendation?.takenBeforeNextPick ?? 0) - (a.forecast?.takenBeforeNextPick ?? a.recommendation?.takenBeforeNextPick ?? 0))[0]?.player.name;

  return (
    <div className="mt-4 rounded-md border border-blue-200 bg-blue-50 p-3">
      <div className="mb-3 flex flex-wrap gap-2 text-xs font-bold uppercase text-blue-900">
        <span>Compare {rows.length} Players</span>
        <span>Best Pick Now: {bestNow ?? "N/A"}</span>
        <span>Best Projection: {bestProjection ?? "N/A"}</span>
        <span>Safest To Wait: {safestWait ?? "N/A"}</span>
        <span>Most Urgent: {mostUrgent ?? "N/A"}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-blue-200 text-left text-xs uppercase text-blue-900">
              <th className="py-2 pr-3">Metric</th>
              {rows.map(({ player }) => (
                <th key={player.id} className="py-2 pr-3">{player.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ["Consensus", (row: (typeof rows)[number]) => `#${formatRank(getConsensusRank(row.player))}`],
              ["Projected PPG", (row: (typeof rows)[number]) => formatNumber(row.recommendation?.projectedPpg)],
              ["Est. 17G", (row: (typeof rows)[number]) => formatNumber((row.recommendation?.projectedPpg ?? 0) * 17, 0)],
              ["2025 PPG", (row: (typeof rows)[number]) => formatNumber(row.player.historical?.fantasyPointsPerGame)],
              ["2024 PPG", (row: (typeof rows)[number]) => formatNumber(row.player.historical2024?.fantasyPointsPerGame)],
              ["VOR", (row: (typeof rows)[number]) => formatSigned(row.recommendation?.vor)],
              ["Fit", (row: (typeof rows)[number]) => formatNumber(row.recommendation?.fitScore, 0)],
              ["Draft Value", (row: (typeof rows)[number]) => formatSigned(row.recommendation?.draftValue, 0)],
              ["Scarcity", (row: (typeof rows)[number]) => `${row.recommendation?.scarcityScore ?? "N/A"} ${row.recommendation?.scarcityLabel ?? ""}`],
              ["Avg Sim Pick", (row: (typeof rows)[number]) => formatNumber(row.forecast?.averagePick)],
              ["Sim Pick Range", (row: (typeof rows)[number]) => row.forecast?.earliestPick ? `#${row.forecast.earliestPick}-#${row.forecast.latestPick}` : "N/A"],
              ["Available Next Pick %", (row: (typeof rows)[number]) => formatPercent(row.forecast?.availableNextPick ?? row.recommendation?.chanceAvailableNextPick)],
              ["Taken Before Next Pick %", (row: (typeof rows)[number]) => formatPercent(row.forecast?.takenBeforeNextPick ?? row.recommendation?.takenBeforeNextPick)],
              ["Cost Of Waiting", (row: (typeof rows)[number]) => row.recommendation?.costOfWaitingPpg !== undefined ? `-${row.recommendation.costOfWaitingPpg.toFixed(1)} PPG` : "N/A"],
              ["Risk", (row: (typeof rows)[number]) => formatNumber(row.recommendation?.riskScore, 0)],
              ["Upside", (row: (typeof rows)[number]) => formatNumber(row.recommendation?.upsideScore, 0)],
              ["Bye", (row: (typeof rows)[number]) => row.player.bye?.toString() ?? "N/A"]
            ].map(([label, getter]) => (
              <tr key={String(label)} className="border-b border-blue-100">
                <td className="py-2 pr-3 font-semibold text-blue-950">{String(label)}</td>
                {rows.map((row) => (
                  <td key={`${row.player.id}-${String(label)}`} className="py-2 pr-3 text-slate-800">
                    {(getter as (row: (typeof rows)[number]) => string)(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MyRosterPanel({
  draftState,
  rosters,
  teamStrengths
}: {
  draftState: DraftState;
  rosters: ReturnType<typeof buildRosters>;
  teamStrengths: ReturnType<typeof buildTeamStrengths>;
}) {
  const roster = rosters.find((entry) => entry.teamSlot === USER_SLOT) ?? rosters[USER_SLOT - 1];
  const strength = teamStrengths.find((team) => team.teamSlot === USER_SLOT);
  const starters = getStarterSlots(draftState.settings);
  const needs = POSITIONS.map((position) => `${formatPosition(position)} ${Math.max(0, starters[position] - (roster?.counts[position] ?? 0))}`);
  const lineupRows = [
    ["QB", strength?.lineup.starters.QB],
    ["RB", strength?.lineup.starters.RB1],
    ["RB", strength?.lineup.starters.RB2],
    ["WR", strength?.lineup.starters.WR1],
    ["WR", strength?.lineup.starters.WR2],
    ["TE", strength?.lineup.starters.TE],
    ["FLEX", strength?.lineup.starters.FLEX],
    ["D/ST", strength?.lineup.starters.DST],
    ["K", strength?.lineup.starters.K]
  ] as const;
  const bench = strength?.lineup.bench ?? [];
  const positionStrength = POSITIONS.map((position) => ({
    position,
    count: roster?.counts[position] ?? 0,
    need: Math.max(0, starters[position] - (roster?.counts[position] ?? 0))
  })).sort((a, b) => a.need - b.need || b.count - a.count);
  const picks = getUserPicks(USER_SLOT, getDraftRounds(draftState.settings), draftState.settings.teamCount);

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-950">My Roster</h2>
          <p className="text-xs font-semibold uppercase text-blue-800">{USER_TEAM_NAME} · fixed slot {USER_SLOT}</p>
        </div>
        <span className="rounded-md bg-blue-50 px-2 py-1 text-xs font-bold text-blue-900">{getFantasyTeamLabel(USER_SLOT)}</span>
      </div>
      <div className="mb-3 rounded-md border border-red-100 bg-red-50 p-2 text-xs font-bold uppercase text-red-800">
        Major Needs: {needs.join(" · ")}
      </div>
      <div className="grid gap-2">
        {lineupRows.map(([slot, player], index) => (
          <div key={`${slot}-${index}`} className="grid grid-cols-[52px_1fr] items-center gap-2 rounded-md bg-slate-50 px-2 py-2 text-sm">
            <span className="font-bold text-slate-600">{slot}</span>
            {player ? (
              <span className="font-semibold text-slate-950">
                {player.name} <span className="font-normal text-slate-500">· {player.team}</span>
              </span>
            ) : (
              <span className="font-semibold text-red-700">● OPEN</span>
            )}
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-md bg-slate-50 p-3 text-sm">
        <div className="mb-1 flex items-center justify-between text-xs font-bold uppercase text-slate-500">
          <span>Bench</span>
          <span>{bench.length}/{draftState.settings.bench}</span>
        </div>
        <div className="text-slate-700">{bench.map((player) => `${player.position} ${player.name}`).join(" · ") || "No bench players yet"}</div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-700">
        <span>Starter PPG <b>{formatNumber(strength?.projectedStarterPpg)}</b></span>
        <span>Starter VOR <b>{formatSigned(strength?.starterVor)}</b></span>
        <span>Major Need <b>{formatPosition(strength?.majorNeed ?? "NONE")}</b></span>
        <span>Strongest <b>{formatPosition(positionStrength[0]?.position)}</b></span>
        <span>Weakest <b>{formatPosition(positionStrength.at(-1)?.position)}</b></span>
        <span>My Picks <b>{picks.slice(0, 4).map((pick) => `#${pick}`).join(" ")}</b></span>
      </div>
    </section>
  );
}

function BoardView({
  players,
  draftState,
  rosters,
  teamStrengths,
  selectedPick,
  onSelectPick
}: {
  players: Player[];
  draftState: DraftState;
  rosters: ReturnType<typeof buildRosters>;
  teamStrengths: ReturnType<typeof buildTeamStrengths>;
  selectedPick?: number;
  onSelectPick: (overall: number) => void;
}) {
  const playerById = new Map(players.map((player) => [player.id, player]));
  const rounds = getDraftRounds(draftState.settings);

  return (
    <div className="grid gap-4 2xl:grid-cols-[1fr_420px]">
      <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold text-slate-950">Draft Board</h2>
        <div className="overflow-x-auto">
          <div className="grid min-w-[1180px] gap-2">
            {Array.from({ length: rounds }, (_, roundIndex) => {
              const round = roundIndex + 1;
              const picks = Array.from({ length: draftState.settings.teamCount }, (_, index) => {
                const teamSlot = round % 2 === 1 ? index + 1 : draftState.settings.teamCount - index;
                const pickInRound = round % 2 === 1 ? teamSlot : draftState.settings.teamCount - teamSlot + 1;
                const overall = (round - 1) * draftState.settings.teamCount + pickInRound;
                const pick = draftState.picks.find((candidate) => candidate.overall === overall);
                const player = pick ? playerById.get(pick.playerId) : undefined;
                return { overall, teamSlot, pick, player };
              });
              return (
                <div
                  key={round}
                  className="grid gap-2"
                  style={{ gridTemplateColumns: `72px repeat(${draftState.settings.teamCount}, minmax(88px, 1fr))` }}
                >
                  <div className="flex min-h-20 items-center justify-center rounded-md bg-slate-900 text-sm font-semibold text-white">
                    R{round} {round % 2 === 1 ? "1 -> 14" : "14 -> 1"}
                  </div>
                  {picks.map(({ overall, teamSlot, pick, player }) => (
                    <button
                      key={overall}
                      onClick={() => pick && onSelectPick(overall)}
                      disabled={!pick}
                      className={`min-h-20 rounded-md border p-2 text-left text-xs ${
                        selectedPick === overall
                          ? "border-blue-500 bg-blue-50"
                            : draftState.userSlot === teamSlot
                            ? "border-blue-200 bg-blue-50"
                            : "border-slate-200 bg-slate-50"
                      } disabled:cursor-default`}
                    >
                      <span className="block font-semibold text-slate-700">#{overall}</span>
                      <span className="mt-1 block text-sm font-semibold text-slate-950">{player?.name ?? "Open"}</span>
                      <span className="block text-slate-500">
                        {getFantasyTeamName(teamSlot)}
                        {player ? ` · ${player.position}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <RosterBoard rosters={rosters} teamStrengths={teamStrengths} />
    </div>
  );
}

function RosterBoard({
  rosters,
  teamStrengths
}: {
  rosters: ReturnType<typeof buildRosters>;
  teamStrengths: ReturnType<typeof buildTeamStrengths>;
}) {
  const strengthByTeam = new Map(teamStrengths.map((team, index) => [team.teamSlot, { ...team, rank: index + 1 }]));
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold text-slate-950">League Power Rankings</h2>
      <div className="grid gap-2">
        {rosters.map((roster) => {
          const strength = strengthByTeam.get(roster.teamSlot);
          return (
          <div
            key={roster.teamSlot}
            className={`rounded-md border p-3 ${roster.isUser ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-slate-50"}`}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="font-semibold text-slate-950">#{strength?.rank ?? "N/A"} {getFantasyTeamName(roster.teamSlot)}{roster.isUser ? " · You" : ""}</span>
              <span className="rounded-md bg-white px-2 py-1 text-xs font-bold text-blue-800">{strength?.strengthScore ?? "N/A"}</span>
            </div>
            <div className="mb-2 flex flex-wrap gap-1">
              {POSITIONS.map((position) => (
                <span key={position} className="rounded-md bg-white px-2 py-1 text-xs text-slate-700">
                  {position} {roster.counts[position]}
                </span>
              ))}
            </div>
            <div className="mb-2 grid grid-cols-2 gap-1 text-xs text-slate-600">
              <span>Starter PPG {formatNumber(strength?.projectedStarterPpg)}</span>
              <span>Total VOR {formatSigned(strength?.totalVor)}</span>
              <span>Draft Value {formatSigned(strength?.draftValue, 0)}</span>
              <span>Need {strength?.majorNeed ?? "N/A"}</span>
            </div>
            <div className="text-xs text-slate-600">
              {roster.players.slice(-5).map((player) => `${player.position} ${player.name}`).join(" · ") || "No picks yet"}
            </div>
          </div>
        );
        })}
      </div>
    </section>
  );
}

function DraftPositionsView({
  plans,
  draftState
}: {
  plans: ReturnType<typeof buildDraftPositionPlans>;
  draftState: DraftState;
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-lg font-semibold text-slate-950">14-Team Draft Order</h2>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <div
            key={plan.slot}
            className={`rounded-md border p-4 ${draftState.userSlot === plan.slot ? "border-blue-300 bg-blue-50" : "border-slate-200 bg-slate-50"}`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-950">{getFantasyTeamName(plan.slot)}</h3>
              <span className="rounded-md bg-white px-2 py-1 text-xs font-bold text-slate-700">Slot {plan.slot}</span>
            </div>
            <p className="text-sm text-slate-700">{plan.selections.map((pick, index) => `R${index + 1} #${pick}`).join(" · ")}</p>
            <div className="mt-3 grid gap-2 text-sm">
              <MiniList title="Round 1 targets" players={plan.roundOneTargets} />
              <MiniList title="Round 2 scenarios" players={plan.roundTwoScenarios} />
            </div>
            <ul className="mt-3 grid gap-1 text-xs text-slate-600">
              {plan.considerations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

function SettingsView({
  draftState,
  updateSetting
}: {
  draftState: DraftState;
  updateSetting: <K extends keyof DraftState["settings"]>(key: K, value: DraftState["settings"][K]) => void;
}) {
  const settings = draftState.settings;

  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Settings size={18} />
        <h2 className="text-lg font-semibold text-slate-950">League Settings</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <LockedSetting label="Scoring" value="Full PPR" />
        <LockedSetting label="Teams" value="14" />
        <LockedSetting label="My Team" value={`${USER_TEAM_NAME} · Slot ${USER_SLOT}`} />
        <NumberInput label="QB" value={settings.qb} min={0} max={4} onChange={(value) => updateSetting("qb", value)} />
        <NumberInput label="RB" value={settings.rb} min={0} max={6} onChange={(value) => updateSetting("rb", value)} />
        <NumberInput label="WR" value={settings.wr} min={0} max={6} onChange={(value) => updateSetting("wr", value)} />
        <NumberInput label="TE" value={settings.te} min={0} max={4} onChange={(value) => updateSetting("te", value)} />
        <NumberInput label="FLEX" value={settings.flex} min={0} max={4} onChange={(value) => updateSetting("flex", value)} />
        <NumberInput label="SUPERFLEX" value={settings.superflex} min={0} max={3} onChange={(value) => updateSetting("superflex", value)} />
        <NumberInput label="K" value={settings.k} min={0} max={3} onChange={(value) => updateSetting("k", value)} />
        <NumberInput label="DST" value={settings.dst} min={0} max={3} onChange={(value) => updateSetting("dst", value)} />
        <NumberInput label="Bench" value={settings.bench} min={0} max={15} onChange={(value) => updateSetting("bench", value)} />
        <NumberInput label="Pass TD" value={settings.passingTd} min={3} max={8} onChange={(value) => updateSetting("passingTd", value)} />
        <NumberInput label="Interception" value={settings.interception} min={-6} max={0} onChange={(value) => updateSetting("interception", value)} />
        <NumberInput label="Reception" value={settings.reception} min={0} max={2} step={0.5} onChange={(value) => updateSetting("reception", value)} />
      </div>
      <div className="mt-5">
        <h3 className="mb-2 text-sm font-bold uppercase text-slate-500">Position Maximums</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          {POSITIONS.map((position) => (
            <NumberInput
              key={position}
              label={`${position} Max`}
              value={settings.positionMaximums[position]}
              min={position === "K" || position === "DST" ? 0 : 1}
              max={12}
              onChange={(value) =>
                updateSetting("positionMaximums", {
                  ...settings.positionMaximums,
                  [position]: value
                })
              }
            />
          ))}
        </div>
      </div>
      {draftState.picks.length > 0 && (
        <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Settings changes apply immediately to recommendations and future pick math.
        </div>
      )}
    </section>
  );
}

function DataView({
  statuses,
  warnings,
  simResult
}: {
  statuses: DataSourceStatus[];
  warnings: string[];
  simResult?: SimulationResult;
}) {
  return (
    <section className="rounded-md border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <Database size={18} />
        <h2 className="text-lg font-semibold text-slate-950">Data Freshness</h2>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {statuses.map((status) => (
          <div key={status.name} className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <StatusBadge label={status.name} state={status.state} />
            <p className="mt-2 text-xs text-slate-600">{status.detail}</p>
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(status.lastUpdated)}</p>
          </div>
        ))}
      </div>
      {warnings.length > 0 && (
        <div className="mt-4 grid gap-2">
          {warnings.slice(0, 6).map((warning, index) => (
            <div key={`${warning}-${index}`} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {warning}
            </div>
          ))}
        </div>
      )}
      <div className="mt-4 rounded-md bg-slate-50 p-3 text-sm text-slate-700">
        Consensus players load from <span className="font-mono text-xs">data/imports/consensus.csv</span>. Optional ADP overrides load from{" "}
        <span className="font-mono text-xs">data/imports/adp.csv</span>. Keep <span className="font-mono text-xs">.env</span> local only.
      </div>
      {simResult && (
        <div className="mt-4 rounded-md border border-slate-200 p-3 text-sm text-slate-700">
          Last simulations: {simResult.iterations.toLocaleString()} at {formatTime(simResult.generatedAt)} for next pick{" "}
          {simResult.nextPick ? `#${simResult.nextPick}` : "not selected"}.
        </div>
      )}
    </section>
  );
}

function IntelTile({ label, value, urgent = false }: { label: string; value: string; urgent?: boolean }) {
  return (
    <div className={`rounded-md border p-3 ${urgent ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50"}`}>
      <div className="text-xs font-bold uppercase text-slate-500">{label}</div>
      <div className={`mt-1 text-sm font-bold ${urgent ? "text-red-800" : "text-slate-950"}`}>{value}</div>
    </div>
  );
}

function LockedSetting({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 text-sm font-medium text-slate-700">
      <span>{label}</span>
      <div className="flex h-10 items-center rounded-md border border-slate-200 bg-slate-50 px-3 font-semibold text-slate-950">{value}</div>
    </div>
  );
}

function Metric({ label, value, tone = "slate" }: { label: string; value: string; tone?: "slate" | "blue" | "red" }) {
  return (
    <div
      className={`rounded-md border px-4 py-3 ${
        tone === "red" ? "border-red-200 bg-white" : tone === "blue" ? "border-blue-200 bg-white" : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold text-slate-950">{value}</div>
    </div>
  );
}

function StatusBadge({ label, state }: { label: string; state: DataSourceStatus["state"] }) {
  const connected = state === "connected";
  return (
    <span
      className={`inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs font-semibold ${
        connected
          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
          : "bg-slate-100 text-slate-700 ring-1 ring-slate-200"
      }`}
    >
      {connected ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
      {label}: {connected ? "Connected" : state === "stale" ? "Stale" : "Disconnected"}
    </span>
  );
}

function NumberInput({
  label,
  value,
  min,
  max,
  step = 1,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="grid gap-1 text-sm font-medium text-slate-700">
      {label}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-10 rounded-md border border-slate-300 px-3"
      />
    </label>
  );
}

function MiniList({ title, players }: { title: string; players: Player[] }) {
  return (
    <div>
      <div className="text-xs font-semibold uppercase text-slate-500">{title}</div>
      <div className="mt-1 text-sm text-slate-800">
        {players.map((player) => `${player.name} (${player.position})`).join(", ") || "No clear cluster"}
      </div>
    </div>
  );
}

function MiniForecastList({ title, rows }: { title: string; rows: Array<{ label: string; value: string }> }) {
  return (
    <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 text-xs font-bold uppercase text-slate-500">{title}</div>
      <div className="grid gap-1">
        {(rows.length ? rows : [{ label: "N/A", value: "N/A" }]).map((row) => (
          <div key={`${row.label}-${row.value}`} className="flex items-center justify-between gap-3 text-sm">
            <span className="truncate text-slate-800">{row.label}</span>
            <span className="font-semibold text-slate-950">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function getAvoidPosition(recommendations: ReturnType<typeof calculateRecommendations>, draftState: DraftState): string {
  const currentPick = getCurrentOverallPick(draftState);
  if (currentPick < draftState.settings.teamCount * 11) return "D/ST or K unless forced late";
  const byPosition = POSITIONS.map((position) => {
    const positional = recommendations.filter((item) => item.player.position === position);
    const averageFit = positional.length ? positional.reduce((total, item) => total + item.fitScore, 0) / positional.length : 0;
    return { position, averageFit };
  }).sort((a, b) => a.averageFit - b.averageFit);
  return formatPosition(byPosition[0]?.position);
}

function buildCoachText(
  top: ReturnType<typeof calculateRecommendations>[number] | undefined,
  safeAlternative: ReturnType<typeof calculateRecommendations>[number] | undefined,
  pressure: ReturnType<typeof calculatePositionScarcity> | undefined,
  tierAlert: ReturnType<typeof calculatePositionScarcity> | undefined,
  simResult: SimulationResult | undefined,
  draftState: DraftState
): string {
  if (!top) return "No player recommendation is available yet; keep entering picks and the board will recalculate.";
  const position = formatPosition(top.player.position);
  const nextBest = simResult?.expectedBestAtNextPick[top.player.position];
  const waitCost = top.costOfWaitingPpg ?? (nextBest?.projectedPpg !== undefined ? top.projectedPpg - nextBest.projectedPpg : undefined);
  const currentPick = getCurrentOverallPick(draftState);

  if ((top.player.position === "K" || top.player.position === "DST") && currentPick < draftState.settings.teamCount * 11) {
    return `Do not force ${position} here. Take ${safeAlternative?.player.name ?? "the best RB/WR/TE value"} unless the board has fully dried up.`;
  }
  if (pressure?.position === top.player.position && pressure.scarcityScore >= 60) {
    return `Take ${top.player.name} if you like the profile. ${position} depth is tightening, ${pressure.teamsWithNeed} teams still need it, and waiting costs ${waitCost !== undefined ? `${waitCost.toFixed(1)} PPG` : "meaningful value"}.`;
  }
  if (top.chanceAvailableNextPick <= 0.25) {
    return `${top.player.name} is unlikely to make it back. Draft him now unless you strongly prefer ${safeAlternative?.player.name ?? "the next value cluster"}.`;
  }
  if ((tierAlert?.tierDrop ?? 0) >= 2.5) {
    return `${formatPosition(tierAlert?.position)} has the sharpest tier drop. You can take ${top.player.name}, but keep that position in your next-pick plan.`;
  }
  return `You can stay value-focused here. ${top.player.name} is the best fit, while ${safeAlternative?.player.name ?? "the next tier"} is the safer pivot if the room changes.`;
}

function buildByeWatch(players: Player[], draftState: DraftState, recommendations: ReturnType<typeof calculateRecommendations>): string {
  const playerById = new Map(players.map((player) => [player.id, player]));
  const userByes = draftState.picks
    .filter((pick) => pick.teamSlot === USER_SLOT)
    .map((pick) => playerById.get(pick.playerId)?.bye)
    .filter((bye): bye is number => bye !== undefined);
  const topBye = recommendations[0]?.player.bye;
  if (topBye === undefined) return "No meaningful conflict";
  const overlap = userByes.filter((bye) => bye === topBye).length;
  return overlap >= 2 ? `Week ${topBye} overlap building` : "No meaningful conflict";
}

function buildLiveBuildPath(
  recommendations: ReturnType<typeof calculateRecommendations>,
  draftState: DraftState,
  simResult?: SimulationResult
): { path: string; sample: string } {
  const currentPick = getCurrentOverallPick(draftState);
  const preferred = recommendations
    .filter((item) => currentPick >= draftState.settings.teamCount * 11 || (item.player.position !== "K" && item.player.position !== "DST"))
    .map((item) => formatPosition(item.player.position))
    .slice(0, 6);
  const fallback = ["RB", "WR", "WR", "QB", "TE", "RB"];
  const path = (preferred.length >= 4 ? preferred : fallback).slice(0, 6).join(" -> ");
  return {
    path,
    sample: simResult ? `${simResult.iterations.toLocaleString()} live sims` : "deterministic board"
  };
}

function formatPosition(value?: Position | "ALL" | "FLEX" | "NONE"): string {
  if (!value) return "N/A";
  if (value === "DST") return "D/ST";
  return value;
}

function recommendationLabel(fit: number, availableNext: number, draftValue: number): string {
  if (fit >= 90 && availableNext < 0.3) return "DRAFT NOW";
  if (fit >= 82) return "STRONG PICK";
  if (draftValue >= 10) return "VALUE PICK";
  if (availableNext >= 0.7 && fit >= 68) return "SAFE PICK";
  if (fit >= 70 && availableNext < 0.45) return "HIGH UPSIDE";
  if (availableNext >= 0.75) return "WAIT";
  if (draftValue <= -18) return "REACH";
  return fit < 45 ? "AVOID FOR NOW" : "VALUE PICK";
}

function formatNumber(value?: number, digits = 1): string {
  if (value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return "N/A";
  return value.toFixed(digits);
}

function formatRank(value?: number): string {
  if (value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return "N/A";
  return value.toFixed(0);
}

function formatSigned(value?: number, digits = 1): string {
  if (value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return "N/A";
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function formatPercent(value?: number): string {
  if (value === undefined || Number.isNaN(value) || !Number.isFinite(value)) return "N/A";
  const clamped = Math.max(0, Math.min(1, value));
  return `${Math.round(clamped * 100)}%`;
}

function formatDateTime(value?: string): string {
  if (!value) return "Not refreshed";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatTime(value?: string): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(value));
}
