"""历史社交数据脱敏命令测试。"""

import os
from unittest import mock

from django.core.management import call_command
from django.test import TestCase

from app.models import TiktokUser, Video, VideoComment


class AnonymizeLegacySocialTests(TestCase):
    def test_dry_run_does_not_write(self):
        user = TiktokUser.objects.create(nkname="小明", gender="男", province="山东")
        call_command("anonymize_legacy_social", stdout=mock.MagicMock())
        user.refresh_from_db()
        self.assertEqual(user.nkname, "小明")

    def test_apply_anonymizes_fields_and_text(self):
        user = TiktokUser.objects.create(nkname="小明", gender="男", age="20", province="山东", detailIntro="简介")
        video = Video.objects.create(aweme_id="v1", title="测试视频", author="作者甲", author_gender="女", author_province="山东")
        comment = VideoComment.objects.create(
            video=video,
            user_name="评论者乙",
            gender="男",
            province="山东",
            content="联系 @张三 打 13812345678 或发 a@b.com",
        )
        with mock.patch.dict(os.environ, {"SOCIAL_HASH_SALT": "test-salt"}):
            call_command("anonymize_legacy_social", apply=True, purge_legacy=True, stdout=mock.MagicMock())
        user.refresh_from_db()
        video.refresh_from_db()
        comment.refresh_from_db()
        self.assertTrue(user.nkname.startswith("anon-"))
        self.assertEqual(user.gender, "")
        self.assertEqual(user.province, "")
        self.assertEqual(user.detailIntro, "")
        self.assertTrue(video.author.startswith("anon-"))
        self.assertEqual(video.author_province, "")
        self.assertTrue(comment.user_name.startswith("anon-"))
        self.assertNotIn("张三", comment.content)
        self.assertNotIn("13812345678", comment.content)
        self.assertNotIn("a@b.com", comment.content)
