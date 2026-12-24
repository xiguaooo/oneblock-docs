# Scratch 3.0 全量积木与扩展分类参考

本参考表完整列出 Scratch 3.0 的 9 大核心积木分类（含变量下的“变量”和“列表”两个子分类）、真实 `scratch-vm` opcode、积木形状、适用对象（角色/舞台）以及对应的 Scratch-IR 表达形式，并将官方扩展、硬件扩展与第三方扩展单独分层说明。

在设计高级语言与 Scratch 的互转编译器时，必须严格区分**核心积木**与**扩展积木**。核心积木在任何标准 Scratch 3.0 与 TurboWarp 项目中均可直接解析；扩展积木则依赖 `project.json` 中的 `extensions` 声明以及目标运行时是否内置对应模块。

## 核心分类总览

下表汇总 Scratch 3.0 标准积木面板的 9 个核心分类与内部隐藏基元，帮助你快速核对覆盖范围。

| 编号 | 分类名称 | Opcode 前缀 | 积木数量构成 | 适用范围 |
| --- | --- | --- | --- | --- |
| 1 | 运动（Motion） | `motion_` | 18 块（15 堆叠 + 3 汇报） | 仅角色 |
| 2 | 外观（Looks） | `looks_` | 21 种 opcode（角色可见 20 块，含仅舞台的 `looks_switchbackdroptoandwait`） | 角色与舞台（部分专用） |
| 3 | 声音（Sound） | `sound_` | 9 块（8 堆叠 + 1 汇报） | 角色与舞台 |
| 4 | 事件（Events） | `event_` | 9 种 opcode（单目标可见 8 块，点击事件按角色/舞台区分） | 角色与舞台（点击事件有区别） |
| 5 | 控制（Control） | `control_` | 11 块（1 帽子 + 5 C型 + 3 堆叠 + 2 终结） | 角色与舞台（克隆仅角色有效） |
| 6 | 侦测（Sensing） | `sensing_` | 18 块（3 堆叠 + 5 布尔 + 10 汇报） | 角色与舞台（碰撞检测仅角色） |
| 7 | 运算（Operators） | `operator_` | 18 块（7 布尔 + 11 汇报） | 角色与舞台 |
| 8 | 变量（Variables） | `data_` | 变量 5 块 + 列表 12 块（共 17 块） | 全局/局部/云变量 |
| 9 | 自制积木（My Blocks） | `procedures_` | 定义、原型与调用 3 类结构 | 角色与舞台 |

## 1. 运动（Motion）

运动积木用于控制角色在舞台坐标系（X: -240 至 240，Y: -180 至 180）中的位置、方向与旋转方式；舞台本身没有运动积木。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| 移动 (STEPS) 步 | `motion_movesteps` | 堆叠 | `move_steps(steps)` | 沿当前朝向推进 |
| 右转 (DEGREES) 度 | `motion_turnright` | 堆叠 | `turn_right(deg)` | 顺时针旋转 |
| 左转 (DEGREES) 度 | `motion_turnleft` | 堆叠 | `turn_left(deg)` | 逆时针旋转 |
| 移到 (TO) | `motion_goto` | 堆叠 | `go_to(target)` | `_random_` 或 `_mouse_` 或角色名 |
| 移到 x:(X) y:(Y) | `motion_gotoxy` | 堆叠 | `go_to_xy(x, y)` | 直接设置坐标 |
| 在 (SECS) 秒内滑行到 (TO) | `motion_glideto` | 堆叠 | `glide_to(secs, target)` | 阻塞当前脚本直至到达 |
| 在 (SECS) 秒内滑行到 x:(X) y:(Y) | `motion_glidesecstoxy` | 堆叠 | `glide_to_xy(secs, x, y)` | 阻塞当前脚本直至到达 |
| 面向 (DIRECTION) 方向 | `motion_pointindirection` | 堆叠 | `point_in_direction(deg)` | 0 向上，90 向右，180 向下，-90 向左 |
| 面向 (TOWARDS) | `motion_pointtowards` | 堆叠 | `point_towards(target)` | 支持 `_mouse_` 或角色名 |
| 将 x 坐标增加 (DX) | `motion_changexby` | 堆叠 | `change_x_by(dx)` | 相对增量 |
| 将 x 坐标设为 (X) | `motion_setx` | 堆叠 | `set_x(x)` | 绝对坐标 |
| 将 y 坐标增加 (DY) | `motion_changeyby` | 堆叠 | `change_y_by(dy)` | 相对增量 |
| 将 y 坐标设为 (Y) | `motion_sety` | 堆叠 | `set_y(y)` | 绝对坐标 |
| 碰到边缘就反弹 | `motion_ifonedgebounce` | 堆叠 | `if_on_edge_bounce()` | 自动修正方向与越界位置 |
| 将旋转方式设为 (STYLE) | `motion_setrotationstyle` | 堆叠 | `set_rotation_style(style)` | `left-right` / `don't rotate` / `all around` |
| x 坐标 | `motion_xposition` | 汇报 | `x_position()` | 返回数字 |
| y 坐标 | `motion_yposition` | 汇报 | `y_position()` | 返回数字 |
| 方向 | `motion_direction` | 汇报 | `direction()` | 返回角度值 |

