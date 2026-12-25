# PrivateBGM 项目结构与关键实现

## 1. 整体数据流

1. 浏览器只请求本站 `/api`，不会直接连接 `api.bgm.tv`。
2. `SubjectController` 接收季度、搜索和详情请求，`SubjectService` 组合业务数据。
3. 所有 Bangumi 网络调用集中在 `BangumiClient`：统一 User-Agent、超时、异常与 429 指数退避。
4. `ONLINE` 严格访问上游；`AUTO` 在网络、5xx、429 等上游故障时回退；`OFFLINE` 不发起任何 Bangumi 请求。本地参数 400 不会被自动回退吞掉。
5. 搜索和季度列表在线时返回精简数据；条目详情写入 `subject` 作为长期本地缓存，在线默认 24 小时刷新，离线允许读取过期缓存。
6. 本地资料合并 MySQL 缓存与 `resources/offline/catalog.json` 快照，按 Bangumi ID 去重；快照条目在查看详情或添加足迹时入库。
7. 添加足迹时，`FootprintService` 获取或创建条目，再写入带 `user_id` 的 `user_subject`。足迹持久化在 MySQL，不依赖浏览器 localStorage。
8. 播出季度统计查询当前用户全部足迹，按关联条目的 `air_date` 在 Java 中校验月份并换算为自然季度，使用 `TreeMap` 按 `YYYY-Q1` 至 `YYYY-Q4` 升序返回；看完和搁置都计入，日期缺失或无效的记录单独计入 `unknownCount`。
9. 「呆猫」完全在 Vue 页面内运行，不请求后端、Bangumi 或真实 AI；问题、答案、提问次数和计时器只保留在当前页面实例中。

## 2. 后端目录

| 目录/文件 | 作用 |
| --- | --- |
| `bangumi/BangumiClient` | 搜索、季度月份浏览、条目详情；250/500/1000ms 退避，最多额外重试 3 次 |
| `bangumi/BangumiMode` | `ONLINE`、`AUTO`、`OFFLINE` 三种数据模式 |
| `bangumi/BangumiModels` | Bangumi 响应模型，忽略上游新增字段，避免接口变更导致反序列化失败 |
| `config/CacheConfig` | 搜索 10 分钟、季度月份 30 分钟的 Caffeine 缓存 |
| `config/SecurityConfig` | 无状态 Security、CORS、JWT Filter、本地认证开关 |
| `config/AppInitializer` | 初始化个人用户，密码只保存 BCrypt 哈希 |
| `security/CurrentUserService` | 认证开启时读取 JWT 用户，本地关闭认证时使用 owner |
| `subject/SubjectService` | 在线请求、离线回退、条目缓存、足迹角标合并、季度与搜索业务 |
| `subject/OfflineCatalogService` | 启动时读取并校验只读 JSON 快照，拒绝无效或重复 Bangumi ID |
| `resources/offline/catalog.json` | 36 部已核验真实条目的首批快照；记录来源和同步时间，无伪造评分 |
| `footprint/FootprintService` | 增删改查、重复检测、5+、评分时间和手动状态完成日期联动 |
| `stats/StatsService` | 全部足迹按 `air_date` 自然季度升序汇总，返回季度、总数及日期未知数量 |
| `common/GlobalExceptionHandler` | 400/401/404/409/429/500 统一错误结构 |

### 后端基础配置

`application.yml` 只提供非敏感默认值，数据库密码、JWT 密钥、初始密码通过环境变量覆盖。MyBatis-Plus 开启下划线转驼峰并注册分页拦截器，分页单页最多 100 条。

### 数据表关系

```text
user (1) ────────< user_subject >──────── (1) subject
                       │
                       ├─ status: COLLECT / ON_HOLD
                       ├─ rating: 5～10，0.5 分一档，可空
                       ├─ five_plus: 仅 rating=10 时有效
                       ├─ rated_at: 评分变化时更新
                       └─ finished_at: 状态完成日期（不参与播出季度统计）
```

`(user_id, subject_id)` 唯一约束是防止重复足迹的最终保障；业务层同时返回友好的 409 和已有记录。新表不包含进度字段；既有数据库的遗留列不会被应用自动删除，也不会被读取或写入。

## 3. 前端目录

