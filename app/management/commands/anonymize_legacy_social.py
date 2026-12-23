"""对历史社交数据表执行字段最小化与文本脱敏。

默认只统计不写库；确认后加 --apply 执行。需要设置 SOCIAL_HASH_SALT 环境变量。
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re

from django.core.management.base import BaseCommand, CommandError

from app.models import TiktokUser, Video, VideoComment

URL_RE = re.compile(r"https?://[^\s，。！？、）)】]+")
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
ID_CARD_RE = re.compile(r"(?<!\d)\d{17}[\dXx](?!\d)")
PHONE_RE = re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)")
MENTION_RE = re.compile(r"@[\w\u4e00-\u9fa5.-]{1,32}")


def sanitize_text(text: str) -> str:
    if not text:
        return text
    text = URL_RE.sub("[链接]", text)
    text = EMAIL_RE.sub("[邮箱]", text)
    text = ID_CARD_RE.sub("[证件号]", text)
    text = PHONE_RE.sub("[手机号]", text)
    text = MENTION_RE.sub("[用户]", text)
    return text


class Command(BaseCommand):
    help = "匿名化历史 TiktokUser / Video / VideoComment 表中的个人字段。"

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="真正写库；不加时仅统计。")
        parser.add_argument(
            "--purge-legacy",
            action="store_true",
            help="清空历史画像扩展字段（性别、年龄、省份、简介、粉丝数等）。",
        )

    def handle(self, *args, **options):
        apply = options["apply"]
        purge = options["purge_legacy"]
        salt = os.getenv("SOCIAL_HASH_SALT", "")
        if apply and not salt:
            raise CommandError("执行 --apply 前必须先设置 SOCIAL_HASH_SALT 环境变量")

        def pseudonym(value: str) -> str:
            if not value:
                return ""
            digest = hmac.new(salt.encode("utf-8"), str(value).encode("utf-8"), hashlib.sha256).hexdigest()
            return f"anon-{digest[:12]}"

        users = list(TiktokUser.objects.all())
        videos = list(Video.objects.all())
        comments = list(VideoComment.objects.all())

        user_updates = 0
        for user in users:
            changed = False
            new_name = pseudonym(user.nkname) if user.nkname and not user.nkname.startswith("anon-") else user.nkname
            if new_name != user.nkname:
                user.nkname = new_name
                changed = True
            for field in ("gender", "age", "province", "detailIntro"):
                if getattr(user, field):
                    setattr(user, field, "")
                    changed = True
            if purge:
                for field in ("fans_count", "follow_count", "received_likes", "like_count", "is_vip"):
                    if getattr(user, field):
                        setattr(user, field, "")
                        changed = True
            if changed:
                user_updates += 1
                if apply:
                    user.save()

        video_updates = 0
        for video in videos:
            changed = False
            new_author = pseudonym(video.author) if video.author and not video.author.startswith("anon-") else video.author
            if new_author != video.author:
                video.author = new_author
                changed = True
            for field in ("author_gender", "author_province"):
                if getattr(video, field):
                    setattr(video, field, "")
                    changed = True
            if changed:
                video_updates += 1
                if apply:
                    video.save()

        comment_updates = 0
        for comment in comments:
            changed = False
            new_name = (
                pseudonym(comment.user_name)
                if comment.user_name and not comment.user_name.startswith("anon-")
                else comment.user_name
            )
            if new_name != comment.user_name:
                comment.user_name = new_name
                changed = True
            for field in ("gender", "province"):
                if getattr(comment, field):
                    setattr(comment, field, "")
                    changed = True
            new_content = sanitize_text(comment.content)
            if new_content != comment.content:
                comment.content = new_content
                changed = True
            if changed:
                comment_updates += 1
                if apply:
                    comment.save()

        mode = "已执行" if apply else "演练（未写库）"
        self.stdout.write(
            f"{mode}：用户 {user_updates}/{len(users)}，视频 {video_updates}/{len(videos)}，"
            f"评论 {comment_updates}/{len(comments)}"
        )
