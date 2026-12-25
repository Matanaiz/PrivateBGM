# Windows 首次安装与打包向导

这是「克隆项目后运行」方案。PrivateBGM 的界面和功能不变，但仍需保留项目源码、Java、Node.js 和 MySQL，不是单文件独立软件。

## 对方的使用流程

### 1. 克隆项目

安装 Git 后执行：

```powershell
git clone https://github.com/Matanaiz/PrivateBGM.git
Set-Location PrivateBGM
```

也可以直接下载并解压项目源码。

### 2. 首次安装运行环境

只需安装一次：

- **JDK 17 或更新版本**：初始化程序会自动检查 `JAVA_HOME`、系统 `java` 命令和常见安装目录。
- **Node.js 22.12 或更新版本（推荐 LTS）**：必须带 npm；也支持 Node.js 20.19 或更新版本。
- **MySQL 8**：启动本机 MySQL 服务，并准备一个有权创建 `privatebgm` 数据库和数据表的账号。不需要安装 MySQL 命令行客户端。

Java、Node.js 和 MySQL 不会被打包进 exe。安装后重新打开终端，或重新双击初始化脚本。

### 3. 运行初始化向导

双击项目根目录的：

```text
初始化-PrivateBGM.cmd
```

按提示输入：

1. MySQL 地址，默认 `127.0.0.1`。
2. MySQL 端口，默认 `3306`。
3. MySQL 账号，默认 `root`。
4. MySQL 密码；如果本机账号没有密码，可以直接回车。
5. 是否让 Bangumi 使用本地代理；不需要时直接回车。需要时默认端口为 `7897`。

也可以先只检查 Java 和 Node.js：

```powershell
node setup\setup.cjs --check
```

向导会自动完成：

1. 检查 Java、Node.js 和 npm。
2. 通过项目自己的 Java/JDBC 依赖连接 MySQL。
3. 执行幂等的数据库脚本，创建 `privatebgm` 数据库和 `user`、`subject`、`user_subject` 三张表。
4. 在项目根目录生成仅保存在当前电脑的 `privatebgm.local.json`。
5. 安装前端和桌面端依赖，准备 Electron 运行时。
6. 构建前端并重新打包 Windows x64 便携版 exe。

数据库脚本只包含 `CREATE DATABASE IF NOT EXISTS` 和 `CREATE TABLE IF NOT EXISTS`，不会清空或删除已有足迹。新电脑上的新数据库默认是空数据，不包含项目作者的个人足迹。

### 4. 以后直接双击 exe

初始化完成后打开：

```text
desktop\dist\PrivateBGM-Windows-0.3.0.exe
```

exe 会：

- 从自身所在的 `desktop\dist` 向上识别项目目录，不绑定开发机的绝对路径。
- 读取本机 `privatebgm.local.json`，使用保存的 Java、Node.js 和 MySQL 配置。
- 自动启动尚未运行的前后端，显示 GIF 和模拟进度条。
- 打开 PrivateBGM 独立窗口；关闭窗口时只停止本次由 App 启动的服务。

以后不需要重复配置或重新打包。移动整个项目目录后，只要 exe 仍位于项目内的 `desktop\dist`，也不需要重新打包。如果把 exe 单独复制到其他位置，需要设置 `PRIVATEBGM_PROJECT_ROOT` 指向项目根目录，或把 exe 放回 `desktop\dist`。

## 数据与密码保存在哪里

- 番剧条目和足迹保存在对方自己的 MySQL 中，不依赖浏览器 localStorage。
- MySQL 密码、Java/Node 路径和代理选项保存在项目根目录的 `privatebgm.local.json`。
- 该配置文件已被 `.gitignore` 排除，不会提交到 GitHub，也不会被打入 exe。
- 不要把填写密码后的 `privatebgm.local.json` 或旧的 `启动后端.ps1` 发给别人。
- 在线搜索 Bangumi 时才可能需要代理；离线缓存和快照、足迹、评分与统计不要求开启 VPN。

## 重新运行与故障处理

初始化可以重复运行。已成功创建的表会保留，依赖会按锁文件重新安装，exe 会重新生成。

- **找不到 Node.js**：安装带 npm 的 Node.js LTS 后重试。
- **找不到 Java 17+**：安装 JDK，或把 `JAVA_HOME` 设置为 JDK 根目录。
- **MySQL 初始化失败**：确认 MySQL 8 已启动、账号密码正确，并确认账号有建库建表权限。
- **依赖下载失败**：检查普通网络连接后重试；Maven 和 npm 需要下载项目依赖。
- **打包文件被占用**：关闭正在运行的 PrivateBGM 窗口，等待安全软件完成扫描后重试。不要关闭或绕过安全软件。
- **Windows 安全提示**：当前便携版没有代码签名，只运行来源可信且由本项目生成的 exe。

初始化失败时不会上传配置或数据。修正问题后再次双击 `初始化-PrivateBGM.cmd` 即可。
