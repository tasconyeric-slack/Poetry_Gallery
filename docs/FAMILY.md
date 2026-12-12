# 家庭诗词馆

生产站为 [shici.byliyz.com](https://shici.byliyz.com/)，对应 Vercel shici-archive。运行入口是 src，构建只发布 dist 和 api。历史前端不参与构建。npm ci、npm run build、npx playwright install chromium、npm test 在 Node 24 上执行。测试使用 SQLite 内存库、随机测试口令及模拟模型响应。

## 日常使用

- 写题目与正文即可保存。创作小记只在家庭页展示，适合记录时间、地点和缘由。粘贴拆分可还原，识字需对照原图勾选确认。识字照片会发送给百炼，随诗照片不会发送给模型。
- 最多附九张照片，最长边 1800 像素，浏览器重新编码 JPEG，原片请留在手机。第一张优先用于诗笺，分享链接包括所有照片。链接持续显示最新版本，停止分享后原链接失效。已下载的图片无法收回。
- 首次进入输入家庭口令，浏览器记住一年。更改口令会使旧会话失效。软删除撤销链接，保留正文、修订与历史照片。避免在公共设备登录。

## 服务与成本

Vercel Production 需要 FAMILY_PASSCODE、DASHSCOPE_API_KEY 和已有 GATEWAY_KEY。后者需与 poetry-gallery-api 的同名 Secret 匹配。DB 绑定 poetry-gallery-d1。使用北京地域百炼 Key，在控制台开通对应模型并设置预算提醒。无 Key 时可以直接写诗、添加照片、导出诗笺，朗读可选设备语音。仅生产环境能真实联调，普通构建不调用模型。

按[阿里云百炼价格表](https://help.aliyun.com/zh/model-studio/model-pricing)的内地标准价格估算，实际以账单为准。

- [识字](https://help.aliyun.com/zh/model-studio/qwen-vl-ocr) qwen-vl-ocr-2025-11-20 输入、输出分别每百万 token 0.3、0.5 元，每天 30 次。元数据用本地规则提取。
- [配图](https://help.aliyun.com/en/model-studio/z-image-api-reference) z-image-turbo 关闭提示词改写，0.1 元一张，每天最多 8 张。
- [朗诵](https://help.aliyun.com/en/model-studio/qwen-tts-api) qwen3-tts-flash 每万字符 0.8 元，每天最多 8 次。SSE 返回 24 kHz 单声道 PCM，封装 WAV。标题、署名和正文总长超过 220 时使用设备朗读。
- [配乐](https://developers.cloudflare.com/ai/models/minimax/music-2.6/) 每曲 0.15 美元，默认未启用。扩展契约为已登录 POST /api/family，请求字段 op=generate、kind=music、id、version。未来接入时仅生成纯器乐，服务端返回 mime=audio/mpeg 与 base64 data，复用 ensure 的租约、每日额度和持久化缓存，完成后响应 cached 布尔值。启用前需确认预算和权限。
- 免费额度未计入估算。按 UTC 日分桶。相同标题、作者和正文共用生成资产。修改正文后需重新生成。生成传输失败可能已发生上游费用，三分钟内禁止重复提交。

## 数据与发布

保留原 D1 表。0005、0006 均为幂等新增表。family_access 管理分享，family_limits 限流，family_assets 和 family_chunks 保存媒体，family_photos 和 family_albums 保存照片与版本关联。全量备份应包含这些表，旧 v2 导出只覆盖原有作品、封面及历史。旧 /p/ 和 /#poem/ 及新 /share/ 均可读取。Worker 生产部署保留原线上兼容模块并以 worker/family.mjs 为入口，保留现有 Secret。不要为本次功能补跑无关迁移。

## 产品依据

参考[西窗烛](https://apps.apple.com/cn/app/id912139104)的诗笺与[Poema](https://github.com/postgreenHuang/Poema)的原句检索，考察 [Memos](https://github.com/usememos/memos) 和 [html-to-image](https://github.com/bubkoo/html-to-image)。为支持手机长图分页及中文折行，使用原生 Canvas。字体使用 Fontsource 的马善政、思源宋体系列 Noto Serif SC，图标使用 Lucide。