## 2. 外观（Looks）

外观积木用于控制角色的造型、对话气泡、显示隐藏、大小、图形特效以及图层顺序，或控制舞台的背景切换。

| 积木名称 | Opcode | 形状 | 适用范围 | Scratch-IR 写法 |
| --- | --- | --- | --- | --- |
| 说 (MESSAGE) (SECS) 秒 | `looks_sayforsecs` | 堆叠 | 仅角色 | `say_for_secs(msg, secs)` |
| 说 (MESSAGE) | `looks_say` | 堆叠 | 仅角色 | `say(msg)` |
| 思考 (MESSAGE) (SECS) 秒 | `looks_thinkforsecs` | 堆叠 | 仅角色 | `think_for_secs(msg, secs)` |
| 思考 (MESSAGE) | `looks_think` | 堆叠 | 仅角色 | `think(msg)` |
| 换成 (COSTUME) 造型 | `looks_switchcostumeto` | 堆叠 | 仅角色 | `switch_costume(name)` |
| 下一个造型 | `looks_nextcostume` | 堆叠 | 仅角色 | `next_costume()` |
| 换成 (BACKDROP) 背景 | `looks_switchbackdropto` | 堆叠 | 角色与舞台 | `switch_backdrop(name)` |
| 换成 (BACKDROP) 背景并等待 | `looks_switchbackdroptoandwait` | 堆叠 | 仅舞台 | `switch_backdrop_and_wait(name)` |
| 下一个背景 | `looks_nextbackdrop` | 堆叠 | 角色与舞台 | `next_backdrop()` |
| 将大小增加 (CHANGE) | `looks_changesizeby` | 堆叠 | 仅角色 | `change_size_by(delta)` |
| 将大小设为 (SIZE) | `looks_setsizeto` | 堆叠 | 仅角色 | `set_size(pct)` |
| 将 (EFFECT) 特效增加 (CHANGE) | `looks_changeeffectby` | 堆叠 | 角色与舞台 | `change_effect_by(effect, val)` |
| 将 (EFFECT) 特效设为 (VALUE) | `looks_seteffectto` | 堆叠 | 角色与舞台 | `set_effect(effect, val)` |
| 清除图形特效 | `looks_cleargraphiceffects` | 堆叠 | 角色与舞台 | `clear_graphic_effects()` |
| 显示 | `looks_show` | 堆叠 | 仅角色 | `show()` |
| 隐藏 | `looks_hide` | 堆叠 | 仅角色 | `hide()` |
| 移到 (FRONT_BACK) | `looks_gotofrontback` | 堆叠 | 仅角色 | `go_to_layer(layer)` |
| (FORWARD_BACKWARD) (NUM) 层 | `looks_goforwardbackwardlayers` | 堆叠 | 仅角色 | `shift_layers(dir, n)` |
| 造型编号/名称 | `looks_costumenumbername` | 汇报 | 仅角色 | `costume_info(kind)` |
| 背景编号/名称 | `looks_backdropnumbername` | 汇报 | 角色与舞台 | `backdrop_info(kind)` |
| 大小 | `looks_size` | 汇报 | 仅角色 | `size()` |

## 3. 声音（Sound）

