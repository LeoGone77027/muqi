(function () {
  'use strict';

  const stages = [
    { title: '构思题材', hint: '确定一句话故事、目标受众、开场画面和可持续的冲突。', placeholder: '主角是谁？发生了什么反常的事？如果主角不行动，会失去什么？' },
    { title: '剧情大纲', hint: '让主角用行动推动转折，安排开端、中段反转和结局回收。', placeholder: '写下核心冲突、关键转折、高潮选择和结局。' },
    { title: '人物小传', hint: '写清人物想要什么、害怕什么，以及他们会为此付出什么。', placeholder: '主角、对手和搭档可以各写一段。通过关键选择体现人物变化。' },
    { title: '分集集纲', hint: '逐集写清开场承接、核心事件、情绪回报和下集悬念。', placeholder: '示例　 第1集《集名》｜开场：……｜事件：……｜回报：……｜悬念：……' },
    { title: '剧本正文', hint: '把集纲写成可拍的场景、动作与台词，检查本集兑现的承诺。', placeholder: '先写集名、场次、时间、地点和出场人物，再写动作与台词。' }
  ];

  const themes = [
    {
      id: 'metro',
      match: /规则|怪谈|无限流|悬疑|惊悚|推理|诡异|灵异|谜案/,
      lead: '林栖', ally: '小齐', rival: '周主任', role: '末班地铁的夜班站务员', allyRole: '每天都上末班车的乘客', rivalRole: '负责终点站清车的调度员',
      places: ['末班列车车厢', '终点站务室', '末站站台'], object: '没有站名的返程票', loss: '最后一班车的返程路线', props: ['车票存根', '调度名单', '站台照片', '车厢录像', '手写站牌', '广播录音', '交班笔记', '加停申请'],
      opening: '末班车的广播报出一个没有站牌的站名。林栖抬头，车厢屏幕上所有站点都灭了，只剩上客按钮一明一暗。',
      discovery: '她按住对讲机前一秒，广播里的求救声也响起同一声提示音',
      reveal: '多出来的一站一直是上一程乘客留给下一班车的求救坐标', final: '在广播中逐一念出失踪乘客留下的站名，引他们换乘回原始线路',
      desire: '接走被困在额外一站的乘客', flaw: '遇到危险先服从规矩', voice: '让这扇门多开十秒。', dodge: '终点到了。按流程清车。', closing: '站名灯又亮了一个。广播清楚地叫出了主角的工号。'
    },
    {
      id: 'wedding',
      match: /男性向.{0,8}(恋|偶像|情感|甜)|男频.{0,8}(恋|偶像|甜)/,
      lead: '贺行', ally: '宋迎', rival: '孟野', role: '接到初恋订单的婚礼摄影师', allyRole: '执意修改拍摄清单的委托人', rivalRole: '负责当晚统筹的婚礼策划',
      places: ['宴会厅', '放映间', '婚礼留影台'], object: '挂在空椅背上的胶卷', loss: '弄清父亲当年离开缘由的机会', props: ['拍摄清单', '底片索引', '合照', '场记表', '宾客便条', '原片字幕', '场勘笔记', '放映安排'],
      opening: '贺行把相机对准迟迟空着的新郎位。宋迎把一卷旧底片挂上椅背，示意他把镜头放低。胶卷外壳是贺行父亲常用的那款。',
      discovery: '冲洗出的底片里，宋迎当年的留言和父亲离开的日期出现在同一个画面中', reveal: '留下胶卷的人愿意说明那晚为何没有出现在约好的位置', final: '把最后一段底片交给宋迎，两人在放映前各自说完当年没敢问的问题',
      desire: '拍完婚礼，也弄懂那卷胶片为什么会回来', flaw: '习惯替对方把决定做完', voice: '你定拍什么。我先把机位留住。', dodge: '再不确认，宾客都要入场了。', closing: '底片上还有一格曝光不足。宋迎对着灯说：“这一张，是你拍的。”'
    },
    {
      id: 'ring',
      match: /情感|甜宠|恋爱|偶像|言情|爱情|女频|先婚|恋综|婚姻|感情/,
      lead: '许禾', ally: '沈乔', rival: '梁微', role: '经营个人工作室的珠宝修复师', allyRole: '保管旧设计手稿的前合伙人', rivalRole: '转交戒指的委托代理人',
      places: ['珠宝修复铺', '商场老工坊', '修复品验收台'], object: '内圈刻过旧名的戒指', loss: '弄清署名去向和保住工作室的机会', props: ['委托存根', '首饰编号册', '工作室合照', '退件单', '纪念便条', '设计旧稿', '修复日记', '署名核对单'],
      opening: '修复台的灯快熄了，梁微推来一枚戒指，请许禾磨平内圈刻字。许禾转动戒指，灯光扫过她小时候用过的名字。',
      discovery: '旧稿上同一道刻痕分成两层，下面还保留着当年两人联署的缩写', reveal: '戒指是沈乔从一份以放弃署名为条件的收购案里退回来的', final: '请委托人当面确认戒指的两层刻痕，重新写下她愿意接受的署名和合作条件',
      desire: '赢回自己对作品和生活的决定权', flaw: '宁可结束合作，也不肯把误解问出口', voice: '我要先认出这行字。', dodge: '委托人只要求把名字磨掉。', closing: '许禾把戒指转回去。旧名下还有一道字，笔画和她今天的签名一模一样。'
    },
    {
      id: 'lamp',
      match: /古风|志怪|玄幻|修仙|国风|聊斋|古装|仙侠|重生宫/,
      lead: '阿照', ally: '闻行', rival: '秦守义', role: '灯市里替人修灯的学徒', allyRole: '熟识古城水路的抄书人', rivalRole: '主持灯市封街的守灯官',
      places: ['修灯铺', '河岸灯仓', '灯市点灯台'], object: '只在雨夜发亮的灯罩', loss: '灯市和师父留下的作坊', props: ['分灯存单', '铺子名册', '沿河旧图', '缴灯册', '灯谜字条', '船工夜簿', '巡河笔记', '开街文书'],
      opening: '大雨封街。阿照把残灯倒过来晾水，灯罩里却浮出一行字。它写着师父的名字，墨迹还在往下滴。',
      discovery: '旧排班簿记载，每一盏无名灯都曾经属于一间河岸铺子', reveal: '所谓城中旧祟原是为失踪船工留下的归家引灯', final: '按旧水图把无名灯挂回原位，将河岸店铺的完整名册交给居民',
      desire: '查清师父的去向，把灯市交还给沿河商户', flaw: '把长辈交给他的旧话句句当真', voice: '灯归原处，人归原名。', dodge: '灯有来历，守灯的人也有。', closing: '灯罩内多出一行小字，笔迹和主角刚写下的案签一模一样。'
    },
    {
      id: 'power',
      match: /科幻|末日|废土|赛博|机械|未来|时间循环|太空/,
      lead: '陈砾', ally: '安宁', rival: '陆岑', role: '负责旧地铁夜间供电的值守员', allyRole: '留守地下城高层的无线电操作员', rivalRole: '负责核准用电配额的调度主管',
      places: ['地下城调度室', '停用的站台广播室', '夜行列车站台'], object: '存着一小时电力的列车清单', loss: '全楼的供电和一段无法补录的记忆', props: ['配额存根', '乘客名单', '旧城图像', '调度日志', '求援坐标', '广播音轨', '检修手记', '加发申请'],
      opening: '旧车带着一小时电力进站。陈砾刚勾完今天的配额，广播就响起他小时候才听过的童谣。控制台上的空乘客栏跳出了他的名字。',
      discovery: '一小时的供电时段和消失的广播录音一一对应', reveal: '每新增一份用电配额都由一个真实乘客抵押自己的记忆，最初的抵押人就是这班车的维修员', final: '关掉默认扣除功能，让每一位乘客自己选择要留下的记忆，并把最后一段供电留给公共区域',
      desire: '稳住社区供电，查清乘客名单为什么出现自己的名字', flaw: '习惯相信系统默认值', voice: '把自动确认关了。先听人说完。', dodge: '停一秒，整条线都得重排。', closing: '陈砾把音量调小。广播下一个名字，是他刚忘掉的那个人。'
    },
    {
      match: /萌宠|治愈|儿童|启蒙|亲子|动物|萌宝|温情|家庭/,
      lead: '小满', ally: '阿团', rival: '方姨', role: '暑假帮忙照看旧玩具店的小学生', allyRole: '每次听见铃响就去门口等人的狗', rivalRole: '负责收回店面钥匙的房东',
      places: ['社区旧玩具店', '弄堂长椅', '店门前的小广场'], object: '只在下雨时亮灯的玩具巴士', loss: '旧玩具店和社区孩子的交换角', props: ['寄存小票', '认领清单', '旧合照', '维修登记', '感谢便条', '玩具图册', '走访笔记', '社区活动单'],
      opening: '门口的关店挂牌被最后一阵雨打歪。阿团叼着一只旧巴士穿过卷帘门，巴士的前灯亮了两下。',
      discovery: '巴士底部藏着当年寄存玩具的孩子写下的认领清单', reveal: '方姨一直在替搬走的孩子收存寄回来的玩具，她等的是一个有人接手的新地方', final: '把旧玩具借阅册贴到社区活动室，在收钥匙前办一次公开认领',
      desire: '替阿团找到每天会来的人，也给玩具找一个新家', flaw: '遇到告别就把东西藏起来', voice: '雨停前，我们先把它的名字写上。', dodge: '钥匙今天收。你还有十分钟。', closing: '阿团叫了一声。小满打开巴士车门，里面有一张刚写下日期的认领卡。'
    },
    {
      match: /逆袭|复仇|商战|职场|爽剧|男频|系统流|重生/,
      lead: '余弦', ally: '白羽', rival: '蒋屿', role: '被临时换下竞标名单的制作助理', allyRole: '保存过初版文件的剪辑师', rivalRole: '准备独占项目署名的组长',
      places: ['提案会议室', '剪辑间', '项目验收会场'], object: '标着主角署名的原始交付单', loss: '竞标资格和团队的项目署名', props: ['交付存根', '署名名单', '进度截图', '删改登记', '签收便条', '备份记录', '剪辑笔记', '异议申请'],
      opening: '提案倒计时跳到十秒。余弦的工牌刷不开会议室。玻璃门内，蒋屿把她的方案翻到第一页，自己的署名正贴在原名上方。',
      discovery: '原始交付单能和早期的剪辑标记一一对应', reveal: '项目组每个人的署名都曾被同一份临时验收表覆盖', final: '在验收会上按时间线提交原始版本，恢复全组署名并公开最终交付标准',
      desire: '保住自己的方案和团队署名', flaw: '遇到争议时习惯自己留底、自己解决', voice: '签字之前，把源文件打开。', dodge: '会开完，名单就定了。', closing: '名单里还删掉了白羽。屏幕底端的最后修改人只有一个名字，正是余弦。'
    },
    {
      id: 'care',
      match: /现实|生活|社会|职场纪实/,
      lead: '唐予', ally: '唐小满', rival: '吴阿姨', role: '在公交枢纽上夜班的失物招领员', allyRole: '和父亲轮班照看家里老人的高中生', rivalRole: '负责站内排班的调度员',
      places: ['失物招领室', '枢纽休息间', '交班台'], object: '同一天签下的三张请假条', loss: '一次真正能轮到家人去办自己事情的机会', props: ['招领存根', '看诊清单', '旧车票', '换班登记', '请假便笺', '通勤记录', '排班手记', '调休单'],
      opening: '招领窗口快关了。有人递进一袋从末班车座位下捡来的纸。唐予展开第一页，女儿的名字被写了三遍，笔迹却每张都不同。',
      discovery: '三张请假条的日期分别对应三个没人来替班的下午', reveal: '唐小满没有在等同学代签，她一直在尝试把家人的时间安排写进同一张表', final: '把家人的安排同自己的休假一起写进换班表，请吴阿姨当面确认新的交班时间',
      desire: '查清女儿什么时候缺过课，并给家里排一次能执行的照护班', flaw: '总是把自己的时间先从安排里删掉', voice: '你的假条先放我这儿。今天我来写。', dodge: '你要请假，得先说哪天能换。', closing: '唐小满翻到背面。父亲名字底下写着一行字，周四晚上你有空吗？'
    },
    {
      match: /.*/,
      lead: '唐予', ally: '周晴', rival: '陈卓', role: '刚接手社区服务窗口的新人', allyRole: '长期记录社区变动的志愿者', rivalRole: '负责验收的项目主管',
      places: ['社区服务窗口', '街道档案室', '居民议事厅'], object: '印着两个不同公章的交接回执', loss: '居民的原申请记录和重开窗口的机会', props: ['交接存根', '初版名单', '旧照片', '退件登记', '手写便条', '备份记录', '走访笔记', '复核申请'],
      opening: '窗口卷帘升到一半，有人把一张回执推了进来。唐予用尺子压住它，左右两个公章写着不同的单位，却盖在同一天。',
      discovery: '回执的旧编号和最近注销的申请完全一致', reveal: '验收人员接收的版本删掉了居民提交的全部补充页', final: '公开原件和完整登记顺序，并恢复居民逐件复核的资格',
      desire: '让搁置的申请重新回到经办流程', flaw: '遇到阻力先答应私下处理', voice: '这张回执我收。你把日期也写上。', dodge: '验收已经签字了。你先把窗口关上。', closing: '卷帘外伸进一只手，又推来第二张回执。签收人一栏是主角的名字。'
    }
  ];

  const firstActions = {
    metro: '把没有站名的返程票压在对讲机下，请{ally}照自己的报站顺序再念一遍。屏幕随每个站名亮起一个数字',
    wedding: '暂时关掉婚礼直播，请{ally}一起把胶卷送进片夹。底片第一格是宴会厅的空椅子，第二格拍到了椅背上的纸条',
    ring: '关掉打磨机，把戒指卡在放大镜下。{ally}展开旧稿，用指甲顺着戒指留下的两道刻痕抄出笔画',
    lamp: '请{ally}拿来纸笔。等灯罩上的字浮完，伸手擦去一滴快落下的水。灯罩上多出一笔，名签上的墨却少了一笔',
    power: '用对讲机请{ally}重放刚才的广播。童谣归档到第三条音轨，照明表上的时间随即跳短了一分钟',
    care: '等{ally}来接班，把三张请假条先按日期排开。{ally}抽出中间那张，把纸上的一个日期换成今天'
  };

  function clean(value) {
    return String(value ?? '').trim();
  }

  function oneLine(value) {
    return clean(value).replace(/\s+/g, ' ').replace(/^[#>\s]+/, '').trim();
  }

  function clip(value, length = 110) {
    const text = oneLine(value);
    return text.length > length ? `${text.slice(0, length)}…` : text;
  }

  function clause(value) {
    return oneLine(value).replace(/[。！？；.!?;]+$/, '');
  }

  function field(text, labels) {
    for (const line of clean(text).split(/\r?\n/)) {
      const match = line.replace(/^\s*[-#>*\d.、]+\s*/, '').match(/^([^：:|｜]+)[：:|｜]\s*(.+)/);
      if (match && labels.includes(match[1].replace(/\*/g, '').trim())) return oneLine(match[2]);
    }
    return '';
  }

  function excerpt(text) {
    const line = clean(text).split(/\r?\n/).find((value) => value.trim().length >= 12 && !/^\s*#/.test(value));
    return clip(line);
  }

  function roleName(text, role, fallback) {
    const head = field(text, [role]);
    const name = head.split(/[|｜，,（(。\s]/)[0];
    return name && name.length <= 10 ? name : fallback;
  }

  function context(project) {
    const drafts = Array.from({ length: stages.length }, (_, index) => clean(project?.stages?.[index]));
    const title = oneLine(project?.title) || '未命名短剧';
    const genre = oneLine(project?.genre) || '待定题材';
    const format = oneLine(project?.format) || 'AI短剧';
    const audience = oneLine(project?.audience) || '待确定目标受众';
    const userHook = clean(project?.hook);
    const specificThemes = themes.slice(0, -1);
    const theme = (/男性向/.test(audience) && /情感|甜宠|恋爱|偶像|言情|爱情/.test(genre) && specificThemes.find((entry) => entry.id === 'wedding'))
      || (/现实|生活|纪实/.test(genre) && specificThemes.find((entry) => entry.id === 'care'))
      || specificThemes.find((entry) => entry.match.test(genre))
      || (genre === '待定题材' && specificThemes.find((entry) => entry.match.test(`${title} ${userHook}`)))
      || themes[themes.length - 1];
    const episodeInput = Math.round(Number(project?.episodeCount));
    const count = Number.isFinite(episodeInput) ? Math.max(1, Math.min(100, episodeInput || 12)) : 12;
    const lead = roleName(drafts[2], '主角', roleName(drafts[0], '主角', roleName(userHook, '主角', theme.lead)));
    const ally = roleName(drafts[2], '搭档', theme.ally);
    const rival = roleName(drafts[2], '对手', theme.rival);
    const rename = (text) => text.replaceAll(theme.lead, lead).replaceAll(theme.ally, ally).replaceAll(theme.rival, rival).replaceAll('主角的', `${lead}的`);
    const note = (labels) => field(drafts[0], labels) || field(userHook, labels);
    const draftPremise = field(drafts[0], ['一句话故事', '故事梗概', '故事']);
    const hookPremise = field(userHook, ['一句话故事', '灵感']) || oneLine(userHook);
    const setting = field(userHook, ['主场景', '主要场景']) || field(drafts[0], ['主场景', '主要场景']);
    const locations = clean(setting).split(/[、，,｜|/]/).map(clause).filter(Boolean);
    const places = locations.length ? theme.places.map((place, index) => locations[index] || locations[index - 1] || locations[0] || place) : theme.places;
    return {
      ...theme, drafts, title, genre, format, audience, count, userHook, lead, ally, rival, places,
      object: clause(note(['关键道具', '核心道具'])) || rename(theme.object),
      loss: clause(note(['失败代价', '代价'])) || theme.loss,
      opening: note(['开场画面', '开场']) || rename(theme.opening), closing: rename(theme.closing),
      firstAction: firstActions[theme.id]?.replaceAll('{ally}', ally) || `拉住赶来交接的${ally}，翻出记录上的初始编号`,
      hookPremise,
      story: draftPremise || hookPremise
        || excerpt(drafts[0]) || `${theme.role}${lead}在${theme.places[0]}发现${theme.object}，必须拉上${ally}争取一次公开交接，否则将失去${theme.loss}。`,
      objective: note(['主角目标', '核心目标']) || theme.desire,
      conflict: note(['核心冲突', '持续冲突']) || `${lead}要留下可核对的原始记录，${rival}急着按现有版本完成交接。`,
      turningPoint: field(drafts[1], ['中段反转', '中点反转', '中点', '转折点']) || theme.reveal,
      ending: field(drafts[1], ['高潮与结局', '结局', '收束']) || theme.final
    };
  }

  function productionNote(c) {
    if (/漫剧|漫画|动画|3D|动漫/.test(c.format)) return `复用${c.places[0]}的背景，锁定角色侧脸和服装。用物证特写与音效交代反转。`;
    if (/真人|写实|实拍/.test(c.format)) return `先用${c.places[0]}完成双人对手戏。用手部、背影和${c.object}的特写降低连续性压力。`;
    return `保留${c.places[0]}和${c.places[1]}两个主场景。固定角色造型、道具尺寸和进出画面方向。`;
  }

  function concept(c) {
    return [`# 《${c.title}》题材构思`, `题材与形式　${c.genre} · ${c.format}`, `目标受众　${c.audience}`,
      `一句话故事：${clause(c.hookPremise || c.story)}。`, `主角目标：${clause(c.objective)}。`, `核心冲突：${clause(c.conflict)}。`, `失败代价：${clause(c.loss)}。`,
      `开场画面：${clause(c.opening)}。`, `追更钩子：每次${c.lead}拿到一份新证据，都需要在按时交接和追查下一条线索之间作选择。首集兑现一次真发现，再露出更大的疑点。`,
      `关键道具：${c.object}`, `辨识度：让${c.object}贯穿故事。它先制造异常，在中段改变对人物动机的理解，最后成为公开确认的凭据。`,
      `AI 制作：${productionNote(c)}`].join('\n\n');
  }

  function outline(c) {
    return [`# 《${c.title}》剧情大纲`, `一句话故事：${clause(c.story)}。`, `核心冲突：${clause(c.conflict)}。`,
      `开端：${clause(c.opening)}。${c.lead}想先私下查明情况，却发现${c.rival}提前确认了交接时间，只剩一轮复核机会。`,
      `第一转折：${c.discovery}。${c.lead}请${c.ally}见证第一次核对，两人留下署名。交接方随后暂停${c.ally}查档的权限。`,
      `中段反转：${clause(c.turningPoint)}。这条证据也暴露了${c.lead}之前的误判。${c.lead}决定先向受影响的人解释，再寻找第二份独立记录。`,
      `高潮选择：${c.rival}愿意私下恢复${c.lead}的资格，条件是用单方签字结案。${c.lead}把确认权交给其他当事人，愿意为自己早先的判断署名。`,
      `高潮与结局：${c.lead}${clause(c.ending)}。回到首集出现的${c.object}，用一次主动交接交代人物变化。`,
      `分集安排：全剧 ${c.count} 集。每集推进一次行动，清楚呈现它的结果。后续悬念从结果中长出来，尾集回收最早提出的问题。`].join('\n\n');
  }

  function characters(c) {
    return [`# 《${c.title}》人物小传`,
      `主角｜${c.lead}｜${c.role}\n欲望：${clause(c.objective)}。\n弱点：${c.flaw}。\n行动：先独自保留${c.object}，随后邀请${c.ally}在核对记录上签名。\n人物弧光：从独自作决定，到允许同一件事有多个当事人共同确认。\n代表台词：“${c.voice}”`,
      `搭档｜${c.ally}｜${c.allyRole}\n欲望：保住手里那份原始记录，也保住使用它的资格。\n矛盾：协助${c.lead}会暴露自己保留记录的决定。\n行动：先交出原件的一部分，等${c.lead}承担错误后，再带当事人出面。`,
      `对手｜${c.rival}｜${c.rivalRole}\n欲望：按原定时间完成交接。\n底线：责任可以自己承担，但对方要在同一份完整记录上签字。\n行动：先给两人一次私下复核机会，到公开环节再提出自己的条件。\n代表台词：“${c.dodge}”`,
      `关系变化：初期${c.lead}借${c.ally}查证，中段两人因是否公开证据发生分歧。高潮里，${c.rival}必须在保住交接成果与接受复核之间作选择。`,
      `造型参考：每位角色固定两处可复现的外观特征。把决定前后的变化放在动作和道具用法里。`].join('\n\n');
  }

  function episode(c, number) {
    const final = number === c.count;
    const first = number === 1;
    if (first && final) return {
      title: '交接之前', start: c.opening, action: `${c.lead}${c.firstAction}。${clause(c.discovery)}。`,
      reward: `${c.lead}${clause(c.ending)}。`, tag: `${c.lead}把第一次交接留下的错页钉在新记录背面。`, final
    };
    if (first) return {
      title: '原件还在', start: c.opening, action: `${c.lead}${c.firstAction}。`,
      reward: `${clause(c.discovery)}。`, tag: c.closing, final
    };
    if (final) return {
      title: '我们一起签', start: `${c.rival}把完整记录翻到签字页，复核时间只剩最后一分钟。`,
      action: `${c.lead}当面承担自己最早的误判，说出全部当事人的名字。`, reward: `${c.lead}${clause(c.ending)}。`,
      tag: `${c.lead}把${c.object}留给下一位来复核的人。`, final
    };
    if (number === Math.ceil(c.count / 2) && c.count > 3) return {
      title: '保留的半页', start: `${c.ally}翻开旧记录，递给${c.lead}一直压在背面的那一页。`,
      action: `${clause(c.turningPoint)}。`, reward: `${c.lead}主动撤回此前的书面判断，争取到其他当事人复核的机会。`,
      tag: `记录上的第二个签名还空着，${c.rival}走到桌边说：“那一栏一直归我。”`, final
    };

    const sequence = number - 2;
    const phase = number / c.count;
    const items = c.props;
    const moments = ['重新核对', '追问签名', '留下存根', '当面对证', '追回漏页', '补上来源', '通知当事人', '争取复核'];
    const index = sequence % items.length;
    const group = Math.floor(sequence / items.length);
    const names = ['第一份', '补录的', '被退回的', '封存的', '后来找到的', '复印的', '撤回的', '匿名提交的', '作废的', '重新登记的', '漏写日期的', '等待复核的', '留在原地的'];
    const evidence = `${names[group]}${items[index]}`;
    const breaks = [
      `核对${evidence}时，${c.lead}发现编号重复，拿着存根请${c.ally}对照原件`,
      `${c.ally}把${evidence}交给${c.lead}，两人决定请登记人回来说明来历`,
      `${c.lead}当着${c.rival}的面将${evidence}一式两份，逐页盖上当日日期`,
      `${c.rival}问谁能确认${evidence}，${c.lead}把自己最先写错的那一栏一起交出`,
      `围绕${evidence}的解释出现两种版本，${c.lead}把空着的签名栏交还给当事人`,
      `${c.ally}沿着${evidence}的手写页码找到来源，${c.lead}当面提出重开核对`,
      `${c.lead}在${c.rival}宣布结案前送出一份${evidence}，请当事人选择是否签收`,
      `有人按${evidence}补交了说明，${c.lead}争取把申请带进最终复核`];
    const rewards = [
      '成功把早先遗漏的编号补进登记表', '见到第一位愿意公开说明的签收人', '保住了两份可以分别核对的记录', '把原本指向搭档的责任重新核清',
      '等来一位当事人亲自签字', '获得重查一个来源的机会', '让沉默的人获得一次开口机会', '为当事人争取到公开复核的席位'];
    const tags = [
      '登记人拿出的纸上多了一道划线，正好落在同一个编号上。', '来人认出纸，却说这份纸从没在这里签过。', '备份签完，最后一页仍多出一个未告知的签收人。',
      `拿到副本的人回头问${c.lead}：“你还记得自己最早签下的是哪一版吗？”`, '当事人签完字，另外一位签字人敲门，手里拿着同一天的原件。',
      `旧记录的最后一个来源登记竟由${c.rival}本人签收。`, '签收人说愿意来现场，只要求先在场等一个人。', '席位安排已确认，名单上最后一位却被改成了交接方。'];
    const stageStart = phase <= 0.36
      ? `${c.lead}带着${evidence}去找第一轮交接的经办人。`
      : `${c.rival}把${evidence}放回桌上，要求当场确认它可以进入复核。`;
    return { title: `${moments[index]}${group ? `·${items[index]}${group + 1}` : ''}`, start: stageStart,
      action: `${breaks[index]}。`, reward: `${c.lead}${rewards[index]}。`, tag: tags[index], final };
  }

  function episodeOutline(c) {
    return [`# 《${c.title}》分集集纲`, `全剧 ${c.count} 集\n主线：${clause(c.conflict)}。`, ...Array.from({ length: c.count }, (_, index) => {
      const entry = episode(c, index + 1);
      return `第${index + 1}集《${entry.title}》｜开场：${entry.start}｜事件：${entry.action}｜回报：${entry.reward}｜${entry.final ? '收束' : '悬念'}：${entry.tag}`;
    })].join('\n\n');
  }

  function editedEpisode(c, number) {
    const standard = episode(c, number);
    const chapter = new RegExp(`^\\s*(?:[-#*]+\\s*)?(?:【\\s*)?第\\s*0*${number}\\s*集`);
    const lines = c.drafts[3].split(/\r?\n/);
    const start = lines.findIndex((line) => chapter.test(line));
    if (start < 0) return standard;
    let end = start + 1;
    while (end < lines.length && !/^\s*(?:[-#*]+\s*)?(?:【\s*)?第\s*\d+\s*集/.test(lines[end])) end += 1;
    const [head, ...rest] = lines.slice(start, end).join('\n').split(/[|｜\n]/g);
    const blocks = rest.join('\n');
    const title = head.match(/《([^》]+)》/)?.[1] || oneLine(head.replace(chapter, '').replace(/^[：:、】\s]+/, ''));
    return {
      ...standard, title: title || standard.title,
      start: field(blocks, ['开场', '承接', '开局']) || standard.start,
      action: field(blocks, ['核心事件', '事件', '冲突', '剧情']) || excerpt(blocks) || standard.action,
      reward: field(blocks, ['回报', '爽点', '情绪回报', '结果']) || standard.reward,
      tag: field(blocks, ['悬念', '钩子', '结尾钩子', '收束', '结局']) || standard.tag
    };
  }

  function script(c, number) {
    const entry = editedEpisode(c, number);
    const isPet = c.allyRole.startsWith('每次听见铃响');
    const allyResponse = isPet ? `△ ${c.ally}用鼻尖推了一下桌腿，趴回${c.lead}鞋边。` : `${c.ally}：你确定要写自己的名字？`;
    const secondPlace = isPet ? c.places[0] : c.places[1];
    const openingCast = [c.lead, c.rival, ...(entry.start.includes(c.ally) ? [c.ally] : [])];
    const openingTime = ['metro', 'power', 'lamp', 'care'].includes(c.id) ? '夜' : '日';
    return [
      `# 《${c.title}》第 ${number} 集《${entry.title}》`,
      `## ${number}-1　内景 · ${c.places[0]} · ${openingTime}\n人物　${openingCast.join('、')}\n\n【近景】${entry.start}\n\n△ ${c.rival}把一张确认纸推到桌沿。${c.lead}没有接，先用食指按住纸角。\n\n${c.rival}：${c.dodge}\n${c.lead}：${c.voice}\n\n△ 一声催促从门外传来。${c.lead}把确认纸翻过来，露出底下没写日期的一栏。`,
      `## ${number}-2　内景 · ${secondPlace} · 稍后\n人物　${c.lead}、${c.ally}\n\n【中景】${entry.action}\n\n△ ${c.lead}停笔，沿着纸上的痕迹把它铺平。\n${allyResponse}\n${c.lead}：空着的话，来过的人又得重说一遍。\n\n△ ${c.lead}在空栏填了日期，留出位置给其他人确认。`,
      `## ${number}-3　${isPet ? '外景' : '内景'} · ${c.places[2]} · 稍后\n人物　${c.lead}、${c.rival}\n\n△ ${c.rival}伸手取纸，指尖在签名处停住。\n${c.rival}：你还要我再等？\n${c.lead}：让在场的人先看一眼。\n\n【特写】${entry.reward}\n\n【${entry.final ? '结局回收' : '结尾钩子'}】${entry.tag}\n\n（本集完）`
    ].join('\n\n');
  }

  function generate(project, stageIndex, episodeNumber = 1) {
    const c = context(project);
    const selected = Math.trunc(Number(episodeNumber));
    const number = Number.isFinite(selected) ? Math.max(1, Math.min(c.count, selected)) : 1;
    return [concept, outline, characters, episodeOutline, script][stageIndex]?.(c, number) || '';
  }

  function assess(project) {
    const c = context(project);
    const [idea, outlineText, characterText, episodes, pages] = c.drafts;
    const opening = field(idea, ['开场画面', '开场']) || field(outlineText, ['开端', '开场']);
    const episodesFound = new Set(Array.from(episodes.matchAll(/^\s*[-#\s]*第\s*(\d+)\s*集/gm), (match) => Number(match[1])));
    const numberedEpisodes = [...episodesFound].filter((number) => number > 0 && number <= c.count);
    const hooks = Array.from(episodes.matchAll(/(?:^|[|｜])\s*(?:悬念|钩子|收束)[：:]\s*([^\r\n|｜]+)/gm), (match) => clause(match[1])).filter((hook) => hook.length >= 6);
    const uniqueHooks = new Set(hooks);
    const hasScenes = /(?:^|\n)\s*(?:#*\s*[\d-]+\s*)?(?:内景|外景|场景[：:])/.test(pages);
    const hasActions = /△|\[动作\]|【(?:近景|中景|全景|特写|动作)】/.test(pages);
    const spokenLines = Array.from(pages.matchAll(/^\s*([\p{Script=Han}]{1,10})[：:]\s*([^：:\n]{2,55})$/gmu))
      .filter(([, speaker]) => !['人物', '场景', '时间', '镜头', '动作', '结尾', '悬念'].includes(speaker));
    const speakers = new Set(spokenLines.map(([, speaker]) => speaker));
    const noDialogue = /无对白|无台词|纯画面/.test(pages);
    const scriptReady = hasScenes && hasActions && pages.replace(/\s/g, '').length >= 110 && (spokenLines.length >= 2 || noDialogue);
    const firstPage = pages.split(/\r?\n/).slice(0, 12).join('\n');
    const urgency = /倒计时|只剩|关门|误点|赶不上|来不及|再晚|还剩|末班|十秒|一分钟|天亮前|停电|突然|却/.test(firstPage);
    const closingScene = /【(?:结尾钩子|结局回收)】\s*[^\n]{8,}|(?:悬念|结尾)[：:]\s*[^\n]{8,}/.test(pages);
    const visualMotif = clause(field(idea, ['关键道具', '核心道具', '视觉母题']));
    const dimensionRules = [
      { name: '开场吸引力', parts: [[5, c.userHook.length >= 10 || !!field(idea, ['一句话故事', '故事']), '已有可识别的故事设定'], [5, opening.length >= 16, '构思或大纲写有开场画面'], [6, scriptReady && /△|【(?:近景|中景|全景|特写|动作)】/.test(firstPage), '首场有可视动作'], [4, scriptReady && urgency, '首场有紧迫信号']], suggestion: '把设定提前到第一个可拍动作，让观众在开场看到异常与它的后果。' },
      { name: '核心冲突', parts: [[5, !!field(idea + '\n' + outlineText, ['核心冲突', '持续冲突']), '已单列持续冲突'], [5, /否则|失去|来不及|时间只剩|如果|条件是/.test(idea + outlineText + pages) || !!field(idea, ['失败代价', '代价']), '文稿出现失败代价或交换条件'], [5, field(outlineText, ['中段反转', '中点反转', '中点', '转折点']).length >= 8, '大纲标出中段转折'], [5, scriptReady && /否则|失去|代价|不能|必须|还剩|倒计时|条件是|只能/.test(pages), '正文有冲突代价或强制抉择的措辞']], suggestion: '在大纲写明两方争夺的同一目标，并用正文里的可拍动作呈现主角失败后的代价。' },
      { name: '人物与情绪', parts: [[4, !!field(characterText, ['主角']), '已有主角档案'], [3, field(characterText, ['弱点', '恐惧', '底线', '缺陷']).length >= 4, '人物档案写出弱点或底线'], [3, field(characterText, ['人物弧光', '弧光', '人物变化']).length >= 8, '人物档案写出角色变化'], [5, scriptReady && (speakers.size >= 2 || noDialogue), '正文具备角色间对白或明确的无对白安排']], suggestion: '让主角与对手各做一次会付出代价的选择，用行动写出人物的差异。' },
      { name: '节奏与追更', parts: [[3, numberedEpisodes.length > 0, `写有 ${numberedEpisodes.length} 集计划内的集纲`], [4, numberedEpisodes.length === c.count, '集纲已覆盖计划集数'], [4, numberedEpisodes.length > 0 && uniqueHooks.size / numberedEpisodes.length >= 0.7, '多数结尾留有不同的推进内容'], [4, scriptReady && closingScene, '所选集正文写有具体结尾']], suggestion: '给每集留下一个可兑现的后续问题，减少重复收尾，尾集回收主线。' },
      { name: '题材辨识度', parts: [[4, c.userHook.length >= 16 || !!field(idea, ['一句话故事', '故事']), '有可以概括的故事前提'], [4, field(idea, ['辨识度', '差异化', '视觉母题']).length >= 8, '写出了题材区分点'], [3, c.genre !== '待定题材' && c.audience !== '待确定目标受众', '项目已填写题材及目标受众'], [4, scriptReady && visualMotif.length >= 2 && firstPage.includes(visualMotif) && pages.slice(firstPage.length).includes(visualMotif), '开场的关键道具在正文后续出现']], suggestion: '选一个可贯穿全剧的规则、道具或关系，把它写进开场和结局。' },
      { name: 'AI 制作可行性', parts: [[3, c.format !== 'AI短剧' || !!field(idea, ['AI 制作', '制作约束', '制作计划']), '已选择较具体的制作形式或约束'], [5, scriptReady, '所选集有足量的场次、动作与台词材料'], [4, scriptReady && (spokenLines.length >= 4 || noDialogue), '所选集具备多行简短台词或明确的纯画面安排'], [3, scriptReady && /复用|固定|控成本|低成本|同一场景/.test(field(idea, ['AI 制作', '制作约束', '制作计划'])), '构思提及造型或场景复用']], suggestion: '完成一集含场次、动作和台词的正文，确认可复用的场景与角色素材。' }
    ];
    const dimensions = dimensionRules.map(({ name, parts }) => {
      const max = parts.reduce((sum, [points]) => sum + points, 0);
      const evidence = parts.filter(([, matched]) => matched);
      const score = evidence.reduce((sum, [points]) => sum + points, 0);
      return { name, score, max, detail: evidence.length ? `${evidence.map(([, , description]) => description).join('。')}。` : '当前草稿还缺少可供核对的内容。' };
    });
    const score = dimensions.reduce((sum, item) => sum + item.score, 0);
    const level = !scriptReady && score >= 35 ? '正文尚待完善' : score >= 85 ? '可进入试拍评审' : score >= 65 ? '可做小样验证' : score >= 35 ? '需要打磨' : '待补充材料';
    const strengths = dimensions.filter(({ score, max }) => score / max >= 0.6)
      .sort((left, right) => right.score / right.max - left.score / left.max).slice(0, 3)
      .map(({ name, detail }) => `${name} · ${detail}`);
    const suggestions = dimensions.map(({ score, max }, index) => ({ ratio: score / max, text: dimensionRules[index].suggestion }))
      .filter(({ ratio }) => ratio < 1).sort((left, right) => left.ratio - right.ratio).slice(0, 3).map(({ text }) => text);
    if (!scriptReady && score >= 35) {
      const completeScript = dimensionRules[dimensionRules.length - 1].suggestion;
      suggestions.splice(0, suggestions.length, completeScript, ...suggestions.filter((text) => text !== completeScript).slice(0, 2));
    }
    if (!suggestions.length) suggestions.push('试读首集与反转集，核对观众能否说清主角的目标，并检查每集结尾是否兑现了前一集的承诺。');
    return { score, level, dimensions, strengths, suggestions };
  }

  window.DramaWriting = { stages, generate, assess };
})();
