import type { PluginAPI as PluginAPIType } from '@super-productivity/plugin-api';
import { createTaskadeProvider } from './provider';

declare const PluginAPI: PluginAPIType;

const t = (key: string): string => {
  try {
    return PluginAPI.translate(key);
  } catch {
    return key;
  }
};

PluginAPI.registerIssueProvider(createTaskadeProvider(t));
