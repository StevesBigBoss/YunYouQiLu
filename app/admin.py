from django.utils.html import format_html
from django.contrib import admin
from .models import *
from openpyxl import Workbook
import time
from django.http import HttpResponse


class ExportExcelMixin(object):

    def export_as_excel(self, request, queryset):
        meta = self.model._meta
        field_names = [field.name for field in meta.fields][1:]
        field_verbose_names = [field.verbose_name for field in meta.fields][1:]

        response = HttpResponse(content_type='application/msexcel')
        filename = self.model._meta.verbose_name
        response['Content-Disposition'] = f'attachment; filename={filename.encode("utf-8").decode("ISO-8859-1")}.xlsx'

        wb = Workbook()
        ws = wb.active
        ws.append(field_verbose_names)
        for obj in queryset:
            data = []
            for field in field_names:
                if hasattr(obj, f'get_{field}_display'):
                    value = getattr(obj, f'get_{field}_display')()
                else:
                    value = getattr(obj, field)
                data.append(f'{value}')
            ws.append(data)

        wb.save(response)
        return response

    export_as_excel.short_description = '导出Excel'
    export_as_excel.type = 'success'


class ControlTiktokUser(admin.ModelAdmin, ExportExcelMixin):

    list_display = ['id', 'category', 'commentsLen']
    ordering = ['id']
    list_filter = ['id']
    list_per_page = 20

    def get_image(self, obj):
        return format_html('<img src="{}" width="15%" height="15%" />'.format(obj.cover))


class ControlUser(admin.ModelAdmin, ExportExcelMixin):

    list_display = ['id','name','password']
    ordering = ['id']
    list_filter = ['id']
    list_per_page = 20
    actions = ['export_as_excel']


class ControlVideo(admin.ModelAdmin, ExportExcelMixin):

    list_display = ['id', 'aweme_id', 'title', 'likes', 'comments_count', 'shares', 'publish_time']
    search_fields = ['title', 'aweme_id']
    list_filter = ['category']
    ordering = ['-id']
    list_per_page = 20


class ControlVideoComment(admin.ModelAdmin, ExportExcelMixin):

    list_display = ['id', 'video', 'content_preview', 'likes', 'publish_time']
    search_fields = ['content']
    ordering = ['-id']
    list_per_page = 20

    def content_preview(self, obj):
        return obj.content[:40]


admin.site.register(TiktokUser,ControlTiktokUser)
admin.site.register(User,ControlUser)
admin.site.register(Video,ControlVideo)
admin.site.register(VideoComment,ControlVideoComment)
