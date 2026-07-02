import * as React from 'react';
import {
  useEffect, useRef, useState, useSyncExternalStore,
} from 'react';
import { PluginApi } from 'bigbluebutton-html-plugin-sdk';
import { GET_CAPTIONS_SINCE } from './queries';
import { bugReproStore, MountEpisode } from './store';

const LOCALES = ['en', 'pt-BR', 'es', 'fr', 'de'];
const SINCE = '1970-01-01T00:00:00.000Z';
const STUCK_THRESHOLD_MS = 2000;

interface CaptionRow {
  captionId: string;
  captionText: string;
  locale: string;
  createdAt: string;
  user: { name: string };
}

interface CaptionsResult {
  caption_history: CaptionRow[];
}

interface SubscriptionProbeProps {
  pluginApi: NonNullable<PluginApi>;
  locale: string;
}

// This is the part that actually calls useCustomSubscription. It is mounted/unmounted
// exactly like BBB mounts/unmounts a sidekick sidebar panel's contentFunction root when
// the panel is opened/closed — either for real (via the "Simulate close/reopen panel"
// buttons below, which mount/unmount this component) or when the whole plugin panel is
// closed and reopened through BBB's own sidebar chrome. Each mount — and each locale
// change within a mount — opens one "episode" in the shared store, so we can see whether
// the reopened subscription ever resolves.
function SubscriptionProbe({ pluginApi, locale }: SubscriptionProbeProps): React.ReactNode {
  const episodeIdRef = useRef<number | null>(null);

  const {
    data: captions,
    loading: captionsLoading,
  } = pluginApi.useCustomSubscription!<CaptionsResult>(
    GET_CAPTIONS_SINCE,
    {
      variables: {
        locale,
        since: SINCE,
      },
    },
  );

  useEffect(() => {
    const id = bugReproStore.startEpisode(locale);
    episodeIdRef.current = id;
    return () => {
      bugReproStore.closeEpisode(id);
    };
  }, [locale]);

  useEffect(() => {
    if (captionsLoading) return;
    const id = episodeIdRef.current;
    if (id != null) bugReproStore.resolveEpisode(id);
  }, [captionsLoading]);

  return (
    <pre style={{
      maxHeight: 150, overflow: 'auto', background: '#f5f5f5', padding: 8,
    }}
    >
      {JSON.stringify({
        loading: captionsLoading,
        data: captions?.caption_history ?? [],
      }, null, 2)}
    </pre>
  );
}

interface PanelProps {
  pluginApi: NonNullable<PluginApi>;
}

