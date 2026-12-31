import client from './client'

export const getSeason = (params) => client.get('/subjects/season', { params })
export const searchSubjects = (params) => client.get('/subjects/search', { params })
export const getSubject = (bgmId) => client.get(`/subjects/${bgmId}`)

export const discover = (params) => client.get('/subjects/discover', { params, silent: true })
export const getGenres = () => client.get('/subjects/genres', { silent: true })
