# 控制指令（Action）参考

控制指令参考按功能模块完整列出了 OneBlock v1 协议的核心 Action 规范，包含用途说明、所需权限作用域、参数定义、返回字段及标准 JSON 请求与响应示例。实现端与外部客户端均可直接依据本页完成接口对接与联调。

在调用这些指令前，请先确认已按 [传输方式与连接握手](/spec/transport) 建立连接，并持有满足权限要求的访问令牌（详见 [身份验证与安全边界](/spec/authentication)）。所有请求与响应均遵循 [数据结构与 Scratch-IR 编码](/spec/data-types) 中的统一信封格式。

## 系统与能力

系统与能力模块提供实现端的基础身份信息、可选功能清单与实时运行状态查询，帮助客户端在会话启动阶段完成版本适配与健康检查。

### get_meta

`get_meta` 用于查询当前实现端的名称、版本、协议兼容版本与实例标识，帮助你确认连接的宿主环境是否符合预期。

所需权限：`read`。参数：`{}`（无参数）。

```json
{
  "action": "get_meta",
  "params": {},
  "echo": "sys-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "protocol_version": "1.0.0",
    "name": "OneBlock-Reference-IDE",
    "version": "1.2.0",
    "instance_id": "ide-desktop-7f3a",
    "workspace_root_name": "SpaceShooter"
  },
  "message": "",
  "echo": "sys-001"
}
```

### get_capabilities

`get_capabilities` 用于获取实现端当前支持的可选特性与扩展指令列表，帮助客户端动态决定是否启用差异预览、快照回滚或 Ghost 补全功能。

所需权限：`read`。参数：`{}`（无参数）。

```json
{
  "action": "get_capabilities",
  "params": {},
  "echo": "sys-002"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "features": [
      "project.git_layout",
      "script.scratch_ir",
      "diff.visual_blocks",
      "checkpoint.rollback",
      "completion.ghost_blocks"
    ],
    "max_request_bytes": 4194304,
    "opcode_whitelist_version": "scratch-3.0-tw-2026"
  },
  "message": "",
  "echo": "sys-002"
}
```

### get_status

`get_status` 用于查看实现端的实时健康状态、当前活动工程、虚拟机运行状态以及待处理的用户审批数量，帮助你判断宿主是否适合接受新的写操作。

所需权限：`read`。参数：`{}`（无参数）。

```json
{
  "action": "get_status",
  "params": {},
  "echo": "sys-003"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "uptime_ms": 184230,
    "active_project": "SpaceShooter",
    "vm_running": false,
    "pending_approvals": 0,
    "unsaved_changes": false
  },
  "message": "",
  "echo": "sys-003"
}
```

## 工程与目录

工程与目录模块负责打开工作区工程、读取全局元数据、导出 `.sb3` 压缩包以及枚举工程内的全部角色目录。

### project.open

`project.open` 用于指示实现端加载指定的 Git 解构工程目录或 `.sb3` 工程文件，帮助你切换当前活动的开发上下文。

所需权限：`write`。参数：`path`（string，必填，工作区相对路径或受信任的工程标识）、`auto_deconstruct`（boolean，可选，打开 `.sb3` 时是否自动解构为 Git 目录，默认 `true`）。

```json
{
  "action": "project.open",
  "params": {
    "path": "projects/SpaceShooter",
    "auto_deconstruct": true
  },
  "echo": "prj-001",
  "idempotency_key": "7c9e6679-7425-40de-944b-e07fc1f90ae7"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "name": "SpaceShooter",
    "layout": "git_deconstructed",
    "sprites_count": 4
  },
  "message": "",
  "echo": "prj-001"
}
```

### project.get_meta

`project.get_meta` 用于读取当前活动工程的 `project.meta.json` 内容，帮助你获取画布尺寸、帧率、已声明扩展与图层顺序。

所需权限：`read`。参数：`{}`（无参数）。

```json
{
  "action": "project.get_meta",
  "params": {},
  "echo": "prj-002"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "schema_version": "1.0",
    "name": "SpaceShooter",
    "stage_size": { "width": 480, "height": 360 },
    "fps": 60,
    "turbo_mode": false,
    "extensions": ["pen"],
    "sprites": ["Stage", "Hero", "Asteroid", "ScoreHUD"]
  },
  "message": "",
  "echo": "prj-002"
}
```

