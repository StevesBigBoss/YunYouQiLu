"""只读分析结果 HTTP 接口。

三个端点直接读取 ``data`` 目录下的 JSON 快照文件，不写库、不触发任何
训练流程，便于前端或论文复现脚本以 HTTP 方式取用分析结果。
"""

from __future__ import annotations

import json
from pathlib import Path

from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.http import require_safe


def _load_json(relative_path: str):
    """从 BASE_DIR 下安全读取 JSON；文件缺失或损坏时返回 (None, 错误信息)。"""
    base_dir = Path(settings.BASE_DIR).resolve()
    path = (base_dir / relative_path).resolve()
    # 防止越权读取 BASE_DIR 之外的文件。
    if base_dir not in path.parents:
        return None, "invalid_path"
    try:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle), None
    except FileNotFoundError:
        return None, "not_generated"
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        return None, "read_error"


def _json(payload, **kwargs):
    return JsonResponse(
        payload,
        safe=False,
        json_dumps_params={"ensure_ascii": False},
        **kwargs,
    )


def _response(relative_path: str, label: str):
    payload, error = _load_json(relative_path)
    if error is not None:
        return _json(
            {"error": "analysis_unavailable", "source": label, "reason": error},
            status=503,
        )
    return _json(payload)


@require_safe
def news_analysis(request):
    """GET /api/analysis/news/：新闻标题关键词与情感聚合结果。"""
    return _response("data/normalized/news_analysis.json", "news_analysis")


@require_safe
def city_analytics(request):
    """GET /api/analytics/cities/：K-means / SOM / SAE 城市分析结果。"""
    return _response("data/analytics/city_analytics.json", "city_analytics")


@require_safe
def qingdao_forecast(request):
    """GET /api/analytics/forecast/：青岛 OLS 预测结果。"""
    return _response("data/analytics/qingdao_forecast.json", "qingdao_forecast")