| 目录/文件 | 作用 |
| --- | --- |
| `api/client.js` | Axios 实例、Token 头、统一 `{code,message,data}` 解包、错误提示 |
| `api/subjects.js` | 季度、搜索、详情接口 |
| `api/footprints.js` | 足迹列表、概览、添加、更新、删除接口 |
| `stores/footprints.js` | 足迹分页、筛选、排序、概览及变更后的同步 |
| `components/SubjectCard` | 响应式封面卡片、Bangumi 评分、状态角标、键盘访问 |
| `components/SubjectDialog` | 详情、折叠简介、加入足迹、离线与数据来源提示 |
| `components/OfflineNotice` | 统一的本地缓存／快照提示 |
| `components/SimulatedProgress` | 按时间平滑推进的模拟进度条，实际任务完成前封顶 99%，组件卸载时清理计时器 |
| `components/FetchingAnimation` | 角色 GIF、功能性加载文案及模拟进度条，供季度、搜索和条目详情加载页复用 |
| `components/RatingInput` | 半星评分与 5+ 联动，低分自动取消 5+ |
| `components/FootprintCard` | 状态、评分、短评的完整编辑和删除确认 |
| `views/HomeView` | 当季三个月合并结果、季度切换、离线空结果说明 |
| `views/SearchView` | 300ms 防抖、年份/季度筛选、分页、本地资料提示；季度始终可选，未选年份时使用当前年份组成合法日期范围 |
| `views/FootprintsView` | 可点击的三个状态概览卡、状态 Tab、名称与评分筛选及排序；概览卡使用原生按钮并同步选中状态 |
| `views/StatsView` | 按需加载 ECharts 播出时间柱状图，支持按年／按季度切换；年度数据由同年的季度数量在前端合并，季度以起始月份 1／4／7／10 月标注；显示全部足迹总数和日期未知数量，`dataZoom` 支持拖动、滚轮、触摸及底部滑块 |
| `views/DaimaoView` | 呆猫本地模拟问答；管理问题锁定、答题、提问次数、固定三秒思考计时与对话输出，不调用后端或真实 AI |
| `public/media/daimao-*` | 呆猫头像、思考和获得次数反应 GIF，以及对应的透明静态首帧 |

路由按页面懒加载，ECharts 只注册柱状图、网格、提示、无障碍、`DataZoomComponent` 和 Canvas 渲染器，避免把全部图表类型打入统计页。桌面默认显示最新 18 个有记录的季度，手机默认显示最新 10 个，滑块可查看其余季度。

### 呆猫状态流

`DaimaoView` 使用 `editing → answering → ready → thinking → editing` 局部状态流，角色状态标注为「碳基ai」，所有呆猫头像与思考面板共用 `thinkingImage`。聊天卡片按视口设置固定高度，头部与底部输入区不随内容移动，中间 `chat-scroll` 单独承担纵向滚动；监听阶段和消息数量，在更新后自动滚到最新内容。获取次数时保存去除首尾空白的原问题，另通过 `catQuestion` 计算呆猫复述文本：仅当首字为「你」时替换为「我」，不修改原问题或最终发送内容；提交回答后设置 1 次额度并展示反应 GIF。发送时保存问题和答案快照、消耗额度，并以 `THINKING_DURATION_MS = 3000` 创建固定三秒思考定时器；思考期间只显示「深度思考中」，不展示计时秒数。回调将末尾添加一个「喵」的答案作为纯文本插值加入对话，保留最终「深度思考 3.0 秒」标注，清空并解锁问题输入。组件卸载时清理定时器和媒体查询监听，防止跨页面更新。头像、思考和反应 GIF 均提供静态首帧，由 `prefers-reduced-motion` 动态切换。

### 桌面启动页

`desktop/offline.html` 同时承担启动加载页和错误重连页。加载时显示角色 GIF、标题及模拟进度条，隐藏旧加载说明；进度按 `100 × (1 - exp(-elapsed / 3500))` 推进，最高 99%，实际服务就绪后由 Electron 跳转至网站。`pagehide` 时清理计时器；启动失败时显示真实错误和重新连接按钮，不继续伪装加载。`desktop/test-integrated.cjs` 在真实 Electron 窗口中验证启动页、前后端启动和自有服务清理。

### Windows 首次初始化与便携配置