### project.export_sb3

`project.export_sb3` 用于将当前 Git 解构工程打包导出为标准 `.sb3` 文件，帮助你进行离线分享、发布或与传统 Scratch 播放器兼容。

所需权限：`read`。参数：`output_path`（string，必填，工程内相对输出路径，须以 `.sb3` 结尾）。

```json
{
  "action": "project.export_sb3",
  "params": {
    "output_path": "dist/SpaceShooter.sb3"
  },
  "echo": "prj-003"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "output_path": "dist/SpaceShooter.sb3",
    "size_bytes": 248192,
    "exported_at": "2026-12-18T10:20:00.000Z"
  },
  "message": "",
  "echo": "prj-003"
}
```

### project.list_sprites

`project.list_sprites` 用于按图层顺序列出当前工程中的舞台与全部角色摘要信息，帮助你快速构建角色导航树或选择操作目标。

所需权限：`read`。参数：`include_stage`（boolean，可选，默认 `true`）。

```json
{
  "action": "project.list_sprites",
  "params": {
    "include_stage": true
  },
  "echo": "prj-004"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sprites": [
      { "name": "Stage", "is_stage": true, "costumes_count": 1, "sounds_count": 1, "blocks_count": 4 },
      { "name": "Hero", "is_stage": false, "costumes_count": 2, "sounds_count": 1, "blocks_count": 14 }
    ]
  },
  "message": "",
  "echo": "prj-004"
}
```

## 角色与资源

角色与资源模块提供单个角色的详情读取、创建、删除以及造型和音频资源的列表查询能力，帮助你管理工程中的可视化实体。

### sprite.get

`sprite.get` 用于读取指定角色的 `sprite.json` 属性详情（坐标、方向、缩放、变量初始值与资源引用），帮助你全面了解角色初始状态。

所需权限：`read`。参数：`name`（string，必填，角色名称）。

```json
{
  "action": "sprite.get",
  "params": { "name": "Hero" },
  "echo": "spr-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "name": "Hero",
    "x": 0,
    "y": -120,
    "direction": 90,
    "size": 100,
    "visible": true,
    "variables": { "score": 0, "alive": true },
    "costumes": ["costumes/ship-idle.svg", "costumes/ship-thrust.svg"]
  },
  "message": "",
  "echo": "spr-001"
}
```

### sprite.create

`sprite.create` 用于在当前工程中新建一个角色目录及默认的 `sprite.json`、`code.scratchdsl` 文件，帮助你快速添加新的游戏对象。

所需权限：`write`。参数：`name`（string，必填，唯一角色名）、`x`（number，可选，默认 `0`）、`y`（number，可选，默认 `0`）、`costume_path`（string，可选，初始造型相对路径）。

```json
{
  "action": "sprite.create",
  "params": { "name": "Laser", "x": 0, "y": -100 },
  "echo": "spr-002",
  "idempotency_key": "9a1f3c2e-1111-4444-8888-000000000001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "name": "Laser",
    "dir_path": "sprites/Laser"
  },
  "message": "",
  "echo": "spr-002"
}
```

### sprite.delete

`sprite.delete` 用于从工程中删除指定角色及其脚本与专属资源目录；删除非空角色时实现端须先触发显式用户确认（详见 [身份验证与安全边界](/spec/authentication)）。

所需权限：`write`。参数：`name`（string，必填，待删除角色名）、`force`（boolean，可选，是否跳过空检查提示，但不得绕过用户确认）。

```json
{
  "action": "sprite.delete",
  "params": { "name": "Laser", "force": false },
  "echo": "spr-003"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "deleted": "Laser",
    "checkpoint_id": "ckpt-20261218-010"
  },
  "message": "",
  "echo": "spr-003"
}
```

### asset.list

`asset.list` 用于枚举当前工程或指定角色下的全部造型（costume）与声音（sound）资源文件，帮助你在生成脚本时引用正确的资源名称。

所需权限：`read`。参数：`sprite`（string，可选，不传则返回全工程资源）、`type`（string，可选，`"costume"`、`"sound"` 或 `"all"`，默认 `"all"`）。

