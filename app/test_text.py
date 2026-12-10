"""规则化中文文本分析的单元测试。"""

from django.test import SimpleTestCase

from app.analytics.text import (
    analyze_titles,
    keyword_frequency,
    keywords_of,
    normalize,
    sentiment_of,
    tokenize,
)


class NormalizeTests(SimpleTestCase):
    def test_normalize_removes_brackets_and_symbols(self):
        text = "【文旅观察】黄河入海口：生态保护与旅游发展！"
        cleaned = normalize(text)
        self.assertNotIn("【", cleaned)
        self.assertNotIn("：", cleaned)
        self.assertIn("黄河入海口", cleaned)


class TokenizeTests(SimpleTestCase):
    def test_longest_match_takes_priority(self):
        # “黄河三角洲”优先于“黄河”“三角洲”，不应被拆开。
        self.assertEqual(tokenize("黄河三角洲湿地"), ["黄河三角洲", "湿地"])

    def test_bigram_fallback_for_unknown_words(self):
        # “济南”命中词表；“激活”不在词表中，按 bigram 切成两个中文字符。
        tokens = tokenize("济南激活")
        self.assertEqual(tokens, ["济南", "激活"])

    def test_bigram_advances_two_and_does_not_fix_slice(self):
        # “激活秋”按 bigram 前进 2，只取“激活”，剩余单字“秋”不足以组成 bigram 被跳过。
        tokens = tokenize("激活秋")
        self.assertEqual(tokens, ["激活"])


class SentimentTests(SimpleTestCase):
    def test_positive_sentiment(self):
        self.assertEqual(sentiment_of("山东文旅增长创新高"), "positive")

    def test_negative_sentiment(self):
        self.assertEqual(sentiment_of("景区拥堵引发投诉"), "negative")

    def test_neutral_sentiment(self):
        self.assertEqual(sentiment_of("济南今日天气晴"), "neutral")

    def test_positive_and_negative_balance_is_neutral(self):
        self.assertEqual(sentiment_of("客流增长但投诉"), "neutral")


class KeywordTests(SimpleTestCase):
    def test_keywords_exclude_stopwords_and_numbers(self):
        text = "记者报道：2026济南黄河文旅5A景区"
        words = keywords_of(text)
        self.assertNotIn("记者", words)
        self.assertNotIn("报道", words)
        self.assertFalse(any(any(ch.isdigit() for ch in word) for word in words))
        self.assertIn("济南", words)
        self.assertIn("黄河", words)
        self.assertIn("文旅", words)
        self.assertIn("景区", words)

    def test_keywords_are_unique_and_ordinal(self):
        words = keywords_of("黄河黄河济南")
        self.assertEqual(words, ["黄河", "济南"])

    def test_keyword_frequency_sorts_by_count(self):
        texts = ["黄河济南", "黄河青岛", "黄河"]
        frequency = keyword_frequency(texts, limit=10)
        self.assertEqual(frequency[0], {"word": "黄河", "count": 3})
        self.assertEqual({entry["word"]: entry["count"] for entry in frequency}["济南"], 1)


class AnalyzeTitlesTests(SimpleTestCase):
    def test_aggregate_counts_and_items(self):
        items = [
            {"title": "山东文旅增长创新高"},
            {"title": "景区拥堵引发投诉"},
            {"title": "济南今日天气晴"},
        ]
        result = analyze_titles(items)
        self.assertEqual(result["total"], 3)
        self.assertEqual(result["sentiment"], {"positive": 1, "neutral": 1, "negative": 1})
        self.assertEqual(result["items"][0]["sentiment"], "positive")
        self.assertIn("method", result)
        self.assertEqual(len(result["keywords"]), len({entry["word"] for entry in result["keywords"]}))