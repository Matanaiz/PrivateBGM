import axios from 'axios'
import { ElMessage } from 'element-plus'

const client = axios.create({
  baseURL: '/api',
  timeout: 20000,
})

client.interceptors.request.use((config) => {
  const token = localStorage.getItem('privatebgm_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  (response) => {
    const body = response.data
    if (body && typeof body.code !== 'undefined') {
      if (body.code === 0) return body.data
      return Promise.reject(new Error(body.message || '请求失败'))
    }
    return body
  },
  (error) => {
    const body = error.response?.data
    const message = body?.message || (error.code === 'ECONNABORTED'
      ? '请求超时，请稍后重试'
      : '暂时无法连接服务，请确认后端已启动')
    if (error.response?.status === 401) {
      localStorage.removeItem('privatebgm_token')
    }
    const normalized = new Error(message)
    normalized.status = error.response?.status
    normalized.data = body?.data
    if (!error.config?.silent) ElMessage.error(message)
    return Promise.reject(normalized)
  },
)

export default client
