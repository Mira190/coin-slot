# Coin Slot Arcade

*[English](README.md) · 中文*

**浏览器里的原创游戏厅：7 款短小精致的 3D 游戏，加 5 台随开随玩的小游戏机。** 不用安装，不用注册：打开大厅，走进一条霓虹街机长廊，挑一台机器开玩。所有模型、贴图、关卡和音效都由代码实时生成，整个游戏厅就是一个装着 HTML 和 JavaScript 的文件夹。

| | | |
|:-:|:-:|:-:|
| ![Last Relay](games/last-relay/poster.webp) **Last Relay**<br>第一人称射击 | | |
| ![风驰](games/windrift/poster.webp) **风驰 Windrift**<br>海岸公路竞速 | ![Cargo Deck](games/cargo-deck/poster.webp) **Cargo Deck**<br>团队枪战 | ![双门](games/twin-gate/poster.webp) **双门 Twin Gate**<br>传送门解谜 |
| ![折阶](games/folded-steps/poster.webp) **折阶 Folded Steps**<br>视错觉解谜 | ![Pelican Pedal](games/pelican-pedal/poster.webp) **Pelican Pedal**<br>码头送鱼骑行 | ![Cloudspire](games/cloudspire/poster.webp) **Cloudspire**<br>云端跑酷 |

## 30 秒开玩

**在线玩**：**https://mira190.github.io/coin-slot/**，无需安装。每个游戏也有自己的地址，例如 `…/coin-slot/games/windrift/`。

**本地运行**：

游戏用的是 ES 模块，需要通过 HTTP 访问，直接双击打开文件不行。随便起一个静态服务器就可以：

```bash
python3 -m http.server 8000      # 或者：npx serve .
```

然后打开 **http://localhost:8000**。每个游戏也能单独运行，地址是 `games/<id>/`，可以直接收藏或分享某一个游戏。

**想放到网上**：把整个文件夹原样上传到任意静态托管（GitHub Pages、Cloudflare Pages、Netlify、S3），不需要构建。

**运行环境**：
- 较新的桌面版 Chrome、Edge、Firefox 或 Safari，需要支持 WebGL 2。
- 每款游戏都有触屏操作和手机布局。3D 游戏的画面负担较重，帧率低时会自动降低画质；带独立显卡的电脑效果最好。
- 联网只用于两件事：从 jsDelivr CDN 加载 three.js，从 Google Fonts 加载字体。

## 游戏介绍

### 主舞台：3D

| 游戏 | 内容 | 推荐玩法 |
|---|---|---|
| **Last Relay** | 在雨夜的装卸场守住通信塔，撑过四波进攻：机器狗、成群俯冲的带翼无人机，还有一台正面带护盾、缓慢推进的重型履带机器人。一局两到四分钟。 | 绕到履带机器人背后打散热器，伤害是打装甲的五倍。 |
| **风驰 Windrift** | 雨后夕阳下的一条海边公路，跑三圈，对四个对手。有悬崖直道、石拱长廊、橄榄林弯道、发卡弯和村口拱门。 | 过弯时按住漂移，等进度条满了再松开，加速最久。 |
| **Cargo Deck** | 航行中的集装箱货轮甲板上的 4v4 枪战。比赛中吊机会移动一个集装箱，封住一条路，同时打开另一条。 | 趁有人站在吊物下面，去黄色控制箱启动吊机。 |
| **双门 Twin Gate** | 被水淹没的潮汐电站里的第一人称解谜。投影器能在铜板上打开两道相连的门，穿过五个房间，把水闸打开。大约十分钟。 | 从一道门掉下去，以同样的速度从另一道门飞出来。 |
| **折阶 Folded Steps** | 收藏家桌上的五座建筑模型。路本来不相连，只有从你站的角度看过去才接得上。 | 转动黄铜曲柄，让两块相隔很远的平台在画面上对齐，然后走过去。 |
| **Pelican Pedal** | 鹈鹕骑着老式自行车，在湿漉漉的木码头上绕三圈，送到三十条鱼就赢。 | 喉囊装满时得分翻倍，但车也更容易倒。 |
| **Cloudspire** | 带着铜铃跑过云海上的残破栈道，怪兽就在一旁追赶。大约一分钟到钟楼，之后能跑多远跑多远。 | 沿途的小铃铛能把怪兽逼退一点。 |

