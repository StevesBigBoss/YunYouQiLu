<template>
  <div class="industry-parent">
    <div class="common-card tab-bar">
      <nav class="tabs">
        <router-link
          v-for="tab in tabs"
          :key="tab.path"
          :to="tab.path"
          class="tab"
          :class="{ active: route.path === tab.path }"
        >{{ t(tab.title) }}</router-link>
      </nav>
    </div>

    <router-view />
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'
import { t } from '../../config/i18n'

interface IndustryTab {
  path: string
  title: string
}

const tabs: IndustryTab[] = [
  { path: '/industry', title: '产业总览' },
  { path: '/industry/cluster', title: '城市聚类' },
  { path: '/industry/forecast', title: '收入预测' },
]

const route = useRoute()
</script>

<style scoped>
.industry-parent {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.tab-bar {
  padding: 8px 12px;
}
.tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.tab {
  padding: 5px 16px;
  font-size: 13px;
  border-radius: 4px;
  border: 1px solid var(--border-light);
  background: var(--bg-secondary);
  color: var(--text-secondary);
  cursor: pointer;
  text-decoration: none;
}
.tab:hover {
  color: var(--text-primary);
  border-color: var(--color-gold);
}
.tab.active {
  background: var(--gradient-gold);
  color: #1B3A5C;
  border-color: transparent;
  font-weight: 600;
}
</style>