核心声音积木用于播放音频素材、调整音量和音效参数；在 Scratch 3.0 中，演奏乐器与音符节拍已从核心分类移至官方 `music` 扩展。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| 播放声音 (SOUND) 等待播完 | `sound_playuntildone` | 堆叠 | `play_sound_until_done(name)` | 阻塞脚本直至结束 |
| 播放声音 (SOUND) | `sound_play` | 堆叠 | `start_sound(name)` | 异步触发，不阻塞 |
| 停止所有声音 | `sound_stopallsounds` | 堆叠 | `stop_all_sounds()` | 全局生效 |
| 将 (EFFECT) 音效增加 (VALUE) | `sound_changeeffectby` | 堆叠 | `change_sound_effect_by(effect, val)` | `PITCH` / `PAN` |
| 将 (EFFECT) 音效设为 (VALUE) | `sound_seteffectto` | 堆叠 | `set_sound_effect(effect, val)` | `PITCH` / `PAN` |
| 清除音效 | `sound_cleareffects` | 堆叠 | `clear_sound_effects()` | 恢复默认音调与声像 |
| 将音量增加 (VOLUME) | `sound_changevolumeby` | 堆叠 | `change_volume_by(delta)` | 范围 0 至 100 |
| 将音量设为 (VOLUME)% | `sound_setvolumeto` | 堆叠 | `set_volume(pct)` | 范围 0 至 100 |
| 音量 | `sound_volume` | 汇报 | `volume()` | 返回当前目标音量 |

## 4. 事件（Events）

事件积木作为脚本入口（帽子块）或跨角色消息派发（广播块），是 Scratch 协作式并发的核心机制。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| 当绿旗被点击 | `event_whenflagclicked` | 帽子 | `@event.when_green_flag()` | 对应程序主入口 |
| 当按下 (KEY) 键 | `event_whenkeypressed` | 帽子 | `@when_key_pressed(key)` | 键盘触发器 |
| 当角色/舞台被点击 | `event_whenthisspriteclicked` / `event_whenstageclicked` | 帽子 | `@when_clicked` | 角色与舞台 opcode 不同 |
| 当背景换成 (BACKDROP) | `event_whenbackdropswitchesto` | 帽子 | `@when_backdrop_switches(name)` | 场景状态触发 |
| 当 (MENU) > (VALUE) | `event_whengreaterthan` | 帽子 | `@when_greater_than(metric, val)` | `LOUDNESS` / `TIMER` |
| 当接收到 (BROADCAST) | `event_whenbroadcastreceived` | 帽子 | `@event.when_broadcast_received(msg)` | 订阅命名消息 |
| 广播 (BROADCAST) | `event_broadcast` | 堆叠 | `broadcast(msg)` | 非阻塞发送 |
| 广播 (BROADCAST) 并等待 | `event_broadcastandwait` | 堆叠 | `broadcast_and_wait(msg)` | 等待所有接收脚本完成 |

## 5. 控制（Control）

控制积木提供顺序延时、条件分支、循环结构、脚本终止以及克隆体生命周期管理。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| 等待 (DURATION) 秒 | `control_wait` | 堆叠 | `wait(secs)` | 协程让出执行权 |
| 重复执行 (TIMES) 次 | `control_repeat` | C型 | `for _ in range(n):` | 有限次数循环 |
| 重复执行 | `control_forever` | C型 | `while True:` | 无限帧循环（每轮让出） |
| 如果 (COND) 那么 | `control_if` | C型 | `if cond:` | 单分支条件 |
| 如果 (COND) 那么 / 否则 | `control_if_else` | C型 | `if cond: ... else: ...` | 双分支条件 |
| 等待 (COND) | `control_wait_until` | 堆叠 | `wait_until(cond)` | 条件成立前挂起 |
| 重复执行直到 (COND) | `control_repeat_until` | C型 | `while not cond:` | 先判断后执行 |
| 停止 (OPTION) | `control_stop` | 终结 | `stop(option)` | `all` / `this script` / `other scripts in sprite` |
| 当作为克隆体启动时 | `control_start_as_clone` | 帽子 | `@when_clone_start` | 克隆体入口 |
| 克隆 (CLONE_OPTION) | `control_create_clone_of` | 堆叠 | `create_clone(target)` | `_myself_` 或角色名 |
| 删除此克隆体 | `control_delete_this_clone` | 终结 | `delete_this_clone()` | 销毁当前克隆体 |

