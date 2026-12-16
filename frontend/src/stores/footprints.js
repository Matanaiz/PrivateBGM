import { defineStore } from 'pinia'
import {
  createFootprint,
  deleteFootprint,
  getFootprintOverview,
  getFootprints,
  updateFootprint,
} from '../api/footprints'

export const useFootprintsStore = defineStore('footprints', {
  state: () => ({
    items: [],
    total: 0,
    page: 1,
    size: 12,
    status: '',
    keyword: '',
    ratingFilter: 'ALL',
    sort: 'AIR_DATE',
    order: 'desc',
    overview: { total: 0, collect: 0, onHold: 0 },
    loading: false,
  }),
  actions: {
    async fetchList() {
      this.loading = true
      const ratingParams = {}
      if (this.ratingFilter === 'FIVE_PLUS') ratingParams.fivePlus = true
      else if (this.ratingFilter === 'UNRATED') ratingParams.unrated = true
      else if (this.ratingFilter && this.ratingFilter !== 'ALL') ratingParams.rating = Number(this.ratingFilter)
      try {
        const data = await getFootprints({
          status: this.status || undefined,
          keyword: this.keyword.trim() || undefined,
          ...ratingParams,
          sort: this.sort,
          order: this.order,
          page: this.page,
          size: this.size,
        })
        this.items = data.records
        this.total = data.total
      } finally {
        this.loading = false
      }
    },
    async fetchOverview() {
      this.overview = await getFootprintOverview()
    },
    async refresh() {
      await Promise.all([this.fetchList(), this.fetchOverview()])
    },
    async add(payload) {
      const result = await createFootprint(payload)
      await this.fetchOverview()
      return result
    },
    async update(id, payload) {
      const result = await updateFootprint(id, payload)
      // 评分、评分时间或筛选条件变化后重新取分页，保证排序立即生效。
      await this.fetchList()
      await this.fetchOverview()
      return result
    },
    async remove(id) {
      await deleteFootprint(id)
      if (this.items.length === 1 && this.page > 1) this.page -= 1
      await this.refresh()
    },
  },
})