```json
{
  "action": "asset.list",
  "params": { "sprite": "Hero", "type": "costume" },
  "echo": "ast-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "assets": [
      { "sprite": "Hero", "type": "costume", "name": "ship-idle", "path": "sprites/Hero/costumes/ship-idle.svg" },
      { "sprite": "Hero", "type": "costume", "name": "ship-thrust", "path": "sprites/Hero/costumes/ship-thrust.svg" }
    ]
  },
  "message": "",
  "echo": "ast-001"
}
```

## 脚本与 Scratch-IR

脚本与 Scratch-IR 模块是 AI Agent 读写积木逻辑的核心通道，支持获取无损文本代码、执行白名单校验并将修改安全地写回角色脚本。

### script.get_ir

`script.get_ir` 用于读取指定角色的 Scratch-IR Pythonic 文本源码及其对应的内容哈希，帮助你在编辑前获取准确的基准代码与 `@pos` 坐标。

所需权限：`read`。参数：`sprite`（string，必填，角色名称）。

```json
{
  "action": "script.get_ir",
  "params": { "sprite": "Hero" },
  "echo": "ir-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sprite": "Hero",
    "ir": "@pos(80, 60)\ndef on_flag():\n    motion.goto_xy(0, -120)\n",
    "sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
  },
  "message": "",
  "echo": "ir-001"
}
```

### script.validate_ir

`script.validate_ir` 用于在不修改任何文件的前提下，校验一段 Scratch-IR 文本的语法合法性、opcode 白名单与参数槽位，帮助你提前拦截模型幻觉错误。

所需权限：`read`。参数：`sprite`（string，必填）、`ir`（string，必填，待校验文本）。

```json
{
  "action": "script.validate_ir",
  "params": {
    "sprite": "Hero",
    "ir": "@pos(80, 60)\ndef on_flag():\n    motion.change_x(6)\n"
  },
  "echo": "ir-002"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "valid": true,
    "blocks_count": 2,
    "diagnostics": []
  },
  "message": "",
  "echo": "ir-002"
}
```

### script.apply_ir

`script.apply_ir` 用于将通过校验的 Scratch-IR 文本编译并写入目标角色的 `code.scratchdsl` 与运行时积木树，同时支持自动创建前置回滚快照。

所需权限：`write`。参数：`sprite`（string，必填）、`ir`（string，必填）、`base_sha256`（string，可选，乐观锁校验，防止覆盖他人并发修改）、`create_checkpoint`（boolean，可选，默认 `true`）。

```json
{
  "action": "script.apply_ir",
  "params": {
    "sprite": "Hero",
    "ir": "@pos(80, 60)\ndef on_flag():\n    motion.goto_xy(0, -120)\n    data.set_var(\"score\", 0)\n",
    "create_checkpoint": true
  },
  "echo": "ir-003",
  "idempotency_key": "550e8400-e29b-41d4-a716-446655440000"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sprite": "Hero",
    "blocks_count": 3,
    "checkpoint_id": "ckpt-20261218-011",
    "new_sha256": "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4"
  },
  "message": "",
  "echo": "ir-003"
}
```

## 差异与快照

差异与快照模块提供无副作用的 Visual Block Diff 预览以及工作区检查点的创建、列举与回滚功能，帮助你保障每次自动化修改都可审查、可撤销。

### diff.preview

`diff.preview` 用于计算拟应用的 Scratch-IR 与当前角色脚本之间的结构化积木差异，帮助 IDE 提前渲染红、黄、绿高亮审阅视图。

所需权限：`diff`。参数：`sprite`（string，必填）、`proposed_ir`（string，必填）。

```json
{
  "action": "diff.preview",
  "params": {
    "sprite": "Hero",
    "proposed_ir": "@pos(80, 60)\ndef on_flag():\n    motion.goto_xy(0, -100)\n"
  },
  "echo": "dif-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "sprite": "Hero",
    "base_checkpoint": "ckpt-20261218-011",
    "summary": { "added": 0, "deleted": 0, "modified": 1 },
    "added": [],
    "deleted": [],
    "modified": [
      {
        "block_id": "blk-002",
        "opcode": "motion_gotoxy",
        "line": 3,
        "before": "motion.goto_xy(0, -120)",
        "after": "motion.goto_xy(0, -100)"
      }
    ]
  },
  "message": "",
  "echo": "dif-001"
}
```