## 6. 侦测（Sensing）

侦测积木用于读取碰撞关系、输入设备状态、用户问答结果、计时器以及系统时间。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| 碰到 (OBJECT) ? | `sensing_touchingobject` | 布尔 | `touching(target)` | 仅角色可用 |
| 碰到颜色 (COLOR) ? | `sensing_touchingcolor` | 布尔 | `touching_color(hex)` | 仅角色可用 |
| 颜色 (C1) 碰到 (C2) ? | `sensing_coloristouchingcolor` | 布尔 | `color_touching_color(c1, c2)` | 仅角色可用 |
| 到 (OBJECT) 的距离 | `sensing_distanceto` | 汇报 | `distance_to(target)` | 仅角色可用 |
| 询问 (QUESTION) 并等待 | `sensing_askandwait` | 堆叠 | `ask_and_wait(prompt)` | 阻塞等待用户输入 |
| 回答 | `sensing_answer` | 汇报 | `answer()` | 最近一次输入文本 |
| 按下 (KEY) 键? | `sensing_keypressed` | 布尔 | `key_pressed(key)` | 实时轮询键盘 |
| 按下鼠标? | `sensing_mousedown` | 布尔 | `mouse_down()` | 实时鼠标按键 |
| 鼠标的 x 坐标 | `sensing_mousex` | 汇报 | `mouse_x()` | 舞台坐标系 X |
| 鼠标的 y 坐标 | `sensing_mousey` | 汇报 | `mouse_y()` | 舞台坐标系 Y |
| 将拖动模式设为 (DRAG_MODE) | `sensing_setdragmode` | 堆叠 | `set_drag_mode(mode)` | `draggable` / `not draggable` |
| 响度 | `sensing_loudness` | 汇报 | `loudness()` | 依赖麦克风权限 |
| 计时器 | `sensing_timer` | 汇报 | `timer()` | 秒为单位 |
| 计时器归零 | `sensing_resettimer` | 堆叠 | `reset_timer()` | 重置全局计时器 |
| (TARGET) 的 (PROPERTY) | `sensing_of` | 汇报 | `property_of(target, prop)` | 读取其他角色属性或全局变量 |
| 当前时间的 (MENU) | `sensing_current` | 汇报 | `current_time(unit)` | 年/月/日/星期/时/分/秒 |
| 2000 年至今的天数 | `sensing_dayssince2000` | 汇报 | `days_since_2000()` | UTC 浮点天数 |
| 用户名 | `sensing_username` | 汇报 | `username()` | 未登录时返回空字符串 |

## 7. 运算（Operators）

运算积木提供四则运算、随机数、比较逻辑、字符串处理与初等数学函数，全部在角色与舞台间通用。

| 积木名称 | Opcode | 形状 | Scratch-IR 写法 | 互转说明 |
| --- | --- | --- | --- | --- |
| (A) + (B) | `operator_add` | 汇报 | `a + b` | 按数值强转后相加 |
| (A) - (B) | `operator_subtract` | 汇报 | `a - b` | 数值相减 |
| (A) * (B) | `operator_multiply` | 汇报 | `a * b` | 数值相乘 |
| (A) / (B) | `operator_divide` | 汇报 | `a / b` | 浮点除法 |
| 在 (FROM) 和 (TO) 之间取随机数 | `operator_random` | 汇报 | `pick_random(a, b)` | 均为整数时返回整数 |
| (A) > (B) | `operator_gt` | 布尔 | `a > b` | 支持数值与字典序 |
| (A) < (B) | `operator_lt` | 布尔 | `a < b` | 支持数值与字典序 |
| (A) = (B) | `operator_equals` | 布尔 | `a == b` | 字符串比较不区分大小写 |
| (A) 与 (B) | `operator_and` | 布尔 | `a and b` | 逻辑与 |
| (A) 或 (B) | `operator_or` | 布尔 | `a or b` | 逻辑或 |
| (A) 不成立 | `operator_not` | 布尔 | `not a` | 逻辑非 |
| 连接 (S1) 和 (S2) | `operator_join` | 汇报 | `join(s1, s2)` | 字符串拼接 |
| (S) 的第 (I) 个字符 | `operator_letter_of` | 汇报 | `letter_of(i, s)` | 下标从 1 开始 |
| (S) 的字符数 | `operator_length` | 汇报 | `length_of(s)` | UTF-16 长度语义 |
| (S1) 包含 (S2) ? | `operator_contains` | 布尔 | `contains(s1, s2)` | 不区分大小写 |
| (A) 除以 (B) 的余数 | `operator_mod` | 汇报 | `mod(a, b)` | 与 Python `%` 同号语义接近 |
| 四舍五入 (N) | `operator_round` | 汇报 | `round_num(n)` | 标量取整 |
| (OP) (N) | `operator_mathop` | 汇报 | `math_op(op, n)` | abs/floor/ceiling/sqrt/sin/cos/tan/asin/acos/atan/ln/log/`e ^` / `10 ^`（注意 `^` 前有空格） |