### 小游戏机

| 游戏 | 类型 | 操作 |
|---|---|---|
| **Neon Circuit** | 夜间车流竞速 | ← → 转向，↓ 刹车，Space 氮气 |
| **Coil** | 贪吃蛇 | 方向键（可预存两次转向） |
| **Stackfall** | 方块消除 | ← → 移动，↑ 旋转，↓ 软降，Space 硬降 |
| **Brickstorm** | 打砖块 | 鼠标或 ← → 移动挡板，Space 发球 |
| **Lantern Drift** | 单键飞行 | Space、↑ 或点击屏幕上升 |

5 台小游戏机都支持手机滑动和点击，按 **P** 暂停，并会记住你的最高分。

<details>
<summary><b>3D 游戏完整操作</b></summary>

**Last Relay**
- **WASD** 移动 · 鼠标转视角 · 左键开火 · 右键瞄准 · **Shift** 冲刺
- **R** 换弹 · **Space** 跳 · **C** 蹲下 · **E** 脉冲

**风驰 Windrift**
- **WASD** 或方向键驾驶 · 按住 **Shift** 或 **Space** 漂移 · **C** 切换视角 · **R** 回到赛道
- 支持手柄

**Cargo Deck**
- **WASD** 移动 · 鼠标转视角 · 左键开火 · 右键瞄准 · **1 2 3** 或滚轮换武器
- **Shift** 冲刺 · **C** 蹲下 · **Space** 跳 · **R** 换弹 · **E** 使用吊机控制箱

**双门 Twin Gate**
- **WASD** 移动 · 鼠标转视角 · 左键或 **Q** 开绿门 · 右键开红门
- **Space** 跳 · **E** 拿起、放下 · **R** 回到上一处干地

**折阶 Folded Steps**
- 点击石块走过去 · 拖动曲柄，或按 **Q/E** · **Z** 撤销 · **R** 重来 · **H** 提示

**Pelican Pedal**
- **A D / ← →** 转向 · **Space** 扇翅跳起，按住滑翔 · **W S** 加力、刹车 · **B** 车铃 · **R** 重来

**Cloudspire**
- ← → 换道 · ↑ 或 **Space** 跳 · ↓ 滑铲 · 触屏上用滑动操作

以上游戏都用 **Esc** 暂停，**M** 静音。

</details>

## 项目结构

```
index.html             大厅：一座实时渲染的 3D 街机长廊，列出所有游戏
arcade/                公共部分：游戏目录、大厅、小游戏机引擎、样式
games/<id>/            每个游戏一个文件夹，都能单独运行
  index.html + src/      3D 游戏：原生 ES 模块，通过 import map 加载 three.js
  game.js + src/         小游戏：在公共游戏机引擎里运行的模块
  card.js                3D 游戏的大厅卡片（标题、卡片画面、最高分）
  poster.webp            大厅海报
```

- **不用构建，也不用安装依赖。** 全部是手写的 JavaScript；3D 游戏使用从 CDN 加载的 [three.js](https://threejs.org) r186。
- **生成而不是下载。** 地形、建筑、角色、贴图、音效和音乐都在运行时生成，没有图片或音频素材。海报是真实截图，只在大厅里用到。
- **默认保护隐私。** 没有统计分析，没有账号，也没有服务器。最高分和设置只保存在你自己浏览器的本地存储里。
- **加一个新游戏只需要一个文件夹加一行代码。** 把游戏放进 `games/<id>/`，再在 `arcade/registry.js` 里加上 `{ id: '<id>' }`。3D 游戏提供 `index.html` 和 `card.js`；小游戏提供一个给公共游戏机引擎用的 `game.js`。

## 关于这些游戏

这里的每个标题、角色、关卡、地图、模型、贴图和声音都是为本项目原创的。游戏借鉴的是大家熟悉的玩法类型（公路竞速、团队射击、传送门与视错觉解谜、无尽跑酷和经典街机），但没有使用任何现有游戏的名称、美术、关卡或其他素材。

## 许可证

[MIT](LICENSE) © 2026 Mira Wu。你可以自由地游玩、学习、修改和复用这些代码，包括用在自己的项目里，只需保留许可证声明。three.js（通过 CDN 加载）由其作者以 MIT 许可证发布；字体由 Google Fonts 按各自的开源许可提供。
