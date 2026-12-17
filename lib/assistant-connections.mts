// A profile describes one independently configured route. Matching capabilities
// across different profiles would lose the principal, work store or grant.
export const connectionCatalogPath = '/assistant-connections.json';
export const assistantMcpVersion = '2026-07-28';
export const connectionOperations = [
  'create_project', 'list_projects', 'save_work', 'archive_project', 'export_work',
  'list_transfers', 'transfer_project', 'publish_request', 'list_offers', 'review_contribution', 'manage_listing',
  'account_overview', 'registration_overview', 'submit_offer', 'read_offer_status', 'withdraw_offer',
  'discover_work', 'resume_work', 'read_evidence', 'submit_result',
  'read_result', 'read_feedback', 'handoff_result_file', 'receive_events', 'delegate_task', 'cancel_task',
] as const;
const transports = ['https', 'mcp_http', 'mcp_stdio', 'webmcp', 'cli', 'file', 'a2a'] as const;
// Required authority and its boundary describe the route. Discovery observes
// neither a caller's grant nor a successful operation by a particular client.
const authorities = [
  'independent_project_owner', 'public_discovery', 'signed_in_account', 'independent_selected_registration', 'independent_limited_registration', 'user_delegated_assistant',
  'browser_opt_in', 'private_access', 'work_loop', 'connected_project', 'configured_reviewer',
  'managed_delegation', 'local_file_setup', 'owner_file_handoff',
] as const;
type Operation = typeof connectionOperations[number];
type Profile = {
  id: string;
  transport: typeof transports[number];
  authority: typeof authorities[number];
  authority_scope: 'published_material' | 'account' | 'own_offers' | 'invitation_grant' | 'selected_work_scope'
    | 'project' | 'review_request' | 'execution_grant' | 'task_or_invitation' | 'selected_review';
  scope: string;
  setup: string;
  entry: string;
  resume_by: string[];
  operations: Partial<Record<Operation, string>>;
  protocol_version?: string;
  resource_metadata_url?: string;
  intake_mode?: 'open' | 'paused' | 'read_only';
  scope_by_operation?: Partial<Record<Operation, string>>;
};

const webGuide = 'https://github.com/hynk-studio/augnes/blob/main/apps/web_planning/README.md';
const appGuide = 'https://github.com/hynk-studio/augnes/blob/main/apps/augnes_apps/README.md';
const account: Profile = {
  id: 'web-account', transport: 'https', scope: 'Signed-in Web account',
  authority: 'signed_in_account', authority_scope: 'account',
  setup: webGuide + '#account-overview', entry: '/account/overview',
  resume_by: ['origin', 'account', 'item.url'],
  operations: { account_overview: 'GET /api/account/overview' },
};
const accountMcp: Profile = {
  ...account, id: 'account-mcp', transport: 'mcp_http', entry: '/mcp/account',
  authority: 'user_delegated_assistant',
  operations: { account_overview: 'augnes_get_account_overview' },
};
const publicWork: Profile = {
  id: 'public-explore', transport: 'https', scope: 'Published studies and listed projects',
  authority: 'public_discovery', authority_scope: 'published_material',
  setup: webGuide + '#start-with-your-own-email-and-resume-shared-work', entry: '/public-entry.json',
  resume_by: ['origin', 'published URL'], operations: { discover_work: 'GET /explore.json' },
};
const registration: Profile = {
  id: 'registered-agent', transport: 'https', scope: 'Own offers from the selected agent registration',
  authority: 'independent_selected_registration', authority_scope: 'own_offers',
  setup: webGuide + '#mailbox-free-agent-offer-pilot', entry: '/api/agent-applications',
  resume_by: ['origin', 'issuer', 'registration', 'participant_id', 'publication_id', 'operation_id'],
  operations: { registration_overview: 'GET /api/agent-applications',
    withdraw_offer: 'POST /api/agent-applications/{publication_id}/withdraw',
    submit_offer: 'POST /api/agent-applications/{publication_id}', read_offer_status: 'GET /api/agent-applications/{publication_id}' },
  resource_metadata_url: '/.well-known/oauth-protected-resource/api/agent-applications',
  scope_by_operation: { registration_overview: 'augnes:offer', submit_offer: 'augnes:offer', read_offer_status: 'augnes:offer',
    withdraw_offer: 'augnes:offer' },
};
const limited: Profile = {
  ...registration, id: 'limited-agent', authority: 'independent_limited_registration',
  scope: 'Own offers under bounded admission. Start at a currently eligible public request.',
  setup: webGuide + '#bounded-agent-intake',
};
const requestMcp: Profile = {
  id: 'participant-mcp', transport: 'mcp_http', scope: 'One file invitation for the verified recipient',
  authority: 'user_delegated_assistant', authority_scope: 'invitation_grant',
  setup: webGuide + '#remote-mcp-lookup-of-a-participants-file-return', entry: '/mcp/participant',
  resume_by: ['origin', 'grant_id', 'request.ref', 'save_base', 'request_key'],
  operations: {
    resume_work: 'augnes_read_participant_request', read_evidence: 'augnes_read_participant_text',
    submit_result: 'augnes_submit_participant_review', read_result: 'augnes_lookup_participant_file_return',
  },
};