- 根目录 `初始化-PrivateBGM.cmd` 调用 `setup/setup.cjs`。向导检查 JDK 17+、Node.js/npm，读取 MySQL 地址、端口、账号、密码和可选代理，在本机生成 Git 忽略的 `privatebgm.local.json`。
- `backend/setup/DatabaseSetup` 由 Maven exec 插件独立调用，密码只通过子进程环境变量传入；它连接不带数据库名的 MySQL 服务端 URL，依次执行 `schema.sql` 中的幂等建库、选库和建表语句，再回读 `information_schema` 验证三张表。脚本不包含删表、清空或导入个人足迹操作。
- 向导分别对 `frontend`、`desktop` 执行 `npm ci`，必要时运行 Electron 自己的 `install.js`，构建前端并调用 Electron Builder。打包直接使用 `node_modules/electron/dist`，不需要 Python。
- `desktop/services.cjs` 从 exe 的便携目录、工作目录及源码位置向上查找 `frontend/package.json` 和 `backend/mvnw.cmd`，不再依赖开发机绝对路径或 `启动后端.ps1`。新包的 asar 明确排除 `project-root.json`。
- 日常启动读取本机 JSON 配置：后端通过 `mvnw.cmd spring-boot:run` 启动，数据库密码仅注入后端子进程；前端使用保存的 `node.exe` 直接启动 Vite，避免 npm PATH 差异，也不接收数据库密码。旧的本机 PowerShell 启动脚本只作为未迁移环境的兼容回退。
- `desktop/test-config.cjs` 验证没有旧启动脚本时也能识别项目、前后端环境隔离、代理清理和打包排除规则；干净副本测试实际执行完整初始化并启动生成的 exe，另扫描 asar 中不存在开发机路径、副本路径或 MySQL 密码。

## 4. 认证设计

本地默认 `APP_AUTH_ENABLED=false`：Security 放行接口，`CurrentUserService` 固定使用初始化的 owner，因此页面无登录墙。

启用认证时：

1. 设置足够长的随机 `JWT_SECRET`。
2. 设置 `APP_AUTH_ENABLED=true`。
3. 使用 `POST /api/auth/login` 获取有效期 7 天的 JWT。
4. 前端 Axios 会读取 `localStorage.privatebgm_token` 并自动附加 Bearer Token；401 时清除失效 Token。

当前按需求不提供登录页面，后续开启认证时需要补充登录页和路由守卫。

## 5. 测试设计

后端测试使用 H2 的 MySQL 兼容模式，不依赖真实 MySQL。`FootprintFlowIntegrationTest` 覆盖 5+ 创建、重复添加 409、手动改为看完、降分取消 5+、状态筛选和播出季度统计；`OfflineModeIntegrationTest` 验证 OFFLINE 不调用 Bangumi、快照搜索与季度筛选、过期缓存读取、离线条目入库及足迹持久化；`SubjectServiceTest` 验证 AUTO 仅对上游故障回退、ONLINE 不回退以及本地 400 不被吞掉。

前端 Playwright 共 17 项测试，通过精确的 `/api/**` 地址模拟后端，避免拦截 `/src/api/` 前端源码。测试开发服务器由 Playwright 自动启动并在结束后关闭，不遗留 Node/Vite 进程。场景覆盖桌面、手机、核心足迹流程、离线季度／搜索／详情提示，以及播出季度图表的滑块拖动前后像素变化和手机横向溢出检查；另验证概览卡切换全部／看完／搁置并发出对应状态请求、统计按年与按季度切换、搜索季度在未选年份时可用并自动带上当前年份。呆猫测试固定虚拟时钟，验证空问题禁用、答题获取额度、问题锁定、2999ms 时仍在思考、3000ms 时返回末尾带「喵」的答案并标注 3.0 秒、GIF 与静态首帧，以及手机无横向溢出、聊天卡片跨阶段高度不变、长内容仅在内部滚动并自动滚到底部。加载测试还会延迟搜索响应，验证进度增长、不超过 99 且请求结束后消失；桌面启动页使用虚拟时间推进 60 秒，检查文本、ARIA 数值和进度条宽度均到达 99% 封顶状态。

## 6. 当前验证边界

- 后端编译、上下文、足迹、离线接口和模式单元测试使用 H2，已通过。
- 前端构建和本机 Edge 桌面／手机／离线模拟流程已通过。
- 自动化测试不读取或猜测用户密码，不写入真实 MySQL；代码更新后的真实 MySQL 行为需重启用户本机后端后确认。
- 本机到 `api.bgm.tv` 的实时连接此前不可用，因此默认 AUTO 会走本地资料；真实上游恢复连通性可在线验证。
- 快照只有首批 36 部条目，不代表完整 Bangumi 数据库，也不能保证当前季度覆盖。
- Docker 配置仅生成，未执行镜像构建或实际部署。
