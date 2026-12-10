"""生成新闻标题的规则化文本分析快照（只读数据，不入库）。"""

from __future__ import annotations

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from app.analytics.text import analyze_news_file


class Command(BaseCommand):
    help = "读取 data/normalized/news.json，生成 data/normalized/news_analysis.json。"

    def add_arguments(self, parser):
        parser.add_argument(
            "--input",
            default=None,
            help="输入新闻 JSON 路径，默认使用 <BASE_DIR>/data/normalized/news.json。",
        )
        parser.add_argument(
            "--output",
            default=None,
            help="输出分析 JSON 路径，默认使用 <BASE_DIR>/data/normalized/news_analysis.json。",
        )

    def handle(self, *args, **options):
        base_dir = Path(settings.BASE_DIR)
        input_path = Path(options["input"]) if options["input"] else base_dir / "data" / "normalized" / "news.json"
        output_path = (
            Path(options["output"]) if options["output"] else base_dir / "data" / "normalized" / "news_analysis.json"
        )

        if not input_path.exists():
            raise CommandError("输入文件不存在：%s" % input_path)

        result = analyze_news_file(input_path)
        output_path.parent.mkdir(parents=True, exist_ok=True)
        output_path.write_text(
            json.dumps(result, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

        sentiment = result["sentiment"]
        self.stdout.write(
            "已分析 %d 条新闻：正面 %d、中性 %d、负面 %d。"
            % (result["total"], sentiment["positive"], sentiment["neutral"], sentiment["negative"])
        )
        top_keywords = "、".join(
            "%s(%d)" % (entry["word"], entry["count"]) for entry in result["keywords"][:5]
        )
        if top_keywords:
            self.stdout.write("高频关键词：%s" % top_keywords)
        self.stdout.write("输出文件：%s" % output_path)