# 诗词馆 V2

生产站 https://shici.byliyz.com/ 使用 Vercel shici-archive 的 /api/family 和原 Cloudflare Worker。保留 /p/、/share/ 和 #poem/。口令及模型凭证只在服务端配置。

## 使用

- 点击「记一首诗」。拍照识别后要对照原图确认，原文可一键放回正文。新诗四句或八句整齐的五言、七言可自动分类，也可在署名和分类中手选体裁。现代诗使用“其他”，保留空格和换行。
- 阅读设置只保存在本机。原文、繁体、简体显示和诗卡不回写诗稿。竖排从右向左滑动阅读。分享图片保留本机排版，链接按读者偏好显示。点「分享」中的「制作诗词视频」打开原有的本机 MV 工具。
- 首次点配乐选用内置原创器乐。进入调整风格的配乐页可换曲、上传或作曲。朗诵和配乐双轨播放，初始配乐增益 20%。音频上传上限 3 MB。图片经本地压缩。
- 生成相同参数时复用已保存版本。重新生成会请求新版本。编辑标题、作者、正文后会使用新的素材组合，恢复原文字可重新取用原版本。分享页只提供当前选用素材，不返回私人小记或整个曲库。

## 服务端

保留 FAMILY_PASSCODE、GATEWAY_KEY、DASHSCOPE_API_KEY。可选 DASHSCOPE_WORKSPACE_ID 指向北京业务空间。音乐首选 MINIMAX_API_KEY（国际站 https://platform.minimax.io/ 的音乐 API，非 Token Plan），使用 music-2.6。未配置时只使用内置和上传曲库。仅已获邀且服务仍开放的百炼账户可显式配置 FUN_MUSIC_ENABLED=1。变更后在原项目重新部署。

- https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list 和 https://help.aliyun.com/en/model-studio/qwen-audio-tts-http-api
- https://help.aliyun.com/en/model-studio/fun-music/ 和 https://platform.minimax.io/docs/api-reference/music-generation
- https://github.com/hefengbao/jingmo 与 https://github.com/joeseesun/poster-studio 仅作阅读和导出交互参考。排版与 Canvas 绘制在本站实现。OpenCC JS、霞鹜文楷 TC、思源宋体系列和马善政字体的许可随构建输出。

新增媒体沿用 family_assets 和 family_chunks。library-v2 是媒体切换记录的独立命名空间。完整备份需包含这些表及 family_photos、family_albums 和 family_access。无需迁移或重建 D1。测试用 npm run build 和 npm test，后者采用本地 SQLite、模拟模型响应和真实浏览器。