# Subscription vars bug repro

Minimal plugin to reproduce a suspected bug in the communication between the plugin SDK's
`useCustomSubscription` (running inside the plugin) and the plugin SDK counterpart on
`bbb-core`.

## The bug

Suspected trigger: change the subscription's `variables`, then close the panel and reopen it.
After reopening, `useCustomSubscription` gets stuck with `loading: true` forever — it never
resolves with data again.

This matters because a real sidekick sidebar panel's content is mounted/unmounted by BBB every
time the panel is opened/closed (see the `bbb-plugin-dev` skill's `references/sdk.md`), so the
subscribing component genuinely tears down and remounts on every close/reopen — this isn't just
a plugin quirk, it's how any panel-hosted subscription behaves.

## What it does

- Adds a sidebar panel ("Subscription vars bug repro") with:
  - a `<select>` to pick the `locale` variable used by the `GET_CAPTIONS_SINCE` subscription;
  - an "auto-toggle" checkbox that flips the `locale` variable on a configurable interval
    (default 150ms), to force rapid variable churn as an additional/compounding trigger;
  - "Simulate close panel" / "Simulate reopen panel" buttons that mount/unmount the component
    that actually calls `useCustomSubscription`, in place — reproducing the same lifecycle as
    closing/reopening the real sidebar panel, without needing to leave the panel;
  - an episode log (newest first): every mount of the subscribing component (for a given locale)
    opens one row, kept in a module-level store so it **survives** the probe — and the whole
    panel — being unmounted/remounted. A row is marked `resolved in Xms` once `loading` flips
    back to `false`, or `closed/unmounted after Xms WITHOUT resolving` if the panel was closed
    while still loading. If the *next* episode (after a simulated or real reopen) sits on
    `waiting…` indefinitely, that's the bug.

## Running it

```sh
cd minimal-example
npm install
npm start   # serves on the configured dev-server port
```

Then register it against a running BBB/Mconf instance the same way the main plugin is loaded
in development (see the main [README.md](../README.md) / `references/development.md` in the
`bbb-plugin-dev` skill for the ngrok / plugin-manifest-loading workflow).

To reproduce:

1. Open the sidebar panel.
2. Change the locale selector (optionally with auto-toggle on for a burst of rapid changes).
3. Either click "Simulate close panel" then "Simulate reopen panel", **or** actually close the
   sidebar panel via BBB's own UI and reopen it.
4. Check the episode log: does the newest episode (the one from the reopen) ever say
   `resolved in Xms`, or does it stay on `waiting…` / highlighted red as `STUCK` indefinitely?

## Notes

- Paste this lines in the console log so you will see the communication between plugin and core:
  ```
	// Plugin sent events
	window.addEventListener('PLUGIN_SUBSCRIBED_TO_BBB_CORE', (e) => {if (e.detail.hook === "Hooks::CustomSubscription" && e.detail.hookArguments.query.includes("getCaptionsSince")) { console.log('[PluginDebug] Subscribed to', e.detail)}});
	window.addEventListener('PLUGIN_UNSUBSCRIBED_FROM_BBB_CORE', (e) => {if (e.detail.hook === "Hooks::CustomSubscription" && e.detail.hookArguments.query.includes("getCaptionsSince")) { console.log('[PluginDebug] Unsubscribed from', e.detail)}});
	// Core response
	window.addEventListener('BBB_CORE_SENT_NEW_DATA', (e) => {if (e.detail.hook === "Hooks::CustomSubscription" && e.detail.hookArguments.query.includes("getCaptionsSince")) { console.log('[PluginDebug] Received data from core!', e.detail)}});
  ```
- This is a debugging aid, not a shippable plugin — it intentionally skips the mandatory i18n
  and usage-logging conventions required for real plugins.
- Live caption data will only show up if live transcription is actually running in the test
  meeting; the bug can still be observed purely from the `loading`/episode-status columns even
  with an empty history.
