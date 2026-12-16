import client from './client'

export const getSeason = (params) => client.get('/subjects/season', { params })
export const searchSubjects = (params) => client.get('/subjects/search', { params })
export const getSubject = (bgmId) => client.get(`/subjects/${bgmId}`)
