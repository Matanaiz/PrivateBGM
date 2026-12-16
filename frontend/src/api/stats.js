import client from './client'

export const getAirDateStats = () => client.get('/stats/summary')
