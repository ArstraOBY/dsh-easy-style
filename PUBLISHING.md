# 发布与 npm 凭据

本仓库的发版链路是 **标签 → GitHub Actions → npm**。现在只保留 **Trusted Publishing（OIDC）** 一条发布路径，
工作流不再读取长期令牌；GitHub 仓库里的旧 `NPM_TOKEN` Secret 应删掉。

| 路径 | 触发条件 | 状态 |
|---|---|---|
| Trusted Publishing（OIDC） | GitHub Actions 短时凭据 | **当前唯一路径** |

工作流只保留一个发布步骤：

```yaml
- name: Publish to npm (trusted publisher)
  if: ${{ steps.npmcheck.outputs.exists != 'true' }}
  run: npm publish --access public --provenance
```

发布前先完成下面的受信任发布者注册，并删除旧的 `NPM_TOKEN` Secret。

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
删掉 `NPM_TOKEN`。工作流已经不再读取这个 Secret；删掉它可避免继续保留长期令牌。

另建议在仓库 **Settings → Environments** 创建 `release` 环境并配置保护规则（如 required reviewers）。
`release.yml` 已声明 `environment: release` 和发布并发锁 `concurrency`。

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

工作流会：校验标签与 `package.json` 一致 → 跑完整离线检查（`npm run check`，含全部浏览器探针） → 判断版本是否已存在 →
从 `CHANGELOG.md` 提取当前版本段落写入 `RELEASE_NOTES-<version>.md` →
发布到 npm（Trusted Publishing + provenance）→ 打包 `.tgz` → 创建或更新 GitHub Release **正文** → 市场每日探针读取 Release 正文展示“更新内容”。

发版前必须确认 `CHANGELOG.md` 已为当前 `package.json` 版本写入独立段落（标题精确匹配 `## <version>`，不能为空）；
工作流找不到段落会直接失败。**不要用 `gh release create --generate-notes`**：在本仓库它只会生成一条
compare 链接，市场对话框里看到的就只有这段链接而不是详细更新清单。

旧的 Release 需要补正文时，用同一版本段落手动回填（之后无需重发版本）：

```powershell
gh release edit v0.36.24 --notes-file RELEASE_NOTES-0.36.24.md
```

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

Trusted Publishing 需要 npm >= 11.5.1。工作流已固定执行 `npm install -g npm@11.5.1`
（不再使用浮动的 `npm@latest`），若改动该版本需自行确认仍满足 npm 的最低要求。

---

## 相关文档

- [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers)
- [npm trust 命令](https://docs.npmjs.com/cli/v11/commands/npm-trust)
- [npm 访问令牌说明](https://docs.npmjs.com/about-access-tokens)
- [bypass-2FA 令牌限制公告](https://github.blog/changelog/2026-07-31-restricting-npm-bypass-2fa-granular-access-tokens/)