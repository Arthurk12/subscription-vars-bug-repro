import * as React from 'react';
import * as ReactDOM from 'react-dom/client';
import { useEffect } from 'react';
import {
  BbbPluginSdk,
  PluginApi,
  GenericContentSidekickArea,
  pluginLogger as SdkLogger,
} from 'bigbluebutton-html-plugin-sdk';
import { BugReproPanel } from './panel';

const uuid = document.currentScript?.getAttribute('uuid') || 'root';
const pluginRoot = document.getElementById(uuid);

const { logger: pluginApiLogger } = BbbPluginSdk.getPluginApi(uuid);
const pluginLogger = pluginApiLogger || SdkLogger;

if (!pluginRoot) {
  pluginLogger.error('Plugin root element not found', { logCode: 'subscription_vars_bug_repro_root_not_found', extraInfo: { uuid } });
}

function PluginInitializer({ pluginUuid }: { pluginUuid: string }): React.ReactNode {
  BbbPluginSdk.initialize(pluginUuid);
  const pluginApi: PluginApi = BbbPluginSdk.getPluginApi(pluginUuid);

  useEffect(() => {
    if (!pluginApi) return undefined;

    const ids = pluginApi.setGenericContentItems([
      new GenericContentSidekickArea({
        name: 'Subscription vars bug repro',
        section: 'Subscription vars bug repro',
        buttonIcon: {
          iconName: 'user',
        },
        open: false,
        contentFunction: (element: HTMLElement) => {
          const panelRoot = ReactDOM.createRoot(element);
          panelRoot.render(<BugReproPanel pluginApi={pluginApi} />);
          return panelRoot;
        },
      }),
    ]);

    return () => {
      pluginApi.setGenericContentItems([]);
      ids?.forEach(() => {});
    };
  }, [pluginApi]);

  if (!pluginApi) {
    pluginLogger.error('Plugin API not found', { logCode: 'subscription_vars_bug_repro_api_not_found', extraInfo: { pluginUuid } });
    return null;
  }

  return null;
}

const root = ReactDOM.createRoot(pluginRoot!);
root.render(
  <React.StrictMode>
    <PluginInitializer pluginUuid={uuid} />
  </React.StrictMode>,
);
