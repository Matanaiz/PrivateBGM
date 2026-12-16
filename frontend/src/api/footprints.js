import client from './client'

export const getFootprints = (params) => client.get('/footprints', { params })
export const getFootprintOverview = () => client.get('/footprints/overview')
export const createFootprint = (data) => client.post('/footprints', data)
export const updateFootprint = (id, data) => client.put(`/footprints/${id}`, data)
export const deleteFootprint = (id) => client.delete(`/footprints/${id}`)
