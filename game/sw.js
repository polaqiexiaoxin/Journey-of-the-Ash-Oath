/**
 * 烬誓之旅 · Service Worker（v1.7 R6 PWA 离线缓存）
 * 策略：核心壳预缓存 + 同源 GET 请求 stale-while-revalidate（缓存优先，后台回源更新）。
 * 注意：file:// 下不注册；仅在 http/https 部署时生效。
 */
'use strict';
var CACHE_NAME = 'cb-shell-v3.5';
var PRECACHE = [
  // Offline navigation to the root uses the cached index.html.
  './index.html',
  './manifest.webmanifest',
  './src/core/v30-data.js',
  './src/core/rules.js',
  './src/core/ember.js',
  './src/core/save.js',
  './src/audio/audio.js',
  './src/ui/render.js',
  './src/ui/tokens.css',
  './src/ui/theme.css',
  './src/ui/theme-v21.css',
  './src/ui/theme-v22.css',
  './src/ui/theme-v23.css',
  './src/ui/theme-v24.css',
  './src/ui/theme-v25.css',
  './src/ui/theme-v26.css',
  './src/ui/theme-v27.css',
  './src/ui/theme-v30.css',
  './src/ui/components.css',
  './src/ui/theme-v33.css',
  './src/ui/battle-altar.css',
  './src/ui/battle-hud.css',
  './src/ui/battle-cards.css',
  './src/ui/battle-skill-fx.css',
  './src/ui/title-altar.css',
  './src/ui/fonts/EmberOathSerif-700-subset.woff2',
  './src/ui/fx.js',
  './src/ui/fx-ember-missile.js',
  './src/ui/fx-skills.js',
  './src/ui/i18n.js',
  './src/ui/input.js',
  './src/flow/meta.js',
  './src/flow/battle.js',
  './src/ui/v24.js',
  './src/ui/v25.js',
  './src/ui/v26.js',
  './src/ui/v27.js',
  './src/ui/v30-story.js',
  './src/ui/v31-story.js',
  './src/ui/v30.js',
  './src/ui/v32-ui.js',
  './src/ui/v33-ui.js',
  './src/ui/title-altar.js',
  './assets/story/prologue_gate.webp',
  './assets/story/prologue_wanderer.webp',
  './assets/story/prologue_throne.webp',
  './assets/story/act3_interlude.webp',
  './assets/story/act3_landing.webp',
  './assets/story/act3_belltower.webp',
  './assets/story/act3_campfire.webp',
  './assets/story/side_vera.webp',
  './assets/story/side_knight.webp',
  './assets/story/side_morn.webp',
  './assets/story/side_wanderer.webp',
  './assets/story/end_rekindle.webp',
  './assets/story/end_break.webp',
  './assets/story/end_crown.webp',
  './assets/story/end_shore.webp',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/bg_hall.jpg',
  './assets/bg_hall_v33.jpg',
  './assets/bg_altar_ruins.webp',
  './assets/battle-ui/energy_stars.webp',
  './assets/battle-ui/endturn_frame.webp',
  './assets/fx/ember-missile-charge-512.webp',
  './assets/fx/ember-missile-projectile-512.webp',
  './assets/fx/ember-missile-residual-512.webp',
  './assets/fx/ember-missile-impact.webp',
  './assets/fx/ember-missile-impact-512.webp',
  './assets/fx/skill-fx-blood.webp',
  './assets/fx/skill-fx-arcane.webp',
  './assets/knight.png',
  './assets/knight_title.webp',
  './assets/pyromancer.png',
  './assets/bonewalker.png',
  './assets/ash_wanderer.png',
  './assets/demon.png',
  './assets/enemies/cultist.png',
  './assets/enemies/cryptpriest.png',
  './assets/enemies/duskblade.png',
  './assets/enemies/eclipse.png',
  './assets/enemies/guard.png',
  './assets/enemies/hound.png',
  './assets/enemies/priestess.png',
  './assets/enemies/shade.png',
  './assets/enemies/veil.png',
  './assets/enemies/warden.png',
  './assets/enemies/wraith.png',
  './assets/enemies/tidehusk.png',
  './assets/enemies/oathwing.png',
  './assets/enemies/namescribe.png',
  './assets/enemies/tidepriest.png',
  './assets/enemies/oathshade.png',
  './assets/enemies/noctking_p1.png',
  './assets/enemies/noctking_p2.png',
  './assets/enemies/noctking_p3.png',
  './assets/cards/anying.webp',
  './assets/cards/chongzhan.webp',
  './assets/cards/chudun.webp',
  './assets/cards/duanshi.webp',
  './assets/cards/eyun.webp',
  './assets/cards/fanjia.webp',
  './assets/cards/fenxin.webp',
  './assets/cards/heiyao.webp',
  './assets/cards/huijin.webp',
  './assets/cards/huixiang.webp',
  './assets/cards/huixuan.webp',
  './assets/cards/huobi.webp',
  './assets/cards/jingji.webp',
  './assets/cards/jingwang.webp',
  './assets/cards/jiren.webp',
  './assets/cards/juesha.webp',
  './assets/cards/liekong.webp',
  './assets/cards/linghun.webp',
  './assets/cards/lingquan.webp',
  './assets/cards/pofu.webp',
  './assets/cards/poying.webp',
  './assets/cards/qiehuan.webp',
  './assets/cards/ranhun.webp',
  './assets/cards/shihun.webp',
  './assets/cards/shixue.webp',
  './assets/cards/tiebi.webp',
  './assets/cards/tieyi.webp',
  './assets/cards/xinghong.webp',
  './assets/cards/xuelian.webp',
  './assets/cards/xueyan.webp',
  './assets/cards/xueyin.webp',
  './assets/cards/xueyue.webp',
  './assets/cards/xushi.webp',
  './assets/cards/yuhuo.webp',
  './assets/cards/yujin.webp',
  './assets/cards/zhanshou.webp',
  './assets/cards/zhanhun.webp',
  './assets/cards/shahen.webp',
  './assets/cards/yujin_bizhang.webp',
  './assets/cards/duanchao_yinran.webp',
  './assets/cards/buxi_bilei.webp',
  './assets/cards/shihuo_qiang.webp',
  './assets/cards/huichao_hufu.webp',
  './assets/cards/chaoluo_zhan.webp',
  './assets/cards/wangzuo_yuwen.webp',
  './assets/cards/nichaobu.webp',
  './assets/cards/shiyue_huixiang.webp',
  './assets/cards/huijin_xiji.webp',
  './assets/cards/bumie_yuhuo.webp',
  './assets/cards/canwang_caijue.webp',
  './assets/cards/chaoxia_diyu.webp',
  './assets/cards/poye_zhiren.webp',
  './assets/cards/zhongshi_bilei.webp',
  './assets/relics/ember_crown.jpg',
  './assets/relics/swift_feather.jpg',
  './assets/relics/war_fang.jpg',
  './assets/relics/soul_lantern.jpg',
  './assets/relics/thorn_heart.jpg',
  './assets/relics/blood_rose.jpg',
  './assets/relics/warden_bell.jpg',
  './assets/relics/oath_ring.jpg',
  './assets/relics/hunter_medal.jpg',
  './assets/relics/tide_hourglass.jpg',
  './assets/relics/nameburn_ring.jpg',
  './assets/relics/ember_compass.jpg',
  './assets/relics/ashen_heart.jpg',
  './assets/relics/titan_grip.jpg',
  './assets/relics/blood_chalice.jpg',
  './assets/relics/sunless_crown.jpg',
  './assets/potions/fire_flask.jpg',
  './assets/potions/heal_brew.jpg',
  './assets/potions/swift_tonic.jpg',
  './assets/potions/iron_skin.jpg',
  './assets/potions/scorch_flask.jpg',
  './assets/potions/tide_brew.jpg',
  './assets/potions/eclipse_tonic.jpg',
  './assets/story/act1_ember_cloister.jpg',
  './assets/story/act2_eternal_night.jpg'
];
// v3.0.0：新增 4 个壳文件（v30-data / v30-story / v30 / theme-v30）与 37 项美术（1 角色 + 8 敌人 + 16 卡图 + 12 剧情/结局）。
// 2026-12-20 r2：补全 45 张立绘 / 卡面 / 背景到预缓存，修复首次在线打开后离线刷新图片 404 的问题。
// 2026-12-20 r3（v2.2）：补入 theme-v22.css、3 张新敌人立绘、5 张新卡图（共 71 项预缓存）。
// 2026-12-23 v3.2.1 图鉴美术：补入 16 张遗物 + 7 张药水 + 2 张剧情插画（共 154 项预缓存）。
// 2026-12-23 v3.3.0 视觉升级：补入 theme-v33.css、v33-ui.js、bg_hall_v33.jpg（共 157 项预缓存）。

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(url).catch(function () { /* 单个资源失败不阻塞安装 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k === CACHE_NAME ? null : caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.match(req).then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.ok) cache.put(req, res.clone()).catch(function () {});
          return res;
        }).catch(function () {
          if (cached) return cached;
          if (req.mode === 'navigate') return cache.match('./index.html');
          return Response.error();
        });
        return cached || network;
      });
    })
  );
});
