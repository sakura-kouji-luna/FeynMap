/**
 * FeynMap (费曼图谱) 纯前端同构独立内核 (Standalone Serverless Engine)
 * 作用：
 * 1. 当在本地运行 `python app.py` 时，与 Python 后端协同工作；
 * 2. 当直接将 `static/` 目录部署到 Cloudflare Pages / GitHub Pages / Netlify 等免费静态 CDN 时，
 *    无需任何后台服务器（0 休眠、24 小时永久在线），在浏览器端 100% 独立完成：
 *    - 11 门高校标准教学大纲检索 + 维基学术跨域检索 (&origin=*)
 *    - 概念依赖图谱结构化抽取（去噪过滤 + 10种多角度费曼首轮追问生成）
 *    - DFS 有向环路检测破环 + Kahn 拓扑排序「建议先学」路径推荐
 *    - 费曼三维语义诊断评分（支持免 Key 启发式引擎 + 浏览器直连智谱 GLM-4-Flash 等免费 API）
 *    - 浏览器实际运行图谱、纠错、考试与复习检查
 */

(function () {
  const INVALID_NODE_LABELS = new Set([
    "中文名", "外文名", "英文名", "简称", "别名", "又称", "拼音", "外文缩写",
    "属性", "分类", "类型", "学科", "领域", "出处", "作者", "时间", "提出者",
    "概念总论与核心定义", "概念总论", "核心定义", "概述", "简介", "导论", "引言",
    "定义", "描述", "功能", "结构", "组成", "构成", "特点", "特征", "性质",
    "优点", "缺点", "优缺点", "优势", "劣势", "局限", "局限性", "不足",
    "历史", "发展史", "沿革", "背景", "演进", "现状", "趋势", "未来",
    "应用", "用途", "意义", "影响", "作用", "价值", "评价", "例子", "示例",
    "总结", "小结", "参见", "参考文献", "参考资料", "外部链接", "注释"
  ]);

  const BAD_LABEL_PREFIXES = [
    "减少", "增加", "提供", "支持", "允许", "使用", "通过", "用于", "具有",
    "包括", "包含", "可以", "能够", "使得", "实现", "为了", "由于", "因为",
    "因此", "所以", "此外", "另外", "例如", "比如", "其中", "如果", "当",
    "在", "从", "对", "把", "被", "将", "根据", "按照", "所谓", "简而言之",
    "来", "以", "由", "如", "且", "或", "并", "而", "但", "则"
  ];

  // 内置 11 门跨学科高校标准课程大纲库（静态 CDN 部署时 0 延迟秒搜秒出，完全不受校园网外网限制）
  const UNIVERSITY_SYLLABUS_DB = {
    "数据库管理系统": `# 《数据库管理系统》大学课程讲义与核心概念体系
## 三级模式与两级映像
数据库系统采用外模式（用户局部视图）、概念模式（全局逻辑结构）与内模式（磁盘物理存储）三级架构。通过外模式/模式映像保证逻辑独立性，通过模式/内模式映像保证物理独立性，使应用程序与底层存储解耦。
## 数据定义与操纵语言 (DDL与DML)
数据定义语言（DDL）负责创建与修改表结构、视图及模式约束；数据操纵与查询语言（DML/DQL，如SQL）基于关系代数与关系演算，支持对结构化数据的增删改查与集合运算。
## 关系完整性三大约束
实体完整性要求主属性（主键）不能为空且唯一以标识元组；参照完整性通过外键约束保障表间关联引用有效（支持级联更新或拒绝删除）；用户定义完整性针对具体业务语义限制字段取值范围。
## 关系规范化与范式 (1NF至BCNF)
为消除不合理函数依赖导致的数据冗余、插入异常、删除异常与更新异常，关系数据库通过模式分解逐步满足第一范式（属性原子性）、第二范式（消除非主属性对码的部分依赖）、第三范式（消除传递依赖）与BCNF。
## 数据库事务与ACID特性
事务是数据库操作的最小逻辑工作单元，必须具备原子性（Atomicity，全做或全不做）、一致性（Consistency，从一个合法状态转移到另一个合法状态）、隔离性（Isolation，并发事务互不干扰）与持久性（Durability，提交后永久生效）。
## 并发控制与两段锁协议 (2PL)
多事务并发执行若无控制会导致脏读、不可重复读与幻读。数据库通过共享锁（S锁/读锁）与排他锁（X锁/写锁）实施互斥，并利用两段锁协议（扩展阶段只加锁、收缩阶段只释放锁）保证冲突可串行化调度。
## 多版本并发控制 (MVCC)
现代数据库通过为每行数据维护多个历史版本快照（结合Undo日志链与ReadView可见性判断），实现“读不阻塞写、写不阻塞读”的高性能非锁定一致性读，在可重复读（RR）与读已提交（RC）隔离级别下广泛应用。
## B+树索引与访问路径
为减少磁盘随机I/O次数，数据库普遍采用多路平衡查找树（B+树）构建索引：非叶节点仅存键值与指针以增大扇出度、降低树高，所有记录集中于叶子节点并通过双向链表连接以高效支持范围查询。
## 查询优化器与执行计划
SQL属于声明式语言，查询优化器（尤其是基于代价的优化器CBO）会根据数据字典中的统计信息，评估全表扫描、索引扫描及哈希连接的I/O与CPU成本，生成最优物理执行计划。
## 预写日志 (WAL) 与崩溃恢复
为兼顾内存缓冲池性能与事务持久性，数据库遵循预写日志（Write-Ahead Logging）原则：数据页修改落盘前必须先将Redo/Undo日志刷入磁盘。系统崩溃重启时通过ARIES算法执行分析、重做（Redo）与撤销（Undo）。`,

    "操作系统": `# 《操作系统》大学课程讲义与核心概念体系
## 内核态与用户态特权级隔离
CPU通过硬件特权级环（Ring 0内核态与Ring 3用户态）保护系统安全。用户进程无法直接操作硬件或访问内核空间，必须通过系统调用（System Call）、中断或异常触发陷入指令（Trap）切换至内核态执行。
## 进程控制块 (PCB) 与状态转换
进程是资源分配的基本单位，由程序段、数据段和进程控制块（PCB，系统感知进程存在的唯一标志）组成。进程在生命周期中在就绪态、运行态与阻塞态（等待I/O或信号量）之间动态切换。
## 线程模型与上下文切换
线程是CPU调度的基本单位，同一进程内的多个线程共享代码段、堆内存与打开文件，仅独享栈与寄存器。线程切换无需刷新页表基址寄存器和TLB快表，开销远低于进程上下文切换。
## 处理机调度算法与优先级反转
操作系统的短期调度器利用先来先服务、短作业优先、时间片轮转（RR）或多级反馈队列（MLFQ）分配CPU时间。在实时系统中，低优先级任务持有高优先级任务所需的锁且被中优先级任务抢占时会发生优先级反转，需用优先级继承解决。
## 进程同步、互斥锁与信号量
多个并发进程访问临界资源时需遵循空闲让进、忙则等待、有限等待原则。底层通过原子指令（CAS）与自旋锁实现互斥，高层通过Dijkstra信号量（P/V原语）解决生产者-消费者与读者-写者同步问题。
## 死锁四大必要条件与银行家算法
死锁发生必须同时满足互斥条件、占有且等待、不可抢占与循环等待四个条件。系统可通过破坏循环等待（按序申请资源）预防死锁，或利用银行家算法进行安全序列动态检测以避免死锁。
## 虚拟内存与分页地址变换
虚拟内存为每个进程提供独立的连续逻辑地址空间。MMU硬件通过多级页表将虚拟页号映射为物理页框号，并借助TLB快表利用局部性原理加速地址翻译。
## 缺页中断与页面置换算法
当访问的虚拟页不在物理内存时触发缺页异常，由内核从磁盘调入页面。若物理内存已满，需通过最近最少使用（LRU）或时钟置换（Clock）算法淘汰旧页，防止频繁换页引发系统抖动。
## 文件系统、索引节点与硬软链接
文件系统通过索引节点（Inode）记录文件权限、大小及数据块指针，而目录项仅保存文件名到Inode编号的映射。硬链接是多个目录项指向同一Inode，软链接则是存有目标路径名的独立文件。
## I/O控制方式、DMA与零拷贝
I/O管理经历了轮询、中断驱动到DMA（直接内存访问）的演进。在高性能网络传输中，通过mmap或sendfile系统调用实现零拷贝（Zero-Copy），消除内核缓冲区与用户缓冲区之间的冗余数据复制。`,

    "数据结构": `# 《数据结构与算法》大学课程讲义与核心概念体系
## 时间复杂度与空间复杂度渐近分析
算法效率通过大O渐近记号衡量输入规模n趋于无穷时的增长阶。除最坏时间复杂度外，动态数组扩容等操作需采用均摊分析评估平摊代价。
## 顺序表与链表对比
顺序表在连续内存存放，支持O(1)随机访问且CPU缓存局部性极佳，但中间插入删除需移动元素O(n)；链表通过指针串联离散节点，已知节点位置时插入删除仅需O(1)，但丧失随机访问能力。
## 栈与队列（单调栈与循环队列）
栈遵循后进先出（LIFO），支撑函数调用栈帧、括号匹配与单调栈；队列遵循先进先出（FIFO），顺序存储时采用模运算构建循环队列以消除假溢出，并衍生出双端队列维护滑动窗口最值。
## 哈希表与冲突解决
哈希表通过散列函数将键直接映射为数组下标，实现平均O(1)查找。面对哈希碰撞，主要采用链地址法（拉链法结合红黑树退化防护）或开放寻址法（线性探测）解决。
## 二叉树遍历与线索化
二叉树具有递归结构，深度优先遍历分为前序、中序与后序，广度优先采用队列实现层序遍历。已知中序序列加上前序或后序序列即可唯一还原二叉树结构。
## 二叉搜索树、AVL与红黑树
二叉搜索树满足左子树值均小于根、右子树值均大于根。为防止极端有序插入导致退化为单链表，AVL树通过旋转严格控制左右子树高度差不超过1，红黑树通过着色性质保证最长路径不超过最短路径2倍。
## 堆与优先队列
堆是一棵完全二叉树，可直接用一维数组紧凑存储。大根堆要求每个节点值不小于其子节点，支持O(log n)上浮插入与下沉删除堆顶，是实现优先队列、Top-K问题求解与堆排序的核心结构。
## 图的存储与遍历 (DFS与BFS)
邻接矩阵用二维数组存边适合稠密图；邻接表用数组加链表存出边最适合稀疏图。图的遍历包含基于栈/递归的深度优先搜索（DFS）与基于队列的广度优先搜索（BFS）。
## 最短路径算法（Dijkstra与Floyd）
单源最短路径中，Dijkstra算法基于贪心策略每次扩展距离起点最近的未访问顶点（要求无负权边）；多源最短路径则采用基于动态规划的Floyd状态转移算法。
## 最小生成树与并查集
在连通加权无向图中构造权值和最小的极小连通子图：Prim算法以顶点为中心贪心扩展；Kruskal算法按边权排序，借助并查集（路径压缩）以近似O(1)判断加边是否成环。`,

    "第二语言习得": `# 《第二语言习得》大学课程讲义与核心概念体系
## 习得与学习区分
克拉申监控理论的核心起点：“习得”是指在自然的语言交际环境中，学习者把注意力放在意义沟通上而潜意识地掌握语言；“学习”则是通过课堂讲解、有意识地记忆语法规则来掌握语言知识。
## 可理解性输入假说 (i+1)
人类习得语言的唯一途径是接触大量“可理解性语言输入”。公式“i+1”中，i代表学习者当前的语言水平，+1代表略高于当前水平、但借助语境与原有知识刚好能理解的新语言材料。
## 情感过滤假说
即便有了充足的“i+1”语言输入，也未必能全部转化为吸收。学习动机、自信心和焦虑感构成了心理上的“情感过滤网”：高焦虑、低动机会拉高过滤网，把语言输入挡在语言习得机制门外。
## 中介语理论
塞林格提出：二语学习者在习得过程中构建出的既不同于母语、也不同于目的语的独特、动态的独立语言系统。中介语并非杂乱无章的错误集合，而是有其内部规则体系，并随学习推进不断向目的语靠拢。
## 语言迁移（正迁移与母语负迁移）
学习者在二语交际中会不自觉地依赖母语习惯。当母语与目的语规则一致时产生促进作用，称为“正迁移”；当两者结构或语用不一致导致用母语规则硬套目的语并产生语际偏误时，称为“负迁移”。
## 目的语规则泛化与语内偏误
随着学习深入，学习者把已经学到的有限目的语规则不恰当地扩大应用到不适用该规则的例外语境中（如学会了动词后加“了”，就造出“*我昨天没去了”），这类偏误称为“语内偏误（过度泛化）”。
## 中介语石化现象
二语学习者达到一定水平后，尽管继续接受语言输入和教学训练，其中介语中的某些语音、语法或词汇偏误却长期停滞固化、无法继续向目的语标准演进的平台期现象。
## 对比分析假说与偏误分析理论
早期对比分析假说认为通过对比母语与目的语差异即可预测所有难点；后续科德的偏误分析证明并非所有差异都会导致错误，且需严格区分偶然口误（Mistake）与反映能力缺陷的系统偏误（Error）。
## 可理解性输出假说
斯温提出“输出假说”：仅仅听懂看懂并不等于能准确产出；强迫学习者进行口头或书面输出，能触发“注意触发功能（发现自己不会说）”、“假设检验功能”与“元语言反思功能”。
## 互动假说与意义协商
在真实的双向交际互动中，当沟通受阻时双方进行的“意义协商（如澄清请求、确认核实与重述反馈Recast）”，能最有效地引导学习者注意到语言形式与意义的连接。`,

    "音位学": `# 《音位学与语音学》大学课程讲义与核心概念体系
## 语音的物理属性与社会属性
语音具备音高、音强、音长、音色四要素（物理属性）及发音器官协同机制（生理属性），但音位学最关注的是语音的“社会属性”——即某种具体语言社会约定俗成的、用声音区别词义的系统功能。
## 音素与音位
“音素”是从音色角度切分出来的最小物理语音单位；“音位”则是某一种具体语言或方言里能够承担“区别词义”功能的最小语音单位，一个音位往往概括了若干个相近的音素。
## 最小对立对
判断两个音素在某种语言里究竟属于不同音位还是同一音位的核心检验工具：如果两个词除了同一个位置上的一个音素不同外其余语音完全相同，且词义不同，这一对词就构成最小对立对。
## 对立关系与互补分布
若两个音素能在相同的语音环境中出现并区别词义，它们处于“对立关系”，必须归纳为两个独立音位；若两个音素各自出现于互斥的语音环境、从不在同一位置碰面，则处于“互补分布”。
## 音位变体（条件变体与自由变体）
属于同一个音位的不同音素称为该音位的“音位变体”。受前后语音环境制约、处于互补分布的变体称为“条件变体”；在同一语音环境下可以自由替换而不改变词义的称为“自由变体”。
## 归纳音位的语音相似性原则
并非只要处于互补分布的两个音素就能归为同一个音位，归纳音位必须同时满足“互补分布 + 语音相似 + 区别特征一致”三大原则。
## 音质音位与非音质音位
以元音、辅音等音色差异来区别词义的音位称为“音质音位”；利用音高（如汉语声调调位）、音强（重位）、音长（时位）来区别词义的音位称为“非音质音位（超音段音位）”。
## 区别特征理论
雅各布森与乔姆斯基提出：音位并非不可再分的原子，而是由一组二元对立的“区别特征”束构成的（如送气与否、清浊、鼻音与否）。
## 语流音变（同化、异化、弱化与脱落）
音位在连续语流中组合发音时会受邻音影响发生系统音变：一个音变得与邻音相同或相近叫“同化”；两个相同相近的音变得不同叫“异化”（如普通话上声连读变调）。
## 汉外音位系统对比与二语语音偏误
二语学习者听辨和发音的最大难点往往是“在母语里属于同一音位的两个条件变体，在目的语里却是区别词义的两个独立音位”（如英语母语者易混淆汉语的送气与不送气塞音）。`,

    "跨文化交际": `# 《跨文化交际学》大学课程讲义与核心概念体系
## 文化冰山模型与深层价值观
饮食、服饰、礼仪等显性文化只是露出水面的10%冰山尖顶；而隐藏在水面之下90%的时间观念、空间距离、面子观、权力距离与思维方式，才是决定跨文化交际成败与引发文化冲突的深层根源。
## 高语境文化与低语境文化
爱德华·霍尔按信息编码对语境的依赖度划分：高语境文化（如中日）大部分信息蕴含在交际语境、非言语线索和人际默契中，表达含蓄委婉；低语境文化（如美德）信息绝大部分由显性语言符号直接编码，表达直截了当。
## 霍夫斯泰德文化维度理论
衡量国家文化差异的六大经典标尺：权力距离（对地位不平等的接受度）、个人主义与集体主义（自我独立与群体和谐）、不确定性规避、男性化与女性化度、长期取向与短期取向、放纵与约束。
## 刻板印象与民族中心主义
“刻板印象”是人们对某一文化群体所持有的过度简化、固定化的认知图式；当刻板印象叠加上消极的情感排斥时即演变为“偏见”；而习惯以本民族文化标准去评判一切其他文化优劣的心态则称为“民族中心主义”。
## 跨文化休克与U型适应曲线
旅居者在异文化环境中因丧失熟悉的社会符号与行为参照而产生心理焦虑，通常经历蜜月期、危机沮丧期、恢复调整期到适应掌控期四个阶段，呈现U型适应曲线。
## 非言语交际（身势学、近体学与时间观）
跨文化沟通中超60%的信息通过非言语渠道传递：包括身势学（眼神与手势）、近体学（个人空间距离）以及时间观（单向时间M-time强调线性守时 vs 多向时间P-time强调人际关系与多任务并行）。
## 语用迁移与跨文化语用失误
比语音语法错误更危险的是“语用失误”：分为“语用语言失误”（套用母语字面表达）与“社交语用失误”（照搬母语社交礼仪，如隐私话题询问或面对夸奖过度自谦否定）。
## 礼貌原则与面子协商理论
各国文化普遍关注交际中的“面子”，但侧重不同：消极面子强调个人的自主权与不受他人强加打扰的自由；积极面子强调个人的社会形象得到他人认同、赞赏与归属。`,

    "机器学习": `# 《机器学习与神经网络》大学课程讲义与核心概念体系
## 监督学习、无监督学习与强化学习
监督学习利用带标签样本训练分类或回归映射；无监督学习从无标签数据中挖掘聚类结构或低维流形；强化学习通过智能体与环境交互获取延迟奖励信号优化策略。
## 损失函数与经验风险最小化
损失函数衡量模型单个预测值与真实标签的误差（回归常用均方误差MSE，分类常用交叉熵）。训练集上的平均损失称为经验风险，加入模型复杂度惩罚项后构成结构风险最小化。
## 梯度下降法与自适应优化器
参数更新沿损失函数梯度的反方向迭代进行。针对随机梯度下降震荡剧烈的问题，现代深度学习广泛采用引入一阶动量与二阶自适应学习率的Adam优化器。
## 过拟合、欠拟合与偏差-方差权衡
泛化误差可分解为偏差（拟合能力不足导致欠拟合）、方差（对训练集噪声过度敏感导致过拟合）与不可约噪声。正则化、Dropout与早停法是抑制过拟合的核心手段。
## 交叉验证与分类评估指标
通过K折交叉验证稳健评估模型泛化能力。在类别不平衡场景下，单纯准确率会失效，必须结合精确率、召回率、F1分数以及ROC曲线下面积（AUC）综合评判。
## 决策树信息增益与集成学习
决策树通过信息增益或基尼不纯度递归划分特征空间。集成学习通过Bagging并行采样降低方差（如随机森林），或通过Boosting串行拟合残差降低偏差（如XGBoost）。
## 支持向量机与核技巧
SVM旨在寻找间隔最大化的分类超平面。面对线性不可分数据，利用核技巧（如高斯RBF核）无需显式计算高维坐标即可在高维特征空间完成非线性分类。
## 反向传播与梯度消失
神经网络通过非线性激活函数叠加逼近复杂函数。反向传播算法利用链式法则自顶向下计算各层权重梯度；深层网络需借助残差连接（ResNet）与归一化克服梯度消失。
## 自注意力机制与Transformer架构
Transformer抛弃了顺序递归结构，通过查询（Query）、键（Key）、值（Value）的缩放点积自注意力机制实现长距离上下文并行建模，成为现代大语言模型的共同底座。`,

    "线性代数": `# 《线性代数》大学课程讲义与核心概念体系
## 向量空间与线性相关性
若向量组中存在某个向量可由其余向量线性表出（即存在不全为零的系数使线性组合为零向量），则称该向量组线性相关；反之若只有全零系数才能组合出零向量，则称线性无关。
## 极大线性无关组与向量组的秩
一个向量组中含向量个数最多的线性无关部分组称为极大线性无关组，其包含的向量个数即为向量组的秩，本质刻画了该向量组张成的子空间的真实几何维数。
## 矩阵乘法、初等变换与矩阵的秩
矩阵乘法本质是线性变换的复合。对矩阵施行三种初等行/列变换不改变矩阵的秩（行秩=列秩=矩阵的秩），通过高斯消元化为行阶梯形矩阵即可直接读出主元个数与秩。
## 行列式的几何意义
n阶方阵的行列式几何本质是线性变换对n维空间有向体积的缩放倍率：绝对值代表体积放大倍数，正负号代表空间定向是否翻转，行列式为0意味着空间被压缩降维（不可逆）。
## 逆矩阵与伴随矩阵充要条件
n阶方阵A可逆（非奇异）的充要条件是其行列式不为0（满秩）。可逆矩阵可将线性变换完全还原，可通过初等行变换或伴随矩阵公式求解。
## 线性方程组解的结构
齐次方程组Ax=0有非零解当且仅当系数矩阵不满秩r<n，其基础解系向量个数等于自由变量个数n-r；非齐次方程组Ax=b有解当且仅当系数矩阵与增广矩阵等秩。
## 特征值与特征向量的几何本质
若方阵A对非零向量x的作用仅仅相当于将其拉伸λ倍而不改变其所在直线方向（Ax=λx），则λ称为特征值，x称为对应的特征向量。
## 相似矩阵与矩阵相似对角化
若存在可逆矩阵P使得P⁻¹AP=B，则称A与B相似（代表同一线性变换在不同基下的矩阵表示）。n阶方阵能相似对角化的充要条件是它拥有n个线性无关的特征向量。
## 实对称矩阵正交对角化与二次型
实对称矩阵的特征值必为实数，不同特征值对应的特征向量必正交，一定存在正交矩阵Q使QᵀAQ=Λ。利用正交变换可将二次型化为标准形并通过特征值全为正判定正定矩阵。`,

    "贝叶斯定理": `# 《概率论与贝叶斯统计》大学课程讲义与核心概念体系
## 条件概率与乘法公式
在已知事件B发生的条件下事件A发生的条件概率定义为P(A|B)=P(AB)/P(B)，本质是将样本空间从全集缩减到了子集B，移项即得概率乘法公式。
## 事件独立性与互斥辨析
若P(AB)=P(A)P(B)，则事件A与B相互独立（一方发生与否不提供另一方的任何信息）。注意“独立”与“互斥（不相交）”在非零概率事件上水火不容：两正概率事件若互斥则必定不独立。
## 全概率公式（由因导果）
若完备事件组构成样本空间的一个划分，则目标结果事件A发生的总概率等于各原因发生概率乘以该原因下A发生条件概率的加权和。
## 贝叶斯定理（执果索因）
当已经观测到结果事件A发生后，反推它是由第k个原因Bk引起的后验概率，实现了从“正向因果预测”到“逆向证据溯源”的跨越。
## 先验概率、似然度与后验更新
贝叶斯推断的核心范式：后验概率正比于先验概率乘以似然函数。先验概率反映观测数据前的初始信念，似然函数衡量新证据对各假设的支持力度。
## 基础率谬误与罕见病检测
即便某医学检测准确率高达99%，若该疾病在人群中的先验发病率（基础率）极低（如万分之一），单次检测呈阳性者真正患病的后验概率依然不足1%！忽略极低的先验基础率是直觉最常犯的误区。
## 朴素贝叶斯分类器与拉普拉斯平滑
朴素贝叶斯假设各个特征在给定类别条件下相互条件独立，从而将高维联合似然拆解为各特征边缘条件概率的连乘积，并结合拉普拉斯平滑避免零概率问题。
## 最大似然估计与最大后验估计
频率学派的最大似然估计（MLE）只寻找使观测数据出现概率最大的参数值；贝叶斯学派的最大后验估计（MAP）则在似然函数中融入了参数的先验分布。`,

    "教育心理学": `# 《教育心理学》大学课程讲义与核心概念体系
## 皮亚杰认知发展阶段与图式同化顺应
个体通过“同化（将新刺激纳入已有图式）”与“顺应（改造旧图式以适应新客体）”实现认知平衡，并依次经历感知运动、前运算、具体运算（守恒概念）与形式运算四个阶段。
## 维果茨基最近发展区与支架式教学
儿童独立解决问题的实际发展水平，与在成人指导或同伴合作下能达到的潜在发展水平之间的差距称为“最近发展区（ZPD）”。教学应走在发展前面，通过“搭建支架—逐步撤架”促进内化。
## 行为主义强化理论（正负强化与惩罚）
斯金纳操作性条件作用理论：凡是能“增加”目标行为再次发生频率的都叫强化——给喜爱刺激叫“正强化”，撤销厌恶刺激（如表现好免做家务）叫“负强化”；凡是“减少”行为频率的才叫惩罚。
## 奥苏贝尔有意义接受学习与先行组织者
有意义学习的本质是将新知识与认知结构中已有的适当观念建立非人为的、实质性的联系。教师在新课前呈现的引导性高概括材料称为“先行组织者”。
## 建构主义学习观与情境认知
建构主义强调知识不是通过教师传授被动装进大脑的，而是学习者在真实社会文化情境中，借助他人协助与既有经验主动建构意义的过程。
## 韦纳成败归因理论（三维度六因素）
将人对自己成败的归因划分为能力、努力、任务难度、运气、身心状态与外界环境六因素，并归纳为内部/外部、稳定/不稳定、可控/不可控三维度。将失败归因于可控的“努力不够”最能激发后续动机。
## 班杜拉自我效能感与观察学习
自我效能感是个体对自己能否成功完成某项特定任务的主观能力判断，主要受个人直接成败经验、替代性经验（榜样观察）、言语劝说与情绪唤醒影响。
## 元认知策略与学习迁移理论
元认知是对自身认知过程的监控与调节（含计划、监控与调节策略）。学习迁移则是将一种情境中学到的原理或策略应用到新情境，取决于对深层结构共同原理的概括程度。`,

    "宏观经济学": `# 《宏观经济学》大学课程讲义与核心概念体系
## 国内生产总值 (GDP) 核算与名义实际区分
GDP指一国或地区在一定时期内运用生产要素所生产的全部最终产品和劳务的市场价值（属地原则、只计最终产品防重复计算）。名义GDP按当年价格计算，实际GDP按基期不变价格计算以剔除通胀水分。
## 消费者物价指数、通货膨胀与失业率
CPI衡量一篮子固定消费品与服务的价格变动；失业率统计有劳动能力、有就业意愿且正在寻找工作但未找到的劳动力比例，包含摩擦性失业、结构性失业与周期性失业。
## 凯恩斯有效需求原理与乘数效应
短期内价格具有粘性，总产出由总需求决定。由于边际消费倾向（MPC）的连锁传导，一笔初始自主投资或政府支出的增加会引起国民收入成倍扩张，即“乘数效应”。
## IS-LM模型（产品与货币市场共同均衡）
IS曲线刻画产品市场投资等于储蓄时利率与国民收入的反向关系；LM曲线刻画货币市场货币需求等于货币供给时利率与国民收入的正向关系，两曲线交点决定短期均衡利率与均衡收入。
## 财政政策、挤出效应与自动稳定器
扩张性财政政策通过增加政府支出或减税刺激总需求，但会导致收入增加、货币交易需求上升从而推高利率，反过来抑制私人投资，称为“挤出效应”。
## 货币创造乘数与央行三大政策工具
商业银行在部分准备金制度下通过派生存款创造信用货币。中央银行通过公开市场业务（买卖国债）、法定存款准备金率与再贴现率三大工具调控货币供应量。
## 流动性陷阱与极端货币政策失效
当名义利率已经降到极低（接近零下限）时，人们预期利率不会再降、债券价格只会跌，因而无论央行增发多少货币都会被人们以现金形式窖藏起来，导致传统货币政策失效。
## 菲利普斯曲线（短期替代与长期垂直）
短期菲利普斯曲线表明通货膨胀率与失业率之间存在反向替代关系；但在长期中工人会形成通胀预期并要求涨薪，因此长期菲利普斯曲线是一条位于自然失业率处的垂线。`,

    "编译原理": `# 《编译原理》大学课程讲义与核心概念体系
## 词法分析与正规式有限自动机
词法分析器读取源程序字符流，依据构词规则将其切分并识别为词法记号（Token）序列。词法规则用正则表达式描述，经Thompson构造法转化为NFA，再由子集构造法确定化为DFA并最小化。
## 上下文无关文法与语法分析树
语法分析依靠上下文无关文法（CFG）刻画程序的嵌套语法结构。若同一个句子存在两棵不同的语法分析树，则称该文法具有二义性。
## 自顶向下分析与LL(1)文法
自顶向下分析从开始符号推导出输入串。为实现无回溯确定性分析，必须消除左递归并提取左公因子，构造FIRST与FOLLOW集，确保预测分析表无冲突。
## 自底向上移进-归约与LR分析族
自底向上分析核心动作是移进与归约并识别句柄。LR分析器（含SLR、LALR与规范LR）利用状态栈和向前看符号，分析能力远强于LL文法。
## 语法制导翻译与属性文法
通过在文法产生式上附加语义规则赋予结构含义，属性分为综合属性（自底向上计算）与继承属性（自顶向下传递）。
## 中间代码生成与三地址码
前端将源程序翻译为独立于硬件的中间表示（IR），包括抽象语法树（AST）、三地址码与静态单赋值形式（SSA）。
## 符号表与运行时栈帧分配
符号表记录标识符作用域与偏移；运行时内存含静态区、栈区（存放活动记录支撑函数递归）与堆区（动态分配与垃圾回收）。
## 基本块、控制流图与数据流优化
将中间代码切分为基本块构成控制流图（CFG），结合活跃变量分析实施公共子表达式消除、常量折叠与循环不变外提。
## 目标代码生成与图着色寄存器分配
后端负责指令选择、流水线指令调度与利用图着色算法进行物理寄存器分配以最小化内存溢出。`,

    "古代汉语": `# 《古代汉语与训诂学》大学课程讲义与核心概念体系
## 六书理论（象形、指事、会意、形声、转注、假借）
许慎《说文解字》归纳造字与用字六法：象形描摹物象，指事标示抽象位置，会意合体表意，形声由意符与声符拼合；转注与假借重在用字延伸。
## 古今字、异体字与繁简字辨析
古今字是为分担多义而先后产生的历时关系（如莫与暮）；异体字是音义同而形不同的共时关系；繁简字是一对多合并（如後与后、發与髮）易致误读。
## 词的本义、引申义与通假假借义
本义是与字形吻合的最早词义；推演派生出的叫引申义（连锁式与辐射式）；毫无意义联系纯粹借音表义的叫通假与假借。
## 古今词义演变（扩大、缩小与转移）
古今词义范围发生扩大（江河由专名变通名）、缩小（臭由气味缩为恶臭）与词义转移（涕由眼泪转为鼻涕）及褒贬变化。
## 词类活用（使动用法与意动用法）
使动用法是主语客观致使宾语产生该动作或性质；意动用法则是主语主观认为或把宾语当作某种事物。
## 古汉语三大宾语前置句式
疑问代词作宾语前置（吾谁欺）、否定句代词宾语前置（不己知）以及用“之/是”复指提宾（唯利是图）。
## 古无轻唇音与上古阴阳对转
钱大昕证明上古无轻唇音f（多读双唇音b/p）；阴声韵、阳声韵与入声韵之间存在系统的语音交替（阴阳对转）。
## 训诂三法（形训、声训与义训）
形训据字形探本义；声训（因声求义）突破字形束缚探求语源与通假；义训采用同义替换与随文释义。`,

    "传播学": `# 《传播学概论》大学课程讲义与核心概念体系
## 拉斯韦尔5W模式与香农-韦弗模式
5W模式划分控制、内容、媒介、受众与效果五大领域；香农-韦弗数学模式首次引入“噪音”概念刻画信息传输失真。
## 把关人理论与算法分发演进
卢因提出信息流经关口由把关人筛选加工；社交媒体时代由传统编辑把关演变为算法推荐把关与社交二度把关。
## 两级传播与意见领袖
大众媒介信息往往先流向接触频繁的意见领袖，再由意见领袖通过人际网络影响普通受众，推翻了早期魔弹论。
## 使用与满足理论
从受众主动性出发考察“人们拿媒介做什么”：受众基于信息、娱乐、认同与社交需求主动选择媒介获得满足。
## 议程设置功能假说
大众传媒虽不能决定人们“怎么想”，却能通过议题显著度有效决定人们“想什么（对象议程）”及“从哪些属性去想”。
## 沉默的螺旋理论
个体因害怕社会孤立而感知周围意见气候：属优势意见则积极发声，属少数派则保持沉默，造成一方螺旋式下沉。
## 涵化理论与知沟假说
涵化理论揭示重度受众将媒介象征性现实误认为客观现实；知沟假说指出信息增多反而拉大高低社经地位群体的知识差距。
## 霍尔编码解码与媒介即讯息
霍尔提出主导、协商与对抗三种受众解码立场；麦克卢汉提出“媒介即讯息”，强调新媒介技术形态本身重塑人类感知与社会结构。`,

    "微观经济学": `# 《微观经济学》大学课程讲义与核心概念体系
## 需求供给曲线与市场均衡
需求与供给交点决定均衡价格；严格区分沿着曲线移动的“需求量变动”与整条曲线平移的“需求变动”。
## 需求价格弹性与总收益
必需品缺乏弹性（E<1）涨价增收；替代品多或奢侈品富有弹性（E>1）降价薄利多销增收。
## 边际效用递减与消费者剩余
连续消费同一商品边际效用递减；消费者愿付最高总价与实际支付总价之差构成消费者剩余。
## 无差异曲线、预算线与消费者均衡
消费者效用最大化均衡位于预算线与无差异曲线切点（边际替代率MRS等于商品价格之比）。
## 替代效应、收入效应与吉芬品
价格变动总效应分解为替代效应与收入效应；若劣等品的负向收入效应超过替代效应则形成违反需求定理的吉芬品。
## 边际报酬递减与短期成本U型曲线
短期可变要素超过界限后边际产量递减，决定边际成本MC呈U型并穿过AVC与AC的最低点。
## 完全竞争利润最大化与停产点
利润最大化通用条件为MR=MC；短期价格若跌破平均可变成本AVC最低点，厂商必须立即停产止损。
## 垄断价格歧视、纳什均衡与市场失灵
垄断造成无谓损失；囚徒困境揭示个体理性导致集体非理性；垄断、外部性、公共物品与信息不对称（逆向选择/道德风险）构成四大市场失灵。`,

    "民法学": `# 《民法学总论与核心制度》大学课程讲义与核心概念体系
## 民法基本原则（意思自治、诚信与公序良俗）
自愿原则（意思自治）为私法灵魂，诚实信用为帝王条款，公序良俗划定私权行使底线边界。
## 民事权利能力与民事行为能力三分法
自然人权利能力始于出生终于死亡；行为能力按8周岁与18周岁及精神状况划分为无行为能力、限制行为能力与完全行为能力。
## 民事法律行为效力瑕疵（无效、可撤销与效力待定）
违背公序良俗或恶意串通自始无效；重大误解、欺诈、胁迫或显失公平属可撤销；无权代理或限制行为能力人超越能力属效力待定。
## 表见代理构成要件与交易安全
无权代理人具有权利外观且相对人善意无过失时构成表见代理，由被代理人承担有效代理后果以保护交易信赖。
## 诉讼时效与除斥期间辨析
普通诉讼时效三年可中止中断，届满产生抗辩权；撤销权等形成权适用不变的除斥期间，届满权利实体直接消灭。
## 物权公示公信原则与善意取得
不动产登记生效、动产交付生效；无处分权人转让财产时，受让人善意、价格合理且完成公示即依法取得物权（遗失物除外）。
## 抵押权、质权与留置权顺位
抵押不转移占有，质权转移占有，留置权为合法占有动产的法定担保物权；同一动产上留置权优先于抵押权与质权。
## 合同抗辩权、违约严格责任与侵权归责
双务合同含同时履行、先履行与不安抗辩权；违约以严格责任为原则；侵权涵盖过错责任、过错推定与无过错责任三元归责。`
  };

  function cleanConceptLabel(raw) {
    if (!raw) return "";
    let s = String(raw).trim();
    s = s.replace(/[（(][^）)]{5,}[）)]/g, "");
    s = s.replace(/[（(][^）)]*(?:英语|英文|缩写|简称|音标|读音|又译|即|如)[^）)]*[）)]/g, "");
    s = s.replace(/[（(][^）)]*$/g, "");
    s = s.replace(/^[^（(]*[）)]/g, "");
    s = s.replace(/^(?:#+|\d+[\.\、\s]+|[一二三四五六七八九十]+[\.\、\s]+|[•·\-—_]+\s*)/, "");
    s = s.replace(/\s+/g, " ");
    s = s.replace(/^[ ：:，,。；;“”"'「」『』《》【】\[\]]+|[ ：:，,。；;“”"'「」『』《》【】\[\]]+$/g, "");
    return s.trim();
  }

  function isValidConceptLabel(label) {
    if (!label || label.length < 2 || label.length > 16) return false;
    if (INVALID_NODE_LABELS.has(label)) return false;
    if (BAD_LABEL_PREFIXES.some((p) => label.startsWith(p))) return false;
    if (["的", "了", "着", "过", "是", "为", "有", "中", "等", "来", "去"].some((s) => label.endsWith(s))) return false;
    if (/(?:来|去|以|所).+的/.test(label)) return false;
    if (!/[\u4e00-\u9fa5A-Za-z]/.test(label)) return false;
    return true;
  }

  function extractCleanKeywords(desc, mainLabel) {
    const kws = [];
    const quoteMatches = desc.match(/[“「『]([^”」』]{2,7})[”」』]/g) || [];
    quoteMatches.forEach((m) => {
      const qClean = m.slice(1, -1).replace(/^(?:如|即|或|且|与|和|所谓)/, "").trim();
      if (qClean.length >= 2 && qClean.length <= 7 && qClean !== mainLabel && !kws.includes(qClean)) {
        if (!/[，。；：、！？]/.test(qClean)) kws.push(qClean);
      }
    });

    const tokens = desc.split(
      /[，,。、；;：:\s（）()“”"「」『』《》\[\]]+|(?:是指|指的是|定义为|称为|分为|包括|包含|或者|以及|通过|利用|采用|具有|可以|能够|必须|如果|因此|其中|例如|比如|如|且|或|与|和|及|的|了|在|对|把|被|将|由|从|以|而|但|则|即)/
    );
    const stopTokens = new Set([
      "一个", "一种", "一些", "这个", "这种", "这些", "同一", "不同",
      "主要", "基本", "核心", "重要", "一般", "通常", "往往", "可能",
      "过程", "结果", "情况", "方面", "问题", "关系", "作用", "功能"
    ]);
    for (const rawTok of tokens) {
      const t = (rawTok || "").trim();
      if (
        t.length >= 2 &&
        t.length <= 6 &&
        t !== mainLabel &&
        !kws.includes(t) &&
        !stopTokens.has(t) &&
        !INVALID_NODE_LABELS.has(t) &&
        isValidConceptLabel(t)
      ) {
        kws.push(t);
      }
      if (kws.length >= 5) break;
    }
    if (kws.length === 0) kws.push(mainLabel);
    return kws.slice(0, 5);
  }

  function stableHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function classifyNodeCategory(label, desc, idx, total) {
    if (/与|和|vs|VS|辨析|对比|区分|异同/.test(label)) return "confusable";
    if (/基本原则|定义|总论|本质|公理|基础|要素|属性|分类/.test(label) || idx === 0) return "prerequisite";
    if (/应用|诊断|恢复|优化|失灵|演进|实践|校勘|案例|综合|策略|救济|分配/.test(label) || idx >= total - 2) return "application";
    if (/误区|陷阱|谬误|反例|瑕疵|冲突|死锁|异常/.test(label)) return "confusable";
    return "core";
  }

  function extractAuthenticPitfall(label, desc, kws) {
    const sentences = String(desc || "")
      .split(/[。！？\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12);

    for (const s of sentences) {
      if (/注意|但|然而|并非|不等于|而非|不能|不可|切勿|必须|充要条件|水火不容|反之|除外|失效|否则/.test(s)) {
        return s + "。";
      }
    }
    for (const s of sentences) {
      if (s.includes("；") && s.length >= 18 && s.length <= 115) {
        return s + "。";
      }
    }
    const kw1 = kws[0] || label;
    const kw2 = kws[1] || "适用条件";
    const h = stableHash(label + desc.slice(0, 20));
    const fallbacks = [
      `理解「${label}」时，需重点厘清『${kw1}』成立的边界条件，不能脱离『${kw2}』单独套用结论。`,
      `判断「${label}」的关键在于区分表面定义与底层机制（特别是『${kw1}』与『${kw2}』的联动关系）。`,
      `切勿将「${label}」简单等同于字面直觉，分析具体问题时应先核验『${kw1}』是否满足。`,
      `掌握「${label}」的难点在于说清『${kw1}』是如何推导出『${kw2}』的，中间因果环节不可跳步。`
    ];
    return fallbacks[h % fallbacks.length];
  }

  function craftBespokeFeynmanQuestion(courseTitle, nodeIdx, label, desc, kws, upstreamLabel) {
    const cleanLbl = label.replace(/[（(][^）)]*[）)]/g, "").trim();
    const distinctKws = kws.filter((k) => k !== cleanLbl && k.length >= 2);
    const kw1 = distinctKws[0] || cleanLbl;
    const kw2 = distinctKws[1] || "底层机制";
    const seed = stableHash(`${courseTitle}::${label}::${nodeIdx}`);
    const shortCourse = String(courseTitle || "").replace(/[《》]|·.*|与.*/g, "").trim().slice(0, 8) || "这门课";

    const mGoal = desc.match(/(?:为了|旨在|用以|专门用来|为消除|为减少|为防止|为解决)([^，,。；;]{4,24})/);
    if (mGoal && seed % 3 !== 0) {
      const goalTxt = mGoal[0].trim();
      const goalTemplates = [
        `讲义里提到「${cleanLbl}」主要是${goalTxt}——如果不引入它，用最原始的笨办法硬做会发生什么具体问题？`,
        `为什么「${cleanLbl}」能够做到${goalTxt}？里面的『${kw1}』在这个过程中到底起到了什么决定性作用？`,
        `要实现“${goalTxt}”这个目标，为什么非得设计出「${cleanLbl}」不可？你能拿个通俗例子给我讲透吗？`
      ];
      return goalTemplates[seed % goalTemplates.length];
    }

    const mCond = desc.match(/(?:若|如果|只有|当且仅当)([^，,。；;]{4,22}?)(?:时|，|,)(?:则|才|就|即)([^，,。；;]{4,22})/);
    if (mCond) {
      const condPart = mCond[1].trim();
      const resPart = mCond[2].trim();
      const condTemplates = [
        `为什么只有在“${condPart}”的前提下，才会得出“${resPart}”？如果这个前提条件不成立，结果会怎样？`,
        `关于「${cleanLbl}」，讲义说一旦“${condPart}”就会“${resPart}”——你能举个具体例子帮我把这个推导串起来吗？`
      ];
      return condTemplates[seed % condTemplates.length];
    }

    const pairCand = cleanLbl.replace(/(?:区分|辨析|对比|异同|关系|比较)$/, "").trim();
    const mPair = pairCand.match(/^(.{2,9}?)(?:与|和|及|vs|VS)(.{2,9})$/);
    if (mPair) {
      const a = mPair[1].trim();
      const b = mPair[2].trim();
      const pairTemplates = [
        `「${a}」和「${b}」放在一起时特别容易混——如果遇到具体案例，你靠什么最核心的标尺一眼把它们区分开？`,
        `有人说「${a}」和「${b}」只是同一个问题的正反两面，你认同吗？试着结合『${kw1}』给我讲讲它俩的真正边界。`,
        `如果给完全没学过《${shortCourse}》的朋友科普「${a}」和「${b}」，你会打什么生活比方让他一下子记住两者的差别？`,
        `在什么具体情境下该用「${a}」，什么情境下又必须看「${b}」？要是把两者张冠李戴会闹出什么错误？`,
        `为什么《${shortCourse}》非要把「${a}」与「${b}」放在一块儿讲？它们之间到底是怎么互相参照或互相制约的？`
      ];
      return pairTemplates[seed % pairTemplates.length];
    }

    const mBut = desc.match(/(?:但|然而|并非|而不是|不同于|不等于)([^。；！？]{6,28})/);
    if (mBut) {
      const butClause = mBut[0].trim();
      const butTemplates = [
        `讲义里专门提醒了一句“${butClause}”——为什么初学者特别容易在这里踩坑？你能用大白话给我拆解一下吗？`,
        `理解「${cleanLbl}」时，为什么“${butClause}”这一点这么关键？能举个反例说明吗？`
      ];
      return butTemplates[seed % butTemplates.length];
    }

    const naturalPool = [
      `如果合上书，只用你自己的大白话加一个身边的例子，你会怎么向我介绍「${cleanLbl}」最核心的机制？`,
      `看「${cleanLbl}」的定义好像每个字都认识，但里面的『${kw1}』和『${kw2}』到底是怎么配合起作用的？`,
      `为什么在《${shortCourse}》里，「${cleanLbl}」是一个绕不开的核心概念？它最初是为了解决什么实际痛点而产生的？`,
      `我平时老是死背「${cleanLbl}」的条文，一遇到活题就卡壳——你觉得只要想通哪一层逻辑（比如『${kw1}』），这个概念就彻底通透了？`,
      `假如我现在对「${cleanLbl}」一无所知，你能别甩专业术语，先拿一个通俗场景带我入门，再告诉我『${kw1}』指什么吗？`,
      upstreamLabel
        ? `在搞懂了「${upstreamLabel}」之后，为什么顺理成章就会引出「${cleanLbl}」？你能帮我把这两步之间的桥梁搭起来吗？`
        : `作为《${shortCourse}》的底层基石，「${cleanLbl}」里的『${kw1}』是怎么支撑起后续整套知识框架的？`,
      `在运用「${cleanLbl}」分析具体问题时，最容易忽略的隐含前提是什么？围绕『${kw1}』有哪些必须留心的边界？`,
      `如果让你当考官考别人对「${cleanLbl}」是不是真懂（而不是背书），你会抓住『${kw1}』里的哪个细节来追问？你先给我示范讲一遍吧！`
    ];
    return naturalPool[seed % naturalPool.length];
  }

  function deriveSpecificEdgeLabel(srcNode, tgtNode, relation) {
    const srcLbl = srcNode.label.replace(/[（(][^）)]*[）)]/g, "").trim();
    const tgtLbl = tgtNode.label.replace(/[（(][^）)]*[）)]/g, "").trim();
    const tgtSum = tgtNode.summary || "";
    const h = stableHash(`${srcLbl}->${tgtLbl}`);

    if (relation === "confused_with") {
      const confLabels = ["易混概念辨析", "边界对比", "对称机制对照", "适用场景区分"];
      return confLabels[h % confLabels.length];
    }
    if (/消除|克服|解决|防止|避免|推翻|弥补/.test(tgtSum)) {
      const fixLabels = ["突破局限", "问题消解", "批判与演进", "防错机制"];
      return fixLabels[h % fixLabels.length];
    }
    if (/优化|加速|高效|改进|精简/.test(tgtSum) || tgtLbl.includes("优化")) return "效能优化";
    if (/推广|扩展|衍生|演化|发展/.test(tgtSum)) return "理论拓展";
    if (tgtNode.category === "application" || /诊断|恢复|救济|失灵|应用|实践|分配/.test(tgtLbl)) {
      const appLabels = ["综合落地", "实践应用", "机制协同", "规则适用"];
      return appLabels[h % appLabels.length];
    }
    if (srcNode.category === "prerequisite") {
      const baseLabels = ["理论基石", "概念前提", "底层支撑", "总纲统领"];
      return baseLabels[h % baseLabels.length];
    }
    if (relation === "part_of") {
      const partLabels = ["核心构件", "体系分支", "关键环节", "子模块"];
      return partLabels[h % partLabels.length];
    }
    const progLabels = ["机制递进", "逻辑推演", "条件支撑", "深化演进", "结构承接"];
    return progLabels[h % progLabels.length];
  }

  function inferSemanticEdges(nodes, courseTitle) {
    const nTotal = nodes.length;
    if (nTotal <= 1) return [];

    const edges = [];
    const usedPairs = new Set();

    function addEdge(srcIdx, tgtIdx, rel) {
      if (srcIdx === tgtIdx || srcIdx < 0 || tgtIdx < 0 || srcIdx >= nTotal || tgtIdx >= nTotal) return false;
      const sId = nodes[srcIdx].id;
      const tId = nodes[tgtIdx].id;
      const pair = sId < tId ? `${sId}--${tId}` : `${tId}--${sId}`;
      if (usedPairs.has(pair)) return false;
      usedPairs.add(pair);
      edges.push({
        id: `e${edges.length + 1}`,
        source: sId,
        target: tId,
        relation: rel,
        label: deriveSpecificEdgeLabel(nodes[srcIdx], nodes[tgtIdx], rel)
      });
      return true;
    }

    const nodeTerms = nodes.map((nd) => {
      const cleanL = nd.label.replace(/[（(][^）)]*[）)]/g, "").trim();
      const set = new Set(nd.keywords || []);
      set.add(cleanL);
      cleanL.split(/[与和及、·\s]+/).forEach((seg) => {
        if (seg.length >= 2) set.add(seg);
      });
      if (cleanL.length >= 4) {
        set.add(cleanL.slice(0, 2));
        set.add(cleanL.slice(-2));
      }
      return set;
    });

    function calcAffinity(i, j) {
      const srcNd = nodes[i];
      const tgtNd = nodes[j];
      const srcClean = srcNd.label.replace(/[（(][^）)]*[）)]/g, "").trim();
      const tgtText = `${tgtNd.label} ${tgtNd.summary || ""}`;
      let score = 0;

      if (srcClean.length >= 2 && tgtText.includes(srcClean)) score += 5.5;
      srcClean.split(/[与和及、\s]+/).forEach((subW) => {
        if (subW.length >= 2 && (tgtNd.summary || "").includes(subW)) score += 2.6;
      });

      let overlap = 0;
      nodeTerms[i].forEach((t) => {
        if (nodeTerms[j].has(t)) overlap += 1;
      });
      score += overlap * 1.8;

      const roleRank = { prerequisite: 0, core: 1, confusable: 1, application: 2 };
      if ((roleRank[srcNd.category] ?? 1) < (roleRank[tgtNd.category] ?? 1)) score += 1.5;
      return score;
    }

    const topoSeed = stableHash(courseTitle || nodes[0].label);
    const maxAllowedDepth = nTotal <= 9 ? 3 : 4;
    const depths = new Array(nTotal).fill(0);
    const outDegree = new Array(nTotal).fill(0);

    for (let j = 1; j < nTotal; j++) {
      const idealDepth = Math.min(maxAllowedDepth, Math.max(1, Math.round((j / Math.max(1, nTotal - 1)) * maxAllowedDepth)));
      const cands = [];

      for (let i = 0; i < j; i++) {
        if (depths[i] >= maxAllowedDepth) continue;
        const aff = calcAffinity(i, j);
        const depthDiffPenalty = Math.abs(depths[i] + 1 - idealDepth) * 1.9;
        const fanoutPenalty = Math.max(0, outDegree[i] - (2 + ((topoSeed + i) % 2))) * 1.8;
        const jitter = (stableHash(`${courseTitle}:${i}->${j}`) % 100) / 140.0;
        cands.push([aff - depthDiffPenalty - fanoutPenalty + jitter, i]);
      }

      if (cands.length === 0) cands.push([0, 0]);
      cands.sort((a, b) => b[0] - a[0]);

      const bestP = cands[0][1];
      const relType = (j + topoSeed) % 4 === 0 ? "part_of" : "prerequisite";
      if (addEdge(bestP, j, relType)) {
        outDegree[bestP] += 1;
        depths[j] = depths[bestP] + 1;
      }

      if (cands.length >= 2) {
        const [secScore, secP] = cands[1];
        const isSynth = nodes[j].category === "application" || j >= nTotal - 2;
        if (depths[secP] < depths[j] && (secScore >= 3.2 || (isSynth && j >= 5))) {
          if (addEdge(secP, j, "prerequisite")) outDegree[secP] += 1;
        }
      }
    }

    const confCands = [];
    for (let i = 1; i < nTotal; i++) {
      for (let j = i + 1; j < nTotal; j++) {
        if (Math.abs(depths[i] - depths[j]) > 1) continue;
        let cScore = 0;
        if (nodes[i].category === "confusable" || nodes[j].category === "confusable") cScore += 2.2;
        nodeTerms[i].forEach((t) => {
          if (nodeTerms[j].has(t)) cScore += 2.0;
        });
        if (cScore >= 2.2) confCands.push([cScore, i, j]);
      }
    }
    confCands.sort((a, b) => b[0] - a[0]);
    const maxConf = 1 + (topoSeed % 3);
    let addedConf = 0;
    for (const [, ci, cj] of confCands) {
      if (addedConf >= maxConf) break;
      if (addEdge(ci, cj, "confused_with")) addedConf += 1;
    }

    for (let i = 1; i < nTotal - 2; i++) {
      if (outDegree[i] === 0 && depths[i] < maxAllowedDepth) {
        let bestT = -1;
        let bestAff = -999;
        for (let t = i + 1; t < nTotal; t++) {
          if (depths[t] > depths[i]) {
            const a = calcAffinity(i, t);
            if (a > bestAff) {
              bestAff = a;
              bestT = t;
            }
          }
        }
        if (bestT !== -1 && addEdge(i, bestT, "prerequisite")) outDegree[i] += 1;
      }
    }

    return edges;
  }

  function validateAndRepairGraph(rawGraph) {
    const warnings = [];
    const title = String((rawGraph && rawGraph.title) || "课程知识图谱").trim();
    const summary = String((rawGraph && rawGraph.summary) || "基于讲义自动抽取的概念依赖图谱。").trim();
    const rawNodes = (rawGraph && Array.isArray(rawGraph.nodes)) ? rawGraph.nodes : [];
    const rawEdges = (rawGraph && Array.isArray(rawGraph.edges)) ? rawGraph.edges : [];

    const validCats = new Set(["prerequisite", "core", "confusable", "application"]);
    const validRels = new Set(["prerequisite", "part_of", "confused_with"]);
    const validMastery = new Set(["untested", "weak", "partial", "mastered"]);

    const nodes = [];
    const seenIds = new Set();

    rawNodes.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const nid = String(item.id || `n${idx + 1}`).trim();
      if (seenIds.has(nid)) {
        warnings.push(`去重节点 ${nid}`);
        return;
      }
      seenIds.add(nid);
      const label = String(item.label || nid).trim();
      let cat = String(item.category || "core").toLowerCase();
      if (!validCats.has(cat)) {
        warnings.push(`修正分类 ${cat} -> core`);
        cat = "core";
      }
      const kws = Array.isArray(item.keywords) && item.keywords.length > 0
        ? item.keywords.map((k) => String(k).trim()).filter(Boolean)
        : extractCleanKeywords(String(item.summary || label), label);

      nodes.push({
        id: nid,
        label,
        category: cat,
        summary: String(item.summary || `${label}的核心概念解析。`).trim(),
        source_quote: String(item.source_quote || "来源于讲义核心段落").trim(),
        pitfall: String(item.pitfall || `注意区分 ${label} 的适用条件与边界。`).trim(),
        feynman_opening: String(item.feynman_opening || `你能用最通俗的语言加个例子解释一下「${label}」吗？`).trim(),
        keywords: kws,
        difficulty: Math.max(1, Math.min(5, Number(item.difficulty) || 3)),
        mastery: validMastery.has(item.mastery) ? item.mastery : "untested",
        score: Number(item.score) || 0,
        demo_good_answer: item.demo_good_answer || ""
      });
    });

    const edges = [];
    const seenPairs = new Set();
    rawEdges.forEach((e) => {
      if (!e || typeof e !== "object") return;
      const src = String(e.source || "").trim();
      const tgt = String(e.target || "").trim();
      if (!seenIds.has(src) || !seenIds.has(tgt) || src === tgt) {
        warnings.push(`剔除异常边 ${src}->${tgt}`);
        return;
      }
      const pairKey = src < tgt ? `${src}--${tgt}` : `${tgt}--${src}`;
      if (seenPairs.has(pairKey)) return;
      seenPairs.add(pairKey);

      let rel = String(e.relation || "prerequisite").toLowerCase();
      if (!validRels.has(rel)) rel = "prerequisite";
      edges.push({
        id: String(e.id || `e${edges.length + 1}`),
        source: src,
        target: tgt,
        relation: rel,
        label: String(e.label || (rel === "prerequisite" ? "前置依赖" : rel === "part_of" ? "逻辑组成" : "易混辨析")).trim()
      });
    });

    const connected = new Set();
    edges.forEach((e) => {
      connected.add(e.source);
      connected.add(e.target);
    });
    if (nodes.length > 1) {
      const anchor = nodes[0].id;
      nodes.slice(1).forEach((n) => {
        if (!connected.has(n.id)) {
          warnings.push(`孤立节点自动重连: ${n.label}`);
          edges.push({
            id: `e_auto_${n.id}`,
            source: anchor,
            target: n.id,
            relation: "prerequisite",
            label: "前置依赖"
          });
        }
      });
    }

    return { graph: { title, summary, nodes, edges }, warnings };
  }

  function analyzeTopologyAndRecommend(graph) {
    const nodes = graph.nodes || [];
    const edges = graph.edges || [];
    const nodeMap = {};
    const nodeIds = [];
    nodes.forEach((n) => {
      nodeMap[n.id] = n;
      nodeIds.push(n.id);
    });

    const adj = {};
    const inDegree = {};
    const prereqMap = {};
    const confusableMap = {};
    const tempAdj = {};
    nodeIds.forEach((id) => {
      adj[id] = [];
      inDegree[id] = 0;
      prereqMap[id] = [];
      confusableMap[id] = [];
      tempAdj[id] = new Set();
    });

    let cyclesBroken = 0;
    function canReach(start, goal, visited) {
      if (start === goal) return true;
      visited.add(start);
      for (const nxt of tempAdj[start] || []) {
        if (!visited.has(nxt) && canReach(nxt, goal, visited)) return true;
      }
      return false;
    }

    edges.forEach((e) => {
      const { source: src, target: tgt, relation: rel } = e;
      if (!nodeMap[src] || !nodeMap[tgt]) return;
      if (rel === "prerequisite" || rel === "part_of") {
        if (canReach(tgt, src, new Set())) {
          cyclesBroken += 1;
          return;
        }
        if (!tempAdj[src].has(tgt)) {
          tempAdj[src].add(tgt);
          adj[src].push(tgt);
          inDegree[tgt] += 1;
          prereqMap[tgt].push(src);
        }
      } else if (rel === "confused_with") {
        confusableMap[src].push(tgt);
        confusableMap[tgt].push(src);
      }
    });

    const queue = nodeIds.filter((id) => inDegree[id] === 0);
    const layerMap = {};
    nodeIds.forEach((id) => (layerMap[id] = 0));
    const topoOrder = [];

    for (let i = 0; i < queue.length; i++) {
      const curr = queue[i];
      topoOrder.push(curr);
      adj[curr].forEach((nxt) => {
        layerMap[nxt] = Math.max(layerMap[nxt], layerMap[curr] + 1);
        inDegree[nxt] -= 1;
        if (inDegree[nxt] === 0) queue.push(nxt);
      });
    }
    nodeIds.forEach((id) => {
      if (!topoOrder.includes(id)) topoOrder.push(id);
    });

    const recommended = [];
    topoOrder.forEach((id) => {
      const node = nodeMap[id];
      if (node.mastery === "mastered") return;
      const prereqs = prereqMap[id] || [];
      if (prereqs.every((p) => nodeMap[p] && nodeMap[p].mastery === "mastered")) {
        recommended.push(id);
      }
    });

    const rank = { weak: 0, partial: 1, untested: 2, mastered: 3 };
    recommended.sort(
      (a, b) =>
        (rank[nodeMap[a].mastery] ?? 2) - (rank[nodeMap[b].mastery] ?? 2) ||
        layerMap[a] - layerMap[b]
    );

    return {
      topological_order: topoOrder,
      layers: layerMap,
      prerequisites: prereqMap,
      confusables: confusableMap,
      recommended_next: recommended.slice(0, 3),
      cycles_detected_and_broken: cyclesBroken,
      is_dag: true
    };
  }

  function buildLocalGraphFromText(text, customTitle) {
    const cleanedFull = String(text || "").replace(
      /[（(][^）)]*(?:英语|英文|缩写|简称|拉丁|日语|德语|法语|音标|又译)[^）)]*[）)]/g,
      ""
    );
    const lines = cleanedFull
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    let title = cleanConceptLabel(customTitle || "");
    if (!title) {
      const first = cleanConceptLabel(lines[0] || "大学课程讲义");
      title = first.length <= 24 ? `${first.slice(0, 20)} · 知识图谱` : "大学讲义概念依赖图谱";
    }

    const candidates = [];
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      if (ln.startsWith("# ") && i === 0) {
        i++;
        continue;
      }
      const mSec = ln.match(/^(#{2,4})\s*(.+)$/);
      if (mSec) {
        const secTitle = cleanConceptLabel(mSec[2]);
        const bodyParts = [];
        let j = i + 1;
        while (j < lines.length && !lines[j].startsWith("#")) {
          if (lines[j].length >= 12) bodyParts.push(lines[j]);
          if (bodyParts.length >= 2) break;
          j++;
        }
        const fullBody = bodyParts.join(" ").trim();
        if (fullBody && isValidConceptLabel(secTitle)) {
          candidates.push([secTitle, fullBody]);
        }
        i = j;
        continue;
      }

      const mColon = ln.match(/^(?:\d+[\.\、]\s*)?([^：:\n]{2,16})[：:]\s*(.{14,})$/);
      if (mColon) {
        const cLbl = cleanConceptLabel(mColon[1]);
        if (isValidConceptLabel(cLbl)) {
          candidates.push([cLbl, mColon[2].trim()]);
        }
      }
      i++;
    }

    if (candidates.length < 10) {
      const sentences = cleanedFull
        .split(/[。！？；\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 18 && !s.startsWith("#"));
      for (const sent of sentences) {
        if (candidates.length >= 14) break;
        const mDef = sent.match(
          /(?:所谓)?[“「『《]?([A-Za-z0-9\u4e00-\u9fa5\+]{2,12})[”」』》]?\s*(?:是指|指的是|定义为|又称为|简称为|是一种|是一类)/
        );
        if (mDef) {
          const lbl = cleanConceptLabel(mDef[1]);
          if (isValidConceptLabel(lbl)) {
            candidates.push([lbl, sent]);
            continue;
          }
        }
        const quoted = sent.match(/[「『“《]([^」』”》]{2,10})[」』”》]/);
        if (quoted) {
          const lbl = cleanConceptLabel(quoted[1]);
          if (isValidConceptLabel(lbl)) {
            candidates.push([lbl, sent]);
          }
        }
      }
    }

    const uniqueNodes = [];
    const seenLabels = new Set();
    const estTotal = Math.min(12, candidates.length);

    for (const [lbl, desc] of candidates) {
      const cleanLbl = cleanConceptLabel(lbl);
      if (!isValidConceptLabel(cleanLbl) || seenLabels.has(cleanLbl)) continue;
      seenLabels.add(cleanLbl);
      const nid = `n${uniqueNodes.length + 1}`;
      const summaryClean = desc.replace(/\s+/g, " ").trim().slice(0, 175);
      const cat = classifyNodeCategory(cleanLbl, summaryClean, uniqueNodes.length, estTotal);
      const kws = extractCleanKeywords(desc, cleanLbl);
      const prevLbl = uniqueNodes.length > 0 ? uniqueNodes[uniqueNodes.length - 1].label : "";
      const pitfall = extractAuthenticPitfall(cleanLbl, summaryClean, kws);
      const opening = craftBespokeFeynmanQuestion(title, uniqueNodes.length, cleanLbl, summaryClean, kws, prevLbl);

      uniqueNodes.push({
        id: nid,
        label: cleanLbl,
        category: cat,
        summary: summaryClean,
        source_quote: summaryClean.slice(0, 95),
        pitfall,
        feynman_opening: opening,
        keywords: kws,
        difficulty: 2 + (uniqueNodes.length % 3),
        mastery: "untested",
        score: 0
      });
      if (uniqueNodes.length >= 12) break;
    }

    if (!uniqueNodes.length) {
      const summary = String(text).trim().slice(0,175);
      uniqueNodes.push({id:"n1", label:title.slice(0,20), category:"core",
        summary, source_quote:summary.slice(0,95), pitfall:"注意区分讲义中的前提和结论。",
        feynman_opening:"你能结合一个例子讲讲这段材料的主要结论和适用条件吗？",
        keywords:extractCleanKeywords(summary,title), difficulty:2, mastery:"untested", score:0});
    }
    const edges = inferSemanticEdges(uniqueNodes, title);

    const { graph } = validateAndRepairGraph({
      title,
      summary: `共抽取 ${uniqueNodes.length} 个核心知识点与多层依赖图谱。`,
      nodes: uniqueNodes,
      edges
    });
    const topology = analyzeTopologyAndRecommend(graph);
    return { graph, topology };
  }

  function evaluateFeynmanHeuristic(node, userExplanation, roundNum, confusableNodes) {
    const explanation = String(userExplanation || "").trim();
    if (explanation.length < 8) {
      return {
        accuracy: 20,
        simplicity: 25,
        completeness: 15,
        overall_score: 20,
        mastery: "weak",
        praise: "你开始了第一次尝试！",
        blind_spot: `回答过于简短，还没有解释「${node.label || "该概念"}」的核心机制和作用。`,
        correction_card: {
          user_view: explanation || "（未提供实质解释）",
          expert_fix: `${node.summary || ""} 注意避坑：${node.pitfall || ""}`
        },
        follow_up_question: `如果用一句话加一个生活中的例子，你会怎么给我讲明白「${node.label || ""}」？`,
        engine: "browser_heuristic"
      };
    }

    const summaryText = String(node.summary || "");
    const isVerbatim = summaryText.length > 12 && (summaryText.includes(explanation) || explanation.includes(summaryText));

    const keywords = (node.keywords || []).map((k) => String(k).toLowerCase()).filter(Boolean);
    const expLower = explanation.toLowerCase();
    const matchedKw = keywords.filter((k) => expLower.includes(k));
    const missingKw = keywords.filter((k) => !expLower.includes(k));
    const kwRatio = keywords.length > 0 ? matchedKw.length / keywords.length : 0.6;

    const analogyMarkers = ["就像", "好比", "比如", "例如", "相当于", "举个例子", "打个比方", "通俗", "简单说", "可以理解成", "假如"];
    const logicMarkers = ["因为", "所以", "首先", "其次", "如果", "那么", "导致", "为了", "区别", "不同", "相反", "但是"];
    const analogyHits = analogyMarkers.filter((m) => explanation.includes(m)).length;
    const logicHits = logicMarkers.filter((m) => explanation.includes(m)).length;

    const lengthBonus = Math.min(25, Math.floor(explanation.length / 4));
    const accuracy = Math.min(98, Math.round(42 + kwRatio * 42 + Math.min(14, logicHits * 5)));
    let simplicity = Math.min(98, Math.round(45 + Math.min(30, analogyHits * 15) + Math.min(23, lengthBonus)));
    const completeness = Math.min(98, Math.round(35 + kwRatio * 38 + Math.min(15, logicHits * 5) + Math.min(10, Math.floor(lengthBonus / 2))));
    if (isVerbatim) simplicity = Math.max(35, simplicity - 30);

    const overall = Math.round(accuracy * 0.45 + simplicity * 0.3 + completeness * 0.25);
    const mastery = overall >= 85 ? "mastered" : overall >= 60 ? "partial" : "weak";

    const praiseParts = [];
    if (matchedKw.length) praiseParts.push(`准确点出了关键要素（${matchedKw.slice(0, 3).join("、")}）`);
    if (analogyHits > 0) praiseParts.push("使用了类比或举例让解释非常接地气");
    if (logicHits > 0) praiseParts.push("因果与逻辑链条清晰");
    const praise = praiseParts.length ? praiseParts.join("；") + "。" : "尝试用自己的话组织了概念解释。";

    let blindSpot = "";
    if (isVerbatim) {
      blindSpot = `你的回答几乎直接照搬了标准定义，费曼学习法要求「脱稿用大白话+例子」讲给外行听；另外别忘了：${node.pitfall || ""}`;
    } else if (missingKw.length) {
      blindSpot = `解释中还可补充关键维度：「${missingKw.slice(0, 3).join("、")}」。此外需注意：${node.pitfall || ""}`;
    } else {
      blindSpot = `核心原理已讲透！若想进一步拔高，可以思考它在极端边界下的限制：${node.pitfall || ""}`;
    }

    const confLabel = confusableNodes && confusableNodes[0] && confusableNodes[0].label;
    let followUp = "";
    if (confLabel && roundNum === 1) {
      followUp = `这样讲我就清楚多了！不过我老是把「${node.label}」和旁边的「${confLabel}」搞混，它俩最本质的区别到底在哪呀？`;
    } else if (missingKw.length) {
      followUp = `我大概懂了，但如果深究一下里面的「${missingKw[0]}」，它在这个过程里具体起什么作用呢？`;
    } else {
      followUp = `太清楚了！那如果在实际场景里遇到边界情况（比如：${node.pitfall || "前提条件不满足"}），我们该怎么应对呢？`;
    }

    return {
      accuracy,
      simplicity,
      completeness,
      overall_score: overall,
      mastery,
      praise,
      blind_spot: blindSpot,
      correction_card: {
        user_view: explanation,
        expert_fix: `【标准核对】${node.summary || ""}\n【避坑要点】${node.pitfall || ""}`
      },
      follow_up_question: followUp,
      engine: "browser_heuristic"
    };
  }

  // ================= 国内免 VPN 浏览器直连 JSONP 引擎 =================
  let jsonpSeq = 1;

  // Run external encyclopedia callbacks in an opaque origin. Third-party scripts
  // must not run in the main page, which can access local learning records.
  function jsonpCall(url, callbackParam="callback", timeoutMs=4200) {
    return new Promise(resolve=>{
      const frame=document.createElement("iframe");
      frame.hidden=true;
      frame.sandbox="allow-scripts";
      const name="fmcb"+(++jsonpSeq);
      const src=new URL(url);
      if(!["https://www.baidu.com","https://baike.baidu.com"].includes(src.origin))return resolve(null);
      src.searchParams.set(callbackParam,name);
      const done=value=>{clearTimeout(timer);window.removeEventListener("message",receive);frame.remove();resolve(value);};
      function receive(e){if(e.source===frame.contentWindow&&e.data?.name===name)done(e.data.value);}
      const timer=setTimeout(()=>done(null),timeoutMs);
      window.addEventListener("message",receive);
      frame.srcdoc='<script>window.'+name+'=value=>parent.postMessage({name:"'+name+'",value},"*")</script><script src="'+src.href.replaceAll("&","&amp;")+'"></script>';
      document.body.appendChild(frame);
    });
  }

  async function fetchBaikeCardJsonp(term, length = 1200) {
    const u = `https://baike.baidu.com/api/openapi/BaikeLemmaCardApi?scope=103&format=json&appid=379020&bk_key=${encodeURIComponent(term)}&bk_length=${length}`;
    const d = await jsonpCall(u, "callback", 4000);
    if (!d || !d.abstract) return { key: term, desc: "", abstract: "", url: "" };
    const strip = (s) => String(s || "").replace(/<[^>]+>/g, "").trim();
    const keyTxt = strip(d.key || term);
    return {
      key: keyTxt,
      desc: strip(d.desc || ""),
      abstract: strip(d.abstract || ""),
      url: d.url || `https://baike.baidu.com/item/${encodeURIComponent(keyTxt)}`
    };
  }

  async function fetchBaiduSugrecJsonp(query) {
    const u = `https://www.baidu.com/sugrec?pre=1&p=3&ie=utf-8&json=1&prod=pc&wd=${encodeURIComponent(query)}`;
    const d = await jsonpCall(u, "cb", 3200);
    if (!d || !Array.isArray(d.g)) return [];
    return d.g.map((x) => String(x.q || "").trim()).filter(Boolean);
  }

  function isAcademicEntry(card) {
    const abs = card.abstract || "";
    const desc = card.desc || "";
    if (abs.length < 28) return false;
    if (/演员|歌手|歌曲|单曲|专辑|电视剧|电影|小说|游戏|地名|公司|企业|出版社|图书|高等院校|直属高校|汉语词语|汉语词汇|成语/.test(desc)) {
      return false;
    }
    if (/出生于|\d{4}年\d{1,2}月\d{1,2}日|演唱的歌曲|片尾曲|主演的/.test(abs.slice(0, 80))) {
      return false;
    }
    return true;
  }

  async function searchLecturesInBrowser(query) {
    const q = String(query || "").trim();
    const results = [];
    const seen = new Set();

    // 1. 优先匹配内置的 16 门高校标准课程大纲库
    Object.keys(UNIVERSITY_SYLLABUS_DB).forEach((key) => {
      if (key.includes(q) || q.includes(key) || UNIVERSITY_SYLLABUS_DB[key].includes(q)) {
        if (seen.has(key)) return;
        seen.add(key);
        results.push({
          id: `syllabus:${key}`,
          source: "syllabus",
          title: key,
          raw_key: key
        });
      }
    });

    // 2. 并发请求百度百科主词条与学科联想词
    const [rootCard, sugList] = await Promise.all([
      fetchBaikeCardJsonp(q, 1000),
      fetchBaiduSugrecJsonp(q + " ")
    ]);

    if (rootCard && rootCard.abstract && !seen.has(rootCard.key)) {
      seen.add(rootCard.key);
      results.push({
        id: `baike_course:${rootCard.key}`,
        source: "baike_course",
        title: rootCard.key,
        raw_key: rootCard.key
      });
    }

    const badWords = /答案|电子书|pdf|PDF|课后|期末|考研|哪个|就业|排名|教材|百度|下载|题库|英文|为什么|怎么学|难吗|网课|视频|\d{3,}/;
    sugList.forEach((sq) => {
      if (results.length >= 8) return;
      if (badWords.test(sq) || /[\u4e00-\u9fa5]\s+[a-z]{4,}$/.test(sq) || seen.has(sq)) return;
      seen.add(sq);
      results.push({
        id: `baike_course:${sq}`,
        source: "baike_course",
        title: sq,
        raw_key: sq
      });
    });

    return results;
  }

  function extractJsonObject(rawStr) {
    if (!rawStr) return null;
    let s = String(rawStr).trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fence) s = fence[1].trim();
    const start = s.indexOf("{");
    const end = s.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) return null;
    const candidate = s.slice(start, end + 1).replace(/,\s*([}\]])/g, "$1");
    try {
      return JSON.parse(candidate);
    } catch (_) {
      return null;
    }
  }

  async function callBrowserCloudLlm(messages, llmConfig, timeoutMs = 24000) {
    if (!llmConfig || !llmConfig.api_key || !llmConfig.base_url) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(llmConfig.base_url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${llmConfig.api_key.trim()}`
        },
        body: JSON.stringify({
          model: llmConfig.model || "glm-4-flash",
          messages,
          temperature: 0.25
        }),
        signal: controller.signal
      });
      if (!resp.ok) return null;
      const data = await resp.json();
      return (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || null;
    } catch (_) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function generateGraphInBrowser(text, title, llmConfig) {
    if (llmConfig && llmConfig.api_key) {
      const sampled = String(text || "").slice(0, 4800);
      const sys =
        "你是一个严谨的学科知识图谱架构师与费曼学习法导师。请从课程资料中抽取10到12个具体学科概念节点及真实演进关系边（严禁把中文名/外文名/简介/定义/特点/功能当节点，严禁死板双轨平行线）。只输出合法JSON：{\"title\":\"...\",\"summary\":\"...\",\"nodes\":[{\"id\":\"n1\",\"label\":\"概念名\",\"category\":\"prerequisite|core|confusable|application\",\"summary\":\"核心原理50-90字\",\"source_quote\":\"原文依据\",\"pitfall\":\"真实易错边界\",\"feynman_opening\":\"多样化好奇学弟追问，各节点句式绝不雷同\",\"keywords\":[\"词1\",\"词2\"],\"difficulty\":3}],\"edges\":[{\"id\":\"e1\",\"source\":\"n1\",\"target\":\"n2\",\"relation\":\"prerequisite|part_of|confused_with\",\"label\":\"2-6字具体学科关系如:推翻魔弹论/消除传递依赖\"}]}";
      const content = await callBrowserCloudLlm(
        [
          { role: "system", content: sys },
          { role: "user", content: `专题：${title || "自动识别"}\n\n资料：\n${sampled}` }
        ],
        llmConfig
      );
      const parsed = extractJsonObject(content);
      if (parsed && Array.isArray(parsed.nodes) && parsed.nodes.length >= 4) {
        const repaired = validateAndRepairGraph(parsed);
        const topology = analyzeTopologyAndRecommend(repaired);
        return { graph: repaired, topology };
      }
    }
    return buildLocalGraphFromText(text, title);
  }

  async function fetchAndGenerateInBrowser(source, title, llmConfig) {
    const cleanTitle = String(title || "").replace(/（[^）]*）$/, "").trim() || String(title || "").trim();
    const parts = [`# 《${cleanTitle}》大学课程讲义与核心概念体系`];

    // 1. 匹配内置标准大纲库
    for (const [key, md] of Object.entries(UNIVERSITY_SYLLABUS_DB)) {
      if (key.includes(cleanTitle) || cleanTitle.includes(key)) {
        parts.push(md);
        break;
      }
    }

    // 2. 若未命中内置大纲库，启动国内免 VPN 二跳 JSONP 并发裂变抓取
    if (parts.length === 1) {
      const [rootCard, sugList] = await Promise.all([
        fetchBaikeCardJsonp(cleanTitle, 1500),
        fetchBaiduSugrecJsonp(cleanTitle + " ")
      ]);

      const rootAbs = (rootCard && rootCard.abstract) || "";
      if (rootAbs) {
        parts.push(`## ${rootCard.key}核心原理\n${rootAbs}`);
      }

      // 提炼候选子概念
      const cands = [];
      rootAbs.split(/[。；！？\n]/).forEach((seg) => {
        if (!seg.includes("、")) return;
        seg.split("、").forEach((rawP, idx) => {
          let p = rawP.trim();
          if (idx === 0) p = p.replace(/^.*?(?:包括|涵盖|分为|涉及|研究|包含|由|如|有)/, "");
          p = p.replace(/(?:等.*|为主.*|为核心.*|三大.*|四大.*)$/, "").replace(/^[ “”"'（）()《》「」]+|[ “”"'（）()《》「」]+$/g, "");
          if (p.length >= 2 && p.length <= 10 && p !== cleanTitle && !cands.includes(p) && !INVALID_NODE_LABELS.has(p)) {
            cands.push(p);
          }
        });
      });

      const quoteMatches = rootAbs.match(/[“「『]([^”」』]{2,9})[”」』]/g) || [];
      quoteMatches.forEach((m) => {
        const q = m.slice(1, -1).trim();
        if (q !== cleanTitle && !cands.includes(q) && !INVALID_NODE_LABELS.has(q)) cands.push(q);
      });

      const badWords = /答案|电子书|pdf|PDF|课后|期末|考研|哪个|就业|排名|教材|百度|下载|题库|英文|为什么/;
      sugList.forEach((s) => {
        if (badWords.test(s)) return;
        const sub = s.replace(cleanTitle, "").trim();
        const target = sub.length >= 2 && sub.length <= 10 ? sub : s.length <= 10 ? s : "";
        if (target && target !== cleanTitle && !cands.includes(target)) cands.push(target);
      });

      // 并发拉取所有子概念的百度百科纯学术摘要
      const subCards = await Promise.all(
        cands.slice(0, 14).map((t) => fetchBaikeCardJsonp(t, 900))
      );
      const seenKeys = new Set([cleanTitle, rootCard ? rootCard.key : ""]);
      subCards.forEach((c) => {
        if (parts.length >= 13) return;
        if (!c || !c.key || seenKeys.has(c.key)) return;
        if (!isAcademicEntry(c)) return;
        seenKeys.add(c.key);
        parts.push(`## ${c.key}\n${c.abstract}`);
      });
    }

    const content = parts.join("\n\n");
    const generated = await generateGraphInBrowser(content, cleanTitle, llmConfig);
    return {
      lecture: {
        title: cleanTitle,
        source,
        source_badge: "高校学科知识库",
        content,
        word_count: content.length
      },
      data: generated
    };
  }

  function runTestSuiteInBrowser() {
    const cases=[], start=performance.now();
    function run(id,description,fn) {
      const t=performance.now();
      let ok=false;
      try { ok=!!fn(); } catch(e) { description+=" · "+e.message; }
      cases.push({id,description,duration_ms:+(performance.now()-t).toFixed(2),status:ok?"PASS":"FAIL"});
    }
    const a={id:"a",label:"热量",summary:"热量由高温物体传给低温物体。"};
    const b={id:"b",label:"热传导",summary:"热传导可以发生在固体内部。"};
    const edge={source:"a",target:"b",relation:"prerequisite"};
    const graph={nodes:[a,b],edges:[edge]};
    const E=window.FeynExam;
    run("JSON 解析","从模型回复中提取对象",()=>extractJsonObject('数据 {"title":"小测"}').title==="小测");
    run("图谱去重","丢弃自环、重复边和不存在的端点",()=>validateAndRepairGraph({...graph,
      edges:[edge,edge,{...edge,target:"x"},{...edge,target:"a"}]}).graph.edges.length===1);
    run("孤立节点","两个独立知识点建立连接",()=>validateAndRepairGraph({...graph,edges:[]}).graph.edges.length===1);
    run("有向环","发现反向依赖并中断循环",()=>analyzeTopologyAndRecommend({...graph,
      edges:[edge,{...edge,source:"b",target:"a"}]}).cycles_detected_and_broken===1);
    run("学习顺序","优先推荐前置概念",()=>analyzeTopologyAndRecommend(graph).recommended_next[0]==="a");
    run("讲义建图","从短讲义提取两个概念",()=>buildLocalGraphFromText("## 热传导\n热量从高温区域传递到低温区域。\n## 热对流\n流体运动会造成热量在空间中的传递。","热学").graph.nodes.length===2);
    run("数值核对","区分正确和错误的累计确认号",()=>["conflict","clear"].every((v,i)=>
      window.FeynCoach.numeric({label:"累计确认"},"连续收到第 100 字节，ACK="+(100+i)).kind===v));
    run("模拟考试","打乱选项后仍能定位原答案",()=>{const q=E.local(a,graph.nodes);return q.options[q.key]===a.summary;});
    run("复习间隔","答错后缩短至十分钟，连续答对后延长",()=>{
      const first=E.schedule(null,100,0);return E.schedule(first,0,0).due===600000 && E.schedule(first,100,0).due>first.due;});
    run("记忆估算","检查保留率随时间下降",()=>{const r=E.schedule(null,90,0);return E.retention(r,0)===100&&E.retention(r,r.due)===70;});
    const passed=cases.filter(c=>c.status==="PASS").length;
    return {total:cases.length,passed,failed:cases.length-passed,cases,total_duration_ms:+(performance.now()-start).toFixed(2)};
  }

  window.FeynMapEngine = {
    validateAndRepairGraph,
    analyzeTopologyAndRecommend,
    buildLocalGraphFromText,
    generateGraphInBrowser,
    evaluateFeynmanHeuristic,
    searchLecturesInBrowser,
    fetchAndGenerateInBrowser,
    runTestSuiteInBrowser
  };
})();
