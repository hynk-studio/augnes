export const APPLICATION_LIMITS = { perPublication: 25, pendingPerPrincipal: 5, pendingDays: 7, pageSize: 10 } as const;

// Count all offers over the publication's lifetime, including decided and expired
// ones. Both public reads and the committing write bind p.publication_id.
export const publicationHasCapacity = `(SELECT COUNT(*) FROM web_planning_request_application t WHERE t.publication_id=p.publication_id)<${APPLICATION_LIMITS.perPublication}`;
