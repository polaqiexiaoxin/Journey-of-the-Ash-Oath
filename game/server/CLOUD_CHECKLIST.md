# v2.1 可选云端联调清单（R7 渐进增强）

> 定位：纯单机为基准。云端默认关闭；`file://` 与桌面 exe 自动禁用；开启后任何请求失败 / 超时 / 响应损坏必须静默回落本地，不阻塞游玩。
> 说明：本机无 Tomcat + MySQL 运行环境，以下“真实部署联调”项保持待执行；前端离线回落与接口契约已由自动化测试覆盖。

## 1. 已完成的自动化核对

- [x] `src/api.js` 默认 `enabled=false`，`file://` 下 `available=false`；`tests/v2-features.test.js` 覆盖默认关闭、`file://` 禁用、提交/排行榜/云存档失败返回 `null/false` 不抛错。
- [x] `tests/e2e-v2.js` 覆盖设置面板云端开关、昵称写入 `localStorage`、`file://` 说明提示。
- [x] 接口契约与 `server/` 对齐：`POST /api/run`、`GET /api/run?nickname=`、`GET /api/leaderboard?daily=YYYY-MM-DD|all=1`、`GET /api/daily?date=`、`GET/POST /api/save?nickname=`。

## 2. 部署前置（待执行）

- [ ] 准备 JDK 8+、Maven 3.8+、Tomcat 9.x（`javax.servlet` 4.0，勿用 Tomcat 10+ 的 Jakarta 命名空间）、MySQL 8.x。
- [ ] 执行 `server/db/schema.sql`：库 `ember_oath`，表 `run_record` / `cloud_save`，字符集 `utf8mb4`。
- [ ] 通过环境变量 `EO_DB_URL` / `EO_DB_USER` / `EO_DB_PASS` 或容器 context-param 配置数据库；替换 `web.xml` 里默认 `root/root`，不要用默认口令上公网。
- [ ] `cd server && mvn clean package`，确认生成 `target/card-battle-server-1.0.0.war`。
- [ ] 将 WAR 放入 `webapps/` 启动 Tomcat，确认无数据库连接报错。

## 3. 同源 / 跨域接入（二选一，推荐同源）

- [ ] **同源（推荐）**：将 `game` 静态文件放到同一站点根（或同一 Tomcat 上下文），前端设置 `baseUrl` 留空，直接请求 `/api/...`。
- [ ] **跨域**：前端设置完整 `baseUrl`（无尾斜杠）；Tomcat 端补 CORS 响应头（`Access-Control-Allow-Origin` 限定游戏域名、`Access-Control-Allow-Methods: GET,POST,OPTIONS`、`Access-Control-Allow-Headers: Content-Type`），并处理 `OPTIONS` 预检。
- [ ] 正式环境使用 HTTPS；`http://` 仅本机联调。云端只存昵称与成绩/存档 JSON，隐私说明与 `server/README.md` 保持一致。

## 4. 联调冒烟（待执行，替换 `<host>` 与 `<war>`）

```powershell
# 1) 上传一局战绩
Invoke-RestMethod -Method Post -Uri "http://<host>/<war>/api/run" -ContentType "application/json" `
  -Body '{"nickname":"联调员","charId":"knight","result":"win","turns":8,"dmgDealt":320,"maxHit":28,"ascension":0,"seed":123456,"dailyDate":null}'
# 2) 最近 20 局
Invoke-RestMethod "http://<host>/<war>/api/run?nickname=联调员"
# 3) 排行榜（全量 / 每日）
Invoke-RestMethod "http://<host>/<war>/api/leaderboard?all=1"
Invoke-RestMethod "http://<host>/<war>/api/leaderboard?daily=2026-12-20"
# 4) 每日挑战（种子与前端 rules.dailySeed 同源 FNV-1a）
Invoke-RestMethod "http://<host>/<war>/api/daily?date=2026-12-20"
# 5) 云存档写入与读取（整份 cb.save.v1 JSON 字符串）
Invoke-RestMethod -Method Post -Uri "http://<host>/<war>/api/save?nickname=联调员" -ContentType "application/json" `
  -Body '{"saveJson":"{\"schemaVersion\":2,\"settings\":{}}"}'
Invoke-RestMethod "http://<host>/<war>/api/save?nickname=联调员"
```

- [ ] 5 组接口均返回成功且数据落库（`run_record` / `cloud_save`）。
- [ ] 前端 http(s) 页面开启云端并填写昵称后，战绩/排行榜/云存档可读写；`/api/daily` 的 `seed/charId/ascension` 与本地约定一致。
- [ ] 断开后端或填错 `baseUrl`（超时 3.5s）后，本地战绩、存档、每日挑战仍正常，控制台无未捕获异常。
- [ ] 关闭 `cloudEnabled` 或换回 `file://` / 桌面 exe 后，前端不再发出任何 `/api/` 请求。

## 5. 验收状态

| 项目 | 结论 | 备注 |
|---|---|---|
| 前端离线回落 / 默认关闭 / 契约单测 | 通过 | 自动化测试 |
| 真实 Tomcat + MySQL 部署冒烟 | 待环境联调 | 本机未安装/未启动容器与数据库 |
| 同源 / CORS 配置与 HTTPS | 待部署确认 | 推荐同源，跨域需加 CORS 过滤器 |