## 8. 变量与列表（Variables）

Variables 分类包含“变量”和“列表”两个子分类；在 `project.json` 中，列表下标统一从 `1` 开始，转入 Python、JS、C++、Rust、Java 时必须处理下标偏移。

| 子分类 | 积木名称 | Opcode | 形状 | Scratch-IR 写法 |
| --- | --- | --- | --- | --- |
| 变量 | 读取变量值 | `data_variable` | 汇报 | `var_name` |
| 变量 | 将变量设为 (VAL) | `data_setvariableto` | 堆叠 | `set_var(name, val)` |
| 变量 | 将变量增加 (VAL) | `data_changevariableby` | 堆叠 | `change_var(name, val)` |
| 变量 | 显示变量 (VAR) | `data_showvariable` | 堆叠 | `show_variable(name)` |
| 变量 | 隐藏变量 (VAR) | `data_hidevariable` | 堆叠 | `hide_variable(name)` |
| 列表 | 读取整个列表 | `data_listcontents` | 汇报 | `list_contents(name)` |
| 列表 | 将 (ITEM) 加入列表 | `data_addtolist` | 堆叠 | `list_add(name, item)` |
| 列表 | 删除列表的第 (IDX) 项 | `data_deleteoflist` | 堆叠 | `list_delete(name, idx)` |
| 列表 | 删除列表的全部项目 | `data_deletealloflist` | 堆叠 | `list_clear(name)` |
| 列表 | 在列表第 (IDX) 项前插入 (ITEM) | `data_insertatlist` | 堆叠 | `list_insert(name, idx, item)` |
| 列表 | 将列表第 (IDX) 项替换为 (ITEM) | `data_replaceitemoflist` | 堆叠 | `list_replace(name, idx, item)` |
| 列表 | 列表的第 (IDX) 项 | `data_itemoflist` | 汇报 | `list_item(name, idx)` |
| 列表 | 列表中第一个 (ITEM) 的编号 | `data_itemnumoflist` | 汇报 | `list_index_of(name, item)` |
| 列表 | 列表的项目数 | `data_lengthoflist` | 汇报 | `list_length(name)` |
| 列表 | 列表包含 (ITEM) ? | `data_listcontainsitem` | 布尔 | `list_contains(name, item)` |
| 列表 | 显示列表 (LIST) | `data_showlist` | 堆叠 | `show_list(name)` |
| 列表 | 隐藏列表 (LIST) | `data_hidelist` | 堆叠 | `hide_list(name)` |

## 9. 自制积木（My Blocks）

自制积木对应高级语言中的自定义过程（无返回值函数），在 Scratch JSON 中由 `procedures_definition`、`procedures_prototype` 和 `procedures_call` 协作表示，并带有 `mutation` 元数据。

| 结构名称 | Opcode | 说明 | Scratch-IR 写法 |
| --- | --- | --- | --- |
| 定义入口 | `procedures_definition` | 挂载在脚本顶部的帽子块 | `@define(warp=True)` + `def fn(...):` |
| 签名原型 | `procedures_prototype` | 描述 `proccode`（`%s` 参数、`%b` 布尔）、`argumentids` 与 `warp` | 自动由函数签名生成 |
| 过程调用 | `procedures_call` | 引用已定义的 `proccode` 与实参 | `fn(arg1, arg2)` |

