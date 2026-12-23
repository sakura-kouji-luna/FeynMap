# FeynMap 费曼图谱

[打开在线版](https://feynmap-cdu.pages.dev/) · [下载三页示例课件](docs/demo.pdf) · [开发与验证记录](docs/development.md)

“连续收到第 100 字节，确认号也该回 100 吗？” 看过课件，未必能讲清这一步。FeynMap 让学生选一个知识点，试着向同学解释。系统标出值得核对的说法，学生回看讲义、重新讲解，再用小测检查自己能否举一反三。

![浏览器中计算机网络课程的概念依赖图与讲解区](docs/graph.png)

## 用一分钟试一次纠错

在线版无需安装或登录，默认使用本地规则。以下示例不需要提供大模型密钥。

1. 打开「计算机网络」，点选「序列号与累计确认」节点。
2. 键入 `连续收到第 100 字节，返回 ACK = 100。` 停顿片刻，观察提交前的核对提示。
3. 把最后的 100 改成 101，补充理由，再点「发送讲解并打分」。确认号告诉发送方接下来希望收到哪个字节。
4. 打开「模拟考试」，交卷后看解析，再到「复习计划」和「学习报告」查看练习记录。

也可以把 [示例 PDF](docs/demo.pdf) 下载后拖入「导入课件」，选全部三页，核对文字后生成图谱。选择「水的沸点」，输入“在标准大气压下，水的沸点是80摄氏度。” 观察提示，再与讲义原文对照。要保留自建课程，请点击「保存讲义与测试」。

| 对照讲义检查草稿 | 提交后查看评分与批注 |
| --- | --- |
| ![讲解中指出累计确认号错误](docs/coach.png) | ![修改确认号后再次提交的结果](docs/score.png) |

| 安排下一次复习 | 查看同一知识点的多次练习 |
| --- | --- |
| ![按知识点列出的复习计划](docs/plan.png) | ![课程层面的学习报告](docs/report.png) |

## 本次迭代

原型支持知识图谱、学习顺序推荐、文字讲解、自测和错题笔记。新版增加以下学习路径。

- **从课件开始**　导入有文字层的 PDF、PPTX、DOCX、TXT 或 Markdown。PDF 和 PPTX 支持选页。旧版 PPT 的文字顺序需要人工复核。扫描件需先做 OCR。
- **边讲边核对**　点击「语音讲解」并允许麦克风访问，转写内容可修改。实时提示只检查草稿，提交后才计入练习。麦克风或浏览器听写不可用时可直接打字。
- **安排复习**　内置计算机网络、现代汉语和高等数学三门课。模拟考试支持续答和错题重练。可导出 Markdown 报告、Anki 闪卡和日历快照。
- **跨设备续学**　游客记录留在当前浏览器。登录同一 FeynMap 账号可同步已保存的讲义、讲解记录、试卷进度和复习计划。首次登录可选择「合并本机游客记录」。

## 运行方式

在项目根目录运行以下命令（建议 Python 3.11 或更新版本）。基础功能使用 Python 标准库，静态库已随项目提供。

```sh
python app.py
```

打开 [本地页面](http://127.0.0.1:8000/)。Windows 也可双击 `start.bat`。本地 Python 模式提供本机学习功能，账号服务位于 Cloudflare 版。

| 模块 | 实现与入口 |
| --- | --- |
| 课件与图谱 | 原生 JavaScript、SVG，见 `static/courseware.js`、`static/standalone_engine.js` 和 `static/app.js` |
| 讲解与反馈 | 浏览器语音接口、规则核对和可选模型，见 `static/speech.js`、`static/coach.js` |
| 考试与复习 | `static/exam.js`、`static/study.js` |
| 账号与存档 | Pages Worker、D1、IndexedDB、Web Crypto，见 `static/_worker.js`、`static/cloud.js`、`static/archive.js` |
| 本地增强 | Python 服务 `app.py` 与 `core/`，可选 Whisper 语音识别和多语言自然语言推理 |

### 部署自己的 Cloudflare 版本

1. 在 Cloudflare 新建项目专用的 D1 数据库，为 Pages 生产环境添加名为 `DB` 的 [D1 绑定](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases)。
2. 执行 `python build_pages.py`。在同一 Pages 项目中[直接上传](https://developers.cloudflare.com/pages/get-started/direct-upload/)生成的 `dist/FeynMap-Cloudflare-Pages.zip`。若采用 Git 集成，将发布目录设为 `static`。
3. 部署后通过 HTTPS 登录。Worker 在首次访问云接口时初始化四张表。只部署普通静态文件时无法使用 D1 账号服务。

### 可选的本机模型

```sh
python -m pip install openai-whisper torch numpy onnxruntime tokenizers
python setup_local_ai.py
```

模型权重需另行下载。Windows 下的本机语义模型使用 [mDeBERTa ONNX](https://huggingface.co/Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7)，转写使用 [Whisper](https://github.com/openai/whisper)。前端附带 PDF.js、fflate、CFB 及其许可文件，见 [static/vendor](static/vendor)。

## 数据与能力边界

- 线上默认规则可核对部分概念、推理方向和相同条件下的数值，评分包含启发式指标。系统提示供复核，学习效果请结合原文和教师意见判断。
- 浏览器听写可能调用联网语音服务。主动配置云端大模型后，相关讲义、节点和讲解内容可能发送给所选服务商。请勿上传敏感材料或提交真实密钥。
- 云存档在浏览器压缩并使用 AES-GCM 加密，每个账号保存一份最新快照，上限 1.85 MB。原始录音和模型密钥不进入云档。目前没有密码找回和历史快照回滚。换设备前请检查「已同步」，共用电脑使用后请退出账号。
- 讲解记录和考试成绩按事件合并。同一草稿和同一复习状态发生并发修改时按更新时间取舍。每门课最多保留 500 条讲解评分、100 次考试成绩和最近一份试卷。

## 验证

```sh
python -B -m unittest discover -s tests
node --test tests/lesson.test.cjs tests/study.test.cjs
```

使用支持 `node --test` 的 Node.js。缺少可选模型时，对应测试可能跳过。桌面在线版的「自检」可直接运行浏览器检查。
