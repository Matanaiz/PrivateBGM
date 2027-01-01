# PrivateBGM

一间安静、私人的番剧收藏室。项目包含 Vue 3 前端、Spring Boot 3 后端、MySQL 8 数据库脚本，以及 Docker Compose + Caddy 部署预留配置。

当前版本已经实现：当季动画、主页收藏人数与 Bangumi 评分排序、Bangumi 搜索、条目详情、本地缓存与快照离线模式、看完/搁置足迹、0～5 星半星评分、5+ 高分标记、评分筛选、播出时间与评分排序、获取资料加载动画、短评、按番剧播出季度统计全部足迹数量，以及「呆猫」本地模拟问答。统计图支持拖动和底部滑块左右查看，不记录章节、观看进度或已看集数；呆猫页面不调用真实 AI 或后端接口。

**最新业务需求以 [bangumi-personal-site-prompt.md](bangumi-personal-site-prompt.md) 为准。**

## 技术栈

- 前端：Vue 3、Vite、Vue Router、Pinia、Element Plus、Axios、ECharts。
- 后端：Java 17、Spring Boot 3.5、Spring Security、MyBatis-Plus、Caffeine、JWT。
- 数据库：MySQL 8（当前开发机为 MySQL 8.4）。
- 测试：JUnit、MockMvc、H2、Playwright + 本机 Edge。

## 项目目录

```text
privatebgm/
├── frontend/                     # Vue 单页应用
│   ├── src/api/                  # Axios 与业务 API
│   ├── src/components/           # 番剧卡片、详情弹窗、评分、足迹卡片
│   ├── src/router/               # 页面路由，按页面懒加载
│   ├── src/stores/               # Pinia 足迹状态
│   ├── src/utils/                # 展示格式化
│   ├── src/views/                # 主页、搜索、足迹、统计、呆猫
│   ├── e2e/                      # 真实浏览器核心流程测试
│   └── playwright.config.js      # 自动启动并关闭测试开发服务器
├── backend/                      # Spring Boot 后端
│   ├── src/main/java/com/privatebgm/
│   │   ├── auth/                 # 登录接口
│   │   ├── bangumi/              # 唯一 Bangumi 出口、重试与缓存
│   │   ├── common/               # 统一响应、分页、异常处理
│   │   ├── config/               # 安全、缓存、MyBatis、初始化
│   │   ├── footprint/            # 足迹与状态规则
│   │   ├── security/             # JWT 与当前用户
│   │   ├── stats/                # 按播出季度汇总全部足迹数量
│   │   ├── subject/              # 条目查询与本地缓存
│   │   └── user/                 # 用户实体与 Mapper
│   ├── src/main/resources/db/    # MySQL 建库建表 SQL
│   └── src/test/                 # H2 配置与接口集成测试
├── desktop/                      # Electron 窗口、便携配置与 exe 打包
├── setup/                        # Windows 首次初始化向导
├── docs/                         # 结构、API、安装与部署说明
├── 初始化-PrivateBGM.cmd          # 双击执行首次配置、建库、依赖安装和打包
├── docker-compose.yml            # 部署预留，当前未部署
├── Caddyfile                     # 静态站点与 API 反向代理
└── .env.example                  # 环境变量模板，不含真实密码
```

## 本机运行

### 推荐：Windows 首次初始化向导

适用于克隆项目后的首次安装。先准备 JDK 17+、带 npm 的 Node.js 22.12+（也支持 20.19+）和运行中的 MySQL 8，然后双击根目录的 `初始化-PrivateBGM.cmd`。按提示填写自己的 MySQL 地址、账号和密码，向导会自动创建数据库与数据表、生成仅保存在本机的 `privatebgm.local.json`、安装依赖并打包 exe。以后直接双击 `desktop/dist/PrivateBGM-Windows-0.3.0.exe`，不需要重复配置。

新 exe 从自身所在的 `desktop/dist` 自动识别任意项目目录，不嵌入开发机路径，不需要 Python 或 MySQL 命令行客户端。完整步骤、数据边界和故障处理见 [Windows 首次安装与打包向导](docs/WINDOWS_SETUP.md)。

