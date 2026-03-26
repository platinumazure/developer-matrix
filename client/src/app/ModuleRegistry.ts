import type React from 'react';
import { AgentTrackerWidget } from '../modules/agent-tracker/AgentTrackerWidget';
import { GitHubPRWidget } from '../modules/github-pr-tracker/GitHubPRWidget';
import type { ModuleInfo } from '../shared/types';

export interface WidgetProps {
  moduleInfo: ModuleInfo;
  width: number;
  height: number;
}

export type WidgetComponent = React.ComponentType<WidgetProps>;

const registry: Record<string, WidgetComponent> = {
  'agent-tracker': AgentTrackerWidget,
  'github-pr-tracker': GitHubPRWidget,
};

export function getWidgetComponent(name: string): WidgetComponent | undefined {
  return registry[name];
}