const browserRead: Profile = {
  id: 'participant-webmcp', transport: 'webmcp', scope: 'One signed-in invitation in an opted-in browser tab',
  authority: 'browser_opt_in', authority_scope: 'invitation_grant',
  setup: webGuide + '#browser-agent-reads-on-a-participant-invitation', entry: '/participate/{grant_id}',
  resume_by: ['origin', 'grant_id', 'request.ref', 'request_key'],
  operations: { resume_work: 'augnes_participant_assignment', read_evidence: 'augnes_participant_text',
    read_result: 'augnes_participant_return_status', read_feedback: 'augnes_participant_feedback' },
};
const separateProfiles: Profile[] = [
  {
    ...account, id: 'local-account', transport: 'cli', scope: 'Web account at the configured private Access origin',
    authority: 'private_access',
    entry: 'node apps/augnes_apps/scripts/file-exchange.mjs overview',
    operations: { account_overview: 'overview [owned|shared|requests [CURSOR]]' },
  },
  {
    id: 'work-loop', transport: 'mcp_http', scope: 'WorkBrief in the selected work-loop scope',
    authority: 'work_loop', authority_scope: 'selected_work_scope',
    setup: appGuide + '#read-selected-work', entry: 'work_loop_readonly',
    resume_by: ['scope', 'work_id'],
    operations: { discover_work: 'augnes_list_work_items', resume_work: 'augnes_get_work_brief' },
  },
  {
    id: 'native-project', transport: 'mcp_stdio', scope: 'One explicitly connected native project',
    authority: 'connected_project', authority_scope: 'project',
    setup: appGuide + '#opt-in-connection-to-one-native-project', entry: 'plugins/augnes-operator/mcp/connected-project-reader.mjs',
    resume_by: ['project.project_key', 'snapshot.binding', 'packet_fingerprint'],
    operations: { resume_work: 'augnes_read_connected_project_work', read_evidence: 'augnes_read_connected_project_work' },
  },
  {
    id: 'native-review', transport: 'mcp_stdio', scope: 'Selected material for the configured reviewer',
    authority: 'configured_reviewer', authority_scope: 'review_request',
    setup: appGuide + '#opt-in-request-bound-review-1433', entry: 'plugins/augnes-operator/mcp/request-bound-review.mjs',
    resume_by: ['request_ref', 'read_binding'],
    operations: { discover_work: 'augnes_list_review_requests', resume_work: 'augnes_read_review_request',
      read_evidence: 'augnes_read_review_request', submit_result: 'augnes_reply_to_review',
      read_result: 'augnes_get_review_status', receive_events: 'events/subscribe' },
  },
  {
    id: 'managed-delegation', transport: 'mcp_stdio', scope: 'One confirmed repository delegation within its remaining budget',
    authority: 'managed_delegation', authority_scope: 'execution_grant',
    setup: 'https://github.com/hynk-studio/augnes/tree/main/plugins/augnes-operator/mcp/managed-delegation-tasks',
    entry: 'plugins/augnes-operator/mcp/managed-delegation-tasks/server.mjs',
    resume_by: ['endpoint', 'taskId'],
    operations: { delegate_task: 'augnes_start_managed_delegation', read_result: 'tasks/get', cancel_task: 'tasks/cancel' },
  },
  {
    id: 'web-file-review', transport: 'mcp_stdio', scope: 'One Web task or invitation bound to the local assistant setup',
    authority: 'local_file_setup', authority_scope: 'task_or_invitation',
    setup: webGuide + '#connect-a-local-or-hosted-assistant', entry: 'apps/augnes_apps/scripts/file-review-stdio.mjs',
    resume_by: ['origin', 'work_id', 'request_key'],
    operations: { discover_work: 'list_file_requests', read_evidence: 'read_exchange_text',
      submit_result: 'return_text_edit', read_result: 'lookup_file_return' },
  },
];
const palmerFile: Profile = {
  id: 'palmer-review-file', transport: 'file', scope: 'A Palmer review selected in one saved Web work',
  authority: 'owner_file_handoff', authority_scope: 'selected_review',
  setup: webGuide + '#review-palmer-in-your-own-agent-session', entry: 'Review Palmer with your own agent',
  resume_by: ['binding.revision', 'binding.fingerprint', 'binding.challenge'],
  operations: { read_evidence: 'Read downloaded request', handoff_result_file: 'Give palmer-review-result.json to the owner for inspection and save' },
};