以下手动步骤保留给不使用向导的开发场景。

### 1. 准备数据库

使用 MySQL 客户端登录后执行：

```sql
source D:/桌面/vue/privatebgm/backend/src/main/resources/db/schema.sql;
```

脚本会创建 `privatebgm` 数据库和 `user`、`subject`、`user_subject` 三张表，可以重复执行。

### 2. 配置并启动后端

不要直接把真实密码写入 `application.yml`。Git Bash 示例：

```bash
export JAVA_HOME='E:\jdk'
export PATH="/e/jdk/bin:$PATH"
export DB_PASSWORD='你的 MySQL root 密码'
export OWNER_PASSWORD='你的 PrivateBGM 初始密码'
cd backend
./mvnw spring-boot:run
```

Windows CMD 也可以使用：

```bat
set JAVA_HOME=E:\jdk
set DB_PASSWORD=你的 MySQL root 密码
set OWNER_PASSWORD=你的 PrivateBGM 初始密码
mvnw.cmd spring-boot:run
```

后端默认地址：`http://localhost:8081`（避免与本机其他项目的 8080 端口冲突）。首次启动会创建 `owner` 用户；默认 `APP_AUTH_ENABLED=false`，不会要求登录。修改后端代码或环境变量后，需要在原终端按 Ctrl+C 停止并重新启动。

### 3. 在线与离线数据模式

默认 `BANGUMI_MODE=AUTO`，不开代理时无需额外设置：Bangumi 连接失败会自动回退到本地 MySQL 缓存和内置快照，并在页面显示离线提示。

| 模式 | 行为 |
| --- | --- |
| `ONLINE` | 严格请求 Bangumi；失败直接报错，不回退 |
| `AUTO` | 默认；优先在线，上游故障时回退本地资料 |
| `OFFLINE` | 完全不请求 Bangumi，避免等待网络超时 |

需要固定为完全离线时，在启动后端前设置环境变量。PowerShell 示例：

```powershell
$env:BANGUMI_MODE = "OFFLINE"
.\mvnw.cmd spring-boot:run
```

首批快照收录 36 部真实 Bangumi 条目，可用中文名或原名搜索，例如「芙莉莲」「孤独摇滚」「间谍过家家」。快照和缓存不是完整 Bangumi 数据库，离线时不能保证出现当前季度新番；未核验的评分保持为空。封面仍引用远程地址，离线加载失败时显示本地占位图。

### 4. 启动前端

```bash
cd frontend
npm install
npm run dev
```

访问 `http://localhost:5173`。Vite 会把 `/api` 转发到 `http://127.0.0.1:8081`；如后端地址不同，可设置 `VITE_API_TARGET`。

### 5. Windows 桌面整合版

首次使用推荐直接运行根目录的 `初始化-PrivateBGM.cmd`，然后双击 `desktop/dist/PrivateBGM-Windows-0.3.0.exe`。程序先显示角色 GIF 启动画面，自动检查并隐藏启动尚未运行的前后端，随后加载 `http://127.0.0.1:5173`。已经运行的服务会直接复用；关闭窗口时只清理本次由 App 启动的服务。网站获取信息动画和桌面启动画面统一使用用户提供的 GIF，浏览器、页头、窗口及 exe 统一使用用户提供的角色头像；减少动态效果时使用静态首帧。获取资料和桌面启动页增加模拟进度条，不关联真实速度，实际完成前封顶 99%，完成后随加载页消失。

0.3.0 起，初始化向导自动完成 MySQL 建库建表、本机配置、依赖安装和重新打包。exe 不再嵌入开发机项目路径，也不再要求旧的 `启动后端.ps1`；日常启动使用 `privatebgm.local.json` 保存的 Java/Node 路径，并直接调用 Vite，数据库密码不会注入前端进程。exe 保留在 `desktop/dist` 时，移动整个项目目录也不需要重新打包。数据仍保存在当前电脑的 MySQL，项目源码和运行环境仍需保留。

桌面开发、验证与重新打包：

```bash
cd desktop
npm install
npm start
npm run test:config
npm test
npm run test:integrated
npm run dist
```

