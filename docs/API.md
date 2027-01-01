# PrivateBGM 后端 API

所有响应使用统一结构：

```json
{ "code": 0, "message": "success", "data": {} }
```

`code=0` 表示成功。错误响应使用对应 HTTP 状态码，`code` 与状态码一致。开启认证时，除登录外均需请求头 `Authorization: Bearer <token>`。

## 认证

### `POST /api/auth/login`

```json
{ "username": "owner", "password": "你的密码" }
```

返回 `token` 和 `username`，Token 有效期 7 天。

## 番剧条目

`BANGUMI_MODE` 支持三种模式：`ONLINE` 严格在线，`AUTO` 上游故障时自动回退本地资料（默认），`OFFLINE` 完全不请求 Bangumi。本地资料来自 MySQL `subject` 缓存和后端内置 JSON 快照，不是完整 Bangumi 数据库。

### `GET /api/subjects/season?year=2026&quarter=4&sort=heat`

年份和季度均可省略，默认当前自然季度。`sort` 支持 `heat`（Bangumi 收藏人数降序，默认）和 `score`（Bangumi 评分降序），其他值返回 400。在线时使用 Bangumi 搜索接口的全局排序并翻页合并、去重；离线时只筛选本地资料中符合季度的条目，评分排序使用本地已有评分，本地资料没有完整收藏人数时保持本地列表顺序。返回 `year`、`quarter`、`records`、`offline`。

### `GET /api/subjects/search`

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `keyword` | 是 | 1～100 字，自动去除首尾空格 |
| `year` | 否 | 1900 起的放送年份 |
| `quarter` | 否 | 1～4；使用时必须同时提供 year |
| `limit` | 否 | 默认 20，最大 50 |
| `offset` | 否 | 默认 0 |

返回 `records`、`total`、`page`、`size`、`offline`。条目包含 `bgmSubjectId`、名称、封面、放送日期、Bangumi 原始总集数元数据、Bangumi 评分（本地资料有该字段时），以及当前用户的 `footprintId/status`。离线搜索匹配中文名和原名，按名称、年份、季度过滤。

### `GET /api/subjects/{bgmId}`

在线时返回有效本地缓存；不存在或缓存超过 24 小时时，由后端查询 Bangumi 并更新。离线时允许使用过期缓存，缓存不存在则读取快照并入库。响应包含 `offline` 标记；本地无此条目时返回 404。

不提供章节列表或观看进度接口。

## 足迹

### `GET /api/footprints`

| 参数 | 可选值/默认值 |
| --- | --- |
| `status` | `COLLECT`、`ON_HOLD`，省略为全部 |
| `keyword` | 搜索当前用户足迹内的番剧中文名或原名，不区分大小写，省略为全部 |
| `rating` | 5～10，以 0.5 分为一档并精确匹配；星数 = 评分 - 5，因此 5 分为 0 星、6.5 分为 1.5 星、10 分为 5 星 |
| `fivePlus` | 传 `true` 时只返回 5+ 高分记录，省略或传 `false` 不过滤 |
| `unrated` | 传 `true` 时只返回未评分记录，省略或传 `false` 不过滤 |
| `sort` | `AIR_DATE`（默认）、`CREATED_AT`、`RATING`、`RATED_AT`、`FINISHED_AT` |
| `order` | `desc`（默认）、`asc` |
| `page` | 默认 1 |
| `size` | 默认 12，最大 100 |

### `GET /api/footprints/overview`

```json
{ "code": 0, "message": "success", "data": { "total": 12, "collect": 8, "onHold": 4 } }
```

### `POST /api/footprints`

```json
{
  "bgmSubjectId": 400602,
  "status": "ON_HOLD",
  "rating": 10,
  "fivePlus": true,
  "comment": "特别推荐"
}
```

- `rating` 可空，否则为 5～10，且必须是 0.5 的整数倍；6.25 等评分返回 400。
- `fivePlus=true` 仅在 `rating=10` 时保留，其他情况归一化为 false。
- 离线命中本地缓存或快照时也可添加；条目和足迹都写入 MySQL。
- 重复条目返回 HTTP 409，`data` 是已有足迹。

### `PUT /api/footprints/{id}`

完整编辑请求：

```json
{
  "status": "COLLECT",
  "rating": 8,
  "fivePlus": false,
  "comment": "更新后的短评"
}
```

只允许修改当前用户的记录，其他用户的编号统一按 404 处理。状态由用户手动选择；改为看完时填写完成日期，改为搁置时清空完成日期，保留评分和短评。

### `DELETE /api/footprints/{id}`

删除当前用户的指定足迹，成功时 `data=null`。

## 播出季度统计

### `GET /api/stats/summary`

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "total": 5,
    "quarters": [
      { "quarter": "2023-Q4", "count": 1 },
      { "quarter": "2024-Q1", "count": 3 }
    ],
    "unknownCount": 1
  }
}
```

统计当前用户全部足迹，看完和搁置都计入，按条目 `air_date` 的自然季度升序归组，与添加时间、完成时间和评分无关。`quarter` 使用 `YYYY-Q1` 至 `YYYY-Q4` 格式；`total` 是全部足迹数，等于各季度数量之和加 `unknownCount`。播出日期缺失或格式无效的记录只计入 `unknownCount`，不猜测季度。接口不接收 `year` 参数，不包含评分、集数、时长或状态分布统计。

## 常见错误

| HTTP | 含义 |
| --- | --- |
| 400 | DTO 校验失败、季度缺少年份 |
| 401 | 用户名密码错误或 JWT 失效 |
| 404 | 条目/足迹不存在 |
| 409 | 重复添加足迹，返回已有记录 |
| 429 | Bangumi 多次限流重试后仍失败 |
| 502 | Bangumi 网络异常或上游非预期响应 |
| 500 | 未预期服务异常，详细堆栈只写服务端日志 |
