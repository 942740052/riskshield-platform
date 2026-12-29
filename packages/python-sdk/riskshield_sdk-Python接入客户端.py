"""
RiskShield-盾脉安全风控中台 — 零依赖 Python 通用接入 SDK
适用于 knowledge-base-agent / text2sql-agent / deep-research-agent 等所有 Python/LangGraph/FastAPI 项目。
"""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional


class RiskShieldClient:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        app_code: Optional[str] = None,
        timeout_sec: float = 5.0,
        fail_strategy: str = "FAIL_OPEN",
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.app_code = app_code
        self.timeout_sec = timeout_sec
        self.fail_strategy = fail_strategy

    def _request(self, method: str, path: str, body: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=data,
            method=method,
            headers={
                "Content-Type": "application/json",
                "X-API-Key": self.api_key,
            },
        )
        with urllib.request.urlopen(req, timeout=self.timeout_sec) as resp:
            parsed = json.loads(resp.read().decode("utf-8"))
            if not parsed.get("success"):
                raise RuntimeError(parsed.get("error", {}).get("message", "RiskShield API error"))
            return parsed["data"]

    def evaluate(
        self,
        scene: str,
        actor: Optional[Dict[str, Any]] = None,
        content: Optional[Dict[str, Any]] = None,
        attributes: Optional[Dict[str, Any]] = None,
        trace_id: Optional[str] = None,
        dry_run: bool = False,
    ) -> Dict[str, Any]:
        payload: Dict[str, Any] = {
            "scene": scene,
            "actor": actor or {},
            "dryRun": dry_run,
        }
        if self.app_code:
            payload["appCode"] = self.app_code
        if trace_id:
            payload["traceId"] = trace_id
        if content:
            payload["content"] = content
        if attributes:
            payload["attributes"] = attributes

        try:
            return self._request("POST", "/api/v1/open/evaluate", payload)
        except Exception as exc:
            if self.fail_strategy == "FAIL_OPEN":
                return {
                    "decisionId": "fallback_py_fail_open",
                    "action": "ALLOW",
                    "riskScore": 0,
                    "riskLevel": "LOW",
                    "hits": [{"ruleName": f"Python SDK 降级放行: {exc}"}],
                }
            raise

    def guard_prompt(self, prompt: str, actor: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        return self.evaluate("LLM_INPUT", actor=actor, content={"prompt": prompt, "text": prompt})

    def guard_output(self, response: str, actor: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        return self.evaluate("LLM_OUTPUT", actor=actor, content={"response": response, "text": response})

    def guard_sql(
        self, sql: str, actor: Optional[Dict[str, Any]] = None, attributes: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        return self.evaluate("SQL_QUERY", actor=actor, content={"sql": sql, "text": sql}, attributes=attributes)

    def evaluate_batch(self, items: List[Dict[str, Any]]) -> Dict[str, Any]:
        return self._request("POST", "/api/v1/open/evaluate/batch", {"items": items})

    def assert_security_gate(self, window_hours: int = 24) -> Dict[str, Any]:
        result = self._request("GET", f"/api/v1/open/gate/security?windowHours={window_hours}")
        if not result.get("passed"):
            raise RuntimeError(f"Security Gate BLOCKED: {', '.join(result.get('reasons', []))}")
        return result