打包直接使用 `node_modules/electron/dist`，不要求 Python。若 Electron 运行时不存在，先执行 `node node_modules/electron/install.js`。`npm run test:config` 验证任意目录识别、本地配置隔离和打包排除规则；`npm test` 使用模拟 API 验证窗口与页面，不写真实数据库；`npm run test:integrated` 使用隔离端口 5273、8181 实际启动前后端，只读验证现有足迹并检查服务清理。设置 `PRIVATEBGM_EXE` 可验证指定 exe，配合 `PRIVATEBGM_PORTABLE=1` 可不提供项目路径以测试自动识别。打包输出位于 `desktop/dist/`；便携版尚未进行代码签名，Windows 可能显示安全提示。

## 评分、状态与数据保存

- 数据库存储 5～10 分，按 0.5 分设置；0 星对应 5 分，1 星对应 6 分，1.5 星对应 6.5 分（6+／7-），之后每半星增加 0.5 分，5 星对应 10 分。
- 5+ 是独立标记，不是 11 分；只有五星能开启，显示为珊瑚粉星色。
- 足迹支持按添加时间、番剧播出时间、评分时间，以及我的评分升序／降序排序，默认按番剧播出时间最新优先；修改评分后列表按当前条件重新排序。
- 首页、搜索和条目详情在获取资料时显示角色动画及模拟进度条，实际完成前封顶 99%；系统要求减少动态效果时使用静态首帧并关闭位移动效。
- 降低评分或清除评分会自动取消 5+。
- 状态只有 `ON_HOLD`（搁置）和 `COLLECT`（看完），完全由用户手动选择。
- 改为看完时记录完成日期；从看完改为搁置会清空完成日期，但保留评分和短评。
- 统计图按番剧 `air_date` 汇总全部足迹，看完和搁置都计入，与添加日期、完成日期和评分无关；可按自然季度或年份查看，年度数量由同年的季度数量合并，日期未知或无效的数量单独显示，不统计总集数或观看时长。图表默认定位到最新时间，可拖动图表或底部滑块左右查看。
- 我的足迹顶部「全部足迹」「已经看完」「暂时搁置」卡片可直接点击，分别切换到对应状态列表，并保留其他搜索、评分和排序条件。
- 搜索页的季度筛选始终可操作；未选择年份时先选季度会自动使用当前年份，清空年份会同时清空季度。
- 呆猫要求先回答呆猫复述的原问题来获取 1 次提问次数；发送后呆猫固定“深度思考”3 秒，再返回该答案并在末尾添加一个「喵」。整个过程只在前端内存中运行，不调用真实 AI、后端或 Bangumi。
- 条目资料和足迹分别持久化在本机 MySQL 的 `subject`、`user_subject` 表中；关闭浏览器或重启后端不会丢失，但 MySQL 服务必须正常运行。
- 新数据库结构不再包含进度列。既有数据库中的遗留列不会自动物理删除，以免未经确认破坏数据；应用不会再读取或写入它。

## 测试

```bash
# 后端：H2 内存库，不需要 MySQL 密码
cd backend
./mvnw test

# 前端：生产构建
cd frontend
npm run build

# 浏览器：自动启动/关闭 Vite，使用本机 Edge 和模拟 API
npm run test:e2e
```

后端测试覆盖在线／自动／离线模式、快照搜索、过期缓存、离线添加足迹、5+、重复添加 409、手动状态流转和播出季度统计。浏览器测试覆盖桌面和手机首屏、搜索、详情、离线提示、加入足迹、编辑保存、播出季度图表及滑块拖动。测试不会写入真实数据库。

## 更多文档

- [Windows 首次安装与打包向导](docs/WINDOWS_SETUP.md)
- [项目结构与关键实现](docs/PROJECT_STRUCTURE.md)
- [后端 API 说明](docs/API.md)
- [Docker Compose 与 Caddy](docs/DEPLOYMENT.md)

番剧在线资料与封面来自番组计划，本站不下载封面、不做全量镜像。首批离线 ID／名称／月份快照取自 Bangumi Archive 的 Rhilip/BangumiExtLinker 映射数据（CC BY 4.0），来源与同步时间记录在 `backend/src/main/resources/offline/catalog.json`。