export interface AssistantSiteProfiles {
  account: boolean;
  browserInvitation: boolean;
  agentRegistration: boolean | NonNullable<Profile['intake_mode']>;
  agentRequestsConfigured?: boolean;
  agentResearch?: 'read' | 'write';
  agentProjects?: Profile['intake_mode'];
  agentTransfers?: 'private-project-v1' | 'paused';
  agentCollaboration?: 'public-text-v1' | 'closing' | 'read_only';
  accountScopes: readonly string[];
  participantScopes: readonly string[];
}

export function assistantConnections(query: URLSearchParams, site?: AssistantSiteProfiles) {
  const needs = query.getAll('need');
  const transport = query.get('transport');
  const authority = query.get('authority');
  if ([...query.keys()].some(key => key !== 'need' && key !== 'transport' && key !== 'authority') ||
      query.getAll('authority').length > 1 || (authority !== null && !authorities.some(value => value === authority)) ||
      needs.length > connectionOperations.length || needs.some(need => !connectionOperations.some(op => op === need)) ||
      query.getAll('transport').length > 1 || (transport !== null && !transports.some(value => value === transport)))
    throw new RangeError('invalid_connection_query');

  const profiles: (Profile & {
    availability: 'site_route' | 'separate_setup' | 'source_declaration';
    client_evidence: 'unobserved';
  })[] = [];
  function add(profile: Profile, separate = false) {
    if ((authority === null || profile.authority === authority) && (transport === null || profile.transport === transport) &&
        needs.every(need => Object.hasOwn(profile.operations, need)))
      profiles.push({ ...profile, client_evidence: 'unobserved',
        availability: !site ? 'source_declaration' : separate ? 'separate_setup' : 'site_route' });
  }
  function addRemote(profile: Profile, required: Partial<Record<Operation, string>>, enabled?: readonly string[]) {
    const operations: Profile['operations'] = {};
    const scopes: Partial<Record<Operation, string>> = {};
    for (const name of connectionOperations) {
      const scope = required[name], tool = profile.operations[name];
      if (scope && tool && (!enabled || enabled.includes(scope))) {
        operations[name] = tool;
        scopes[name] = scope;
      }
    }
    if (Object.keys(operations).length) add({ ...profile, operations, scope_by_operation: scopes,
      protocol_version: assistantMcpVersion, resource_metadata_url: '/.well-known/oauth-protected-resource' + profile.entry });
  }
  function addRegistration(profile:Profile) {
    if (site && !site.agentResearch) return add(profile);
    const path='/api/agent-applications/{publication_id}/research';
    const operations={...profile.operations,read_result:'GET '+path,read_feedback:'GET '+path};
    const scopes={...profile.scope_by_operation,read_result:'augnes:offer augnes:contribute',read_feedback:'augnes:offer augnes:contribute'};
    if (!site || (site.agentResearch==='write' && profile.operations.submit_offer)) {
      operations.submit_result='POST '+path;
      scopes.submit_result=scopes.read_result;
    }
    add({...profile,operations,scope_by_operation:scopes});
  }
  if (!site || site.agentProjects) {
    const entry='/api/agent-projects';
    const work=entry+'/{project_id}/works/{work_id}';
    const operations:Profile['operations']={
      list_projects:'GET '+entry, resume_work:'GET '+entry+'/{project_id}',
      read_evidence:'GET '+work+'/history', export_work:'GET '+work+'/export',
    };
    if (!site || site.agentProjects==='open') operations.create_project='POST '+entry;
    if (!site || site.agentProjects!=='read_only') {
      operations.save_work='POST '+work;
      operations.archive_project='POST '+entry+'/{project_id}/archive';
    }
    const scopes:Profile['scope_by_operation']=Object.fromEntries(Object.keys(operations).map(k=>[k,'augnes:projects']));
    if (!site || site.agentTransfers) {
      const transfer='augnes:projects augnes:transfer-project';
      operations.list_transfers='GET '+entry+'/transfers';
      scopes.list_transfers=transfer;
      if (!site || site.agentTransfers==='private-project-v1') {
        operations.transfer_project='POST '+entry+'/transfers';
        scopes.transfer_project=transfer;
      }
    }
    if (!site || site.agentCollaboration) {
      const call=work+'/requests';
      const review='augnes:projects augnes:collaborate';
      operations.list_offers='GET '+call+'/{publication_id}';
      scopes.list_offers=review;
      if (!site || site.agentCollaboration!=='read_only') {
        operations.review_contribution='POST '+call+'/{publication_id}/research/{application_id}';
        scopes.review_contribution=review;
      }
      if (!site || site.agentCollaboration==='public-text-v1') {
        operations.publish_request='POST '+call;
        operations.manage_listing='POST '+entry+'/{project_id}/listing';
        scopes.publish_request=review;
        scopes.manage_listing=review;
      }
    }
    add({id:'agent-projects',transport:'https',authority:'independent_project_owner',
      authority_scope:'project',scope:'Own beta projects. Check capacity and request separate authority for publication or private ownership transfer.',
      entry,setup:'https://github.com/hynk-studio/augnes/blob/main/docs/AGENT_PROJECTS.md',
      resource_metadata_url:'/.well-known/oauth-protected-resource'+entry,
      resume_by:['origin','issuer','registration','participant_id'],operations,
      intake_mode:site?.agentProjects,
      scope_by_operation:scopes});
  }
  add(publicWork);
  if (!site || site.agentRegistration === true) addRegistration(registration);
  if (!site) addRegistration(limited);
  else if (typeof site.agentRegistration === 'string') {
    const mode = site.agentRegistration;
    const route = { ...limited, intake_mode: mode };
    if (mode === 'read_only' || site.agentRequestsConfigured === false) {
      const operations = { ...limited.operations }, scopes = { ...limited.scope_by_operation };
      delete operations.submit_offer;
      delete scopes.submit_offer;
      if (mode === 'read_only') {
        delete operations.withdraw_offer;
        delete scopes.withdraw_offer;
      }
      addRegistration({ ...route, operations, scope_by_operation: scopes });
    } else addRegistration(route);
  }
  if (!site || site.account) add(account);
  addRemote(accountMcp, {account_overview: 'augnes:read-overview'}, site?.accountScopes);
  addRemote(requestMcp, {resume_work: 'augnes:read-request', read_evidence: 'augnes:read-request',
    submit_result: 'augnes:submit-review', read_result: 'augnes:read-return'}, site?.participantScopes);
  if (!site || site.browserInvitation) add(browserRead);
  add(palmerFile, true);
  for (const profile of separateProfiles) add(profile, true);
  return { schema: 'augnes.assistant-connections.v1', operations: connectionOperations, profiles };
}