### checkpoint.create

`checkpoint.create` 用于在当前工程状态上显式创建一个命名快照，帮助你在大范围重构或批量生成前留存安全回退点。

所需权限：`diff`。参数：`label`（string，可选，快照备注名称）。

```json
{
  "action": "checkpoint.create",
  "params": { "label": "修改飞船移动速度前" },
  "echo": "chk-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "checkpoint_id": "ckpt-20261218-012",
    "label": "修改飞船移动速度前",
    "created_at": "2026-12-18T10:25:00.000Z"
  },
  "message": "",
  "echo": "chk-001"
}
```

### checkpoint.list

`checkpoint.list` 用于按时间倒序列出当前工程已保存的检查点快照，帮助你查阅历史修改记录并选择合适的回滚目标。

所需权限：`diff`。参数：`limit`（integer，可选，默认 `20`，上限 `100`）。

```json
{
  "action": "checkpoint.list",
  "params": { "limit": 10 },
  "echo": "chk-002"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "checkpoints": [
      { "checkpoint_id": "ckpt-20261218-012", "label": "修改飞船移动速度前", "created_at": "2026-12-18T10:25:00.000Z" },
      { "checkpoint_id": "ckpt-20261218-011", "label": "自动快照: script.apply_ir(Hero)", "created_at": "2026-12-18T10:22:10.000Z" }
    ]
  },
  "message": "",
  "echo": "chk-002"
}
```

### checkpoint.rollback

`checkpoint.rollback` 用于将当前工程的文件与运行时积木树恢复至指定检查点快照的状态，帮助你一键撤销不理想的修改。

所需权限：`diff`。参数：`checkpoint_id`（string，必填）。

```json
{
  "action": "checkpoint.rollback",
  "params": { "checkpoint_id": "ckpt-20261218-012" },
  "echo": "chk-003"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "restored_checkpoint_id": "ckpt-20261218-012",
    "affected_sprites": ["Hero"]
  },
  "message": "",
  "echo": "chk-003"
}
```

## 运行与调试

运行与调试模块允许客户端控制 Scratch 虚拟机的启停、读取实时变量并发送广播事件，帮助你实现自动化测试与交互调试。

### vm.start

`vm.start` 用于启动当前工程的虚拟机执行（等效于点击绿旗），帮助你开始运行项目或复现交互逻辑。

所需权限：`execute`。参数：`turbo_mode`（boolean，可选，是否临时开启加速模式）。

```json
{
  "action": "vm.start",
  "params": { "turbo_mode": false },
  "echo": "vm-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "vm_running": true,
    "started_at": "2026-12-18T10:30:00.000Z"
  },
  "message": "",
  "echo": "vm-001"
}
```

### vm.stop

`vm.stop` 用于立即停止虚拟机内所有正在运行的脚本线程（等效于点击停止按钮），帮助你终止死循环或重置运行状态。

所需权限：`execute`。参数：`{}`（无参数）。

```json
{
  "action": "vm.stop",
  "params": {},
  "echo": "vm-002"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "vm_running": false,
    "stopped_at": "2026-12-18T10:30:12.000Z"
  },
  "message": "",
  "echo": "vm-002"
}
```

### vm.get_variables

`vm.get_variables` 用于读取虚拟机当前的全局变量或指定角色的局部变量快照，帮助你断言游戏状态与数值变化。

所需权限：`read`。参数：`sprite`（string，可选，省略或传 `"Stage"` 时返回全局变量）。

```json
{
  "action": "vm.get_variables",
  "params": { "sprite": "Stage" },
  "echo": "vm-003"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "scope": "Stage",
    "variables": {
      "score": 30,
      "alive": true
    }
  },
  "message": "",
  "echo": "vm-003"
}
```

### vm.broadcast

`vm.broadcast` 用于在运行中的虚拟机内主动触发一条广播消息，帮助你模拟关卡切换、碰撞通知或外部输入事件。

所需权限：`execute`。参数：`message`（string，必填，广播名称）、`wait`（boolean，可选，是否等待接收脚本执行完成，默认 `false`）。

```json
{
  "action": "vm.broadcast",
  "params": { "message": "hit_asteroid", "wait": false },
  "echo": "vm-004"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "dispatched": true,
    "message": "hit_asteroid"
  },
  "message": "",
  "echo": "vm-004"
}
```

