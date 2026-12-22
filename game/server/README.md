# 可选 Servlet 后端（P5，收尾骨架）

纯增强层：**不部署也能完整游玩**（战绩、最佳记录、设置、存档、每日挑战全部走浏览器 `localStorage`）。本目录只提供极简 Servlet + JDBC + MySQL 接口骨架，方便贴合作者 Java Web 课程技术栈继续扩展，不参与静态发布。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/run` | 上传一局战绩 JSON：`{nickname, charId, result:'win'\|'lose', turns, dmgDealt, maxHit, ascension, seed, dailyDate}` |
| GET | `/api/run?nickname=xxx` | 该昵称最近 20 局 |
| GET | `/api/leaderboard?daily=YYYY-MM-DD`（或 `?all=1`） | 前 20 名（胜局，按进阶降序 / 最少回合升序） |
| GET | `/api/daily?date=YYYY-MM-DD` | 当日挑战 `{date, seed, ascension:3, charId:'knight'}`；算法与前端 `rules.dailySeed` 同源（FNV-1a） |
| GET / POST | `/api/save?nickname=xxx` | 可选云存档（整份 `cb.save.v1` JSON 字符串） |

## 建表

执行 `db/schema.sql`（MySQL 8，库名 `ember_oath`）。

## 构建与部署

```powershell
cd D:\wendang\AI\卡牌战斗\game\server
mvn clean package          # 产出 target/card-battle-server-1.0.0.war
# 将 war 放入 Tomcat 9+（javax.servlet 4.0）webapps/，数据库参数在 web/WEB-INF/web.xml 或环境变量 EO_DB_* 配置
```

## 边界

- 不采集个人信息，只存昵称与成绩 / 存档 JSON；`file://` 前端未强制依赖本后端，跨域时需自行在 Tomcat 配 CORS 或与游戏同域部署。
- 前端接入建议：在 `src/api.js` 中封装 `fetch('/api/...')`，失败静默回落本地存储（本收尾版未默认启用，避免破坏「双击即玩、无外网请求」的约束）。