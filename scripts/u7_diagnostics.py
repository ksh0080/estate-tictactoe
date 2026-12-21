"""U7 QA network classification. Unknown evidence always blocks acceptance."""
from urllib.parse import urlsplit, urljoin

NORMAL = "normal"
WARNING = "proven-nonblocking-warning"
REQUIRED = "required-error"
UNKNOWN = "unidentified-error"
GAP = "evidence-gap"

def classify(events, assets, base, manifest):
    """Correlate observed errors by context and URL, keeping their raw event indices."""
    base_url = urlsplit(base)
    default_icon = f"{base_url.scheme}://{base_url.netloc}/favicon.ico"
    groups = {}
    for i, e in enumerate(events):
        kind = e.get("kind")
        url = e.get("url", "")
        if kind == "console" and e.get("type") == "error":
            url = (e.get("location") or {}).get("url", "")
        elif kind == "cdp-log":
            entry = e.get("entry") or {}
            if entry.get("level") not in ("error", "warning"):
                continue
            url = entry.get("url", "")
        elif kind == "pageerror":
            url = ""
        elif kind in ("response", "cdp-response"):
            if e.get("status", 0) < 400:
                continue
        elif kind not in ("requestfailed", "cdp-loading-failed"):
            continue
        if not url and kind == "cdp-loading-failed":
            req = next((r for r in events if r.get("kind") == "cdp-request"
                        and r.get("context") == e.get("context")
                        and r.get("request_id") == e.get("request_id")), {})
            url = req.get("url", "")
        key = (e.get("context", ""), url, "" if url else str(i))
        groups.setdefault(key, []).append(i)
    result = []
    for (context, url, _), indices in groups.items():
        rows = [events[i] for i in indices]
        reqs = [e for e in events if e.get("context") == context and
                e.get("kind") == "cdp-request" and e.get("url") == url and url]
        responses = [e for e in events if e.get("context") == context and
                     e.get("kind") == "cdp-response" and e.get("url") == url and url]
        docs = [e for e in events if e.get("context") == context and e.get("kind") == "document-icons"]
        loaded = [a for a in assets if a.get("context") == context]
        has_root = any(a.get("path", "").endswith(".html") and a.get("sha256") and not a.get("error") for a in loaded)
        clean_assets = has_root and not any(a.get("error") and a.get("url") != default_icon
                                            for a in loaded)
        icon_referenced = any(url in d.get("urls", []) for d in docs)
        # Browser default request requires positive CDP evidence, a matching 404,
        # observed document references, verified loaded assets, and no product reference.
        icon_proven = (url == default_icon and bool(docs) and not icon_referenced
                       and "favicon.ico" not in manifest.get("files", {})
                       and bool(reqs) and all((r.get("initiator") or {}).get("type") == "other"
                           and r.get("resource_type") == "Other" for r in reqs)
                       and bool(responses) and all(r.get("status") == 404 and
                           r.get("resource_type") == "Other" for r in responses)
                       and clean_assets and not any(r.get("kind") in ("pageerror", "requestfailed", "cdp-loading-failed") for r in rows)
                       and all(r.get("kind") != "console" or
                               "Failed to load resource" in r.get("text", "") for r in rows))
        optional = manifest.get("nonessential_assets", {}).get(url, {})
        optional_proven = (bool(optional.get("source_evidence")) and bool(optional.get("impact_evidence"))
                           and optional.get("required") is False and bool(reqs)
                           and bool(responses) and all(r.get("status") == 404 for r in responses)
                           and not any(r.get("kind") in ("pageerror", "requestfailed", "cdp-loading-failed") for r in rows)
                           and all(r.get("kind") != "console" or "Failed to load resource" in r.get("text", "") for r in rows))
        if icon_proven:
            status, reason = WARNING, "Chromium default host-root icon, no document reference, outside project, verified required loaded assets"
        elif optional_proven:
            status, reason = WARNING, "Explicitly reviewed nonessential asset with source and impact evidence"
        elif any(r.get("kind") == "pageerror" for r in rows):
            status, reason = REQUIRED, "JavaScript execution error"
        elif any(r.get("kind") in ("requestfailed", "cdp-loading-failed") or
                 (r.get("kind") in ("response", "cdp-response") and r.get("status", 0) >= 400)
                 for r in rows):
            status, reason = REQUIRED, "Resource failure without proven nonessential classification"
        else:
            status, reason = UNKNOWN, "Error source or impact not established"
        result.append({"context": context, "url": url, "status": status, "reason": reason, "event_indices": indices})
    return result

def blocking(findings):
    return [f for f in findings if f["status"] not in (NORMAL, WARNING)]

def require_complete(rows, required_ids, result_key="result"):
    """Require one successful result per required ID. Reject duplicates and omissions."""
    ids = [r.get("id") for r in rows]
    return (bool(required_ids) and len(ids) == len(set(ids)) and set(ids) == set(required_ids)
            and all(r.get(result_key) == "PASS" and r.get("evidence") for r in rows))


def gate_allows_next(findings, previous_pass=True):
    return previous_pass and not blocking(findings)
