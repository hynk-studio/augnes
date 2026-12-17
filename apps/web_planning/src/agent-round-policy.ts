import { directoryEnabled, type Environment } from './access';
import { agentProjectPolicy } from './agent-project-policy';
import { acceptsAgentOffer, type AgentPolicy } from './agent-offer-policy';

export const collaborationScope='augnes:collaborate';
export const roundLimit={requests:12,intakeEvents:20};

export function collaborationMode(env:Environment) {
  if (!directoryEnabled(env) || env.BETA_AGENT_RESEARCH!=='public-review-v1') return;
  const mode=env.BETA_AGENT_COLLABORATION;
  if (mode!=='public-text-v1' && mode!=='closing') return;
  const owners=agentProjectPolicy(env);
  if (!owners) return;
  return owners.mode==='read_only'?'read_only':mode;
}

// The extra lane is for existing participants only. First connection
// creation still requires the operator's per-publication admission.
export function mayOffer(env:Environment, policy:AgentPolicy, pub:string, ownerRound:boolean) {
  return ownerRound ? collaborationMode(env)==='public-text-v1' : acceptsAgentOffer(policy,pub);
}
