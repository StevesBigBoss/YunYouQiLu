from django.contrib import admin
from django.urls import path, re_path
from django.views.generic import RedirectView

from app import analysis_views, snapshot_views, views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', RedirectView.as_view(url='http://localhost:5173/')),
    path('home/', RedirectView.as_view(url='http://localhost:5173/')),
    path('login_user/', views.login_user),
    path('reg_user/', views.reg_user),

                path('logout_user/', views.logout_user),
    path('change_password/', views.change_password),
    path('api/snapshots/', snapshot_views.snapshot_index, name='snapshot-index'),
    path('api/snapshots/<str:name>/', snapshot_views.snapshot_detail, name='snapshot-detail'),
    path('api/analysis/news/', analysis_views.news_analysis, name='analysis-news'),
    path('api/analytics/cities/', analysis_views.city_analytics, name='analytics-cities'),
    path('api/analytics/forecast/', analysis_views.qingdao_forecast, name='analytics-forecast'),


]

admin.site.site_title = '抖音博主数据分析系统后台'
admin.site.site_header = '抖音博主数据分析系统后台'