当 `warp` 为 `true`（勾选“运行时不刷新屏幕”）时，转换器在导出为目标语言时可以直接编译为同步函数；当 `warp` 为 `false` 时，该函数内部可能包含 `wait` 或循环让出点，应映射为可挂起协程或状态机。

## 10. 扩展分类（必须与核心积木分层）

Scratch 扩展在 `project.json` 的 `extensions` 数组中显式声明；互转工具应当将扩展按**官方软件扩展、官方硬件扩展、平台专用扩展、TurboWarp/社区扩展**四类独立管理，而不是混入核心白名单。

### 官方软件扩展（5 个）

| 扩展 ID | 名称 | 代表性 Opcode 前缀 | 互转与运行依赖说明 |
| --- | --- | --- | --- |
| `music` | 音乐 | `music_` | 演奏鼓点、音符与节奏，可离线本地合成 |
| `pen` | 画笔 | `pen_` | 擦除、图章、落笔/抬笔、颜色与粗细，纯图形层操作 |
| `videoSensing` | 视频侦测 | `videoSensing_` | 摄像头动作/方向检测，需浏览器/系统媒体权限 |
| `text2speech` | 文字转语音 | `text2speech_` | 依赖外部 TTS 服务与网络，导出时通常映射为平台语音 API |
| `translate` | 翻译 | `translate_` | 依赖外部翻译服务与网络，离线环境下应降级为警告 |

### 官方硬件扩展（6 个）

| 扩展 ID | 名称 | 代表性 Opcode 前缀 | 互转与运行依赖说明 |
| --- | --- | --- | --- |
| `makeymakey` | Makey Makey | `makeymakey_` | 按键序列触发器，偏输入事件映射 |
| `microbit` | micro:bit | `microbit_` | 按钮、倾斜、LED 点阵，需硬件桥接 |
| `ev3` | LEGO MINDSTORMS EV3 | `ev3_` | 电机与传感器指令，需蓝牙/驱动桥接 |
| `boost` | LEGO BOOST | `boost_` | 电机角度与颜色距离传感 |
| `wedo2` | LEGO WeDo 2.0 | `wedo2_` | 马达、距离与倾斜传感器 |
| `gdxfor` | Go Direct Force & Acceleration | `gdxfor_` | 力与加速度传感数据读取 |

### 平台与第三方扩展边界

| 类别 | 典型来源 | 安全与互转策略 |
| --- | --- | --- |
| Raspberry Pi 专用扩展 | GPIO、Sense HAT、Simple Electronics（3 个） | 仅在目标平台存在时启用；其他平台保留注释占位并提示 |
| 沙盒社区扩展 | 远程 URL 或内置沙盒扩展 | 默认只允许通过 `extensions` 显式声明后调用，不得混入核心白名单 |
| 未沙盒原生扩展（TurboWarp / IDE 扩展） | 文件、网络、系统能力扩展 | 必须在 OneBlock 中走 `approval.requested` 显式用户确认（参见 [身份验证与安全边界](/spec/authentication)） |

## 11. 内部隐藏基元与互转注意点

在解析 `project.json` 时，输入槽位里的数字、字符串、变量和广播通常以数组形式存储为 shadow primitive，转换器必须按 Scratch 3.0 官方编号正确识别，才能实现往返无损。

| 编号 | 含义 | 示例与处理规则 |
| --- | --- | --- |
| `4` – `8` | 数字 / 正数 / 正整数 / 整数 / 角度 | 还原为数值字面量，并保留原始小数或整数形式 |
| `9` | 颜色十六进制字符串 | 形如 `"#rrggbb"`，在 IR 中以颜色常量保存 |
| `10` | 字符串字面量 | 保留原始 Unicode 文本与空串语义 |
| `11` | 广播引用 | 含广播名与广播 ID，确保重命名同步 |
| `12` | 变量引用 | 含变量名、变量 ID 以及顶层监视器坐标 |
| `13` | 列表引用 | 含列表名与列表 ID |

如需继续了解上述积木如何在不同语言中落地，请前往 [Python 与 Scratch 互转](/interop/python)、[JavaScript 与 TypeScript 互转](/interop/javascript) 或 [C/C++、Rust 与 Java 的转换映射](/interop/systems-languages)。
