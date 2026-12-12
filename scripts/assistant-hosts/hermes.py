"""Exercise Hermes' registered MCP tool handler without a model or a real account."""

import json
import os
from contextlib import nullcontext
from importlib.metadata import version
from pathlib import Path

import tools.mcp.manager as manager
from tools.mcp.auth import HermesTokenStorage, remove_oauth_tokens
from tools.mcp.auth.coordinator import interactive_login
from tools.mcp.runtime import shutdown_mcp_servers
from tools.registry import registry

assert version("mcp") == "2.3.0"
assert Path(manager.__file__).resolve().is_relative_to(Path(os.environ["PYTHONPATH"]).resolve())
job = json.loads(Path("input.json").read_text())
server = job["url"].rsplit("/", 1)[1]
config = {
    "url": job["url"], "auth": "oauth", "oauth": job["oauth"],
    "protocol": "auto", "connect_timeout": 18, "timeout": 12,
}
storage = HermesTokenStorage(server)
try:
    with (nullcontext() if storage.has_cached_tokens() else interactive_login()):
        names = manager.register_mcp_servers({server: config})
    exposed = [name for name in names if "augnes_" in name]
    assert len(exposed) == len(job["tools"])
    for expected in job["tools"]:
        assert sum(name.endswith(expected) for name in exposed) == 1
    matches = [name for name in exposed if name.endswith(job["name"])]
    assert len(matches) == 1, names
    assert storage.has_cached_tokens()
    result = registry.dispatch(matches[0], job["args"])
    Path("output.json").write_text(result if isinstance(result, str) else json.dumps(result))
finally:
    shutdown_mcp_servers()
if job["logout"]:
    remove_oauth_tokens(server)
    assert not storage.has_cached_tokens()
