# 发布与 npm 凭据

本仓库的发版链路是 **标签 → GitHub Actions → npm**。凭据有两条路径，当前走第一条，
第二条已经接好但未启用。

| 路径 | 触发条件 | 状态 |
|---|---|---|
| 令牌（`NPM_TOKEN` Secret） | Secret 存在且非空 | **当前生效** |
| Trusted Publishing（OIDC） | Secret 缺失或为空 | 已接好，未启用 |

两条路径都在 `.github/workflows/release.yml` 里，靠 `NPM_TOKEN` 是否为空自动切换：

```yaml
- name: Publish to npm (token)
  if: ${{ steps.npmcheck.outputs.exists != 'true' && env.NPM_TOKEN != '' }}
- name: Publish to npm (trusted publisher)
  if: ${{ steps.npmcheck.outputs.exists != 'true' && env.NPM_TOKEN == '' }}
```

**这意味着迁移的开关就是「删掉那个 Secret」**——不需要改工作流。

---

## 为什么迟早要迁移

npm 正在收窄「绕过 2FA」的凭据。已经生效和即将生效的限制：

| 时间 | 限制 |
|---|---|
| 2026-07 | bypass-2FA 令牌**不能再改账号/包设置**，包括配置受信任发布者 |
| 2026-08 | 上述限制覆盖「创建令牌、改包访问、改维护者、改信任设置」等操作 |
| **2027-01** | bypass-2FA 令牌**失去直接发布能力**，只能暂存等维护者用 2FA 批准 |

另外 npm 对 bypass-2FA 的写令牌限制 **90 天有效期**。

所以现在的令牌路径能用到 2027 年 1 月，之后必须走 OIDC，否则每次发版都要人工批准。

### 一条已经实测到的边界

2026-12-16 尝试配置受信任发布者时，npm 直接拒绝：

```
403 Granular access tokens that bypass two-factor authentication may not perform this action
```

也就是说：**现有这把令牌能发布，但配置不了信任关系**。配置那一步必须用开启了 2FA 的
交互式会话（浏览器 + 验证器/通行密钥）。

---

## 迁移步骤（一次性）

### 1. 给 npm 账号开启 2FA

npmjs.com → 头像 → **Account Settings** → **Two-Factor Authentication** → 启用。

也可以用命令行：

```powershell
npm profile enable-2fa auth-and-writes
```

> 开启后手动 `npm publish` 会要求一次性验证码，但这是最后一次——
> 配好 OIDC 之后发版完全由 CI 完成，不再需要验证码。

### 2. 注册受信任发布者

```powershell
npm login --auth-type=web

npm trust github dsh-easy-style `
  --file release.yml `
  --repo ArstraOBY/dsh-easy-style `
  --allow-publish
```

- `--file` 必须是 `.github/workflows/` 下的文件名，本仓库为 `release.yml`
- `--allow-publish` 允许工作流直接发布；只想让它暂存待批就改用 `--allow-stage-publish`
- 加 `--dry-run` 可以先看效果，不会写入任何配置

核对：

```powershell
npm trust list dsh-easy-style
```

### 3. 删掉旧的 Secret

GitHub → 仓库 **Settings** → **Secrets and variables** → **Actions** →
删掉 `NPM_TOKEN`。

删掉之后下一次打标签，工作流会自动走 OIDC 那条路径。**不需要改代码。**

---

## 日常发版

```powershell
# 1. 改代码、更新 CHANGELOG、提升 package.json 版本
node scripts/check.mjs

# 2. 提交并推送
git add -A
git commit -m "Release 0.26.0"
git push

# 3. 打标签触发发布
git tag v0.26.0
git push origin v0.26.0
```

工作流会：校验标签与 `package.json` 一致 → 跑离线检查 → 判断版本是否已存在 →
发布到 npm（带 provenance）→ 打包 `.tgz` → 创建或更新 GitHub Release。

### 失败重试

**标签不能重推**，所以失败后用手动派发：

```powershell
gh workflow run release.yml -f tag=v0.26.0
```

它检出该标签并走同一套步骤。

---

## 常见问题

### `403 ... bypass two-factor authentication may not perform this action`

正在用 bypass-2FA 令牌做敏感操作。开启账号 2FA 后重新 `npm login`。

### `EOTP` 或提示输入验证码

`npm trust` 与开启 2FA 后的 `npm publish` 需要交互式 2FA。
**不要用恢复代码当 `--otp`**——npm 会把它当作账号接管信号，可能临时封禁账号。
用浏览器弹出的验证器/通行密钥提示。

### 首次发布会只看到 `0.0.0-stage`

新包首次发布走暂存流程，registry 先建占位版本，后台处理完成后自动放行为真实版本。
等几分钟即可，**不要用同一版本重复 `npm publish`**。

### 版本已存在但工作流红了

工作流的 `Check whether version already exists on npm` 步骤会判定 `exists=true`，
两个发布步骤都会被跳过。这是预期行为，不是失败原因；看后面的打包与 Release 步骤是否通过。

### `npm X.Y is too old for trusted publishing`

Trusted Publishing 需要 npm >= 11.5.1。工作流里已有 `npm install -g npm@latest`
这一步，若被移除需要自行确认版本。

---

## 相关文档

- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers)
- [npm trust 命令](https://docs.npmjs.com/cli/v11/commands/npm-trust)
- [npm 访问令牌说明](https://docs.npmjs.com/about-access-tokens)
- [bypass-2FA 令牌限制公告](https://github.blog/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/)