## 辅助补全

辅助补全模块为 IDE 内的实时积木续写（Ghost Blocks）提供独立于主 Agent 对话循环的低延迟快速通道，帮助你以毫秒级响应获得内联积木建议而不阻塞常规工程操作。

### completion.suggest_ghost

`completion.suggest_ghost` 用于根据光标附近的 Scratch-IR 前缀与后缀上下文返回一段候选积木续写建议；实现端必须将该指令调度至独立快速通道，避免被长耗时的 Agent 推理或文件导出任务阻塞。

所需权限：`read`。参数：`sprite`（string，必填）、`prefix_ir`（string，必填，光标前片段）、`suffix_ir`（string，可选，光标后片段）、`max_blocks`（integer，可选，默认 `5`，上限 `12`）。

```json
{
  "action": "completion.suggest_ghost",
  "params": {
    "sprite": "Hero",
    "prefix_ir": "if sensing.key_pressed(\"space\"):\n    ",
    "suffix_ir": "",
    "max_blocks": 3
  },
  "echo": "cmp-001"
}
```

```json
{
  "status": "ok",
  "retcode": 0,
  "data": {
    "suggestion_id": "gh-88412",
    "ir_snippet": "event.broadcast(\"fire_laser\")\ncontrol.wait(0.18)",
    "latency_ms": 142
  },
  "message": "",
  "echo": "cmp-001"
}
```

## 完整 Action 速查对照表

下表汇总了 OneBlock v1 协议全部核心控制指令的名称、所属模块、所需权限与简要用途，方便你在编码实现时快速检索。

| 指令名称 | 所属模块 | 所需权限 | 简要用途 |
| :--- | :--- | :--- | :--- |
| `get_meta` | 系统与能力 | `read` | 查询实现端名称、版本与协议版本 |
| `get_capabilities` | 系统与能力 | `read` | 查询可选特性清单与体积限制 |
| `get_status` | 系统与能力 | `read` | 查询实时健康状态与活动工程 |
| `project.open` | 工程与目录 | `write` | 打开 Git 解构工程或 `.sb3` 文件 |
| `project.get_meta` | 工程与目录 | `read` | 读取 `project.meta.json` 全局元数据 |
| `project.export_sb3` | 工程与目录 | `read` | 导出标准 `.sb3` 压缩包 |
| `project.list_sprites` | 工程与目录 | `read` | 按图层顺序列出舞台与角色摘要 |
| `sprite.get` | 角色与资源 | `read` | 获取指定角色的 `sprite.json` 详情 |
| `sprite.create` | 角色与资源 | `write` | 新建角色目录及默认文件 |
| `sprite.delete` | 角色与资源 | `write` | 删除指定角色（非空需用户确认） |
| `asset.list` | 角色与资源 | `read` | 枚举造型与声音资源清单 |
| `script.get_ir` | 脚本与 Scratch-IR | `read` | 读取角色的 Scratch-IR 文本与哈希 |
| `script.validate_ir` | 脚本与 Scratch-IR | `read` | 执行语法与 opcode 白名单校验 |
| `script.apply_ir` | 脚本与 Scratch-IR | `write` | 应用 Scratch-IR 变更并可自动快照 |
| `diff.preview` | 差异与快照 | `diff` | 预览结构化 Visual Block Diff |
| `checkpoint.create` | 差异与快照 | `diff` | 创建当前工程命名检查点快照 |
| `checkpoint.list` | 差异与快照 | `diff` | 列举历史检查点快照 |
| `checkpoint.rollback` | 差异与快照 | `diff` | 回滚工程至指定快照状态 |
| `vm.start` | 运行与调试 | `execute` | 启动虚拟机执行 |
| `vm.stop` | 运行与调试 | `execute` | 停止虚拟机全部脚本 |
| `vm.get_variables` | 运行与调试 | `read` | 读取全局或局部运行态变量 |
| `vm.broadcast` | 运行与调试 | `execute` | 主动触发虚拟机广播消息 |
| `completion.suggest_ghost` | 辅助补全 | `read` | 低延迟内联 Ghost Blocks 补全 |

了解主动推送的状态通知与订阅过滤规则，请继续阅读 [事件推送参考](/spec/events)。
