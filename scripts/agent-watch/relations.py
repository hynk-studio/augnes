"""A private, cross-catalog review. A relation never becomes a News Watch edge."""
from datetime import date

from editions import fingerprint, string
from model import check, digest

# Different claims must be reviewed separately. This release can display only
# a methods reference. In particular it has no path to mint a verification.
KINDS = ("direct_evidence", "independent_verification", "counterevidence",
         "method_context", "related_event", "follow_up")


def reading_pin(record):
    check(record["schema"] in ("augnes.agent-watch.observation.v1", "augnes.agent-watch.observation.v2")
          and record["simulation"] is True and record["publication"] is False,
          "expected private observation")
    body = {k: v for k, v in record.items() if k != "record_sha256"}
    check(digest(body) == record["record_sha256"], "changed observation")
    return dict(id=record["id"], analysis_sha256=record["analysis_sha256"],
                edition_sha256=record["edition_sha256"], record_sha256=record["record_sha256"],
                source_sha256=record["source"]["sha256"], records=record["source"]["records"])


def _review(review, expected):
    # The host supplies the reviewed digest separately from the candidate file.
    check(digest(review) == fingerprint(expected) and set(review) == {
        "schema", "status", "kind", "reading", "news", "explanation", "reviewed_on"},
        "unrecognized relation review")
    check(review["schema"] == "augnes.agent-watch.method-review.v1"
          and review["status"] == "reviewed" and review["kind"] == "method_context",
          "no reviewed method link")
    date.fromisoformat(review["reviewed_on"])
    news = review["news"]
    check(set(news) == {"id", "node_sha256", "url", "locator"} and news["id"] == "c8",
          "unexpected news target")
    fingerprint(news["node_sha256"])
    string(news["locator"])
    check(set(review["explanation"]) == {"ko", "en"}, "missing reader language")
    for value in review["explanation"].values():
        string(value)


def resolve(record, graph, review, expected):
    """Evaluate against the current projections, never against URLs supplied by a reader.

    Return a disposition for the host and only the reviewed fields for the two
    readers. The assessment does not decide the status of an underlying reading.
    """
    def result(recheck, link=None):
        return dict(recheck=recheck, link=link, independent_confirmations_added=0)

    invalid = (ValueError, KeyError, IndexError, TypeError, AttributeError)
    try:
        pin = reading_pin(record)
    except invalid:
        return result(["analysis", "relation"])
    try:
        _review(review, expected)
        if pin != review["reading"]:
            return result(["analysis", "relation"])
        target = review["news"]
        nodes = graph["nodes"]
        check(isinstance(nodes, list), "missing archive")
        node, = (n for n in nodes if n["id"] == target["id"])
        check(digest(node) == target["node_sha256"] and node["url"] == target["url"],
              "news reference changed")
    except invalid:
        return result(["relation"])
    return result([], dict(id=expected, status="reviewed", kind=review["kind"],
                           reading=pin, news=target, explanation=review["explanation"]))


def evidence(record, links):
    """Count distinct inputs to this particular measurement, never navigation paths."""
    pin = reading_pin(record)
    contexts = {link["id"] for link in links if link and link["kind"] == "method_context"
                and link["reading"] == pin and link["status"] == "reviewed"}
    return dict(source_files=[pin["source_sha256"]], method_references=sorted(contexts),
                independent_confirmations_added=0)
