// Module-level singleton so state survives the panel's React root being torn down and
// recreated by BBB every time the sidekick sidebar panel is closed/reopened
// (see bbb-plugin-dev skill notes: "the panel's contentFunction root is mounted/unmounted
// by BBB when the panel is opened/closed — so it is not always alive").
// Without this, closing the panel would wipe the log and hide exactly the sequence
// (change variable -> close -> reopen) that reproduces the bug.

export interface MountEpisode {
  episode: number;
  locale: string;
  mountedAt: number;
  resolvedAt: number | null;
  closedAt: number | null;
}

let episodeCounter = 0;
let episodes: MountEpisode[] = [];
const listeners = new Set<() => void>();

function notify(): void {
  listeners.forEach((l) => l());
}

export const bugReproStore = {
  getEpisodes: (): MountEpisode[] => episodes,
  startEpisode: (locale: string): number => {
    episodeCounter += 1;
    episodes = [
      ...episodes,
      {
        episode: episodeCounter, locale, mountedAt: Date.now(), resolvedAt: null, closedAt: null,
      },
    ].slice(-100);
    notify();
    return episodeCounter;
  },
  resolveEpisode: (episodeId: number): void => {
    episodes = episodes.map((e) => (
      e.episode === episodeId && e.resolvedAt === null
        ? { ...e, resolvedAt: Date.now() }
        : e
    ));
    notify();
  },
  closeEpisode: (episodeId: number): void => {
    episodes = episodes.map((e) => (
      e.episode === episodeId && e.closedAt === null
        ? { ...e, closedAt: Date.now() }
        : e
    ));
    notify();
  },
  subscribe: (callback: () => void): (() => void) => {
    listeners.add(callback);
    return () => listeners.delete(callback);
  },
};