export function BugReproPanel({ pluginApi }: PanelProps): React.ReactNode {
  const [selectedLocale, setSelectedLocale] = useState<string>(LOCALES[0]);
  const [autoToggle, setAutoToggle] = useState(false);
  const [intervalMs, setIntervalMs] = useState(150);
  const [probeMounted, setProbeMounted] = useState(true);
  const toggleIndexRef = useRef(0);

  const episodes = useSyncExternalStore(bugReproStore.subscribe, bugReproStore.getEpisodes);

  // Drives rapid variable switching (one suspected trigger).
  useEffect(() => {
    if (!autoToggle) return undefined;
    const id = setInterval(() => {
      toggleIndexRef.current = (toggleIndexRef.current + 1) % LOCALES.length;
      setSelectedLocale(LOCALES[toggleIndexRef.current]);
    }, intervalMs);
    return () => clearInterval(id);
  }, [autoToggle, intervalMs]);

  // Clock tick so "stuck for Xms" counters keep moving even with no new subscription event.
  const [, forceTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, []);

  const now = Date.now();
  const latest: MountEpisode | undefined = episodes[episodes.length - 1];
  const currentlyStuck = !!latest
    && latest.resolvedAt === null
    && latest.closedAt === null
    && (now - latest.mountedAt) > STUCK_THRESHOLD_MS;

  const describeEpisode = (e: MountEpisode, isLatest: boolean): string => {
    if (e.resolvedAt !== null) return `resolved in ${e.resolvedAt - e.mountedAt}ms`;
    if (e.closedAt !== null) return `closed/unmounted after ${e.closedAt - e.mountedAt}ms WITHOUT resolving`;
    if (isLatest) return `waiting… ${now - e.mountedAt}ms`;
    return 'never resolved before being replaced';
  };

  return (
    <div style={{
      padding: 16, fontFamily: 'sans-serif', fontSize: 13, height: '100%', overflow: 'auto',
    }}
    >
      <h3>useCustomSubscription stuck-loading repro</h3>
      <p>
        Suspected trigger: change the subscription&apos;s
        {' '}
        <code>variables</code>
        , then close the panel and reopen it. After reopening,
        {' '}
        <code>loading</code>
        {' '}
        stays
        {' '}
        <code>true</code>
        {' '}
        forever and never resolves with data again.
      </p>
      <p>
        The log below is kept in a module-level store (not component state), so it survives
        the probe below — and the whole panel — being unmounted and remounted, exactly like
        BBB tears down and recreates the sidekick panel&apos;s React root on close/reopen.
      </p>

      <label htmlFor="locale-select">
        Locale (subscription variable):
        {' '}
        <select
          id="locale-select"
          value={selectedLocale}
          disabled={autoToggle}
          onChange={(e) => setSelectedLocale(e.target.value)}
        >
          {LOCALES.map((l) => <option key={l} value={l}>{l}</option>)}
        </select>
      </label>

      <div style={{ marginTop: 12 }}>
        <label htmlFor="auto-toggle">
          <input
            id="auto-toggle"
            type="checkbox"
            checked={autoToggle}
            onChange={(e) => setAutoToggle(e.target.checked)}
          />
          {' '}
          Auto-toggle locale every
          {' '}
          <input
            type="number"
            value={intervalMs}
            min={20}
            step={10}
            disabled={autoToggle}
            onChange={(e) => setIntervalMs(Number(e.target.value))}
            style={{ width: 60 }}
          />
          {' '}
          ms
        </label>
      </div>

      <div style={{ marginTop: 12 }}>
        <button type="button" onClick={() => setProbeMounted(false)} disabled={!probeMounted}>
          Simulate close panel
        </button>
        {' '}
        <button type="button" onClick={() => setProbeMounted(true)} disabled={probeMounted}>
          Simulate reopen panel
        </button>
        {' '}
        <small>
          (mounts/unmounts the subscribing component in place — closing/reopening the real
          sidebar panel via BBB&apos;s UI reproduces the same lifecycle and also works)
        </small>
      </div>

      <p style={{
        marginTop: 12,
        padding: 8,
        background: currentlyStuck ? '#ffd6d6' : '#eef7ee',
        border: `1px solid ${currentlyStuck ? '#c00' : '#3a3'}`,
      }}
      >
        Probe mounted:
        {' '}
        <code>{String(probeMounted)}</code>
        {' | Current variables: '}
        <code>{JSON.stringify({ locale: selectedLocale, since: SINCE })}</code>
        {latest && (
          <>
            {' | '}
            {currentlyStuck ? 'STUCK — ' : ''}
            {describeEpisode(latest, true)}
          </>
        )}
      </p>

      <h4>Live subscription output (while mounted)</h4>
      {probeMounted ? (
        <SubscriptionProbe pluginApi={pluginApi} locale={selectedLocale} />
      ) : (
        <p><em>Probe is unmounted (panel &quot;closed&quot;).</em></p>
      )}

      <h4>Episode log (newest first)</h4>
      <p>
        One row per mount of the subscribing component × each locale it used while mounted.
        A row that says &quot;closed/unmounted … WITHOUT resolving&quot; followed by a next
        episode that stays on &quot;waiting…&quot; forever is the bug.
      </p>
      <div style={{ maxHeight: 300, overflow: 'auto', border: '1px solid #ccc' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ textAlign: 'left' }}>#</th>
              <th style={{ textAlign: 'left' }}>locale</th>
              <th style={{ textAlign: 'left' }}>status</th>
            </tr>
          </thead>
          <tbody>
            {episodes.slice().reverse().map((e, i) => {
              const isLatest = i === 0;
              const stuck = e.resolvedAt === null
                && e.closedAt === null
                && isLatest
                && (now - e.mountedAt) > STUCK_THRESHOLD_MS;
              return (
                <tr
                  key={e.episode}
                  style={{ background: stuck ? '#ffd6d6' : 'transparent' }}
                >
                  <td>{e.episode}</td>
                  <td>{e.locale}</td>
                  <td>{describeEpisode(e, isLatest)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
