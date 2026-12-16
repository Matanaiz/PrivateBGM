export const statusMeta = {
  COLLECT: { label: '看完', short: '已看完', type: 'success' },
  ON_HOLD: { label: '搁置', short: '搁置中', type: 'info' },
}

export const quarterNames = ['', '春', '夏', '秋', '冬']

export function displayName(subject) {
  return subject?.nameCn || subject?.name || '未命名条目'
}

export function displayDate(value) {
  if (!value) return '放送日期待定'
  return value.replaceAll('-', '.')
}

export function scoreText(score) {
  return score === null || score === undefined || Number(score) === 0 ? '暂无评分' : Number(score).toFixed(1)
}

export function ratingToStars(rating) {
  return rating === null || rating === undefined ? 0 : Math.max(0, Number(rating) - 5)
}

export function starText(rating) {
  if (rating === null || rating === undefined) return '未评分'
  const stars = ratingToStars(rating)
  return `${Number.isInteger(stars) ? stars : stars.toFixed(1)} 星`
}

export function currentQuarter() {
  return Math.floor(new Date().getMonth() / 3) + 1
}
