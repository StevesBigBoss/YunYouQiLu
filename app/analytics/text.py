"""规则化中文文本分析：最长词优先匹配 + bigram fallback。

词表与前端 ``src/config/textRules.ts`` 保持一致，便于论文中的规则说明
在前后端得到同一套统计口径。实现不依赖任何第三方中文分词库。
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterable

# 领域词表：与 src/config/textRules.ts 的 DOMAIN_WORDS 一致。
DOMAIN_WORDS = [
    "黄河流域生态保护和高质量发展", "黄河国家文化公园", "黄河入海口", "黄河三角洲",
    "沿黄", "黄河", "齐鲁", "山东", "泰山", "济南", "青岛", "淄博", "枣庄", "东营", "烟台",
    "潍坊", "济宁", "泰安", "威海", "日照", "临沂", "德州", "聊城", "滨州", "菏泽", "曲阜",
    "文旅融合", "文旅", "文化和旅游", "文化", "旅游", "游客", "客流", "假期", "假日", "中秋",
    "国庆", "春节", "五一", "非遗", "传承", "遗产", "文物", "博物馆", "美术馆", "图书馆",
    "景区", "景点", "5A", "度假区", "民宿", "露营", "研学", "康养", "夜游", "演艺", "音乐节",
    "人形机器人", "机器人",
    "生态", "保护", "绿色发展", "低碳", "湿地", "鸟类", "水质", "环境", "自然保护",
    "高质量发展", "农文旅融合", "农文旅", "乡村振兴", "研学旅游", "文化遗产",
    "消费", "营收", "收入", "增长", "同比", "客流高峰", "免票", "门票", "优惠", "补贴",
    "乡村游", "县域游", "深度体验", "city不city", "打卡", "短视频", "直播", "电商",
    "泉城", "泉水", "明湖", "趵突泉", "千佛山", "三孔", "齐长城", "大运河", "海岱",
]

# 正面情感词表：与 textRules.ts 的 POSITIVE 一致。
POSITIVE = [
    "增长", "提升", "火热", "热力", "升温", "丰富", "创新", "优质", "好评", "欢迎",
    "热销", "亮眼", "新高的", "突破", "获奖", "入选", "成功", "启动", "亮相", "惠民",
    "免费", "火爆", "同比增长", "创下", "位居前列", "示范", "复苏", "强劲",
]

# 负面情感词表：与 textRules.ts 的 NEGATIVE 一致。
NEGATIVE = [
    "下降", "减少", "投诉", "隐患", "事故", "处罚", "违规", "滞留", "拥堵", "暴雨",
    "大风", "高温", "洪水", "预警", "风险", "整改", "受损", "关闭", "暂停", "取消",
    "纠纷", "差评", "亏损", "同比下降", "疫情", "台风", "地震", "滑坡",
]

# 停用词表：与 textRules.ts 的 STOP 一致。
STOP = {
    "记者", "报道", "近日", "日前", "据悉", "日电", "新华社", "中国", "相关", "进行",
    "工作", "要求", "推进", "加强", "进一步", "方面", "情况", "有关", "通过", "实现",
    "开展", "组织", "以及", "同时", "但是", "因为", "所以", "目前",
}

_DOMAIN_SET = set(DOMAIN_WORDS)
# 仅保留长度大于 1 的词，并按长度降序排列，保证“最长词优先”。
_SORTED_WORDS = sorted((w for w in DOMAIN_WORDS if len(w) > 1), key=len, reverse=True)

_CJK_RANGES = ((0x4E00, 0x9FFF),)


def _is_cjk(ch: str) -> bool:
    """判断单个字符是否为中文字符。"""
    return any(low <= ord(ch) <= high for low, high in _CJK_RANGES)


def normalize(text: str) -> str:
    """去掉【】包裹的栏目标识，只保留中文、字母和数字，其余字符替换为空格。"""
    raw = str(text or "")
    output = []
    index = 0
    length = len(raw)
    while index < length:
        # 跳过【……】整段内容（保留一个空格作为分隔）。
        if raw[index] == "【":
            end = raw.find("】", index + 1)
            if end == -1:
                index = length
            else:
                index = end + 1
            output.append(" ")
            continue
        ch = raw[index]
        if "\u4e00" <= ch <= "\u9fa5" or ch.isascii() and (ch.isalnum()):
            output.append(ch)
        else:
            output.append(" ")
        index += 1
    return "".join(output)


def _match_word(cleaned: str, position: int) -> str | None:
    """从 position 起尝试匹配词表中最长的词。"""
    for word in _SORTED_WORDS:
        if cleaned.startswith(word, position):
            return word
    return None


def tokenize(text: str) -> list[str]:
    """最长词优先分词；未登录时按论文的 bigram fallback 处理。

    - 命中领域词表：取出该词并前进词长。
    - 未命中且当前字符与下一个字符均为中文：取连续两个中文字符作为候选
      bigram，并前进 2；不强制对整段文本做固定长度切分。
    - 其余情况（中英文/数字/空格）单个前进 1。
    """
    cleaned = normalize(text)
    tokens: list[str] = []
    index = 0
    length = len(cleaned)
    while index < length:
        hit = _match_word(cleaned, index)
        if hit:
            tokens.append(hit)
            index += len(hit)
            continue
        current = cleaned[index]
        if _is_cjk(current) and index + 1 < length and _is_cjk(cleaned[index + 1]):
            tokens.append(cleaned[index:index + 2])
            index += 2
        else:
            index += 1
    return tokens


def keywords_of(text: str) -> list[str]:
    """提取领域关键词：仅保留词表词，去停用词、纯数字、长度<2，并去重。"""
    seen: list[str] = []
    seen_set: set[str] = set()
    for token in tokenize(text):
        if token in STOP or len(token) < 2:
            continue
        if any(ch.isdigit() for ch in token):
            continue
        if token not in _DOMAIN_SET:
            continue
        if token in seen_set:
            continue
        seen_set.add(token)
        seen.append(token)
    return seen


def keyword_frequency(texts: Iterable[str], limit: int = 40) -> list[dict[str, Any]]:
    """统计一组文本的关键词词频，按出现次数降序取前 limit 个。"""
    counter: dict[str, int] = {}
    for text in texts:
        for token in keywords_of(text):
            counter[token] = counter.get(token, 0) + 1
    ordered = sorted(counter.items(), key=lambda pair: (-pair[1], pair[0]))
    return [{"word": word, "count": count} for word, count in ordered[:limit]]


def sentiment_of(text: str) -> str:
    """基于正负词表子串计数判断情感：正>负 positive，负>正 negative，否则 neutral。"""
    raw = str(text or "")
    positive = sum(1 for word in POSITIVE if word in raw)
    negative = sum(1 for word in NEGATIVE if word in raw)
    if positive > negative:
        return "positive"
    if negative > positive:
        return "negative"
    return "neutral"


def analyze_titles(items: Iterable[dict[str, Any]]) -> dict[str, Any]:
    """对新闻条目列表做聚合分析，返回可直接序列化的结果。"""
    analyzed = []
    sentiment_counts = {"positive": 0, "neutral": 0, "negative": 0}
    titles = []
    for item in items:
        title = str(item.get("title") or "")
        sentiment = sentiment_of(title)
        analyzed.append(
            {
                "title": title,
                "keywords": keywords_of(title),
                "sentiment": sentiment,
            }
        )
        sentiment_counts[sentiment] += 1
        titles.append(title)

    return {
        "generatedAt": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "method": "longest-match + bigram fallback; sentiment from title word lists",
        "total": len(analyzed),
        "sentiment": sentiment_counts,
        "keywords": keyword_frequency(titles),
        "items": analyzed,
    }


def analyze_news_file(path: str | Path) -> dict[str, Any]:
    """读取 news.json，返回带 source 的聚合分析结果。"""
    file_path = Path(path)
    payload = json.loads(file_path.read_text(encoding="utf-8"))
    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise ValueError("%s 缺少 items 列表" % file_path)

    result = analyze_titles(items)
    # 把 source 放在最前面，方便调用方直接识别数据出处。
    return {
        "source": payload.get("source", ""),
        **result,
    }