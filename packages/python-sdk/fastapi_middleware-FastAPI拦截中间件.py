"""
RiskShield-盾脉安全风控中台 — FastAPI / Starlette 一行接入拦截中间件示例
可直接挂载至 knowledge-base-agent (FastAPI) 或 text2sql-agent 服务。
"""

from __future__ import annotations

import json
from typing import Any, Callable


def create_fastapi_risk_middleware(client: Any, scene: str = "LLM_INPUT", protected_prefix: str = "/api/chat"):
    """
    用法：
        from fastapi import FastAPI
        app = FastAPI()
        app.middleware("http")(create_fastapi_risk_middleware(shield_client, scene="LLM_INPUT"))
    """

    async def risk_guard_middleware(request: Any, call_next: Callable[..., Any]) -> Any:
        if not str(request.url.path).startswith(protected_prefix):
            return await call_next(request)

        raw_body = await request.body()
        prompt_text = ""
        try:
            parsed = json.loads(raw_body.decode("utf-8")) if raw_body else {}
            prompt_text = parsed.get("message") or parsed.get("prompt") or parsed.get("sql") or ""
        except Exception:
            prompt_text = ""

        decision = client.evaluate(
            scene=scene,
            actor={
                "userId": request.headers.get("x-user-id"),
                "ip": getattr(request.client, "host", None),
                "deviceId": request.headers.get("x-device-id"),
            },
            content={"text": prompt_text, "prompt": prompt_text} if prompt_text else None,
            attributes={"path": str(request.url.path), "method": request.method},
        )

        if decision.get("action") == "BLOCK":
            from starlette.responses import JSONResponse

            return JSONResponse(
                status_code=403,
                content={
                    "success": False,
                    "code": "RISK_BLOCKED",
                    "message": "请求已被 RiskShield 安全风控中台拦截",
                    "decisionId": decision.get("decisionId"),
                    "riskScore": decision.get("riskScore"),
                },
            )

        response = await call_next(request)
        response.headers["X-RiskShield-Action"] = str(decision.get("action", "ALLOW"))
        return response

    return risk_guard_middleware
